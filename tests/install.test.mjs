import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import {
  createInstallMethods,
  installMethodLinks,
  installMethodOrder,
  installMethods,
} from "../src/install.mjs";
import { fetchReleaseMetadata } from "../scripts/sync-releases.mjs";
import { escapeHtml, renderHome, renderNode } from "../scripts/static-pages.mjs";

test("dist is the primary download channel and includes the complete file URL", () => {
  assert.deepEqual(installMethodOrder, ["dist", "github", "nvm", "fnm"]);
  const lines = installMethods.dist.split("\n");
  assert.equal(lines[0], "VERSION=v26.15.0");
  assert.equal(lines[1], "ARCH=arm64");
  assert.equal(
    lines[2],
    'curl -fLO "https://ohos-node.com/dist/$VERSION/node-$VERSION-openharmony-$ARCH.tar.gz"',
  );
  assert.equal(lines[3], 'tar -zxf "node-$VERSION-openharmony-$ARCH.tar.gz"');
  assert.equal(lines[4], 'export PATH="$PWD/node-$VERSION-openharmony-$ARCH/bin:$PATH"');
  assert.ok(!lines[4].includes("realpath"));
});

test("GitHub Releases provides the same artifact with a complete URL", () => {
  assert.ok(
    installMethods.github.includes(
      "https://github.com/ohos-node/ohos-node/releases/download/$VERSION/node-$VERSION-openharmony-$ARCH.tar.gz",
    ),
  );
  assert.equal(installMethods.github.split("\n")[1], "ARCH=arm64");
  assert.equal(installMethods.github.split("\n")[3], installMethods.dist.split("\n")[3]);
  assert.equal(installMethods.github.split("\n")[4], installMethods.dist.split("\n")[4]);
});

test("version managers configure the mirror and expose their prerequisites", () => {
  assert.deepEqual(installMethods.nvm.split("\n"), [
    "export NVM_NODEJS_ORG_MIRROR=https://ohos-node.com/dist",
    "nvm install 26",
  ]);
  assert.deepEqual(installMethods.fnm.split("\n"), [
    "export FNM_NODE_DIST_MIRROR=https://ohos-node.com/dist",
    "fnm install 26",
  ]);
  assert.equal(installMethodLinks.nvm.url, "https://github.com/nvm-sh/nvm");
  assert.equal(installMethodLinks.fnm.url, "https://atomgit.com/Harmonybrew");
});

test("static home links to the dedicated download page without duplicating it", () => {
  const html = renderHome();
  assert.ok(html.includes("Node.js for<br><span"));
  assert.ok(html.includes('href="/download/">Download Node.js'));
  assert.ok(!html.includes("dist-section"));
  assert.ok(!html.includes("runtime-command"));
  assert.ok(!html.includes("architecture-tags"));
  assert.ok(!html.includes("footer-links"));
  assert.ok(!html.includes("project-card"));
  assert.ok(!html.includes("steps-section"));
  assert.ok(!html.includes("hero-note"));
});

test("static Node.js page presents every download channel", () => {
  const html = renderNode();
  assert.ok(html.includes("Download Node.js"));
  for (const method of installMethodOrder)
    assert.ok(html.includes(escapeHtml(installMethods[method])), method);
  const snapshotHtml = renderNode("en", { version: "v24.24.0", architectures: ["x64"] });
  assert.ok(snapshotHtml.includes("VERSION=v24.24.0"));
  assert.ok(snapshotHtml.includes("ARCH=x64"));
  assert.ok(!snapshotHtml.includes("VERSION=v26.15.0"));
});

test("custom versions and architectures update every install command", () => {
  const methods = createInstallMethods("v24.24.0", "x64");
  assert.ok(methods.dist.startsWith("VERSION=v24.24.0\nARCH=x64\n"));
  assert.ok(methods.github.includes("node-$VERSION-openharmony-$ARCH.tar.gz"));
  assert.equal(methods.nvm.split("\n")[1], "nvm install 24");
  assert.equal(methods.fnm.split("\n")[1], "fnm install 24");
  assert.ok(!methods.dist.includes("v26.15.0"));
  assert.ok(!methods.dist.includes("arm64"));
});

