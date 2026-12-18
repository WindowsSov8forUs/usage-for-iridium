# usage-for-iridium-core

> **专用于 [Iridium](https://github.com/kumoSleeping/Iridium)。核心包单独安装没有作用。**
>
> **For Iridium only. Installing the core package alone does not enable quota reporting.**

使用 pi 时安装 `pi-usage-for-iridium`，使用 DeepSeek Harness 时安装 `dsh-usage-for-iridium`。插件会自动安装本包。

## 在宿主中查询

每个会话调用一次 `createQuota()`，刷新时复用同一实例。结束会话时调用 `quota.stop()`，取消在途请求。

```js
import { createQuota } from "usage-for-iridium-core";

const quota = createQuota();

async function refresh(registry, sendToIridium) {
  const payload = await quota.query({
    provider: "particle",
    baseUrl: "https://openrouter.ai/api/v1",
    getApiKey: (id) => registry.getApiKeyForProvider(id),
  });
  if (payload) sendToIridium(payload);
}
```

`registry` 和 `sendToIridium` 由宿主提供。同一会话中，同一 provider 的查询尚未结束时，再次调用会返回 `undefined`。没有结果时跳过推送，保留上次额度。类型声明见 [types.d.ts](./types.d.ts)。
