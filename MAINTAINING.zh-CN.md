<div align="center">
<p><a href="MAINTAINING.md">English</a> | 简体中文</p>
</div>

# 维护指南

## 工程结构

- `src/App.vue`：根据路径挂载首页、Node.js 下载页或 ports 页面。
- `src/HomePage.vue`：主站、Node.js 与 ports 入口。
- `src/NodePage.vue`：统一下载工作台，提供版本、架构与下载渠道选择。
- `src/releases.mjs`：只读取随下载页部署的 `releases.json`，浏览器不请求外站版本元数据；nvm / fnm 与 Dist 共用选择。
- `src/install.mjs`：根据所选版本和架构生成 Dist、GitHub、nvm 与 fnm 安装命令。
- `src/PortsPage.vue`：快照目录、搜索筛选、安装配置与详情历史导航。
- `src/SiteHeader.vue`：共享品牌、导航、语言和主题控件。
- `src/SiteFooter.vue`：仅在首页展示的文档入口。
- `src/docs.mjs`：Node.js 构建文档的语言选择，以及 npm ports 文档地址。
- `src/i18n.mjs` / `src/preferences.mjs`：英文与简体中文文案、浏览器检测和偏好持久化。
- `src/catalog.mjs` / `src/normalize.mjs`：目录、安装配置和构建期元数据规范化。
- `scripts/sync.mjs`：从 `ohos-node/ohos-npm-ports` 的 ports 与 npm registry 生成目录快照。
- `scripts/sync-releases.mjs`：从 Dist 索引、GitHub Release assets 和 Node.js 发布日程生成版本快照。
- `scripts/static-pages.mjs`：静态首页、下载页、目录、逐包页面和 sitemap。
- `scripts/prepare-deploy.mjs` / `scripts/deploy-site.sh`：分作用域部署清单、增量上传和变化 URL 刷新。
- `scripts/cdn-cache.mjs`：可审查的 CDN 路径规则备份、更新和验证。
- `tools/deploy-nodejs-dist.py`：独立的 Node.js dist 生成器，不属于 Vue 构建；浏览页 favicon 复用 `/logo.svg`。

顶层页面使用静态多页入口，页面内部由 Vue 增强交互，不使用顶层 SPA。静态顶栏与 Vue 初始结构保持一致，并通过滚动条预留避免长短页面切换时偏移。

界面默认使用英语；没有手动选择时，中文浏览器环境自动使用简体中文。手动语言和主题选择优先并持久化，静态无 JavaScript 页面使用英语。品牌资源来自 `ohos-node/artwork`，GitHub 图标使用官方品牌包中的黑白 Invertocat。

## 数据与构建

### npm 目录快照

`pnpm run sync-data` 默认使用 `incremental`：通过分页搜索比较 latest，复用未变化包的上次数据，只请求新增或变化包的完整元数据；没有快照时自动执行全量获取。`pnpm run sync-data -- --mode full` 逐包获取完整元数据，用于校准废弃状态和历史版本。

可通过 `PORTS_ROOT` 指向已有的 `ports/` 目录。快照写入 `public/ohos-npm-ports/data.json`，生成物忽略跟踪、不提交。目录定时工作流通过 `actions/cache` 恢复该快照，使每小时增量任务可以复用未变化包。浏览器只读取部署快照，不执行逐包查询，不维护 registry 缓存或新包发现机制。

网站不维护包级人工资料。目录数据来自 ports 目录、npm 元数据以及上游明确提供的字段，不根据包名推断上游别名、平台入口或验证结果。`runtime`、`architecture` 仅从 npm manifest 的 `engines` 和 `cpu` 生成，当前不在页面展示，也不代表设备验证。

### Node.js 版本快照

`pnpm run sync-releases` 分别读取 Dist `index.tab`、GitHub Release assets 和 Node.js 官方发布日程，生成 `public/download/releases.json`。两个来源的版本和架构选项独立维护，LTS / EOL 标记依据官方日程。生成物忽略跟踪、不提交。

任一元数据来源失败或数据不完整时中止构建与发布，不用单一回退版本覆盖线上快照。下载页静态默认版本和浏览器数据均来自该文件，浏览器不请求 GitHub API 或 Node.js 发布日程源。

### 静态构建

部署构建使用：

```text
PAGES_BASE_PATH=/ohos-npm-ports/
SITE_ORIGIN=https://ohos-node.com
```

`OSS_REGION` 通过 GitHub 仓库变量 `vars` 配置为 `cn-hongkong`，直接用于 ossutil 和 CDN API，不再从 `OSS_ENDPOINT` 推导地域。OSS 地址与访问凭据仍使用 secrets。

默认构建同时输出主站、下载页、目录、逐包页面、sitemap 和 robots。`BUILD_TARGET=download` 跳过 npm 目录、逐包页面和 sitemap，不读取 npm 目录快照。

目录的搜索、发布状态、页码、版本、包管理器和安装方式保留在 URL 查询参数中。逐包静态页面位于 `/ohos-npm-ports/packages/<shortName>/`。

### 安装配置

