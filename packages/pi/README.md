# pi-usage-for-iridium

> **专用于 [Iridium](https://github.com/kumoSleeping/Iridium)。单独安装到终端 pi 中不会显示额度。**
>
> **For Iridium only. Installing this extension in standalone pi adds no quota display.**

## 安装

npm 发布后，在运行 pi 的机器上执行以下命令。

```sh
pi install npm:pi-usage-for-iridium
```

用 `pi list` 查看安装来源。若已通过 Git 或本地路径安装旧版，只保留一个入口。

在 pi 中配置模型和登录凭证，再从 Iridium 新开 pi 会话。扩展只在 RPC 模式下运行，使用 pi 已配置的凭证。可用额度来源见[项目说明](https://github.com/WindowsSov8forUs/usage-for-iridium#选择额度来源)。

## 本地试用

在仓库根目录完成 `npm install --legacy-peer-deps --no-package-lock` 后，可单独加载工作区版本。

```sh
pi --mode rpc --no-session --no-extensions -e ./packages/pi/index.js
```
