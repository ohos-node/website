import { test, expect } from "@playwright/test";
import { createInstallMethods, installMethods } from "../../src/install.mjs";

const homeUrl = (baseURL) => new URL("/", baseURL).href;
const nodeUrl = (baseURL) => new URL("/download/", baseURL).href;
const releaseSnapshot = {
  dist: [
    {
      version: "v26.15.0",
      date: "2026-12-14",
      architectures: ["arm64", "x64"],
      support: "LTS",
    },
    {
      version: "v25.9.0",
      date: "2026-03-31",
      architectures: ["arm64"],
      support: "EOL",
    },
  ],
  github: [
    {
      version: "v26.15.0",
      date: "2026-12-14T11:23:17Z",
      architectures: ["arm64", "x64"],
      support: "LTS",
    },
    {
      version: "v25.9.0",
      date: "2026-03-31T00:00:00Z",
      architectures: ["arm64", "x64"],
      support: "EOL",
    },
  ],
};
async function mockReleaseMetadata(target) {
  await target.route("**/download/releases.json", (route) =>
    route.fulfill({ json: releaseSnapshot }),
  );
  await target.route("https://api.github.com/**", (route) => route.abort());
  await target.route("https://raw.githubusercontent.com/**", (route) => route.abort());
}

const visibleNavLabels = (locator) =>
  locator.evaluateAll((anchors) =>
    anchors.map((anchor) => {
      const visible = [...anchor.children].filter(
        (child) => getComputedStyle(child).display !== "none",
      );
      return (visible.length ? visible : [anchor])
        .map((element) => element.textContent)
        .join("")
        .trim();
    }),
  );

test.beforeEach(async ({ page }) => {
  await page.route("https://registry.npmjs.org/**", (route) => route.abort());
  await mockReleaseMetadata(page);
});

