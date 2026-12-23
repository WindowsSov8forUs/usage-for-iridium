import { fields, isFiniteNumber, text } from "./values.js";

// 按时长从短到长。不在表里的窗口沿用 magpie 的名字。
const lengths = ["session", "daily", "weekly", "monthly"];
const groups = new Map([
  ["5 hours", "session"],
  ["1 day", "daily"],
  ["7 days", "weekly"],
  ["Weekly", "weekly"],
  ["30 days", "monthly"],
  ["Month", "monthly"],
]);

// 没有百分比的窗口，和重置后还没重新读过的窗口，都不知道用了多少。
function parseWindow(raw, now) {
  const window = fields(raw);
  const name = text(window.name);
  const reset = Date.parse(text(window.resetsAt));
  if (
    !name
    || !isFiniteNumber(window.used)
    || window.unlimited
    || window.text
    || window.balance != null
    || window.notReadSince
    || reset <= now
  ) {
    return;
  }
  return {
    name,
    used: window.used,
    credits: Boolean(window.credits),
    resetsAt: Number.isFinite(reset) ? reset : undefined,
  };
}

export const magpie = {
  match(url) {
    return new URL(url).origin;
  },

  async read(get) {
    const [quotas, accounts] = await Promise.all([get("/v1/magpie/quotas"), get("/v1/magpie/accounts")]);
    const { data: cards } = fields(quotas);
    const { data: logins } = fields(accounts);
    if (!Array.isArray(cards) || !Array.isArray(logins)) return;

    const now = Date.now();
    const off = new Set();
    for (const login of logins) {
      const entry = fields(login);
      const pin = text(entry.pin);
      if (pin && entry.on === false) off.add(pin);
    }

    const active = [];
    for (const raw of cards) {
      const card = fields(raw);
      const provider = text(card.provider);
      const pin = text(card.pin);
      if (!provider || off.has(pin) || !Array.isArray(card.windows)) continue;
      const windows = card.windows.map((w) => parseWindow(w, now)).filter(Boolean);
      if (windows.length) active.push({ provider, plan: text(card.plan), windows });
    }

    const rows = new Map();
    for (const { provider, plan, windows } of active) {
      // 套餐不同，额度大小也不同，分开显示。加上 plan 是免得 pro、max 对上别家的模型名。
      const mixed = active.some((other) => other.provider === provider && other.plan !== plan);
      const model = mixed && plan ? `${provider} · ${plan} plan` : provider;
      // 长窗口用完后，短窗口剩下的也用不了。
      const spent = Math.max(...windows.map(({ name, used, credits }) =>
        used >= 100 && !credits ? lengths.indexOf(groups.get(name)) : -1));

      for (const { name, used, resetsAt } of windows) {
        const group = groups.get(name) ?? name;
        const length = lengths.indexOf(group);
        const key = `${model}\0${group}`;
        if (!rows.has(key)) rows.set(key, { group, model, used: [], resetsAt });
        rows.get(key).used.push(length >= 0 && length < spent ? 100 : used);
      }
    }

    const windows = [...rows.values()].map(({ group, model, used, resetsAt }) => ({
      group,
      model,
      percent: used.reduce((sum, n) => sum + n, 0) / used.length,
      ...(used.length === 1 && resetsAt !== undefined && { resetsAt }),
    }));
    if (windows.length) return { windows };
  },
};