test("release metadata selects the latest release per major with real architectures", async () => {
  const assets = (version) =>
    ["arm64", "x64"].map((arch) => ({
      name: `node-${version}-openharmony-${arch}.tar.gz`,
    }));
  const releases = await fetchReleaseMetadata({
    now: () => Date.parse("2026-12-15T00:00:00Z"),
    fetcher: async (url, options) => {
      assert.equal(options.cache, "no-store");
      if (url.includes("schedule.json"))
        return {
          ok: true,
          json: async () => ({
            v26: { lts: "2026-10-28", end: "2029-04-30" },
            v25: { start: "2025-10-15", end: "2026-06-01" },
            v24: { lts: "2025-10-28", end: "2028-04-30" },
            v22: { lts: "2024-10-29", end: "2027-04-30" },
          }),
        };
      if (url.includes("index.tab"))
        return {
          ok: true,
          text: async () =>
            "version\tdate\tfiles\nv26.13.1\t2026-11-10\topenharmony-arm64\nv25.9.0\t2026-03-31\topenharmony-arm64\n",
        };
      return {
        ok: true,
        json: async () => [
          {
            tag_name: "v26.15.0",
            published_at: "2026-12-14T11:23:17Z",
            assets: assets("v26.15.0"),
          },
          { tag_name: "v25.9.0", published_at: "2026-03-31T00:00:00Z", assets: assets("v25.9.0") },
        ],
      };
    },
  });
  assert.deepEqual(
    releases.dist.map((release) => release.version),
    ["v26.13.1", "v25.9.0"],
  );
  assert.deepEqual(
    releases.github.map((release) => release.version),
    ["v26.15.0", "v25.9.0"],
  );
  assert.deepEqual(releases.dist[0].architectures, ["arm64"]);
  assert.deepEqual(releases.github[0].architectures, ["arm64", "x64"]);
  assert.equal(releases.dist[0].support, "LTS");
  assert.equal(releases.github[0].support, "LTS");
  assert.equal(releases.github[1].support, "EOL");
});

test("release metadata failures stop snapshot generation", async () => {
  await assert.rejects(
    fetchReleaseMetadata({
      fetcher: async () => {
        throw new Error("offline");
      },
    }),
    /offline/,
  );
});

test("incomplete release metadata is rejected instead of publishing a fallback", async () => {
  await assert.rejects(
    fetchReleaseMetadata({
      fetcher: async (url) => ({
        ok: true,
        text: async () => "version\tdate\tfiles\n",
        json: async () => (url.includes("schedule.json") ? {} : []),
      }),
    }),
    /Release metadata is incomplete/,
  );
});

test("GitHub API authentication is scoped to api.github.com", async () => {
  const previousToken = process.env.GITHUB_TOKEN;
  const authorization = [];
  try {
    process.env.GITHUB_TOKEN = "test-token";
    await fetchReleaseMetadata({
      fetcher: async (url, options) => {
        authorization.push([url, options.headers?.Authorization]);
        if (url.includes("index.tab"))
          return {
            ok: true,
            text: async () => "version\tdate\tfiles\nv26.15.0\t2026-12-14\topenharmony-arm64\n",
          };
        if (url.includes("schedule.json")) return { ok: true, json: async () => ({}) };
        return {
          ok: true,
          json: async () => [
            {
              tag_name: "v26.15.0",
              published_at: "2026-12-14T11:23:17Z",
              assets: [{ name: "node-v26.15.0-openharmony-arm64.tar.gz" }],
            },
          ],
        };
      },
    });
  } finally {
    if (previousToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = previousToken;
  }
  assert.deepEqual(
    authorization.find(([url]) => url.includes("api.github.com"))[1],
    "Bearer test-token",
  );
  assert.equal(
    authorization.find(([url]) => url.includes("raw.githubusercontent.com"))[1],
    undefined,
  );
  assert.equal(authorization.find(([url]) => url.includes("ohos-node.com/dist"))[1], undefined);
});
