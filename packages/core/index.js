import { deepseek } from "./providers/deepseek.js";
import { magpie } from "./providers/magpie.js";
import { mistral } from "./providers/mistral.js";
import { createNewApi } from "./providers/new-api.js";
import { codex } from "./providers/openai-codex.js";
import { openrouter } from "./providers/openrouter.js";
import { stepfun } from "./providers/stepfun.js";
import { text } from "./providers/values.js";

const byName = new Map([
  ["deepseek-official", deepseek],
  ["deepseek", deepseek],
  ["magpie", magpie],
  ["mistral", mistral],
  ["openai-codex", codex],
  ["stepfun", stepfun],
]);

export function createQuota() {
  const newApi = createNewApi();
  const pending = new Set();
  const shutdown = new AbortController();

  async function query({ provider, baseUrl, getApiKey }) {
    if (!baseUrl || shutdown.signal.aborted || pending.has(provider)) return;
    pending.add(provider);
    try {
      const url = baseUrl.replace(/\/+$/, "");
      for (const adapter of [byName.get(provider), openrouter, newApi]) {
        const origin = adapter?.match(url);
        if (!origin) continue;

        const key = text(await getApiKey(provider));
        if (!key || shutdown.signal.aborted) return;
        const anonymous = { Accept: "application/json" };
        const headers = { ...anonymous, Authorization: `Bearer ${key}`, ...adapter.headers?.(key) };
        const signal = AbortSignal.any([shutdown.signal, AbortSignal.timeout(15_000)]);
        // 网络错误返回 undefined 供下次重试。站点有响应但没有可用 JSON 时返回 null。
        const get = (path, { auth = true } = {}) =>
          fetch(origin + path, { headers: auth ? headers : anonymous, signal })
            .then((response) => response.ok ? response.json() : null)
            .catch((error) => error instanceof SyntaxError ? null : undefined);

        const quota = await adapter.read(get, origin);
        if (!quota || shutdown.signal.aborted) return;
        return { providers: [{ provider, ...quota }] };
      }
    } catch {
      // 凭证或查询失败时保留原有额度，异常可能含敏感信息。
    } finally {
      pending.delete(provider);
    }
  }

  return { query, stop: () => shutdown.abort() };
}
