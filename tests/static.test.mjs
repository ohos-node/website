import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import {
  renderCatalog,
  renderPackage,
  pageMetadata,
  escapeHtml,
} from "../scripts/static-pages.mjs";
const pkg = {
  name: "@ohos-npm-ports/sqlite3",
  shortName: "sqlite3",
  upstream: "sqlite3",
  version: "5.1.7-7",
  versions: [{ version: "5.1.7-7" }],
  description: "<img src=x onerror=alert(1)>",
  kind: "entry",
  directories: ["ports/s/sqlite3"],
};
test("static pages provide escaped package content and shared installation guides without JS", () => {
  const html = renderPackage(pkg, "/repo/");
  assert.ok(html.includes("npm install sqlite3@npm:@ohos-npm-ports/sqlite3@5.1.7-7"));
  assert.ok(html.includes("pnpm-workspace.yaml"));
  assert.ok(html.includes("&lt;img"));
  assert.ok(!html.includes("<img src=x"));
  assert.ok(html.includes("Build scripts"));
  assert.ok(renderCatalog([pkg], "/repo/").includes("/repo/packages/sqlite3/"));
  assert.ok(
    renderCatalog([pkg], "/repo/").includes(
      "npm ports are currently available for openharmony-arm64 only.",
    ),
  );
  assert.ok(html.includes(">npm port ↗</a>"));
  assert.ok(renderPackage(pkg, "/repo/", "zh-CN").includes(">npm 移植包 ↗</a>"));
  const mapped = renderCatalog([
    {
      ...pkg,
      name: "@ohos-npm-ports/playwright-mcp",
      shortName: "playwright-mcp",
      upstream: "@playwright/mcp",
    },
  ]);
  const upstream = mapped.indexOf(">@playwright/mcp</a>");
  const port = mapped.indexOf("↳ @ohos-npm-ports/playwright-mcp");
  const description = mapped.indexOf("&lt;img");
  assert.ok(upstream >= 0 && port > upstream && description > port);
  assert.equal(escapeHtml('"<&'), "&quot;&lt;&amp;");
});
test("canonical and metadata respect deployment base and escape attributes", () => {
  const html = pageMetadata({
    title: 'x"<',
    description: 'x"<',
    path: "packages/sqlite3/",
    base: "/repo/",
    siteOrigin: "https://example.org",
  });
  assert.ok(html.includes("https://example.org/repo/packages/sqlite3/"));
  assert.ok(html.includes('name="description" content="x&quot;&lt;"'));
});

test("static catalog hides platform internals and normal pages omit maintenance labels", () => {
  const platform = {
    name: "@ohos-npm-ports/tailwindcss-oxide-openharmony-arm64",
    shortName: "tailwindcss-oxide-openharmony-arm64",
    kind: "platform",
  };
  const html = renderCatalog([pkg, platform], "/repo/");
  assert.ok(html.includes("/repo/packages/sqlite3/"));
  assert.ok(!html.includes("/repo/packages/tailwindcss-oxide-openharmony-arm64/"));
  assert.ok(!html.includes("入口包"));
  assert.ok(!renderPackage(pkg).includes(" · 入口包 · "));
  assert.ok(
    renderPackage(platform).includes("Platform packages are normally installed automatically"),
  );
});

test("static details remain focused on installation", () => {
  const html = renderPackage(pkg);
  assert.ok(html.includes("npm install sqlite3"));
  assert.ok(!html.includes("compatibility-details"));
  assert.ok(!html.includes("source-details"));
  assert.ok(html.includes("Other installation options"));
  assert.ok(renderPackage(pkg, "/repo/", "zh-CN").includes("其他接入方式"));
  assert.ok(renderPackage(pkg, "/repo/", "zh-CN").includes("npm 移植包"));
});

test("static configuration examples are deduplicated and never ask consumers to sign packages", () => {
  const html = renderPackage(pkg);
  assert.ok(!html.includes("ohos-signpost"));
  assert.ok(!html.includes("postinstall"));
  assert.ok(!html.includes("compatibility-details"));
  assert.ok(!html.includes("source-details"));
  assert.equal((html.match(/Works with npm \/ pnpm \/ bun/g) || []).length, 1);
  assert.ok(html.includes("npm / bun"));
});
