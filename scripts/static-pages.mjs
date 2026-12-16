import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import {
  buildFilesUrl,
  enrichPackage,
  installGuide,
  installModes,
  managerGroups,
} from "../src/catalog.mjs";
import { translate } from "../src/i18n.mjs";
import {
  createInstallMethods,
  defaultArch,
  installMethodLinks,
  installMethodOrder,
} from "../src/install.mjs";
import { fallbackRelease } from "../src/releases.mjs";
import { nodeGuideUrl, portDoc } from "../src/docs.mjs";
import {
  actionIconSvg,
  arrowDownPaths,
  iconSvg,
  languageIconPaths,
  menuIconPaths,
  moonIconPaths,
  sunIconPaths,
} from "../src/icons.mjs";

export const escapeHtml = (text) =>
  String(text ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

const link = (url, label) =>
  (url || "").startsWith("https://")
    ? `<a href="${escapeHtml(url)}">${escapeHtml(label)} ↗</a>`
    : escapeHtml(label);

export function pageMetadata({
  title,
  description,
  path = "",
  base = "/",
  siteOrigin = "https://ohos-node.com",
}) {
  const canonical = new URL(`${base}${path}`, siteOrigin).href;
  return `<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="${escapeHtml(canonical)}"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${escapeHtml(canonical)}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary">`;
}

function staticHeader(base, locale) {
  const text = (key) => translate(locale, key);
  const current = base === "/" ? "home" : base === "/download/" ? "node" : "ports";
  const localeText = (key) =>
    `<span class="static-locale-en">${translate("en", key)}</span><span class="static-locale-zh">${translate("zh-CN", key)}</span>`;
  const navLink = (name, href, key) =>
    `<a${current === name ? ' class="nav-current"' : ""} href="${href}">${localeText(key)}</a>`;
  return `<header class="header"><div class="shell nav"><a class="brand" href="/" aria-label="ohos-node home"><img src="/logo.svg" width="38" height="38" alt=""><span>ohos-node</span></a><button class="mobile-menu icon-button" aria-label="${text("nav.open")}" aria-expanded="false">${iconSvg(menuIconPaths)}</button><nav aria-label="${text("nav.main")}">${navLink("home", "/", "nav.home")}${navLink("node", "/download/", "nav.node")}${navLink("ports", "/ohos-npm-ports/", "nav.ports")}<div class="nav-controls"><div class="language-select"><button id="language" class="language-button" aria-label="${text("action.language")}" title="${text("action.language")}" aria-haspopup="menu" aria-expanded="false" aria-controls="language-menu">${iconSvg(languageIconPaths, "language-icon")}</button></div><button id="theme" class="icon-button" aria-label="${text("action.theme")}" title="${text("action.theme")}">${iconSvg(sunIconPaths, "theme-light-only")}${iconSvg(moonIconPaths, "theme-dark-only")}</button><a class="icon-button nav-github" href="https://github.com/ohos-node" aria-label="GitHub" title="GitHub"><img class="theme-light-only" src="/github-mark.svg" width="22" height="22" alt=""><img class="theme-dark-only" src="/github-mark-white.svg" width="22" height="22" alt=""></a></div></nav></div></header>`;
}

function staticFooter(locale) {
  const text = (key) => translate(locale, key);
  return `<footer class="site-footer"><div class="shell footer"><nav class="footer-links" aria-label="${text("footer.documents")}">${link(nodeGuideUrl(locale), text("footer.nodeGuide"))} ${link(portDoc("user/usage.md", locale), text("footer.portUsage"))} ${link(portDoc("contributor/porting-guide.md", locale), text("footer.portingGuide"))}</nav></div></footer>`;
}

function staticDownloadMethods(locale, release) {
  const commands = createInstallMethods(release.version, release.architectures[0] || defaultArch);
  return installMethodOrder
    .map((method) => {
      const label = ["nvm", "fnm"].includes(method)
        ? method
        : translate(locale, `node.${method}Tab`);
      const link = installMethodLinks[method];
      return `<section class="static-install-method"><h3>${label}</h3><pre id="${method === "dist" ? "dist-command" : `install-${method}`}">${escapeHtml(commands[method])}</pre><p>${translate(locale, `node.${method}Note`)} <a href="${link.url}">${translate(locale, link.label)} ↗</a></p></section>`;
    })
    .join("");
}

export function renderHome(locale = "en") {
  const text = (key) => translate(locale, key);
  return `<main id="main" class="home-main static-home"><section class="shell home-hero"><div class="home-hero-copy"><h1>${text("home.title")}<br><span class="gradient-text">${text("home.titleAccent")}</span></h1><p class="home-hero-description">${text("home.description")}</p><div class="hero-actions"><a class="button primary" href="/download/">${text("home.primary")} ${actionIconSvg(arrowDownPaths)}</a><a class="button secondary" href="/ohos-npm-ports/">${text("home.secondary")}</a></div></div></section></main>`;
}

export function renderNode(locale = "en", release = fallbackRelease) {
  const text = (key) => translate(locale, key);
  return `<main id="main" class="node-main"><section class="shell node-intro"><h1>${text("node.title")}</h1><p>${text("node.description")}</p></section><section class="shell node-static-download"><div class="static-install-methods">${staticDownloadMethods(locale, release)}</div></section></main>`;
}

export function renderCatalog(packages, base = "/ohos-npm-ports/", locale = "en") {
  const text = (key) => translate(locale, key);
  return `<main id="main" class="shell static-content"><h1>${text("ports.staticTitle")}</h1><p>${text("ports.staticDescription")}</p><p class="architecture-note">${text("ports.architecture")}</p><ul>${packages
    .map(enrichPackage)
    .filter((p) => p.kind !== "platform")
    .map(
      (p) =>
        `<li><a href="${base}packages/${encodeURIComponent(p.shortName)}/">${escapeHtml(p.upstream || p.shortName)}</a> · ${escapeHtml(p.version)}<p class="upstream">↳ ${escapeHtml(p.name)}</p><p>${escapeHtml(p.description)}</p></li>`,
    )
    .join("")}</ul></main>`;
}

export function renderPackage(source, base = "/ohos-npm-ports/", locale = "en") {
  const p = enrichPackage(source);
  const text = (key, params) => translate(locale, key, params);
  const renderGuide = (manager, mode) => {
    const g = installGuide(p, { manager, mode, locale });
    return `<p>${escapeHtml(g.file)}</p><pre tabindex="0">${escapeHtml(g.code || g.note)}</pre>${g.code ? `<p>${escapeHtml(g.note)}</p>` : ""}`;
  };
  const primary = renderGuide("npm", "alias");
  const alternatives = installGuide(p, { locale }).code
    ? `<details class="detail-disclosure"><summary>${text("detail.otherModes")}</summary>${Object.entries(
        installModes,
      )
        .map(([mode, label]) => {
          const groups = managerGroups(mode);
          if (!groups.length)
            return `<details><summary>${label}</summary>${renderGuide("npm", mode)}</details>`;
          return groups
            .filter((group) => mode !== "alias" || group.key !== "npm")
            .map(
              (group) =>
                `<details><summary>${label} · ${group.label}</summary>${renderGuide(group.key, mode)}</details>`,
            )
            .join("");
        })
        .join("")}</details>`
    : "";
  const notes = (p.notes || []).filter((n) => !n.version || n.version === p.version);
  const warnings = `${p.deprecated ? `<p class="warning">${text("detail.deprecated", { message: escapeHtml(p.deprecated) })}</p>` : ""}${notes.map((n) => `<p class="warning">${escapeHtml(n.text)} ${link(n.url, text("detail.source"))}</p>`).join("")}${p.kind === "platform" ? `<p class="warning">${text("detail.staticPlatform")}${p.entry ? ` <a href="${base}packages/${encodeURIComponent(p.entry.replace("@ohos-npm-ports/", ""))}/">${text("detail.staticEntry", { name: p.entry })}</a>` : text("detail.staticNoEntry")}</p>` : ""}`;
  return `<main id="main" class="shell static-content"><nav><a href="${base}">${text("detail.staticBack")}</a> · <a href="${base}?package=${encodeURIComponent(p.name)}">${text("detail.staticInteractive")}</a></nav><h1>${escapeHtml(p.shortName)}</h1><p>${escapeHtml(p.description)}</p><p>${escapeHtml(p.version)}</p><p>${link(`https://www.npmjs.com/package/${p.name}`, text("detail.npmPackage"))} ${p.upstream ? link(`https://www.npmjs.com/package/${p.upstream}`, text("detail.upstreamPackage")) : ""}${buildFilesUrl(p) ? ` ${link(buildFilesUrl(p), text("detail.buildFiles"))}` : ""}</p>${warnings}<h2>${text("detail.install")}</h2>${primary}${alternatives}</main>`;
}

async function writePage(outDir, path, html) {
  const directory = join(outDir, path);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "index.html"), html);
}

