import { test, expect } from "@playwright/test";
import { pagesBase } from "../../scripts/pages-base.mjs";
const base = pagesBase(process.env.GITHUB_REPOSITORY, process.env.PAGES_BASE_PATH);
const fixtures = Array.from({ length: 10 }, (_, index) => ({
  name: `@ohos-npm-ports/tool-${String(index).padStart(2, "0")}`,
  shortName: `tool-${String(index).padStart(2, "0")}`,
  upstream: index === 0 ? "@original/tool" : `tool-${index}`,
  description:
    index === 0
      ? '<img src=x onerror="alert(1)"> safe package description'
      : "A useful native tool",
  version: index === 9 ? null : "2.0.0-1",
  status: index === 9 ? "untagged" : index === 8 ? "deprecated" : "active",
  deprecated: index === 8 ? "Use upstream instead" : null,
  license: "MIT",
  publishedAt: `2026-01-${String(index + 1).padStart(2, "0")}T00:00:00Z`,
  runtime: index === 0 ? "Node >=20.0.0" : null,
  directories: ["ports/tool/2.0.0"],
  versions: [
    {
      version: "2.0.0-1",
      tags: index === 9 ? [] : ["latest"],
      deprecated: index === 8 ? "Use upstream instead" : null,
    },
    { version: "1.0.0-1", tags: ["legacy-1"], deprecated: "Use version 2" },
  ],
}));
test.beforeEach(async ({ page }) => {
  await page.route("https://registry.npmjs.org/**", (route) => route.abort());
});
async function fixture(page) {
  await page.route("**/data.json", (route) =>
    route.fulfill({
      json: { generatedAt: "2026-01-01T00:00:00Z", packages: fixtures },
    }),
  );
  await page.goto("./");
  await expect(page.locator(".package-row")).toHaveCount(10);
}
test("real generated data loads at the configured base path without console errors", async ({
  page,
}, testInfo) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  await expect(page.locator(".package-row").first()).toBeVisible();
  await expect(page.locator("#total-count")).not.toHaveText("—");
  await expect(page.locator(".ports-main")).toHaveCSS("padding-bottom", "80px");
  await expect(page.locator(".copy-row")).toHaveCount(0);
  await expect(page.locator(".list-head")).not.toContainText("操作");
  await expect(page.locator("#active-count")).toHaveCount(0);
  await expect(page.locator(".stats")).not.toContainText("未废弃");
  expect(errors).toEqual([]);
  const script = await page.locator('script[type="module"][src]').first().getAttribute("src");
  expect(script?.startsWith("/assets/")).toBe(true);
  expect(
    await page.evaluate(() => document.getElementById("app").__vue_app__._component.__vapor),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("catalog.png"),
    fullPage: true,
  });
  await page.getByLabel("切换深浅主题").click();
  await expect(page.locator("body")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("body")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({
    path: testInfo.outputPath("catalog-dark.png"),
    fullPage: true,
  });
});
test("search, clear and status filtering work with single-page controls", async ({ page }) => {
  await fixture(page);
  await expect(page.locator(".package-meta").first()).toHaveText(
    "2 个版本 · 最近发布于 2026-01-01",
  );
  await expect(page.locator(".package-meta").first()).not.toContainText("Node");
  await expect(page.locator("#pagination")).toBeVisible();
  await expect(page.locator("#page-prev")).toBeDisabled();
  await expect(page.locator("#page-next")).toBeDisabled();
  await page.getByLabel("搜索包", { exact: true }).fill(" ORIGINAL ");
  await expect(page.locator(".package-row")).toHaveCount(1);
  await page.getByLabel("搜索包", { exact: true }).fill("no-such-package");
  await expect(page.getByText("没有找到匹配的包")).toBeVisible();
  await expect(page.getByRole("link", { name: "提交移植请求", exact: false })).toHaveAttribute(
    "href",
    "https://github.com/ohos-node/ohos-npm-ports/issues",
  );
  await page.getByRole("button", { name: "清除搜索与筛选" }).click();
  await page.getByRole("button", { name: "已废弃", exact: false }).click();
  await expect(page.locator(".package-row")).toHaveCount(1);
  await expect(page.locator(".package-name")).toHaveText("tool-8");
  await expect(page.locator(".status-badge.deprecated .dot")).toHaveCount(1);
  await page.getByRole("button", { name: "全部发布状态", exact: false }).click();
  await expect(page.getByRole("button", { name: "无 latest 标签", exact: false })).toHaveCount(0);
  await page.getByLabel("搜索包", { exact: true }).fill("tool-9");
  await expect(page.locator(".package-name")).toHaveText("tool-9");
  await expect(page.locator(".status-badge.untagged")).toHaveText("无 latest 标签");
});
test("pagination preserves the current page in the URL and resets after filtering", async ({
  page,
}) => {
  const extra = fixtures.slice(0, 5).map((pkg, index) => ({
    ...pkg,
    name: `@ohos-npm-ports/extra-${index}`,
    shortName: `extra-${index}`,
    upstream: `extra-${index}`,
  }));
  const packages = [...fixtures, ...extra];
  await page.route("**/data.json", (route) => route.fulfill({ json: { packages } }));
  await page.goto("./");
  await expect(page.locator(".package-row")).toHaveCount(10);
  await expect(page.locator("#pagination")).toContainText("第 1 / 2 页");
  await expect(page.locator("#page-prev")).toBeDisabled();
  await expect(page.locator("#page-next")).toBeEnabled();
  await page.locator("#page-next").click();
  await expect(page.locator(".package-row")).toHaveCount(5);
  await expect(page.locator("#pagination")).toContainText("第 2 / 2 页");
  await expect(page.locator("#page-prev")).toBeEnabled();
  await expect(page.locator("#page-next")).toBeDisabled();
  expect(new URL(page.url()).searchParams.get("page")).toBe("2");
  await page.reload();
  await expect(page.locator(".package-row")).toHaveCount(5);
  await expect(page.locator("#pagination")).toContainText("第 2 / 2 页");
  await page.getByLabel("搜索包", { exact: true }).fill("tool-08");
  await expect(page.locator(".package-row")).toHaveCount(1);
  expect(new URL(page.url()).searchParams.has("page")).toBe(false);
  await page.getByLabel("搜索包", { exact: true }).fill("");
  await expect(page.locator(".package-row")).toHaveCount(10);
  await expect(page.locator("#pagination")).toContainText("第 1 / 2 页");
});

