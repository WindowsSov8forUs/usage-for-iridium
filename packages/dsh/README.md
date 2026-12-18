# dsh-usage-for-iridium

> **专用于 [Iridium](https://github.com/kumoSleeping/Iridium)。单独安装到普通 DSH 会话中不会显示额度。**
>
> **For Iridium only. Installing this plugin in standalone DeepSeek Harness adds no quota display.**

## 安装

npm 发布后，在运行 DSH 的机器上执行以下命令。

```sh
dsh plugin --profile sdk add dsh-usage-for-iridium
```

在 DSH 中启用需要的 provider 并配置凭证，再从 Iridium 新开 DSH 会话。插件只在 SDK 模式下运行。可用额度来源见[项目说明](https://github.com/WindowsSov8forUs/usage-for-iridium#选择额度来源)。

## 本地挂载

若使用工作区源码，先在仓库根目录执行 `npm install --legacy-peer-deps --no-package-lock`。在 `~/.dsh/cordis.patch.yml` 的补丁列表中加入以下条目，替换为本机绝对路径。

```yaml
- insert:
    - id: dsh-usage-for-iridium
      name: /path/to/usage-for-iridium/packages/dsh/index.js
```

npm 安装与本地挂载二选一。执行 `dsh --profile sdk --dump-config`，确认只有一个 `dsh-usage-for-iridium` 条目。