test("English home is concise, uses the new title, and preserves theme choice", async ({
  browser,
  baseURL,
}, testInfo) => {
  const context = await browser.newContext({ locale: "en-US", colorScheme: "light" });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(homeUrl(baseURL));
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("h1")).toContainText("Node.js for");
    await expect(page.locator("h1 .gradient-text")).toHaveText("OpenHarmony");
    await expect(page.locator(".runtime-code")).toContainText('node -p "process.platform"');
    await expect(page.locator(".runtime-code")).toContainText("openharmony");
    await expect(page.locator(".code-output")).toHaveCSS("padding-left", "0px");
    await expect(page.locator(".runtime-code")).not.toContainText("process.arch");
    await expect(page.locator(".runtime-code")).not.toContainText("process.version");
    await expect(page.locator(".runtime-code")).not.toContainText("===");
    await expect(page.locator(".runtime-visual input, .runtime-visual button")).toHaveCount(0);
    await expect(page.locator(".runtime-topline .runtime-label")).toHaveText("OHOS-NODE");
    await expect(page.locator(".runtime-status")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Download Node.js" })).toHaveAttribute(
      "href",
      "/download/",
    );
    await expect(page.getByRole("link", { name: "Explore npm ports" })).toHaveAttribute(
      "href",
      "/ohos-npm-ports/",
    );
    await expect(page.locator(".hero-actions .hero-action-icon")).toHaveCount(1);
    await expect(page.locator(".hero-actions .hero-action-icon path")).toHaveCount(1);
    await expect(page.locator(".hero-actions")).not.toContainText("→");
    await expect(page.locator(".hero-actions")).not.toContainText("↗");
    for (const logo of await page.locator(".brand img").all())
      expect(await logo.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
    await expect(
      page.locator(
        ".architecture-tags, .runtime-command, .dist-note, #dist-guide, .steps-section, .open-source-section, .section-intro, .hero-note, .project-card, .home-hero .eyebrow",
      ),
    ).toHaveCount(0);
    expect(errors).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expect(page.locator(".nav-github")).toHaveAttribute("aria-label", "GitHub");
    await expect(page.locator(".nav-github img")).toHaveAttribute("src", "/github-mark.svg");
    await expect
      .poll(() => page.locator(".nav-github img").evaluate((img) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(page.locator(".nav-github")).toHaveCSS("border-top-width", "0px");
    await expect(page.locator(".nav-github")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(page.locator("#language")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(page.locator(".nav-github img")).toHaveCSS("opacity", "0.6");
    await page.locator(".nav-github").hover();
    await expect(page.locator(".nav-github img")).toHaveCSS("opacity", "1");
    await page.screenshot({ path: testInfo.outputPath("home-light.png"), fullPage: true });
    await page.getByLabel("Toggle color theme").click();
    await expect(page.locator(".nav-github img")).toHaveAttribute("src", "/github-mark-white.svg");
    await expect
      .poll(() => page.locator(".nav-github img").evaluate((img) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(page.locator("body")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-theme", "dark");
    await page.screenshot({ path: testInfo.outputPath("home-dark.png"), fullPage: true });
  } finally {
    await context.close();
  }
});

test("Chinese locale works and ports is catalog-first without visible registry internals", async ({
  page,
  baseURL,
}) => {
  await page.goto(homeUrl(baseURL));
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(page.locator(".home-hero-description")).toHaveText(
    "面向 OpenHarmony 的 Node.js 运行时与 npm 移植包。",
  );
  await expect(page.getByRole("link", { name: "浏览 npm 移植包" })).toHaveAttribute(
    "href",
    "/ohos-npm-ports/",
  );
  await expect(page.locator(".project-card")).toHaveCount(0);
  await expect(page.locator("#language .language-icon")).toHaveAttribute("data-slot", "icon");
  await expect(page.locator("#language .language-icon")).toHaveAttribute("viewBox", "0 0 24 24");
  await expect(page.locator("#language .language-icon path")).toHaveCount(1);
  await expect(page.locator("#language")).not.toContainText("EN");
  await page.locator("#language").click();
  await expect(page.locator("#language-menu")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await page.getByRole("menuitemradio", { name: "English", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("#language-menu")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.locator("#language").click();
  await page.getByRole("menuitemradio", { name: "简体中文", exact: true }).click();
  await page.goto(baseURL);
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(page.locator("h1")).toHaveText("OpenHarmony npm 移植包");
  const contribute = page.getByRole("link", { name: "参与移植", exact: true });
  await expect(page.locator(".ports-intro .contribute-link")).toHaveCount(0);
  await expect(page.locator(".heading-links .contribute-link")).toBeVisible();
  await expect(page.locator(".heading-links a")).toHaveCount(2);
  await expect(contribute).not.toHaveClass(/button/);
  await expect(contribute).toHaveCSS("border-top-width", "0px");
  await expect(contribute).toHaveCSS("font-size", "13px");
  await expect(page.locator(".list-head span")).toHaveText(["PACKAGE", "LATEST"]);
  await expect(page.getByLabel("搜索包", { exact: true })).toHaveAttribute(
    "placeholder",
    "包名或描述，如 sqlite3、database",
  );
  await expect(page.locator(".architecture-note")).toHaveText(
    "npm 移植包目前仅面向 openharmony-arm64 平台。",
  );
  await expect(page.locator(".catalog-section .eyebrow")).toHaveCount(0);
  await expect(
    page.locator(
      ".hero, .terminal, .sidebar-note, .ports-intro .eyebrow, .getting-started, .compat-note",
    ),
  ).toHaveCount(0);
  await expect(page.locator(".live-status")).toHaveCount(0);
  await page.locator("#language").click();
  await page.getByRole("menuitemradio", { name: "English", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("OpenHarmony npm ports");
  await expect(page.getByLabel("Search packages", { exact: true })).toHaveAttribute(
    "placeholder",
    "Name or description, such as sqlite3 or database",
  );
  await expect(page.locator(".architecture-note")).toHaveText(
    "npm ports are currently available for openharmony-arm64 only.",
  );
});

test("footer documentation follows the interface language", async ({ page, baseURL }) => {
  await page.goto(homeUrl(baseURL));
  await expect(page.locator(".site-footer .footer-brand, .site-footer .brand")).toHaveCount(0);
  await expect(page.locator(".footer-links")).toHaveCSS("justify-content", "flex-start");
  const chinese = page.getByRole("navigation", { name: "文档", exact: true });
  await expect(chinese.locator("a")).toHaveCount(3);
  await expect(chinese.getByRole("link", { name: "Node.js 构建说明" })).toHaveAttribute(
    "href",
    "https://github.com/ohos-node/ohos-node/blob/main/README.zh-CN.md",
  );
  await expect(chinese.getByRole("link", { name: "npm 移植包使用指南" })).toHaveAttribute(
    "href",
    "https://github.com/ohos-node/ohos-npm-ports/blob/main/docs/zh-CN/user/usage.md",
  );
  await expect(chinese.getByRole("link", { name: "npm 移植指南" })).toHaveAttribute(
    "href",
    "https://github.com/ohos-node/ohos-npm-ports/blob/main/docs/zh-CN/contributor/porting-guide.md",
  );
  await page.locator("#language").click();
  await page.getByRole("menuitemradio", { name: "English", exact: true }).click();
  const english = page.getByRole("navigation", { name: "Documentation", exact: true });
  await expect(english.getByRole("link", { name: "Node.js build guide" })).toHaveAttribute(
    "href",
    "https://github.com/ohos-node/ohos-node/blob/main/README.md",
  );
  await expect(english.getByRole("link", { name: "npm ports usage" })).toHaveAttribute(
    "href",
    "https://github.com/ohos-node/ohos-npm-ports/blob/main/docs/en/user/usage.md",
  );
  await expect(english.getByRole("link", { name: "npm porting guide" })).toHaveAttribute(
    "href",
    "https://github.com/ohos-node/ohos-npm-ports/blob/main/docs/en/contributor/porting-guide.md",
  );
  await expect(english).not.toContainText("中文");
});

test("global navigation has identical links and the correct current page", async ({
  page,
  baseURL,
}) => {
  for (const [path, current] of [
    [homeUrl(baseURL), "首页"],
    [nodeUrl(baseURL), "下载"],
    [baseURL, "npm 移植包"],
  ]) {
    await page.goto(path);
    expect(
      await page
        .locator(".nav nav a")
        .evaluateAll((links) => links.map((link) => link.getAttribute("href"))),
    ).toEqual(["/", "/download/", "/ohos-npm-ports/", "https://github.com/ohos-node"]);
    await expect(page.locator(".nav-controls > :last-child")).toHaveAttribute(
      "aria-label",
      "GitHub",
    );
    await expect(page.locator(".nav-current")).toHaveText(current);
    await expect(page.locator(".site-footer")).toHaveCount(current === "首页" ? 1 : 0);
    await expect(
      page
        .getByRole("navigation", { name: "主导航" })
        .getByRole("link", { name: /使用指南|installation guide/i }),
    ).toHaveCount(0);
  }
});

test("Node.js page exposes all download channels and complete commands", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ locale: "en-US" });
  await mockReleaseMetadata(context);
  try {
    const page = await context.newPage();
    const externalMetadataRequests = [];
    const snapshotRequests = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname === "/download/releases.json") snapshotRequests.push(request.url());
      if (["api.github.com", "raw.githubusercontent.com"].includes(url.hostname))
        externalMetadataRequests.push(request.url());
    });
    await page.goto(nodeUrl(baseURL));
    await expect(page.locator("h1")).toHaveText("Download Node.js");
    await expect(page.locator(".download-workspace")).toHaveCSS("border-top-width", "0px");
    await expect(page.locator(".download-sidebar")).toHaveCSS("border-right-width", "0px");
    await expect(page.locator(".download-detail")).toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)",
    );
    await expect(page.locator(".dist-terminal")).toHaveCSS("border-top-width", "1px");
    await expect(page.locator(".dist-terminal")).toHaveCSS("background-color", "rgb(13, 22, 38)");
    await expect(page.locator(".node-intro .eyebrow, .dist-terminal-foot")).toHaveCount(0);
    await expect(page.getByRole("tab", { name: "Dist source", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.locator("#node-version option")).toHaveText([
      "v26.15.0 · LTS",
      "v25.9.0 · EOL",
    ]);
    await expect(page.locator(".download-group-label")).toHaveText("Download method");
    await expect(page.locator(".download-channel-select + .download-selectors")).toHaveCount(1);
    await expect(page.locator("#dist-command")).toHaveText(installMethods.dist);
    expect((await page.locator(".command-toolbar").boundingBox()).y).toBeLessThan(
      (await page.locator(".command-note").boundingBox()).y,
    );
    expect(await page.locator("#dist-command").evaluate((element) => element.innerText)).toBe(
      installMethods.dist,
    );
    await expect(page.locator(".method-note")).toHaveText("Selected: v26.15.0 · arm64");
    await expect(page.locator(".method-label")).toHaveCount(0);
    await expect(page.locator(".method-overview h2")).toHaveText("Direct from Dist source");
    await expect(page.locator(".method-description")).toContainText("current directory");
    await expect(page.locator(".token-command").first()).toHaveText("curl");
    await expect(
      page.locator(".token-string").filter({ hasText: "https://ohos-node.com" }),
    ).toHaveCount(1);
    await expect(
      page
        .locator(".token-variable")
        .filter({ hasText: /^\$VERSION$/ })
        .first(),
    ).toBeVisible();
    await page.getByRole("tab", { name: "GitHub Release", exact: true }).click();
    await expect(page.locator("#dist-command")).toHaveText(installMethods.github);
    await expect(page.locator(".method-note")).toHaveText("Selected: v26.15.0 · arm64");
    await expect(page.getByRole("link", { name: "Open GitHub Releases" })).toHaveAttribute(
      "href",
      "https://github.com/ohos-node/ohos-node/releases",
    );
    await page.getByRole("tab", { name: "nvm", exact: true }).click();
    await expect(page.locator(".method-description")).toHaveText(
      "Point the Node.js download mirror to ohos-node, then install.",
    );
    await expect(page.locator("#dist-command")).toHaveText(installMethods.nvm);
    await expect(page.getByRole("link", { name: "Official nvm project" })).toHaveAttribute(
      "href",
      "https://github.com/nvm-sh/nvm",
    );
    await page.getByRole("tab", { name: "fnm", exact: true }).click();
    await expect(page.locator(".method-description")).toHaveText(
      "Point the Node.js download mirror to ohos-node, then install.",
    );
    await expect(page.locator("#dist-command")).toHaveText(installMethods.fnm);
    await expect(page.getByRole("link", { name: "Harmonybrew" })).toHaveAttribute(
      "href",
      "https://atomgit.com/Harmonybrew",
    );
    for (const [label, method] of [
      ["Dist source", "dist"],
      ["GitHub Release", "github"],
      ["nvm", "nvm"],
      ["fnm", "fnm"],
    ]) {
      await page.getByRole("tab", { name: label, exact: true }).click();
      await expect(page.locator("#dist-command")).toHaveText(installMethods[method]);
      expect(
        await page
          .locator("#dist-command")
          .evaluate((element) => element.scrollWidth <= element.clientWidth),
      ).toBe(true);
    }
    expect(snapshotRequests).toHaveLength(1);
    expect(externalMetadataRequests).toEqual([]);
  } finally {
    await context.close();
  }
});

test("version and architecture selectors stay independent for each download source", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ locale: "en-US" });
  await mockReleaseMetadata(context);
  try {
    const page = await context.newPage();
    await page.goto(nodeUrl(baseURL));
    await expect(page.locator("#node-version option")).toHaveText([
      "v26.15.0 · LTS",
      "v25.9.0 · EOL",
    ]);
    await page.locator("#node-version").selectOption("v25.9.0");
    await expect(page.locator("#node-architecture option")).toHaveText(["arm64"]);
    await expect(page.locator("#dist-command")).toHaveText(
      createInstallMethods("v25.9.0", "arm64").dist,
    );
    await page.locator("#channel-dist").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#channel-github")).toBeFocused();
    await page.locator("#node-version").selectOption("v25.9.0");
    await expect(page.locator("#node-architecture option")).toHaveText(["arm64", "x64"]);
    await page.locator("#node-architecture").selectOption("x64");
    await expect(page.locator("#dist-command")).toHaveText(
      createInstallMethods("v25.9.0", "x64").github,
    );
    await expect(page.getByRole("tab", { name: "Dist source", exact: true })).toBeEnabled();
    await expect(page.getByRole("tab", { name: "nvm", exact: true })).toBeEnabled();
    await expect(page.getByRole("tab", { name: "fnm", exact: true })).toBeEnabled();
    await page.getByRole("tab", { name: "Dist source", exact: true }).click();
    await expect(page.locator("#node-architecture")).toHaveValue("arm64");
    await expect(page.locator("#dist-command")).toHaveText(
      createInstallMethods("v25.9.0", "arm64").dist,
    );
    await page.getByRole("tab", { name: "GitHub Release", exact: true }).click();
    await expect(page.locator("#node-architecture")).toHaveValue("x64");
    await page.getByRole("tab", { name: "nvm", exact: true }).click();
    await expect(page.locator("#dist-command")).toHaveText(
      createInstallMethods("v25.9.0", "arm64").nvm,
    );
    await expect(page.locator("#node-architecture")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("download copy buttons write complete commands to the real clipboard", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    locale: "en-US",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await mockReleaseMetadata(context);
  try {
    const page = await context.newPage();
    await page.goto(nodeUrl(baseURL));
    for (const [label, method] of [
      ["Dist source", "dist"],
      ["GitHub Release", "github"],
      ["nvm", "nvm"],
      ["fnm", "fnm"],
    ]) {
      await page.getByRole("tab", { name: label, exact: true }).click();
      await page.locator("#copy-dist").click();
      await expect
        .poll(() => page.evaluate(() => navigator.clipboard.readText()))
        .toBe(installMethods[method]);
    }
    await page.evaluate(async () => {
      window.nativeClipboard = navigator.clipboard;
      await navigator.clipboard.writeText("sentinel");
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: async () => Promise.reject(new Error("denied")) },
      });
    });
    await page.locator("#copy-dist").click();
    await expect
      .poll(() => page.evaluate(() => window.nativeClipboard.readText()))
      .toBe(installMethods.fnm);
    await expect(page.locator("#home-toast")).toHaveText("Copied to clipboard");
    await expect(page.locator("#copy-dist")).toBeFocused();
  } finally {
    await context.close();
  }
});

test("home and Node.js downloads remain usable at 320px", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(homeUrl(baseURL));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel("展开导航").click();
  await expect(
    page.getByRole("navigation", { name: "主导航" }).getByRole("link", { name: "npm 移植包" }),
  ).toBeVisible();
  await page.goto(nodeUrl(baseURL));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await page
      .locator("#dist-command")
      .evaluate((element) => element.scrollWidth <= element.clientWidth),
  ).toBe(true);
});