npm / Bun 的间接依赖使用根 `package.json` 的 [overrides](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#overrides)，pnpm 的 overrides 写在根 [`pnpm-workspace.yaml`](https://pnpm.io/settings#overrides)。直接依赖使用 alias 命令或 dependencies 配置，不生成会触发 npm EOVERRIDE 的混合配置。

## 验证

```sh
pnpm run check
pnpm test
pnpm run sync-data
pnpm run sync-releases
pnpm run build
pnpm exec playwright install --with-deps --only-shell chromium
pnpm run test:e2e
pnpm run preview
```

浏览器测试覆盖桌面和手机、中英文、主题、搜索筛选、安装配置、复制、历史导航、快照加载失败恢复、静态与挂载后布局，以及无 JavaScript 页面。对已运行的预览服务，可设置 `PREVIEW_ORIGIN=http://127.0.0.1` 后直接执行 `pnpm run test:e2e`。页面测试不代表对包逐一真机验收。

## 部署

- `deploy-root-page.yml` 构建同一应用，只更新首页、共享品牌资源、静态资源索引和 sitemap。
- `deploy-download.yml` 每小时、手动或 `Deploy dist` 成功后构建并更新 `/download/` 与共享 assets。Dist 失败时不发布下载页；版本元数据失败时中止发布。
- `deploy-ohos-npm-ports.yml` 每小时增量、每天 UTC 03:47 全量同步 `/ohos-npm-ports/` 和共享 assets，通过 `actions/cache` 恢复上次目录快照和对应作用域的部署清单；手动部署可选择全量。registry 返回 429 或 5xx 时按 `Retry-After` 或指数退避重试，最终失败则中止部署并保留上一次线上快照。
- `/dist/` 由 `deploy-dist.yml` 独立发布，不受网站部署影响。dist 按版本生成、上传并释放本地文件，最后生成总索引。任一版本失败都会中止后续发布。
- `scripts/prepare-deploy.mjs` 比较主站、下载页或目录作用域内的 SHA-256。`scripts/deploy-site.sh` 在增量模式下只上传变化文件，并且仅在部署和 CDN 刷新成功后提交对应作用域的清单。共享 assets 先于入口 HTML 上传，且不使用 `--delete`；入口 HTML 最后上传。不要对 OSS 桶根目录执行删除同步，避免误删其他页面和 dist 文件。
- 部署仅对变化的核心页面和元数据 URL 使用 CDN `File` 刷新。完全未变化的部署不刷新 CDN，定时工作流不执行 `Directory` 全站刷新。

### 缓存策略

CDN 规则是实际生效的缓存策略，并通过 `swift_follow_cachetime=on` 把 TTL 返回给客户端。源站缓存头不会覆盖这些 CDN 规则。上传时也会为可变、稳定和不可变资源设置一致的 `Cache-Control` 元数据。

| 范围                        |     TTL | 权重 |
| --------------------------- | ------: | ---: |
| `/`                         |  1 小时 |   10 |
| `/assets/`                  |    1 年 |   90 |
| `/download/`                |  1 小时 |   80 |
| `/download/releases.json`   | 10 分钟 |   90 |
| `/ohos-npm-ports/`          |  1 小时 |   80 |
| `/ohos-npm-ports/data.json` | 10 分钟 |   90 |
| `/ohos-npm-ports/packages/` | 10 分钟 |   90 |
| `/dist/`                    | 10 分钟 |   70 |
| `gz,xz` 后缀                |    1 年 |   90 |
| `txt` 后缀                  |    1 年 |   85 |
| `/robots.txt`               |  1 小时 |   95 |

权重较高的规则优先。根规则覆盖首页、sitemap、共享 SVG 和其他未单独匹配的资源。元数据例外规则让版本数据、目录数据和逐包页面继续保持 10 分钟，而两个主要 HTML 页面缓存一小时。后缀规则让 dist 安装包和版本化 SHA-256 文件保持长期缓存，而 `/dist/` 索引和浏览页在 10 分钟后过期。`/robots.txt` 覆盖长期 `txt` 规则。版本化 dist 文件必须视为不可变；如果有意替换已有版本下的文件，部署后需要运行一次全站刷新。

`configure-cdn.yml` 是手动触发的配置工作流。`scripts/cdn-cache.mjs` 通过 `DescribeCdnDomainConfigs` 备份当前路径规则，使用 `BatchSetCdnDomainConfig` 只更新缺失或不同的规则，并验证最终配置。工作流将备份上传为流水线产物，只刷新下载页和目录页 HTML URL，不执行目录刷新。

### 手动刷新 CDN

`refresh-cdn.yml` 是独立的 `Refresh CDN` 工作流，只支持手动触发，用于处理缓存异常。它不检出源码、不构建、不同步数据，也不上传文件。等待所有需要的部署完成后，在 `main` 上运行一次即可对 `https://ohos-node.com/` 执行 `ObjectType Directory` 刷新。每次运行消耗 1 个目录刷新配额，不设置 `Force=true`。

不要在每次定时部署后运行它。常规部署只刷新变化的核心 URL，其他可变资源通过自然过期更新。目录刷新任务可能需要约 5–6 分钟传播。工作流通过 concurrency 避免多个全站刷新并行执行。