test("details, version selection and copy produce valid aliases and JSON", async ({ page }) => {
  await fixture(page);
  await expect(page.locator(".package-name").first()).toHaveText("@original/tool");
  await expect(page.locator(".upstream").first()).toHaveText("↳ @ohos-npm-ports/tool-00");
  await expect(page.locator(".package-name + .upstream + .package-description")).toHaveCount(10);
  await page.getByLabel("查看 @original/tool 包详情").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.locator("#detail").evaluate((dialog) => dialog.matches(":modal"))).toBe(false);
  const detailBox = await page.locator("#detail").boundingBox();
  expect(
    Math.abs(detailBox.x + detailBox.width / 2 - page.viewportSize().width / 2),
  ).toBeLessThanOrEqual(1);
  await expect(
    page.locator("#detail-links").getByRole("link", { name: "npm 移植包 ↗", exact: true }),
  ).toHaveAttribute("href", "https://www.npmjs.com/package/@ohos-npm-ports/tool-00");
  await expect(page.getByRole("link", { name: "构建脚本" })).toHaveAttribute(
    "href",
    "https://github.com/ohos-node/ohos-npm-ports/tree/main/ports/tool/2.0.0",
  );
  await expect(page.locator("#install-code")).toHaveText(
    "npm install @original/tool@npm:@ohos-npm-ports/tool-00@2.0.0-1",
  );
  await page.getByRole("tab", { name: "overrides", exact: true }).click();
  expect(JSON.parse(await page.locator("#install-code").textContent())).toEqual({
    overrides: { "@original/tool": "npm:@ohos-npm-ports/tool-00@2.0.0-1" },
  });
  await page.locator("#version").selectOption("1.0.0-1");
  await expect(page.locator("#detail-warning")).toContainText("Use version 2");
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value) => {
          window.copied = value;
        },
      },
    }),
  );
  await page.getByRole("button", { name: "复制配置", exact: true }).click();
  expect(JSON.parse(await page.evaluate(() => window.copied)).overrides["@original/tool"]).toMatch(
    /@1\.0\.0-1$/,
  );
  await page.getByLabel("关闭包详情").click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByLabel("查看 @original/tool 包详情")).toBeFocused();
});
test("untrusted descriptions stay text and clipboard failure is visible", async ({ page }) => {
  await page.route("**/data.json", (route) =>
    route.fulfill({
      json: { generatedAt: "2026-01-01T00:00:00Z", packages: fixtures },
    }),
  );
  await page.goto("./");
  await page.getByLabel("搜索包", { exact: true }).fill("original");
  expect(new URL(page.url()).searchParams.get("q")).toBe("original");
  await expect(page.locator(".package-row")).toHaveCount(1);
  await expect(page.locator(".package-description")).toContainText("<img");
  await expect(page.locator(".package-description img")).toHaveCount(0);
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error("denied");
        },
      },
    }),
  );
  await page.evaluate(() => {
    document.execCommand = () => false;
  });
  await page.getByLabel("查看 @original/tool 包详情").click();
  await page.locator("#copy-detail").click();
  await expect(page.locator("#toast")).toContainText("请在包详情");
});
test("package copy writes the real clipboard through both browser copy paths", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await fixture(page);
  await page.getByLabel("查看 @original/tool 包详情").click();
  const command = "npm install @original/tool@npm:@ohos-npm-ports/tool-00@2.0.0-1";
  await page.locator("#copy-detail").click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(command);
  await page.evaluate(async () => {
    window.nativeClipboard = navigator.clipboard;
    await navigator.clipboard.writeText("sentinel");
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async () => Promise.reject(new Error("denied")) },
    });
  });
  await page.locator("#copy-detail").click();
  await expect.poll(() => page.evaluate(() => window.nativeClipboard.readText())).toBe(command);
  await expect(page.locator("#toast")).toContainText("已复制到剪贴板");
  await expect(page.locator("#copy-detail")).toBeFocused();
});
test("data load failure offers a working retry", async ({ page }) => {
  let failed = true;
  await page.route("**/data.json", (route) =>
    failed
      ? route.fulfill({ status: 503, body: "unavailable" })
      : route.fulfill({
          json: { generatedAt: "2026-01-01T00:00:00Z", packages: fixtures },
        }),
  );
  await page.goto("./");
  await expect(page.getByText("暂时无法加载包目录")).toBeVisible();
  failed = false;
  await page.getByRole("button", { name: "重新加载" }).click();
  await expect(page.locator(".package-row")).toHaveCount(10);
  await expect(page.locator("#error")).not.toBeVisible();
});

