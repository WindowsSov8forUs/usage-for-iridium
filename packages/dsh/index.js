import { createQuota } from "usage-for-iridium-core";

export const name = "dsh-usage-for-iridium";
export const inject = ["llm", "settings"];

// 广播 session/event 会让 JSONL 写入器也收到额度通知。
const sdkOnly = {
  [Symbol.for("cordis.filter")]: (target) => target.fiber.name === "sdk-jsonrpc-server",
};

function environment(ctx, ref) {
  const env = ctx.get("launchEnvironment");
  return env ? env.get(ref)?.value : process.env[ref];
}

async function apiKey(ctx, route, config) {
  const credentials = ctx.get("credentials");
  const resolve = async (ref) => credentials
    ? (await credentials.resolve(ref))?.value
    : environment(ctx, ref);

  // 指定了凭证引用时，DSH 禁止改用其他账户的凭证。
  if (config.apiKeyEnv) return resolve(config.apiKeyEnv);
  if (route.provider === "deepseek-official") return resolve("DEEPSEEK_API_KEY");

  const record = await credentials?.readRecord(`llm-pi-ai/${route.provider}`);
  if (record?.kind === "grant") return record.payload?.access;
  if (record?.key) return record.key;
  for (const ref of route.nativeAuth?.env ?? []) {
    const key = record?.env?.[ref] ?? await resolve(ref);
    if (key) return key;
  }
}

function start(ctx) {
  let root;
  const quota = createQuota();

  async function refreshProvider(route, config) {
    const { provider } = route;
    const baseUrl = config.baseURL ?? (provider === "deepseek-official"
      ? environment(ctx, "DEEPSEEK_BASE_URL") ?? "https://api.deepseek.com/anthropic"
      : route.defaultBaseURL);
    const data = await quota.query({
      provider,
      baseUrl,
      getApiKey: () => apiKey(ctx, route, config),
    });
    if (data) ctx.emit(sdkOnly, "session/event", root, { type: "iridium/quota", data });
  }

  function refresh(agent) {
    if (!root) return;
    try {
      const only = agent?.model.current()?.provider;
      if (agent && !only) return;
      const active = new Set(ctx.llm.listProviders().map(({ id }) => id));
      const settings = new Map(ctx.settings.describe({ redactSecrets: true }).map(({ ns, value }) => [ns, value]));
      for (const route of ctx.llm.listConfigurableProviders()) {
        const { provider, settingsNs, settingsPath } = route;
        if (!active.has(provider) || (only && provider !== only)) continue;
        if (provider !== "deepseek-official" && settingsPath[0] !== "providers") continue;
        const config = settingsPath.reduce((obj, key) => obj?.[key], settings.get(settingsNs));
        if (config) void refreshProvider(route, config).catch(() => {});
      }
    } catch {
      // 配置重载期间路由可能暂时不可用。
    }
  }

  ctx.on("session/created", (session) => {
    if (session.header?.origin === "subagent") return;
    root = session;
    refresh();
  });

  ctx.on("agent/status", ({ agent, status }) => {
    if (status === "idle" && agent.session === root) refresh(agent);
  });

  ctx.effect(() => {
    const timer = setInterval(refresh, 5 * 60_000).unref();
    return () => {
      clearInterval(timer);
      quota.stop();
    };
  });
}

export function apply(ctx) {
  ctx.inject(["sdkSessionActivation"], start);
}
