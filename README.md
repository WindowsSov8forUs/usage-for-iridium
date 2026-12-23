# usage-for-iridium

**仅供 [Iridium](https://github.com/kumoSleeping/Iridium) 使用。单独安装不会显示额度。**

按会话类型安装对应插件。两个插件会自动安装 `usage-for-iridium-core`。npm 发布后可使用以下命令。

| 会话 | 安装命令 | 生效方式 |
| --- | --- | --- |
| [pi](packages/pi) | `pi install npm:pi-usage-for-iridium` | 从 Iridium 新开 pi RPC 会话 |
| [DeepSeek Harness](packages/dsh) | `dsh plugin --profile sdk add dsh-usage-for-iridium` | 从 Iridium 新开 DSH SDK 会话 |

同一宿主只需一个安装入口。若已从旧仓库安装，切换前先停用旧插件，避免重复查询。

## 选择额度来源

先在 pi 或 DSH 中配置相应的 provider 和凭证。

| 来源 | 可查看的数据 |
| --- | --- |
| OpenAI Codex | 5 小时、每周和子模型用量，套餐及剩余点数 |
| DeepSeek | 官方账户的余额、赠送和充值明细，兼容 `/anthropic` 和 `/v1` |
| Mistral | Vibe 与 API 月度预算，合并计费时显示总预算 |
| StepFun | 预付账户余额，不含 Step Plan 订阅点数 |
| OpenRouter | 可用美元余额或免费请求日限。自定义名称请使用 `https://openrouter.ai/api/v1` |
| Magpie | 号池中各供应商的订阅额度合计，不含按余额计费的 API Key。provider 名称须为 `magpie` |
| New-API | 站点返回的账户与令牌可用额度，按站点设置显示为美元、人民币或点数 |

## 本地开发

使用 Node.js 24 和 npm，在仓库根目录运行以下命令。pi 的运行环境由宿主提供。

```sh
npm install --legacy-peer-deps --no-package-lock
npm test
npm pack --workspaces --dry-run
```

修改额度来源或查询逻辑时，改 [core](packages/core)。宿主事件、凭证读取和推送分别在 [pi](packages/pi) 与 [dsh](packages/dsh) 中维护。

## 发布

三个包使用同一版本号。更新版本时，同步修改两个插件对 `usage-for-iridium-core` 的依赖。

在 GitHub Actions 中手动运行 `Publish to npm`，或推送与版本匹配的 `v*` 标签。工作流先发布核心包，再发布 pi 和 DSH 插件。

## 署名

由 [@WindowsSov8forUs](https://github.com/WindowsSov8forUs) 与 [@otae-1204](https://github.com/otae-1204) 共同维护。

[MIT License](LICENSE)