test("package names rank before upstream names and description-only matches", async ({ page }) => {
  const packages = fixtures.map((pkg, index) => ({
    ...pkg,
    upstream: index === 1 ? "tool-10-helper" : pkg.upstream,
    description: index === 1 ? pkg.description : "Works with TOOL-10",
  }));
  packages.push({
    ...fixtures[0],
    name: "@ohos-npm-ports/tool-10",
    shortName: "tool-10",
    upstream: "tool-10",
  });
  await page.route("**/data.json", (route) => route.fulfill({ json: { packages } }));
  await page.goto("./");
  await page.getByLabel("搜索包", { exact: true }).fill(" TOOL-10 ");
  await expect(page.locator(".package-name").first()).toHaveText("tool-10");
  await expect(page.locator(".package-name").nth(1)).toHaveText("tool-10-helper");
  await expect(page.locator(".package-row")).toHaveCount(10);
  await page.locator("#page-next").click();
  await expect(page.locator(".package-name")).toHaveText("tool-9");
  await page.getByLabel("搜索包", { exact: true }).fill("");
  await expect(page.locator(".package-name").first()).toHaveText("@original/tool");
  await expect(page.locator(".package-row")).toHaveCount(10);
});

test("package detail buttons do not reload or recreate the package list", async ({ page }) => {
  await fixture(page);
  const documents = [];
  page.on("request", (request) => {
    if (request.resourceType() === "document") documents.push(request.url());
  });
  await page.evaluate(() => {
    window.catalogBeforeDetails = document.querySelector("#packages");
    window.firstRowBeforeDetails = document.querySelector(".package-row");
  });
  await page.getByLabel("查看 @original/tool 包详情").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("#detail-title")).toHaveText("tool-00");
  await expect(page).toHaveURL((url) => url.searchParams.get("package") === fixtures[0].name);
  expect(documents).toEqual([]);
  expect(
    await page.evaluate(() => document.querySelector("#packages") === window.catalogBeforeDetails),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.querySelector(".package-row") === window.firstRowBeforeDetails,
    ),
  ).toBe(true);
});

