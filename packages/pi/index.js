import { createQuota } from "usage-for-iridium-core";

function start(ctx) {
  const quota = createQuota();

  async function refresh(model) {
    if (!model) return;
    try {
      const registry = ctx.modelRegistry;
      const data = await quota.query({
        provider: model.provider,
        baseUrl: registry.getProvider(model.provider)?.baseUrl ?? model.baseUrl,
        getApiKey: (id) => registry.getApiKeyForProvider(id),
      });
      if (data) ctx.ui.setStatus("iridium:quota", JSON.stringify(data));
    } catch {
      // pi 重载扩展后，旧会话的上下文已失效。
    }
  }

  function refreshAll() {
    let models;
    try {
      models = ctx.modelRegistry.getAll();
    } catch {
      return;
    }
    const seen = new Set();
    for (const model of models) {
      if (seen.has(model.provider)) continue;
      seen.add(model.provider);
      void refresh(model);
    }
  }

  refreshAll();
  const timer = setInterval(refreshAll, 5 * 60_000).unref();

  return {
    refresh,
    stop() {
      clearInterval(timer);
      quota.stop();
    },
  };
}

export default function iridiumQuota(pi) {
  let session;

  pi.on("session_start", (_, ctx) => {
    session?.stop();
    session = ctx.mode === "rpc" ? start(ctx) : undefined;
  });

  pi.on("model_select", ({ model, previousModel }) => {
    if (model.provider !== previousModel?.provider) {
      void session?.refresh(model);
    }
  });

  pi.on("agent_settled", (_, ctx) => {
    void session?.refresh(ctx.model);
  });

  pi.on("session_shutdown", () => {
    session?.stop();
    session = undefined;
  });
}