test("generated home and Node.js pages remain readable without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(homeUrl(baseURL));
    await expect(page.locator("h1")).toContainText("Node.js for");
    await expect(page.locator(".hero-actions .hero-action-icon path")).toHaveCount(1);
    await expect(page.locator(".footer-links a")).toHaveCount(3);
    await expect(page.getByRole("link", { name: "Node.js build guide" })).toHaveAttribute(
      "href",
      "https://github.com/ohos-node/ohos-node/blob/main/README.md",
    );
    await expect(page.locator("#dist-command")).toHaveCount(0);
    await page.goto(nodeUrl(baseURL));
    await expect(page.locator("h1")).toHaveText("Download Node.js");
    await expect(page.locator(".site-footer")).toHaveCount(0);
    await expect(page.locator(".node-intro .eyebrow, .dist-terminal-foot")).toHaveCount(0);
    expect(await visibleNavLabels(page.locator(".nav-current"))).toEqual(["Download"]);
    await expect(page.locator("#dist-command")).toHaveText(installMethods.dist);
    expect(
      await page
        .locator(".static-install-method")
        .first()
        .evaluate((section) => {
          const command = section.querySelector("pre").getBoundingClientRect().top;
          const note = section.querySelector("p").getBoundingClientRect().top;
          return command < note;
        }),
    ).toBe(true);
    await expect(page.locator("#install-github")).toHaveText(installMethods.github);
    await expect(page.locator("#install-nvm")).toHaveText(installMethods.nvm);
    await expect(page.locator("#install-fnm")).toHaveText(installMethods.fnm);
    await expect(page.getByRole("link", { name: "Harmonybrew" })).toHaveAttribute(
      "href",
      "https://atomgit.com/Harmonybrew",
    );
    for (const selector of ["#dist-command", "#install-github", "#install-nvm", "#install-fnm"])
      expect(
        await page
          .locator(selector)
          .evaluate((element) => element.scrollWidth <= element.clientWidth),
      ).toBe(true);
  } finally {
    await context.close();
  }
});

