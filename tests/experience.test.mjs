import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import {
  installGuide,
  enrichPackage,
  buildFilesUrl,
  searchPackages,
  readRoute,
  routeUrl,
} from "../src/catalog.mjs";
test("build links use only valid directories in the ports repository", () => {
  assert.equal(
    buildFilesUrl({ directories: ["ports/s/sqlite3"] }),
    "https://github.com/ohos-node/ohos-npm-ports/tree/main/ports/s/sqlite3",
  );
  assert.equal(buildFilesUrl({ directories: ["https://example.org"] }), "");
  assert.equal(buildFilesUrl({}), "");
});

const pkg = {
  name: "@ohos-npm-ports/sqlite3",
  shortName: "sqlite3",
  upstream: "sqlite3",
  description: "Database bindings for SQLite",
  version: "5.1.7-7",
  status: "active",
  versions: [{ version: "5.1.7-7" }],
};
test("package managers receive pinned, correctly located direct and indirect instructions", () => {
  for (const manager of ["npm", "pnpm", "bun"]) {
    const direct = installGuide(pkg, { manager });
    assert.match(direct.code, /sqlite3@npm:@ohos-npm-ports\/sqlite3@5.1.7-7/);
    const indirect = installGuide(pkg, { manager, mode: "overrides" });
    assert.equal(indirect.file, manager === "pnpm" ? "pnpm-workspace.yaml" : "package.json");
    if (manager === "pnpm") assert.match(indirect.code, /overrides:\n  "sqlite3": "npm:/);
    else
      assert.equal(
        JSON.parse(indirect.code).overrides.sqlite3,
        "npm:@ohos-npm-ports/sqlite3@5.1.7-7",
      );
  }
});
test("unknown platforms do not invent an upstream or install command", () => {
  const platform = enrichPackage({ name: "@ohos-npm-ports/unknown-openharmony-arm64" });
  assert.equal(platform.kind, "platform");
  assert.equal(installGuide(platform).code, null);
  const unknown = enrichPackage({ name: "@ohos-npm-ports/new-port" });
  assert.equal(unknown.kind, "entry");
  assert.equal(unknown.upstream, undefined);
});
test("package metadata and npm descriptions support search", () => {
  const current = enrichPackage(pkg);
  assert.equal(current.kind, "entry");
  assert.equal(Object.hasOwn(current, "keywords"), false);
  assert.ok(searchPackages([current], { query: "database" }).length);
  assert.equal(searchPackages([current], { query: "数据库" }).length, 0);
  const platform = enrichPackage({ name: "@ohos-npm-ports/tailwindcss-oxide-openharmony-arm64" });
  assert.equal(platform.entry, undefined);
  assert.equal(searchPackages([current, platform], {}).length, 1);
  assert.equal(searchPackages([current, platform], { query: "tailwind" }).length, 1);
});
test("routes preserve context and explicit versions", () => {
  const state = readRoute(
    "https://example.org/?package=sqlite3&version=missing&manager=pnpm&q=database&status=active",
  );
  assert.equal(state.version, "missing");
  assert.equal(state.manager, "pnpm");
  const url = routeUrl(state, "https://example.org/repo/");
  assert.equal(readRoute(url).query, "database");
  assert.equal(readRoute(url).version, "missing");
  assert.equal(readRoute("https://example.org/?manager=garbage").manager, "npm");
});
test("pagination routes preserve valid pages and normalize malformed pages", () => {
  const state = readRoute("https://example.org/?page=3");
  assert.equal(state.page, 3);
  assert.equal(readRoute(routeUrl(state, "https://example.org/")).page, 3);
  assert.equal(readRoute("https://example.org/?page=0").page, 1);
  assert.equal(readRoute("https://example.org/?page=-2").page, 1);
  assert.equal(readRoute("https://example.org/?page=invalid").page, 1);
});

test("malformed percent encoded paths fall back safely", () => {
  assert.equal(readRoute("https://example.org/packages/%ZZ/").package, "");
});

test("platform packages are revealed only by a query", () => {
  const current = enrichPackage(pkg);
  const platform = enrichPackage({ name: "@ohos-npm-ports/tailwindcss-oxide-openharmony-arm64" });
  assert.deepEqual(searchPackages([current, platform]), [current]);
  assert.deepEqual(searchPackages([current, platform], { query: "database" }), [current]);
  assert.deepEqual(searchPackages([current, platform], { query: "tailwind" }), [platform]);
  assert.equal(installGuide(platform).code, null);
});

test("all three install modes support npm, pnpm and bun without duplicating shared configuration", async () => {
  const { managerGroups } = await import("../src/catalog.mjs");
  for (const manager of ["npm", "pnpm", "bun"]) {
    assert.match(
      installGuide(pkg, { mode: "alias", manager }).code,
      new RegExp(`^${manager === "npm" ? "npm install" : `${manager} add`} sqlite3@npm:`),
    );
    const dependencies = installGuide(pkg, { mode: "dependencies", manager });
    assert.equal(dependencies.file, "package.json");
    assert.equal(
      JSON.parse(dependencies.code).dependencies.sqlite3,
      "npm:@ohos-npm-ports/sqlite3@5.1.7-7",
    );
    const overrides = installGuide(pkg, { mode: "overrides", manager });
    assert.equal(overrides.file, manager === "pnpm" ? "pnpm-workspace.yaml" : "package.json");
  }
  assert.deepEqual(
    installGuide(pkg, { mode: "dependencies", manager: "npm" }),
    installGuide(pkg, { mode: "dependencies", manager: "bun" }),
  );
  assert.deepEqual(
    installGuide(pkg, { mode: "overrides", manager: "npm" }),
    installGuide(pkg, { mode: "overrides", manager: "bun" }),
  );
  assert.equal(managerGroups("dependencies").length, 0);
  assert.deepEqual(
    managerGroups("alias").map((g) => g.label),
    ["npm", "pnpm", "bun"],
  );
  assert.deepEqual(
    managerGroups("overrides").map((g) => g.label),
    ["npm / bun", "pnpm"],
  );
});
test("platform and manual installation guards apply to every install mode", () => {
  for (const mode of ["alias", "dependencies", "overrides"]) {
    assert.equal(
      installGuide(enrichPackage({ name: "@ohos-npm-ports/typescript-openharmony-arm64" }), {
        mode,
      }).code,
      null,
    );
    assert.equal(
      installGuide(
        enrichPackage({ name: "@ohos-npm-ports/prisma-engines", installPolicy: "manual" }),
        {
          mode,
        },
      ).code,
      null,
    );
  }
});
