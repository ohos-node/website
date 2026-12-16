import { translate } from "./i18n.mjs";

export const PAGE_SIZE = 10;
export const installModes = {
  alias: "npm alias",
  dependencies: "dependencies",
  overrides: "overrides",
};
export function managerGroups(mode) {
  if (mode === "dependencies") return [];
  return mode === "overrides"
    ? [
        { key: "npm", label: "npm / bun", members: ["npm", "bun"] },
        { key: "pnpm", label: "pnpm", members: ["pnpm"] },
      ]
    : ["npm", "pnpm", "bun"].map((name) => ({ key: name, label: name, members: [name] }));
}
export const statusLabels = {
  active: "status.active",
  deprecated: "status.deprecated",
  untagged: "status.untagged",
};
export const filterStatusLabels = {
  all: "status.all",
  active: statusLabels.active,
  deprecated: statusLabels.deprecated,
};
export function enrichPackage(pkg) {
  const enriched = {
    kind: /(?:openharmony-arm64|linux-arm64-ohos)$/.test(pkg.name) ? "platform" : "entry",
    notes: [],
    ...pkg,
  };
  delete enriched.keywords;
  return enriched;
}
export function buildFilesUrl(pkg) {
  const directory = pkg.directories?.find((path) =>
    /^ports\/[a-zA-Z0-9][a-zA-Z0-9._/@-]*$/.test(path),
  );
  if (!directory) return "";
  const path = directory.split("/").map(encodeURIComponent).join("/");
  return `https://github.com/ohos-node/ohos-npm-ports/tree/main/${path}`;
}

export function installGuide(
  pkg,
  { manager = "npm", mode = "alias", version = pkg.version, locale = "en" } = {},
) {
  const text = (key) => translate(locale, key);
  if (pkg.installPolicy === "manual")
    return {
      file: null,
      code: null,
      note: text("guide.manual"),
    };
  if (pkg.kind === "platform")
    return {
      file: null,
      code: null,
      note: text(pkg.entry ? "guide.platformEntry" : "guide.platformUnknown"),
    };
  if (!version || !pkg.versions?.some((v) => v.version === version))
    return { file: null, code: null, note: text("guide.versionMissing") };
  const spec = `${pkg.name}@${version}`;
  if (mode === "alias")
    return {
      file: text("guide.terminal"),
      code: `${manager === "npm" ? "npm install" : `${manager} add`} ${pkg.upstream ? `${pkg.upstream}@npm:` : ""}${spec}`,
      note: text(pkg.upstream ? "guide.alias" : "guide.aliasUnknown"),
    };
  if (!pkg.upstream) return { file: null, code: null, note: text("guide.aliasUnknown") };
  const target = `npm:${spec}`;
  if (mode === "dependencies")
    return {
      file: "package.json",
      code: JSON.stringify({ dependencies: { [pkg.upstream]: target } }, null, 2),
      note: text("guide.dependencies"),
    };
  return {
    file: manager === "pnpm" ? "pnpm-workspace.yaml" : "package.json",
    code:
      manager === "pnpm"
        ? `overrides:\n  ${JSON.stringify(pkg.upstream)}: ${JSON.stringify(target)}`
        : JSON.stringify({ overrides: { [pkg.upstream]: target } }, null, 2),
    note: text(manager === "pnpm" ? "guide.overridesPnpm" : "guide.overrides"),
  };
}

export function searchPackages(packages, { query = "", status = "all" } = {}) {
  const q = query.trim().toLowerCase();
  return packages
    .filter((p) => (status === "all" || p.status === status) && (q || p.kind !== "platform"))
    .map((pkg) => ({
      pkg,
      rank: q
        ? [pkg.name, pkg.upstream, pkg.description].findIndex((t) => t?.toLowerCase().includes(q))
        : 0,
    }))
    .filter((x) => x.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.pkg);
}
const allow = (value, values, fallback) => (values.includes(value) ? value : fallback);
export function readRoute(input) {
  const url = new URL(input),
    p = url.searchParams;
  const path = url.pathname.match(/\/packages\/([^/]+)\/?$/);
  let pathName = "";
  try {
    pathName = path ? decodeURIComponent(path[1]) : "";
  } catch {
    /* malformed URLs fall back to catalog */
  }
  return {
    package: p.get("package") || pathName,
    version: p.get("version") || "",
    manager: allow(p.get("manager"), ["npm", "pnpm", "bun"], "npm"),
    mode: allow(p.get("mode"), Object.keys(installModes), "alias"),
    query: p.get("q") || "",
    status: allow(p.get("status"), Object.keys(filterStatusLabels), "all"),
    page: Math.max(1, Number.parseInt(p.get("page") || "1", 10) || 1),
  };
}
export function routeUrl(state, base) {
  const url = new URL(base);
  const defaults = {
    manager: "npm",
    mode: "alias",
    status: "all",
    page: 1,
  };
  for (const [key, alias] of Object.entries({
    package: "package",
    version: "version",
    manager: "manager",
    mode: "mode",
    query: "q",
    status: "status",
    page: "page",
  })) {
    if (state[key] && state[key] !== defaults[key]) url.searchParams.set(alias, state[key]);
    else url.searchParams.delete(alias);
  }
  return url;
}