test("language menu supports keyboard selection, Escape, and outside dismissal", async ({
  page,
  baseURL,
}) => {
  await page.goto(homeUrl(baseURL));
  await page.locator("#language").focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#language-menu")).toBeVisible();
  await expect(page.locator("#language")).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("#language-menu")).toHaveCount(0);
  await page.locator("#language").click();
  await expect(page.locator("#language-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#language-menu")).toHaveCount(0);
  await expect(page.locator("#language")).toBeFocused();
  await page.locator("#language").click();
  await page.locator("h1").click();
  await expect(page.locator("#language-menu")).toHaveCount(0);
});

test("static and hydrated headers keep identical geometry and scrollbar width", async ({
  browser,
  baseURL,
}, testInfo) => {
  const options = { locale: "en-US", viewport: testInfo.project.use.viewport };
  const staticContext = await browser.newContext({ ...options, javaScriptEnabled: false });
  const hydratedContext = await browser.newContext(options);
  await mockReleaseMetadata(hydratedContext);
  const readLayout = (page) =>
    page.evaluate(() => {
      const box = (element) => {
        const rect = element.getBoundingClientRect();
        return [rect.x, rect.y, rect.width, rect.height];
      };
      return {
        clientWidth: document.documentElement.clientWidth,
        scrollbarGutter: getComputedStyle(document.documentElement).scrollbarGutter,
        header: box(document.querySelector(".header")),
        brand: box(document.querySelector(".brand")),
        navigation: box(document.querySelector(".nav nav")),
        controls: box(document.querySelector(".nav-controls")),
        links: [...document.querySelectorAll(".nav nav > a")].map(box),
      };
    });
  try {
    for (const url of [
      homeUrl(baseURL),
      nodeUrl(baseURL),
      new URL("/ohos-npm-ports/", baseURL).href,
    ]) {
      const staticPage = await staticContext.newPage();
      const hydratedPage = await hydratedContext.newPage();
      await staticPage.goto(url, { waitUntil: "networkidle" });
      await hydratedPage.goto(url, { waitUntil: "networkidle" });
      expect(await readLayout(hydratedPage)).toEqual(await readLayout(staticPage));
      await staticPage.close();
      await hydratedPage.close();
    }
  } finally {
    await staticContext.close();
    await hydratedContext.close();
  }
});

test("Chinese static navigation matches hydrated navigation before Vue mounts", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ locale: "zh-CN" });
  await mockReleaseMetadata(context);
  try {
    const page = await context.newPage();
    await page.route("**/assets/*.js", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await route.continue();
    });
    for (const url of [homeUrl(baseURL), nodeUrl(baseURL)]) {
      await page.goto(url, { waitUntil: "commit" });
      await page.locator(".header").waitFor();
      expect(await page.evaluate(() => Boolean(document.getElementById("app").__vue_app__))).toBe(
        false,
      );
      expect(await visibleNavLabels(page.locator(".nav nav > a"))).toEqual([
        "首页",
        "下载",
        "npm 移植包",
      ]);
      await page.waitForFunction(() => document.getElementById("app").__vue_app__);
      expect(await visibleNavLabels(page.locator(".nav nav > a"))).toEqual([
        "首页",
        "下载",
        "npm 移植包",
      ]);
    }
  } finally {
    await context.close();
  }
});
