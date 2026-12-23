import assert from "node:assert/strict";
import { test } from "node:test";
import { createQuota } from "usage-for-iridium-core";
import { deepseek } from "../providers/deepseek.js";
import { magpie } from "../providers/magpie.js";
import { mistral } from "../providers/mistral.js";
import { createNewApi } from "../providers/new-api.js";
import { codex } from "../providers/openai-codex.js";
import { stepfun } from "../providers/stepfun.js";

function reader(provider, baseUrl) {
  const quota = createQuota();
  return () => quota.query({ provider, baseUrl, getApiKey: () => "test-key" });
}

test("Codex 按时长识别主窗口和子模型窗口，将重置时间转换为毫秒", async () => {
  const quota = await codex.read(async () => ({
    plan_type: "plus",
    rate_limit: {
      primary_window: { limit_window_seconds: 604800, used_percent: 41, reset_at: 1797990000 },
      secondary_window: { limit_window_seconds: 18000, used_percent: 0, reset_at: 1797480000 },
    },
    additional_rate_limits: [{
      limit_name: "spark",
      rate_limit: { primary_window: { limit_window_seconds: 18000, used_percent: 24 } },
    }],
    credits: { balance: "12.50", unlimited: false },
  }));

  assert.deepEqual(quota, {
    planType: "plus",
    windows: [
      { group: "weekly", percent: 41, resetsAt: 1797990000000 },
      { group: "session", percent: 0, resetsAt: 1797480000000 },
      { group: "session", model: "spark", percent: 24 },
    ],
    credits: { remaining: 12.5 },
  });
});

test("DeepSeek 按币种保留余额明细，将字符串金额转为数字", async () => {
  const quota = await deepseek.read(async () => ({
    balance_infos: [
      { currency: "CNY", total_balance: "85.40", granted_balance: "10", topped_up_balance: "75.40" },
      { currency: "USD", total_balance: "0.00", granted_balance: "0", topped_up_balance: "0" },
    ],
  }));
  assert.deepEqual(quota, {
    balance: [
      { currency: "CNY", total: 85.4, granted: 10, toppedUp: 75.4 },
      { currency: "USD", total: 0, granted: 0, toppedUp: 0 },
    ],
  });
});

test("Mistral 分开上报 Vibe 和 API 预算，合并预算只报一个月度窗口", async () => {
  const split = await mistral.read(async (path) => path === "/v1/billing/budget" ? {
    merged: false,
    vibe_budget: { usage_percentage: 30.64, reset_at: "2027-01-01T00:00:00Z" },
    api_budget: { usage_percentage: 100, windows: [{ resets_at: "2027-01-01T00:00:00Z" }] },
  } : { plan_name: "EDU" });
  assert.deepEqual(split, {
    planType: "EDU",
    windows: [
      { group: "vibe", percent: 30.64, resetsAt: 1798761600000 },
      { group: "api", percent: 100, resetsAt: 1798761600000 },
    ],
  });

  const merged = await mistral.read(async (path) => path === "/v1/billing/budget"
    ? { merged: true, usage_percentage: 12, vibe_budget: { usage_percentage: 30 } }
    : undefined);
  assert.deepEqual(merged, { windows: [{ group: "monthly", percent: 12 }] });
});

test("OpenRouter 按地址匹配别名，取较低的可用余额，免费账户上报日限", async (t) => {
  let free = false;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url === "https://openrouter.ai/api/v1/credits") {
      if (free) return new Response(null, { status: 403 });
      return Response.json({ data: { total_credits: 10, total_usage: 4 } });
    }
    if (url === "https://openrouter.ai/api/v1/key") {
      const data = free
        ? { is_free_tier: true, limit_remaining: null, free_model_daily_requests: { used: 10, limit: 50 } }
        : { limit_remaining: 2.5 };
      return Response.json({ data });
    }
    throw new Error("未知额度接口");
  });

  const read = reader("particle", "https://openrouter.ai/api/v1/");
  assert.deepEqual(await read(), {
    providers: [{ provider: "particle", balance: [{ currency: "USD", total: 2.5, granted: 0, toppedUp: 2.5 }] }],
  });
  free = true;
  assert.deepEqual(await read(), {
    providers: [{ provider: "particle", windows: [{ group: "daily", percent: 20 }] }],
  });
});

test("StepFun 按官方域名区分预付余额的币种，保留赠送和充值明细", async () => {
  const account = { balance: 11.98, total_cash_balance: 2, total_voucher_balance: 9.98 };
  for (const [url, currency] of [
    ["https://api.stepfun.com/step_plan/v1", "CNY"],
    ["https://api.stepfun.ai/v1", "USD"],
  ]) {
    const origin = stepfun.match(url);
    assert.ok(origin);
    const quota = await stepfun.read(async () => account, origin);
    assert.deepEqual(quota, {
      balance: [{ currency, total: 11.98, granted: 9.98, toppedUp: 2 }],
    });
  }
});