test("package links open directly and preserve route state across reloads", async ({ page }) => {
  await page.route("**/data.json", (route) => route.fulfill({ json: { packages: fixtures } }));
  await page.goto("./?package=" + encodeURIComponent("@ohos-npm-ports/tool-00"));
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("#detail-title")).toHaveText("tool-00");
  await page.reload();
  await expect(page.locator("#detail-title")).toHaveText("tool-00");
  await expect(page.locator("#share-detail")).toHaveCount(0);
  await page.getByLabel("关闭包详情").click();
  await expect(page).toHaveURL((url) => !url.searchParams.has("package"));
  await expect(page.locator(".package-row")).toHaveCount(10);
  await page.getByLabel("查看 tool-1 包详情").click();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("package") === "@ohos-npm-ports/tool-01",
  );
});

test("unknown package links offer the catalog rather than a blank dialog", async ({ page }) => {
  await page.route("**/data.json", (route) => route.fulfill({ json: { packages: fixtures } }));
  await page.goto("./?package=not-published");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.locator("#toast")).toContainText("未找到");
  await expect(page.locator(".package-row")).toHaveCount(10);
});

test("catalog and detail typography stays readable on narrow screens", async ({ page }) => {
  await fixture(page);
  for (const [selector, minimum] of [
    ["body", 16],
    [".package-name", 16],
    [".package-description", 14],
    [".upstream", 12],
    [".package-version", 14],
    ["#search", 16],
  ]) {
    const size = await page
      .locator(selector)
      .first()
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size, selector).toBeGreaterThanOrEqual(minimum);
  }
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel("查看 @original/tool 包详情").click();
  const size = await page
    .locator("#detail-description")
    .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThanOrEqual(16);
  expect(await page.locator("#detail").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});

