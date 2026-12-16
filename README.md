<div align="center">
<p>English | <a href="README.zh-CN.md">简体中文</a></p>
</div>

# ohos-node.com website

The ohos-node.com home page, Node.js downloads, and npm ports catalog are built with a single Vue Vapor + Vite+ project.

## Pages

- [Home](https://ohos-node.com/)
- [Download Node.js](https://ohos-node.com/download/)
- [npm ports](https://ohos-node.com/ohos-npm-ports/)
- [Node.js dist](https://ohos-node.com/dist/)

Top-level pages use static multi-page entry points with Vue interactions inside each page, rather than a top-level SPA. Versions and catalog data are generated as snapshots at build time, so browsers only read same-origin data. Node.js dist is published by an independent generator.

The interface defaults to English and automatically uses Simplified Chinese for Chinese browsers. Language and light/dark theme can also be selected manually. Brand resources come from [ohos-node/artwork](https://github.com/ohos-node/artwork).

## Local development

Node.js 24 and the pnpm version specified in package.json are required. On your first checkout, fetch the ports sources and generate the snapshots:

```sh
gh repo clone ohos-node/ohos-npm-ports .sources
pnpm install --frozen-lockfile
pnpm run sync-data
pnpm run sync-releases
pnpm run dev
```

If you already have the ports sources, point `PORTS_ROOT` to their directory. Generated snapshots are ignored and must not be committed.

## Verification

```sh
pnpm run check
pnpm test
pnpm run build
pnpm run test:e2e
```

Before running browser tests for the first time, install Chromium:

```sh
pnpm exec playwright install --with-deps --only-shell chromium
```

## Documentation

- [Maintenance guide](MAINTAINING.md): project structure, data synchronization, builds, complete verification, and deployment workflows.