test("New-API 按令牌和账户的可用额度换算余额或点数", async () => {
  function read(display, usage) {
    const status = { quota_per_unit: 500_000, quota_display_type: display, usd_exchange_rate: 7 };
    return createNewApi().read(async (path) => ({
      data: path === "/api/status" ? status : usage,
    }), "https://relay.example");
  }

  const usd = await read("USD", {
    unlimited_quota: true, total_available: 0, user_quota: { total_available: 1_500_000 },
  });
  assert.deepEqual(usd, { balance: [{ currency: "USD", total: 3, granted: 0, toppedUp: 3 }] });

  const cny = await read("CNY", {
    unlimited_quota: false, total_available: 500_000, user_quota: { total_available: 250_000 },
  });
  assert.deepEqual(cny, { balance: [{ currency: "CNY", total: 3.5, granted: 0, toppedUp: 3.5 }] });

  const tokens = await read("TOKENS", {
    unlimited_quota: false, total_available: 800, user_quota: { total_available: 900 },
  });
  assert.deepEqual(tokens, { credits: { remaining: 800 } });
});

test("New-API 匿名探测遇到网络故障会重试，确认站点不匹配后停止探测", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push({ url, authenticated: new Headers(init.headers).has("authorization") });
    if (requests.length === 1) throw new TypeError("fetch failed");
    return Response.json({ data: {} });
  });
  const read = reader("deepseek", "https://relay.example/v1");
  for (let i = 0; i < 3; i++) assert.equal(await read(), undefined);

  const probe = { url: "https://relay.example/api/status", authenticated: false };
  assert.deepEqual(requests, [probe, probe]);
});

test("同一会话内按 provider 合并在途刷新，失败后可以重新查询", async (t) => {
  const response = Promise.withResolvers();
  const calls = t.mock.method(globalThis, "fetch", () => response.promise);
  const read = reader("deepseek-official", "https://api.deepseek.com/anthropic");
  const first = read();
  const duplicate = read();
  response.resolve(new Response(null, { status: 503 }));
  await Promise.all([first, duplicate]);
  assert.equal(calls.mock.callCount(), 1);
  await read();
  assert.equal(calls.mock.callCount(), 2);
});

test("Magpie 通过 provider 名称选中适配器，平均同套餐启用账号并跳过未读或过期窗口", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/v1/magpie/quotas")) {
      return Response.json({
        data: [
          {
            provider: "codex",
            plan: "plus",
            pin: "codex/a",
            windows: [
              { name: "5 hours", used: 20, resetsAt: "2099-01-01T00:00:00Z" },
              { name: "7 days", used: 100, resetsAt: "2099-01-02T00:00:00Z" },
            ],
          },
          {
            provider: "codex",
            plan: "plus",
            pin: "codex/b",
            windows: [
              { name: "5 hours", used: 40, resetsAt: "2099-01-01T01:00:00Z" },
              { name: "7 days", used: 50, resetsAt: "2099-01-02T01:00:00Z" },
            ],
          },
          {
            provider: "codex",
            plan: "plus",
            pin: "codex/c",
            windows: [
              { name: "5 hours", used: 0, notReadSince: "2020-01-01T00:00:00Z" },
              { name: "7 days", used: 80, resetsAt: "2020-01-01T00:00:00Z" },
            ],
          },
          {
            provider: "codex",
            plan: "plus",
            pin: "codex/off",
            windows: [
              { name: "5 hours", used: 0, resetsAt: "2099-01-01T00:00:00Z" },
              { name: "7 days", used: 0, resetsAt: "2099-01-02T00:00:00Z" },
            ],
          },
        ],
      });
    }
    if (url.endsWith("/v1/magpie/accounts")) {
      return Response.json({
        data: [
          { pin: "codex/a", on: true },
          { pin: "codex/b", on: true },
          { pin: "codex/c", on: true },
          { pin: "codex/off", on: false },
        ],
      });
    }
    throw new Error("未知额度接口");
  });

  const read = reader("magpie", "http://127.0.0.1:8019/v1");
  const result = await read();
  assert.deepEqual(result, {
    providers: [{
      provider: "magpie",
      windows: [
        { group: "session", model: "codex", percent: 70 },
        { group: "weekly", model: "codex", percent: 75 },
      ],
    }],
  });
});

test("Magpie 按供应商和套餐分组，单号保留重置时间并跳过无百分比窗口", async () => {
  const future = "2099-01-01T00:00:00Z";
  const futureMs = Date.parse(future);
  const quota = await magpie.read(async (path) => ({
    data: path === "/v1/magpie/quotas" ? [
      {
        provider: "claude",
        plan: "pro",
        pin: "claude/1",
        windows: [{ name: "Weekly", used: 30, resetsAt: future }],
      },
      {
        provider: "claude",
        plan: "max",
        pin: "claude/2",
        windows: [{ name: "Weekly", used: 10, resetsAt: future }],
      },
      {
        provider: "claude",
        plan: "max",
        pin: "claude/3",
        windows: [{ name: "Weekly", used: 50, resetsAt: "2099-01-02T00:00:00Z" }],
      },
      {
        provider: "copilot",
        plan: "pro+",
        windows: [
          { name: "Premium requests", used: 71, resetsAt: future },
          { name: "Completions", used: 0, unlimited: true },
          { name: "Status", used: 0, text: true },
          { name: "Credit", used: 0, balance: 10 },
        ],
      },
    ] : [
      { pin: "claude/1", on: true },
      { pin: "claude/2", on: true },
      { pin: "claude/3", on: true },
    ],
  }));

  assert.deepEqual(quota, {
    windows: [
      { group: "weekly", model: "claude · pro plan", percent: 30, resetsAt: futureMs },
      { group: "weekly", model: "claude · max plan", percent: 30 },
      { group: "Premium requests", model: "copilot", percent: 71, resetsAt: futureMs },
    ],
  });
});
