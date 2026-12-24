<div align="center">
<p>English | <a href="MAINTAINING.zh-CN.md">简体中文</a></p>
</div>

# Maintenance guide

## Project structure

- `src/App.vue`: mounts the home page, Node.js download page, or ports page based on the current path.
- `src/HomePage.vue`: the home page and links to Node.js and ports.
- `src/NodePage.vue`: the unified download workspace with version, architecture, and download source selectors.
- `src/releases.mjs`: reads only the `releases.json` deployed with the download page; browsers never fetch release metadata from external sites. nvm / fnm share the Dist selection.
- `src/install.mjs`: generates Dist, GitHub, nvm, and fnm installation commands for the selected version and architecture.
- `src/PortsPage.vue`: snapshot catalog, search and filtering, installation configuration, and detail history navigation.
- `src/SiteHeader.vue`: shared branding, navigation, language, and theme controls.
- `src/SiteFooter.vue`: documentation links shown only on the home page.
- `src/docs.mjs`: language selection for the Node.js build guide and URLs for npm ports documentation.
- `src/i18n.mjs` / `src/preferences.mjs`: English and Simplified Chinese messages, browser detection, and preference persistence.
- `src/catalog.mjs` / `src/normalize.mjs`: catalog, installation configuration, and build-time metadata normalization.
- `scripts/sync.mjs`: generates the catalog snapshot from `ohos-node/ohos-npm-ports` ports and the npm registry.
- `scripts/sync-releases.mjs`: generates the version snapshot from the Dist index, GitHub Release assets, and the Node.js release schedule.
- `scripts/static-pages.mjs`: static home, download, catalog, per-package pages, and sitemap generation.
- `scripts/prepare-deploy.mjs` / `scripts/deploy-site.sh`: scoped deployment manifests, incremental uploads, and changed-URL refreshes.
- `scripts/cdn-cache.mjs`: auditable CDN path-rule backup, update, and verification.
- `tools/deploy-nodejs-dist.py`: the independent Node.js dist generator, separate from the Vue build. Dist browse pages reuse `/logo.svg` as their favicon.

Top-level pages use static multi-page entry points with Vue interactions inside each page, not a top-level SPA. The static header matches the initial Vue structure, and reserved scrollbar space prevents layout shifts when moving between short and long pages.

The interface defaults to English and automatically uses Simplified Chinese for Chinese browsers. Manual language and theme choices take precedence and are persisted. Static pages without JavaScript use English. Brand resources come from `ohos-node/artwork`; GitHub icons use the black and white Invertocat from GitHub's official brand package.

## Data and builds

### npm catalog snapshot

`pnpm run sync-data` defaults to `incremental`: it compares latest versions through paginated searches, reuses unchanged packages from the previous snapshot, and fetches full metadata only for new or changed packages. If no snapshot exists, it automatically performs a full fetch. `pnpm run sync-data -- --mode full` fetches complete metadata for every package to reconcile deprecation states and version history.

Point `PORTS_ROOT` to an existing `ports/` directory if available. The snapshot is written to `public/ohos-npm-ports/data.json` and is ignored rather than committed. The scheduled catalog workflow restores it through `actions/cache` so hourly incremental runs can reuse unchanged packages. Browsers read only the deployed snapshot; they do not query packages individually or maintain a registry cache or new-package discovery mechanism.

The website does not maintain package-specific curated metadata. Catalog data comes from ports directories, npm metadata, and fields explicitly provided upstream. Upstream aliases, platform entry packages, and verification results are not inferred from package names. `runtime` and `architecture` are generated only from npm manifest `engines` and `cpu`, are not currently displayed, and do not represent device validation.

### Node.js release snapshot

`pnpm run sync-releases` reads the Dist `index.tab`, GitHub Release assets, and the official Node.js release schedule to generate `public/download/releases.json`. Versions and architecture options are maintained independently for the two sources. LTS / EOL labels follow the official schedule. The generated file is ignored rather than committed.

A failed source or incomplete metadata stops the build and deployment; a single fallback version is never used to overwrite a complete online snapshot. Both the static default version and browser data come from this file. Browsers do not request the GitHub API or the Node.js release schedule source.

### Static builds

Deployment builds use:

```text
PAGES_BASE_PATH=/ohos-npm-ports/
SITE_ORIGIN=https://ohos-node.com
```

`OSS_REGION` is configured as `cn-hongkong` through the GitHub repository variable (`vars`) and passed directly to ossutil and the CDN API, rather than being derived from `OSS_ENDPOINT`. The OSS endpoint and access credentials remain in secrets.

The default build outputs the home page, download page, catalog, per-package pages, sitemap, and robots. `BUILD_TARGET=download` skips the npm catalog, per-package pages, and sitemap, and does not read the npm catalog snapshot.

