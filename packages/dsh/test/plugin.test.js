import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { apply } from "../index.js";

test("DSH 用指定凭证，仅把根会话的额度交给 SDK 转发器", async (t) => {
  const handlers = {};
  const notifications = [];
  const disk = [];
  const route = {
    provider: "mistral", settingsNs: "llm-pi-ai", settingsPath: ["providers", "mistral"],
    defaultBaseURL: "https://api.mistral.ai", nativeAuth: { env: ["MISTRAL_API_KEY"] },
  };
  const credentials = { resolve: async (ref) => ref === "TEAM_KEY" ? { value: "test" } : undefined };
  const ctx = {
    inject: (_, start) => start(ctx),
    effect: (setup) => t.after(setup()),
    on: (name, listener) => { handlers[name] = listener; },
    get: (name) => name === "credentials" ? credentials : undefined,
    llm: {
      listProviders: () => [{ id: route.provider }],
      listConfigurableProviders: () => [route],
    },
    settings: { describe: () => [{
      ns: route.settingsNs,
      value: { providers: { mistral: { apiKeyEnv: "TEAM_KEY" } } },
    }] },
    emit(scope, name, session, event) {
      if (name !== "session/event") return;
      const accepts = scope[Symbol.for("cordis.filter")];
      if (accepts({ fiber: { name: "sdk-jsonrpc-server" } })) notifications.push({ session, event });
      if (accepts({ fiber: { name: "session-persistence-jsonl" } })) disk.push(event);
    },
  };
  t.mock.method(globalThis, "fetch", async (url, { headers }) => {
    if (headers.Authorization !== "Bearer test") return new Response(null, { status: 401 });
    return Response.json(url.endsWith("/subscription") ? { plan_name: "EDU" } : { usage_percentage: 25 });
  });
  apply(ctx);
  const root = { id: "root" };
  const child = { id: "child", header: { origin: "subagent" } };
  handlers["session/created"](root);
  await setImmediate();
  handlers["session/created"](child);
  handlers["agent/status"]({ status: "idle", agent: { session: child, model: { current: () => route } } });
  await setImmediate();
  assert.deepEqual(disk, []);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].session, root);
  assert.equal(notifications[0].event.type, "iridium/quota");
  assert.equal(notifications[0].event.data.providers[0].provider, route.provider);
});
