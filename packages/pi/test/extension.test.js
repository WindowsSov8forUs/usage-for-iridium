import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import iridiumQuota from "../index.js";

test("pi 只通过 RPC setStatus 推送，凭证查询和上报都用注册名", async (t) => {
  const handlers = {};
  const updates = [];
  const model = { provider: "team-relay", baseUrl: "https://relay.example/v1" };
  const ctx = {
    mode: "tui",
    modelRegistry: {
      getAll: () => [model],
      getProvider: () => undefined,
      getApiKeyForProvider: async (id) => id === model.provider ? "test" : undefined,
    },
    ui: { setStatus: (key, value) => updates.push([key, JSON.parse(value)]) },
  };
  t.mock.method(globalThis, "fetch", async (url) => Response.json({
    data: url.endsWith("/api/status") ? { quota_per_unit: 100 } : { total_available: 200 },
  }));
  iridiumQuota({ on(name, handler) { handlers[name] = handler; } });
  t.after(() => handlers.session_shutdown());

  handlers.session_start({}, ctx);
  await setImmediate();
  assert.deepEqual(updates, []);
  ctx.mode = "rpc";
  handlers.session_start({}, ctx);
  await setImmediate();
  assert.equal(updates.length, 1);
  const [[key, payload]] = updates;
  assert.equal(key, "iridium:quota");
  assert.equal(payload.providers[0].provider, model.provider);
});