Catalog search, release state, page number, version, package manager, and installation mode are preserved in URL query parameters. Static package pages are located at `/ohos-npm-ports/packages/<shortName>/`.

### Installation configuration

npm / Bun indirect dependencies use [overrides](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#overrides) in the root `package.json`; pnpm overrides are written to the root [`pnpm-workspace.yaml`](https://pnpm.io/settings#overrides). Direct dependencies use alias commands or dependencies configuration. Mixed configurations that would trigger npm EOVERRIDE are not generated.

## Verification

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

Browser tests cover desktop and mobile, English and Chinese, themes, search and filtering, installation configuration, clipboard actions, history navigation, snapshot failure recovery, static and hydrated layouts, and pages without JavaScript. Against an existing preview server, set `PREVIEW_ORIGIN=http://127.0.0.1` before running `pnpm run test:e2e`. Page tests do not represent device validation for every package.

## Deployment

- `deploy-root-page.yml` builds the same application but updates only the home page, shared brand resources, static asset indexes, and sitemap.
- `deploy-download.yml` builds and updates `/download/` and shared assets hourly, manually, or after `Deploy dist` succeeds. It does not publish the download page when dist fails. A release metadata failure stops deployment.
- `deploy-ohos-npm-ports.yml` synchronizes `/ohos-npm-ports/` and shared assets incrementally every hour and performs a full synchronization at UTC 03:47 every day. The workflow restores the previous catalog snapshot and scoped deployment manifest through `actions/cache`; manual deployment supports full synchronization. Registry 429 or 5xx responses are retried using `Retry-After` or exponential backoff; a final failure stops deployment and preserves the previous online snapshot.
- `/dist/` is published independently by `deploy-dist.yml` and is not affected by website deployments. dist is generated and uploaded one version at a time, with local files released after each version. The overall index is generated at the end. Any version failure stops subsequent publishing.
- `scripts/prepare-deploy.mjs` compares SHA-256 hashes within the root, download, or catalog scope. `scripts/deploy-site.sh` uploads only changed files in incremental mode and commits the scoped manifest only after deployment and CDN refresh succeed. Shared assets are uploaded before entry HTML and are never synchronized with `--delete`. Entry HTML is uploaded last. Never run a deleting sync against the OSS bucket root.
- Deployments use CDN `File` refreshes only for changed canonical page and metadata URLs. Unchanged deployments do not refresh the CDN, and scheduled workflows never perform a `Directory` refresh.

### Cache policy

CDN rules are authoritative and return their effective TTL to clients with `swift_follow_cachetime=on`. Origin cache headers do not override these CDN rules. Uploads also set matching `Cache-Control` metadata for mutable, stable, and immutable resources.

| Scope                       |        TTL | Weight |
| --------------------------- | ---------: | -----: |
| `/`                         |     1 hour |     10 |
| `/assets/`                  |     1 year |     90 |
| `/download/`                |     1 hour |     80 |
| `/download/releases.json`   | 10 minutes |     90 |
| `/ohos-npm-ports/`          |     1 hour |     80 |
| `/ohos-npm-ports/data.json` | 10 minutes |     90 |
| `/ohos-npm-ports/packages/` | 10 minutes |     90 |
| `/dist/`                    | 10 minutes |     70 |
| `gz,xz` suffixes            |     1 year |     90 |
| `txt` suffix                |     1 year |     85 |
| `/robots.txt`               |     1 hour |     95 |

Higher weights win. The root rule covers the home page, sitemap, shared SVG files, and otherwise unmatched resources. The metadata exceptions keep release data, catalog data, and per-package pages at 10 minutes while the two main HTML pages remain cached for one hour. The suffix rules keep dist archives and versioned SHA-256 files cached while `/dist/` indexes and browse pages expire after 10 minutes. `/robots.txt` overrides the long `txt` rule. Versioned dist files must be treated as immutable; if a file under an existing version is intentionally replaced, run a full-site refresh afterward.

`configure-cdn.yml` is a manually triggered configuration workflow. `scripts/cdn-cache.mjs` backs up the current path rules with `DescribeCdnDomainConfigs`, updates only missing or different rules through `BatchSetCdnDomainConfig`, and verifies the resulting configuration. The workflow uploads the backup as an artifact and refreshes only the download and catalog HTML URLs, without a directory refresh.

### Manual CDN refresh

`refresh-cdn.yml` is a separate, manually triggered `Refresh CDN` workflow for cache incidents. It does not check out source, build, synchronize data, or upload files. After all required deployments have completed, run it once against `main` to refresh `https://ohos-node.com/` with `ObjectType Directory`. It consumes one directory refresh quota and does not set `Force=true`.

Do not run it after every scheduled deployment. Regular deployments refresh only changed canonical URLs, while other mutable resources update through natural cache expiration. The directory refresh task can take about 5–6 minutes to propagate. A concurrency group prevents overlapping full-site refreshes.
