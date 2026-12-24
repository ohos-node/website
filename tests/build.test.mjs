import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, test } from "vite-plus/test";
import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { syncData, discoverSources, listLatestPackages } from "../scripts/sync.mjs";
import { generateStatic } from "../scripts/static-pages.mjs";
let portsRoot;
beforeAll(async () => {
  portsRoot = await mkdtemp(join(tmpdir(), "catalog-ports-"));
  await mkdir(join(portsRoot, "bufferutil/1"), { recursive: true });
  await writeFile(join(portsRoot, "bufferutil/1/build.sh"), "echo @ohos-npm-ports/bufferutil\n");
});
afterAll(async () => {
  if (portsRoot) await rm(portsRoot, { recursive: true, force: true });
});
test("source discovery keeps scoped upstream names and platform packages separate", async () => {
  const root = await mkdtemp(join(tmpdir(), "catalog-sources-"));
  try {
    await mkdir(join(root, "original-tool/1.0.0/patchs"), { recursive: true });
    await writeFile(
      join(root, "original-tool/1.0.0/patchs/0001.patch"),
      '-  "name": "@original/tool",\n+  "name": "@ohos-npm-ports/original-tool",\n+ "@ohos-npm-ports/original-tool-openharmony-arm64": "1.0.0-1"',
    );
    await mkdir(join(root, "aaa-consumer/1.0.0"), { recursive: true });
    await writeFile(
      join(root, "aaa-consumer/1.0.0/build.sh"),
      "npm install @ohos-npm-ports/original-tool",
    );
    const sources = await discoverSources(root);
    assert.equal(sources.get("@ohos-npm-ports/original-tool").upstream, "@original/tool");
    assert.equal(sources.get("@ohos-npm-ports/original-tool-openharmony-arm64").upstream, null);
    assert.deepEqual(sources.get("@ohos-npm-ports/original-tool").directories, [
      "ports/original-tool/1.0.0",
      "ports/aaa-consumer/1.0.0",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("source discovery reads upstream names from NPMBUILD in the bucketed layout", async () => {
  const root = await mkdtemp(join(tmpdir(), "catalog-sources-"));
  try {
    await mkdir(join(root, "s/sqlite3"), { recursive: true });
    await writeFile(
      join(root, "s/sqlite3/NPMBUILD"),
      '#!/usr/bin/env bash\npkgname="sqlite3"\nupstream="sqlite3"\nversion="5.1.7"\n',
    );
    await mkdir(join(root, "d/datadog-pprof"), { recursive: true });
    await writeFile(
      join(root, "d/datadog-pprof/NPMBUILD"),
      'pkgname="datadog-pprof"\nupstream="@datadog/pprof"\n',
    );
    await mkdir(join(root, "l/lightningcss@1.32"), { recursive: true });
    await writeFile(
      join(root, "l/lightningcss@1.32/NPMBUILD"),
      'pkgname="lightningcss"\nupstream="lightningcss"\n',
    );
    await mkdir(join(root, "l/lightningcss"), { recursive: true });
    await writeFile(
      join(root, "l/lightningcss/NPMBUILD"),
      'pkgname="lightningcss"\nupstream="lightningcss"\n',
    );
    const sources = await discoverSources(root);
    assert.equal(sources.get("@ohos-npm-ports/sqlite3").upstream, "sqlite3");
    assert.equal(sources.get("@ohos-npm-ports/datadog-pprof").upstream, "@datadog/pprof");
    assert.deepEqual(sources.get("@ohos-npm-ports/sqlite3").directories, ["ports/s/sqlite3"]);
    assert.deepEqual(sources.get("@ohos-npm-ports/lightningcss").directories, [
      "ports/l/lightningcss",
      "ports/l/lightningcss@1.32",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("data sync emits only confirmed published metadata", async () => {
  const output = await mkdtemp(join(tmpdir(), "catalog-build-"));
  try {
    await syncData({
      output,
      portsRoot: portsRoot,
      fetchOrg: async () => [],
      fetchMetadata: async (name) =>
        name.endsWith("/bufferutil")
          ? {
              name,
              "dist-tags": { latest: "4.0.9-7" },
              versions: { "4.0.9-7": {} },
            }
          : null,
    });
    const data = JSON.parse(await readFile(join(output, "data.json"), "utf8"));
    assert.equal(data.packages.length, 1);
    assert.equal(data.packages[0].name, "@ohos-npm-ports/bufferutil");
    assert.deepEqual(await readdir(output), ["data.json"]);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});
test("registry failures stop deployment rather than silently dropping packages", async () => {
  await assert.rejects(
    syncData({
      mode: "full",
      portsRoot: portsRoot,
      fetchOrg: async () => [],
      fetchMetadata: async () => {
        throw new Error("registry unavailable");
      },
    }),
    /registry unavailable/,
  );
});

const published = (name, maintainers) => ({
  name,
  maintainers: maintainers.map((n) => ({ name: n })),
  "dist-tags": { latest: "1.0.0-1" },
  versions: { "1.0.0-1": {} },
});
test("org listing adds packages outside ports/ and records the maintainers", async () => {
  const output = await mkdtemp(join(tmpdir(), "catalog-build-"));
  try {
    await syncData({
      output,
      portsRoot: portsRoot,
      fetchOrg: async () => [
        "@ohos-npm-ports/bufferutil",
        "@ohos-npm-ports/pnpm-openharmony-arm64",
      ],
      fetchMetadata: async (name) =>
        published(name, name.endsWith("/bufferutil") ? ["zed", "hqzing"] : ["hqzing", "amy"]),
    });
    const data = JSON.parse(await readFile(join(output, "data.json"), "utf8"));
    assert.deepEqual(
      data.packages.map((p) => p.name),
      ["@ohos-npm-ports/bufferutil", "@ohos-npm-ports/pnpm-openharmony-arm64"],
    );
    const extra = data.packages[1];
    assert.equal(extra.upstream, null);
    assert.deepEqual(extra.directories, []);
    assert.deepEqual(data.maintainers, ["amy", "hqzing", "zed"]);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});
test("org listing failure falls back to ports/ and does not fail the build", async () => {
  const output = await mkdtemp(join(tmpdir(), "catalog-build-"));
  try {
    await syncData({
      output,
      portsRoot: portsRoot,
      fetchOrg: async () => {
        throw new Error("org unavailable");
      },
      fetchMetadata: async (name) =>
        name.endsWith("/bufferutil") ? published(name, ["hqzing"]) : null,
    });
    const data = JSON.parse(await readFile(join(output, "data.json"), "utf8"));
    assert.equal(data.packages.length, 1);
    assert.deepEqual(data.maintainers, ["hqzing"]);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test("incremental sync reuses unchanged snapshots and fetches only changed packages", async () => {
  const output = await mkdtemp(join(tmpdir(), "catalog-build-"));
  const org = ["@ohos-npm-ports/bufferutil", "@ohos-npm-ports/extra"];
  try {
    await syncData({
      mode: "full",
      output,
      portsRoot: portsRoot,
      fetchOrg: async () => org,
      fetchMetadata: async (name) => published(name, ["hqzing"]),
    });
    const unchanged = await syncData({
      output,
      portsRoot: portsRoot,
      fetchOrg: async () => org,
      fetchLatest: async () => new Map(org.map((name) => [name, { name, version: "1.0.0-1" }])),
      fetchMetadata: async () => {
        throw new Error("unchanged packages must not be fetched");
      },
    });
    assert.equal(unchanged.fullMetadataRequests, 0);
    assert.equal(unchanged.reused, 2);
    const calls = [];
    const changed = await syncData({
      output,
      portsRoot: portsRoot,
      fetchOrg: async () => org,
      fetchLatest: async () =>
        new Map([
          [org[0], { name: org[0], version: "1.0.0-1" }],
          [org[1], { name: org[1], version: "2.0.0-1" }],
        ]),
      fetchMetadata: async (name) => {
        calls.push(name);
        return {
          ...published(name, ["hqzing"]),
          "dist-tags": { latest: "2.0.0-1" },
          versions: { "2.0.0-1": {}, "1.0.0-1": {} },
        };
      },
    });
    assert.deepEqual(calls, [org[1]]);
    assert.equal(changed.fullMetadataRequests, 1);
    assert.equal(changed.reused, 1);
    const data = JSON.parse(await readFile(join(output, "data.json"), "utf8"));
    assert.equal(data.packages.find((pkg) => pkg.name === org[1]).version, "2.0.0-1");
    const preserved = await syncData({
      output,
      portsRoot: portsRoot,
      fetchOrg: async () => {
        throw new Error("org unavailable");
      },
      fetchLatest: async () =>
        new Map([
          [org[0], { name: org[0], version: "1.0.0-1" }],
          [org[1], { name: org[1], version: "2.0.0-1" }],
        ]),
      fetchMetadata: async () => {
        throw new Error("preserved packages must not be fetched");
      },
    });
    assert.equal(preserved.reused, 2);
    assert.equal(preserved.published, 2);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test("lightweight checks paginate 1000 packages in four registry requests", async () => {
  const offsets = [];
  const latest = await listLatestPackages({
    maintainers: ["hqzing"],
    fetcher: async (url) => {
      const from = Number(new URL(url).searchParams.get("from"));
      offsets.push(from);
      return {
        ok: true,
        json: async () => ({
          total: 1000,
          objects: Array.from({ length: 250 }, (_, index) => ({
            package: {
              name: `@ohos-npm-ports/package-${from + index}`,
              version: "1.0.0-1",
            },
          })),
        }),
      };
    },
  });
  assert.equal(latest.size, 1000);
  assert.deepEqual(offsets, [0, 250, 500, 750]);
});

test("metadata requests honor Retry-After on rate limiting", async () => {
  const output = await mkdtemp(join(tmpdir(), "catalog-build-"));
  const waits = [];
  try {
    const result = await syncData({
      output,
      portsRoot: portsRoot,
      fetchOrg: async () => [],
      sleep: async (ms) => waits.push(ms),
      fetcher: async () => {
        if (!waits.length) return { ok: false, status: 429, headers: { get: () => "2" } };
        return {
          ok: true,
          json: async () => published("@ohos-npm-ports/bufferutil", ["hqzing"]),
        };
      },
    });
    assert.equal(result.fullMetadataRequests, 1);
    assert.deepEqual(waits, [2000]);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test("download-only static builds use releases without requiring catalog data", async () => {
  const output = await mkdtemp(join(tmpdir(), "download-build-"));
  try {
    await assert.rejects(
      generateStatic({ outDir: output, target: "download" }),
      /requires a complete releases\.json/,
    );
    await writeFile(
      join(output, "index.html"),
      '<html><head><title>template</title><meta name="description" content="template"></head><body><div id="app"></div><noscript>fallback</noscript></body></html>',
    );
    await mkdir(join(output, "download"), { recursive: true });
    await writeFile(
      join(output, "download", "releases.json"),
      JSON.stringify({ dist: [{ version: "v24.24.0", architectures: ["x64"] }] }),
    );
    await generateStatic({ outDir: output, target: "download" });
    const html = await readFile(join(output, "download", "index.html"), "utf8");
    assert.match(html, /VERSION=v24\.24\.0/);
    assert.match(html, /ARCH=x64/);
    assert.doesNotMatch(html, /VERSION=v26\.15\.0/);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test("root and download deployments have independent responsibilities", async () => {
  const readWorkflow = (name) =>
    readFile(new URL(`../.github/workflows/${name}`, import.meta.url), "utf8");
  const [root, download, dist, ports, refresh] = await Promise.all([
    readWorkflow("deploy-root-page.yml"),
    readWorkflow("deploy-download.yml"),
    readWorkflow("deploy-dist.yml"),
    readWorkflow("deploy-ohos-npm-ports.yml"),
    readWorkflow("refresh-cdn.yml"),
  ]);
  assert.doesNotMatch(dist, /timeout-minutes/);
  assert.doesNotMatch(root, /sync-releases|dist\/download\//);
  assert.match(download, /workflows: \["Deploy dist"\]/);
  assert.match(download, /types: \[completed\]/);
  assert.match(download, /conclusion == 'success'/);
  assert.match(download, /cron: "39 \* \* \* \*"/);
  assert.match(download, /BUILD_TARGET: download/);
  assert.match(download, /pnpm run sync-releases/);
  assert.match(root, /bash scripts\/deploy-site.sh root/);
  assert.match(download, /bash scripts\/deploy-site.sh download/);
  assert.match(ports, /bash scripts\/deploy-site.sh ohos-npm-ports/);
  assert.doesNotMatch(download, /sync-data|registry\.npmjs\.org/);
  for (const workflow of [root, download, dist, ports]) {
    assert.doesNotMatch(workflow, /RefreshObjectCaches/);
  }
  assert.match(refresh, /workflow_dispatch:/);
  assert.match(refresh, /--ObjectPath "https:\/\/ohos-node.com\/" --ObjectType Directory/);
  assert.doesNotMatch(refresh, /actions\/checkout|pnpm run|ossutil (?:cp|sync)/);
});

test("deployment schedules both sync modes", async () => {
  const workflow = await readFile(
    new URL("../.github/workflows/deploy-ohos-npm-ports.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /cron: "17 \* \* \* \*"/);
  assert.match(workflow, /cron: "47 3 \* \* \*"/);
  assert.match(workflow, /github\.event\.schedule == '47 3 \* \* \*'/);
  assert.match(workflow, /pnpm run sync-data -- --mode "\$SYNC_MODE"/);
  assert.match(workflow, /actions\/cache@v5/);
  assert.match(workflow, /public\/ohos-npm-ports\/data.json/);
});

test("dist browse pages share the site logo", async () => {
  const output = await mkdtemp(join(tmpdir(), "dist-pages-"));
  try {
    await mkdir(join(output, "v26.15.0"));
    execFileSync(
      "python3",
      [
        "-B",
        "-c",
        `import importlib.util
from pathlib import Path
import sys
spec = importlib.util.spec_from_file_location("dist_deploy", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
out = Path(sys.argv[2])
module.gen_root_index(str(out), ["v26.15.0"])
module.gen_version_index(str(out / "v26.15.0"), "v26.15.0")
`,
        new URL("../tools/deploy-nodejs-dist.py", import.meta.url).pathname,
        output,
      ],
      { stdio: "pipe" },
    );
    for (const page of ["index.html", "v26.15.0/index.html"]) {
      const html = await readFile(join(output, page), "utf8");
      assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\/logo\.svg">/);
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test("streaming dist uploads free each version before rebuilding indexes", async () => {
  const output = await mkdtemp(join(tmpdir(), "dist-stream-"));
  try {
    execFileSync(
      "python3",
      [
        "-B",
        "-c",
        `from pathlib import Path
from unittest.mock import patch
import importlib.util
import sys
spec = importlib.util.spec_from_file_location("dist_deploy", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
out = Path(sys.argv[2])
calls = []
def fake_process(version, out_dir):
    directory = Path(out_dir) / version
    directory.mkdir(parents=True, exist_ok=True)
    for name in (f"node-{version}-openharmony-arm64.tar.gz", f"node-{version}-headers.tar.gz"):
        (directory / name).write_bytes(b"binary")
with patch.object(module, "discover_versions", return_value=["v1.0.0", "v1.0.1"]), \
     patch.object(module, "process_version", side_effect=fake_process), \
     patch.object(module, "official_metadata", return_value={}), \
     patch.object(module, "run_ossutil", side_effect=lambda args: calls.append(args)), \
     patch.object(sys, "argv", ["deploy-nodejs-dist.py", str(out), "--upload"]):
    module.main()
assert [call[0] for call in calls] == ["sync", "sync", "cp", "cp", "cp"]
assert not (out / "v1.0.0").exists()
assert not (out / "v1.0.1").exists()
html = (out / "index.html").read_text()
assert 'href="v1.0.0/"' in html and 'href="v1.0.1/"' in html
index = (out / "index.tab").read_text()
assert index.count("openharmony-arm64,headers") == 2
`,
        new URL("../tools/deploy-nodejs-dist.py", import.meta.url).pathname,
        output,
      ],
      { stdio: "pipe" },
    );
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test("OSS region is explicit in deployment workflows and the Python uploader", async () => {
  for (const name of [
    "deploy-root-page.yml",
    "deploy-download.yml",
    "deploy-ohos-npm-ports.yml",
    "deploy-dist.yml",
  ]) {
    const workflow = await readFile(
      new URL(`../.github/workflows/${name}`, import.meta.url),
      "utf8",
    );
    assert.ok(workflow.includes("OSS_REGION: ${{ vars.OSS_REGION }}"), name);
    assert.doesNotMatch(workflow, /sed .*OSS_ENDPOINT|region=\$\(echo/, name);
  }
  execFileSync(
    "python3",
    [
      "-B",
      "-c",
      `from unittest.mock import patch
import importlib.util
import sys
spec = importlib.util.spec_from_file_location("dist_deploy", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
with patch.dict(module.os.environ, {
    "OSS_ENDPOINT": "https://oss-cn-hongkong.aliyuncs.com",
    "OSS_AK": "test-id",
    "OSS_SK": "test-secret",
    "OSS_REGION": "cn-hongkong",
}, clear=False), patch.object(module.subprocess, "run") as run:
    module.run_ossutil(["ls"])
args = run.call_args.args[0]
assert args[args.index("--region") + 1] == "cn-hongkong"
assert args[args.index("-e") + 1] == "https://oss-cn-hongkong.aliyuncs.com"
`,
      new URL("../tools/deploy-nodejs-dist.py", import.meta.url).pathname,
    ],
    { stdio: "pipe" },
  );
});

test("dist metadata requests use a token only for api.github.com", async () => {
  execFileSync(
    "python3",
    [
      "-B",
      "-c",
      `from unittest.mock import MagicMock, patch
import importlib.util
import sys
spec = importlib.util.spec_from_file_location("dist_deploy", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
with patch.dict(module.os.environ, {"GITHUB_TOKEN": "test-token"}, clear=False), \
     patch.object(module.urllib.request, "urlopen") as urlopen:
    response = MagicMock()
    response.__enter__.return_value.read.return_value = b"{}"
    urlopen.return_value = response
    module.fetch("https://api.github.com/repos/ohos-node/ohos-node/releases?per_page=100&page=1")
    request = urlopen.call_args.args[0]
    assert request.headers["Authorization"] == "Bearer test-token"
    urlopen.reset_mock()
    module.fetch("https://raw.githubusercontent.com/nodejs/Release/main/schedule.json")
    request = urlopen.call_args.args[0]
    assert "Authorization" not in request.headers
`,
      new URL("../tools/deploy-nodejs-dist.py", import.meta.url).pathname,
    ],
    { stdio: "pipe" },
  );
});