test("brand artwork stays unchanged across themes", async ({ page }) => {
  await fixture(page);
  const logos = page.locator(".brand img");
  const icon = page.locator('link[rel="icon"]');
  await expect(icon).toHaveAttribute("href", "/logo.svg");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(0);
  for (const logo of await logos.all()) {
    await expect(logo).toHaveAttribute("src", "/logo.svg");
    expect(await logo.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
  }
  await page.getByLabel("切换深浅主题").click();
  await expect(page.locator("body")).toHaveAttribute("data-theme", "dark");
  await expect(icon).toHaveAttribute("href", "/logo.svg");
  for (const logo of await logos.all()) await expect(logo).toHaveAttribute("src", "/logo.svg");
  await page.reload();
  await expect(page.locator("body")).toHaveAttribute("data-theme", "dark");
  await expect(icon).toHaveAttribute("href", "/logo.svg");
  await expect(page.locator(".brand img").first()).toHaveAttribute("src", "/logo.svg");
});

test("snapshot catalog remains available without registry access", async ({ page }) => {
  const requests = [];
  page.on("request", (request) => {
    if (request.url().startsWith("https://registry.npmjs.org/")) requests.push(request.url());
  });
  await fixture(page);
  await expect(page.locator(".live-status")).toHaveCount(0);
  await expect(page.locator(".package-version").first()).toContainText("2.0.0-1");
  await expect(page.getByRole("button", { name: "刷新 npm 数据" })).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("direct links default to the snapshot latest when the user has not selected a version", async ({
  page,
}) => {
  const requests = [];
  page.on("request", (request) => {
    if (request.url().startsWith("https://registry.npmjs.org/")) requests.push(request.url());
  });
  await page.route("**/data.json", (route) => route.fulfill({ json: { packages: fixtures } }));
  await page.goto("./?package=" + encodeURIComponent(fixtures[0].name));
  await expect(page.locator("#version")).toHaveValue("2.0.0-1");
  await expect(page.locator("#detail")).not.toContainText("npm 实时查询");
  expect(requests).toEqual([]);
});

test("manager guides, deep links, back and forward preserve catalog context", async ({ page }) => {
  await fixture(page);
  await page.getByLabel("搜索包", { exact: true }).fill("tool-00");
  await page.getByLabel("查看 @original/tool 包详情").click();
  await page.getByRole("tab", { name: "pnpm", exact: true }).click();
  await page.getByRole("tab", { name: "overrides", exact: true }).click();
  await page.locator("#version").selectOption("1.0.0-1");
  await expect(page.locator("#install-code")).toContainText(
    'overrides:\n  "@original/tool": "npm:',
  );
  await expect(page.locator(".guide-file")).toHaveText("pnpm-workspace.yaml");
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get("manager") === "pnpm" && url.searchParams.get("version") === "1.0.0-1",
  );
  await page.goBack();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByLabel("搜索包", { exact: true })).toHaveValue("tool-00");
  await expect(page.getByLabel("查看 @original/tool 包详情")).toBeFocused();
  await page.goForward();
  await expect(page.locator("#version")).toHaveValue("1.0.0-1");
  await expect(page.getByRole("tab", { name: "pnpm", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.reload();
  await expect(page.locator("#version")).toHaveValue("1.0.0-1");
  await expect(page.getByRole("tab", { name: "overrides", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("missing explicit versions are not silently replaced or copied", async ({ page }) => {
  await page.route("**/data.json", (route) => route.fulfill({ json: { packages: fixtures } }));
  await page.goto("./?package=tool-00&version=9.9.9&manager=bun");
  await expect(page.locator("#version")).toHaveValue("9.9.9");
  await expect(page.locator("#install-code")).toContainText("该版本未在当前数据中找到");
  await expect(page.locator("#copy-detail")).toBeDisabled();
  await expect(page.getByRole("tab", { name: "bun", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("platform packages are searchable but cannot be installed directly", async ({ page }) => {
  const packages = [
    { ...fixtures[1], name: "@ohos-npm-ports/sqlite3", shortName: "sqlite3", upstream: "sqlite3" },
    {
      ...fixtures[2],
      name: "@ohos-npm-ports/tailwindcss-oxide",
      shortName: "tailwindcss-oxide",
      upstream: "@tailwindcss/oxide",
    },
    {
      ...fixtures[3],
      name: "@ohos-npm-ports/tailwindcss-oxide-openharmony-arm64",
      shortName: "tailwindcss-oxide-openharmony-arm64",
      upstream: null,
      entry: "@ohos-npm-ports/tailwindcss-oxide",
    },
  ];
  await page.route("**/data.json", (route) => route.fulfill({ json: { packages } }));
  await page.goto("./");
  await expect(page.locator(".package-row")).toHaveCount(2);
  await page.getByLabel("搜索包", { exact: true }).fill("sqlite3");
  await expect(page.locator(".package-name")).toHaveText("sqlite3");
  await page.getByLabel("搜索包", { exact: true }).fill("tailwind");
  await expect(page.locator(".package-row")).toHaveCount(2);
  await page.getByLabel("查看 tailwindcss-oxide-openharmony-arm64 包详情").click();
  await expect(page.locator("#copy-detail")).toBeDisabled();
  await expect(page.locator("#detail")).toContainText("由入口包自动");
  await page.getByRole("link", { name: /查看对应入口包/ }).click();
  await expect(page.locator("#detail-title")).toHaveText("tailwindcss-oxide");
  await expect(page.locator("#copy-detail")).toBeEnabled();
});

test("mobile navigation keeps global links accessible and touch targets usable", async ({
  page,
}) => {
  await fixture(page);
  await page.setViewportSize({ width: 320, height: 844 });
  await page.getByLabel("展开导航").click();
  const navigation = page.getByRole("navigation", { name: "主导航" });
  await expect(navigation.getByRole("link", { name: "下载", exact: true })).toBeVisible();
  await expect(navigation.getByRole("link", { name: /使用指南/ })).toHaveCount(0);
  await page.getByLabel("查看 @original/tool 包详情").click();
  await expect(page.locator("#detail")).not.toContainText("ohos-signpost");
  const box = await page.locator("#close-detail").boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});

test("static home and package pages remain usable without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(baseURL);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "OpenHarmony npm ports catalog",
    );
    await page.getByRole("link", { name: "sqlite3", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("sqlite3");
    await expect(page.locator(".site-footer")).toHaveCount(0);
    await expect(page.locator("main")).toContainText(
      "npm install sqlite3@npm:@ohos-npm-ports/sqlite3@",
    );
    await expect(page.locator("main")).toContainText("pnpm-workspace.yaml");
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
      "href",
      new RegExp(`${base}packages/sqlite3/$`),
    );
    const sitemap = await page.request.get(new URL("sitemap.xml", baseURL).href);
    expect(sitemap.ok()).toBe(true);
    expect(await sitemap.text()).toContain(`${base}packages/sqlite3/`);
  } finally {
    await context.close();
  }
});

test("queued dialog close events cannot dismiss a newly restored forward entry", async ({
  page,
}) => {
  await fixture(page);
  await page.getByLabel("查看 @original/tool 包详情").click();
  for (let i = 0; i < 4; i++) {
    await page.goBack();
    await expect(page.getByLabel("查看 @original/tool 包详情")).toBeFocused();
    await page.goForward();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.locator("#detail-title")).toHaveText("tool-00");
    await expect(page).toHaveURL((url) => url.searchParams.get("package") === fixtures[0].name);
  }
});

test("real package configuration tabs fit the dialog at 320px", async ({ page }, testInfo) => {
  await page.goto("./?package=sqlite3&manager=pnpm&mode=overrides");
  await expect(page.locator("#detail-title")).toHaveText("sqlite3");
  await expect(page.locator("#install-code")).toContainText("overrides:");
  await page.locator("#detail").screenshot({ path: testInfo.outputPath("package-detail.png") });
  await page.setViewportSize({ width: 320, height: 844 });
  await expect(page.locator(".signing-help, #manager, #dependency")).toHaveCount(0);
  expect(await page.locator("#detail").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page
    .locator("#detail")
    .screenshot({ path: testInfo.outputPath("package-tabs-mobile.png") });
});

test("platform packages are discoverable through search", async ({ page }) => {
  const packages = [
    { ...fixtures[0], name: "@ohos-npm-ports/sqlite3", shortName: "sqlite3", upstream: "sqlite3" },
    {
      ...fixtures[1],
      name: "@ohos-npm-ports/unknown-openharmony-arm64",
      shortName: "unknown-openharmony-arm64",
      upstream: null,
    },
  ];
  await page.route("**/data.json", (route) => route.fulfill({ json: { packages } }));
  await page.goto("./?q=sqlite3");
  await expect(page.locator(".package-name")).toHaveText("sqlite3");
  await page.getByLabel("搜索包", { exact: true }).fill("unknown-openharmony");
  await expect(page.locator(".package-name")).toHaveText("unknown-openharmony-arm64");
  await page.getByLabel("搜索包", { exact: true }).fill("");
  await expect(page.locator(".package-name")).toHaveText("sqlite3");
});

test("package details stay focused on configuration and copying", async ({ page }, testInfo) => {
  await fixture(page);
  await page.getByLabel("查看 @original/tool 包详情").click();
  await expect(page.locator("#install-code")).toBeVisible();
  await expect(page.locator("#copy-detail")).toBeVisible();
  await expect(
    page.locator("#compatibility-details, #source-details, .signing-help, #dependency, #manager"),
  ).toHaveCount(0);
  await expect(page.locator("#detail")).not.toContainText("未分类");
  await expect(page.locator("#detail")).not.toContainText("ohos-signpost");
  await page.locator("#detail").screenshot({ path: testInfo.outputPath("simple-detail.png") });
});

test("known limitations remain visible without opening secondary detail sections", async ({
  page,
}) => {
  await page.route("**/data.json", (route) =>
    route.fulfill({
      json: {
        packages: [
          {
            ...fixtures[0],
            name: "@ohos-npm-ports/nw",
            shortName: "nw",
            upstream: "nw",
            version: "0.119.2-1",
            versions: [{ version: "0.119.2-1", tags: ["latest"] }],
            notes: [
              {
                text: "这是使用本机海泰浏览器与 CDP 的受限兼容桥，不是原生 NW.js 运行时。需要 Node、aa 和已安装的海泰浏览器；不支持任意 Node 模块、原生插件、子进程和完整 NW.js API。",
                url: "https://github.com/ohos-node/ohos-npm-ports/blob/main/ports/n/nw/README.md",
                version: "0.119.2-1",
              },
            ],
          },
        ],
      },
    }),
  );
  await page.goto("./?package=nw");
  await expect(page.locator("#detail-title")).toHaveText("nw");
  await expect(
    page.locator("#detail .warning").filter({ hasText: "不是原生 NW.js 运行时" }),
  ).toContainText("不是原生 NW.js 运行时");
  await expect(
    page.locator("#detail .warning").filter({ hasText: "不是原生 NW.js 运行时" }),
  ).toBeVisible();
  await expect(page.locator("#compatibility-details")).toHaveCount(0);
});

test("configuration tabs deduplicate common snippets and retain manager choice", async ({
  page,
}, testInfo) => {
  await fixture(page);
  await page.getByLabel("查看 @original/tool 包详情").click();
  const managers = page.getByRole("tablist", { name: "包管理器" });
  await expect(managers.getByRole("tab")).toHaveText(["npm", "pnpm", "bun"]);
  await managers.getByRole("tab", { name: "bun", exact: true }).click();
  await expect(page.locator("#install-code")).toContainText("bun add @original/tool@npm:");
  await page.getByRole("tab", { name: "dependencies", exact: true }).click();
  await expect(managers).toHaveCount(0);
  expect(
    JSON.parse(await page.locator("#install-code").textContent()).dependencies["@original/tool"],
  ).toBe("npm:@ohos-npm-ports/tool-00@2.0.0-1");
  await page.getByRole("tab", { name: "overrides", exact: true }).click();
  await expect(managers.getByRole("tab")).toHaveText(["npm / bun", "pnpm"]);
  await expect(managers.getByRole("tab", { name: "npm / bun", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await managers.getByRole("tab", { name: "pnpm", exact: true }).click();
  await expect(page.locator(".guide-file")).toHaveText("pnpm-workspace.yaml");
  await expect(page.locator("#install-code")).toContainText("overrides:");
  await expect(page).toHaveURL((url) => url.searchParams.get("mode") === "overrides");
  await page.reload();
  await expect(page.getByRole("tab", { name: "overrides", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("tab", { name: "pnpm", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.locator("#detail").screenshot({ path: testInfo.outputPath("overrides-tabs.png") });
});

test("install tabs support keyboard navigation and small-screen common configuration", async ({
  page,
}, testInfo) => {
  await fixture(page);
  await page.getByLabel("查看 @original/tool 包详情").click();
  await page.getByRole("tab", { name: "npm alias", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "dependencies", exact: true })).toBeFocused();
  await expect(page.getByRole("tab", { name: "dependencies", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.locator("#detail").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page
    .locator("#detail")
    .screenshot({ path: testInfo.outputPath("dependencies-common-mobile.png") });
  await page.keyboard.press("Home");
  await page
    .getByRole("tablist", { name: "包管理器" })
    .getByRole("tab", { name: "npm", exact: true })
    .focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "bun", exact: true })).toBeFocused();
  await expect(page.locator("#install-code")).toContainText("bun add");
});

test("contextual copy controls preserve their actions without a CTA footer", async ({
  page,
}, testInfo) => {
  await fixture(page);
  await page.getByLabel("查看 @original/tool 包详情").click();
  const copy = page.locator(".code-frame #copy-detail");
  await expect(copy).toBeVisible();
  await expect(page.locator("#share-detail")).toHaveCount(0);
  await expect(page.locator("#install-panel > button, #detail .button.primary")).toHaveCount(0);
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    }),
  );
  await copy.click();
  expect(await page.evaluate(() => window.copied)).toBe(
    await page.locator("#install-code").textContent(),
  );
  await page.getByRole("tab", { name: "overrides", exact: true }).click();
  await page.getByRole("tab", { name: "pnpm", exact: true }).click();
  await copy.click();
  expect(await page.evaluate(() => window.copied)).toBe(
    await page.locator("#install-code").textContent(),
  );
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.locator("#detail").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  if (testInfo.project.name === "mobile") {
    expect((await copy.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
  await page
    .locator("#detail")
    .screenshot({ path: testInfo.outputPath("contextual-actions-mobile.png") });
});