export async function generateStatic({
  outDir,
  base = "/ohos-npm-ports/",
  siteOrigin = "https://ohos-node.com",
  target = "all",
}) {
  if (base === "/") throw new Error("The unified site requires a dedicated catalog base path");
  if (!["all", "download"].includes(target)) throw new Error(`Unknown build target: ${target}`);
  const catalogDirectory = join(outDir, base.replace(/^\/+|\/+$/g, ""));
  const data =
    target === "download"
      ? { packages: [] }
      : JSON.parse(await readFile(join(catalogDirectory, "data.json"), "utf8"));
  let defaultRelease = fallbackRelease;
  try {
    const snapshot = JSON.parse(await readFile(join(outDir, "download", "releases.json"), "utf8"));
    if (snapshot.dist?.length) defaultRelease = snapshot.dist[0];
    else if (target === "download") throw new Error("Release snapshot is incomplete");
  } catch (error) {
    if (target === "download")
      throw new Error("Download build requires a complete releases.json", { cause: error });
  }
  const template = await readFile(join(outDir, "index.html"), "utf8");
  const page = (content, meta, locale = "en") =>
    template
      .replace(/<title>[\s\S]*?<\/title>/, "")
      .replace(/<meta\s+name="description"[\s\S]*?>/, "")
      .replace("</head>", `${pageMetadata({ ...meta, siteOrigin })}</head>`)
      .replace(
        '<div id="app"></div>',
        `<div id="app">${staticHeader(meta.base || base, locale)}${content}${meta.base === "/" ? staticFooter(locale) : ""}</div>`,
      )
      .replace(/<noscript[\s\S]*?<\/noscript>/, "");

  await writeFile(
    join(outDir, "index.html"),
    page(renderHome(), {
      title: "ohos-node · Node.js for OpenHarmony",
      description: translate("en", "home.description"),
      base: "/",
    }),
  );

  await writePage(
    outDir,
    "download",
    page(renderNode("en", defaultRelease), {
      title: translate("en", "node.pageTitle"),
      description: translate("en", "node.description"),
      base: "/download/",
    }),
  );
  if (target === "download") return;

  const catalogHtml = page(renderCatalog(data.packages, base), {
    title: translate("en", "ports.pageTitle"),
    description: translate("en", "ports.staticMeta"),
    base,
  });
  await writePage(outDir, base.replace(/^\/+|\/+$/g, ""), catalogHtml);

  const rootUrls = [
    new URL("/", siteOrigin).href,
    new URL("/download/", siteOrigin).href,
    new URL(base, siteOrigin).href,
  ];
  const catalogUrls = [new URL(base, siteOrigin).href];
  for (const p of data.packages) {
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(p.shortName))
      throw Error(`Unsafe package path: ${p.shortName}`);
    const path = `packages/${p.shortName}/`;
    const html = page(renderPackage(p, base), {
      title: `${p.shortName} · ${translate("en", "detail.staticMeta")}`,
      description: p.description,
      base,
      path,
    });
    await writePage(outDir, `${base.replace(/^\/+|\/+$/g, "")}/${path}`, html);
    const url = new URL(`${base}${path}`, siteOrigin).href;
    rootUrls.push(url);
    catalogUrls.push(url);
  }

  const sitemap = (urls) =>
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((url) => `<url><loc>${escapeHtml(url)}</loc></url>`).join("")}</urlset>`;
  await writeFile(join(outDir, "sitemap.xml"), sitemap(rootUrls));
  await writeFile(join(catalogDirectory, "sitemap.xml"), sitemap(catalogUrls));
  const robots = `User-agent: *\nAllow: /\nSitemap: ${new URL("sitemap.xml", siteOrigin).href}\n`;
  await writeFile(join(outDir, "robots.txt"), robots);
  await writeFile(join(catalogDirectory, "robots.txt"), robots);
}
