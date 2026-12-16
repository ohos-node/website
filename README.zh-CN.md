<div align="center">
<p><a href="README.md">English</a> | 简体中文</p>
</div>

# ohos-node.com website

`ohos-node.com` 的主站、Node.js 下载页和 npm 移植包目录，由同一个 Vue Vapor + Vite+ 工程构建。

## 页面

- [首页](https://ohos-node.com/)
- [下载 Node.js](https://ohos-node.com/download/)
- [npm 移植包](https://ohos-node.com/ohos-npm-ports/)
- [Node.js dist](https://ohos-node.com/dist/)

顶层页面采用静态多页入口和页面内 Vue 交互，不使用顶层 SPA。版本与包目录数据在构建时生成快照，浏览器只读取站内数据。Node.js dist 由独立生成器发布。

界面默认使用英语，中文浏览器自动显示简体中文，也可手动切换语言与深浅主题。品牌资源来自 [ohos-node/artwork](https://github.com/ohos-node/artwork)。

## 本地开发

需要 Node.js 24 和 package.json 指定的 pnpm。首次开发先获取 ports 源码并生成数据：

```sh
gh repo clone ohos-node/ohos-npm-ports .sources
pnpm install --frozen-lockfile
pnpm run sync-data
pnpm run sync-releases
pnpm run dev
```

已有 ports 源码时，可通过 `PORTS_ROOT` 指定其目录。生成的快照均忽略跟踪、不提交。

## 验证

```sh
pnpm run check
pnpm test
pnpm run build
pnpm run test:e2e
```

首次运行浏览器测试前，先执行：

```sh
pnpm exec playwright install --with-deps --only-shell chromium
```

## 文档

- [维护指南](MAINTAINING.zh-CN.md)：工程结构、数据同步、构建、完整验证及部署工作流。
