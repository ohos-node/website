import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "vite-plus/test";

const script = resolve(import.meta.dirname, "../scripts/deploy-site.sh");
const entries = {
  root: {
    file: "index.html",
    source: "dist/index.html",
    url: "https://ohos-node.com/",
  },
  download: {
    file: "download/index.html",
    source: "dist/download/index.html",
    url: "https://ohos-node.com/download/",
  },
  "ohos-npm-ports": {
    file: "ohos-npm-ports/data.json",
    source: "dist/ohos-npm-ports/data.json",
    url: "https://ohos-node.com/ohos-npm-ports/data.json",
  },
};

async function runDeploy(scope, { incremental = false, unchanged = false, refresh = true } = {}) {
  const directory = await mkdtemp(join(tmpdir(), "ohos-node-deploy-"));
  const bin = join(directory, "bin");
  const log = join(directory, "calls.jsonl");
  try {
    await mkdir(bin);
    await mkdir(join(directory, "scripts"));
    for (const path of ["assets", "download", "ohos-npm-ports/packages/old"]) {
      await mkdir(join(directory, "dist", path), { recursive: true });
    }
    await copyFile(
      resolve(import.meta.dirname, "../scripts/prepare-deploy.mjs"),
      join(directory, "scripts", "prepare-deploy.mjs"),
    );
    const files = {
      "index.html": "home",
      "download/index.html": "down",
      "download/releases.json": "releases",
      "ohos-npm-ports/index.html": "catalog",
      "ohos-npm-ports/data.json": "data",
      "ohos-npm-ports/robots.txt": "robots",
      "ohos-npm-ports/sitemap.xml": "sitemap",
      "ohos-npm-ports/packages/old/index.html": "old",
      "robots.txt": "robots",
      "sitemap.xml": "sitemap",
      "logo.svg": "logo",
      "github-mark.svg": "github",
      "github-mark-white.svg": "github",
      "assets/main.js": "main",
      "assets/old.js": "old",
      "unowned.txt": "unowned",
    };
    await Promise.all([
      writeFile(log, ""),
      ...Object.entries(files).map(([file, content]) =>
        writeFile(join(directory, "dist", file), content),
      ),
    ]);
    const executable = join(bin, "ossutil");
    await writeFile(
      executable,
      '#!/usr/bin/env node\nconst { appendFileSync } = require("node:fs");\nappendFileSync(process.env.CALL_LOG, `${JSON.stringify({ command: process.argv[1], args: process.argv.slice(2) })}\\n`);\n',
    );
    await chmod(executable, 0o755);
    await symlink(executable, join(bin, "aliyun"));
    const run = () =>
      execFileSync("bash", [script, scope], {
        cwd: directory,
        env: {
          ...process.env,
          PATH: `${bin}:${process.env.PATH}`,
          CALL_LOG: log,
          OSS_ENDPOINT: "https://oss.example.test",
          OSS_REGION: "cn-test",
          OSS_AK: "test-ak",
          OSS_SK: "test-sk",
          REFRESH_URLS: String(refresh),
        },
        stdio: "pipe",
      });
    run();
    if (incremental || unchanged) {
      await writeFile(log, "");
      if (!unchanged) {
        await writeFile(join(directory, "dist", entries[scope].file), "main");
        await rm(join(directory, "dist", "ohos-npm-ports/packages/old/index.html"));
        await rm(join(directory, "dist", "assets/old.js"));
      }
      run();
    }
    return (await readFile(log, "utf8"))
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function option(call, name) {
  return call?.args[call.args.indexOf(name) + 1];
}

function refreshUrls(calls) {
  return calls
    .filter((call) => call.command.endsWith("aliyun"))
    .flatMap((call) => option(call, "--ObjectPath").split("\n"));
}

test("root deployment stays within its scope and refreshes only the home page", async () => {
  const calls = await runDeploy("root");
  const home = calls.find((call) => call.args.includes("dist/index.html"));
  const assets = calls.find((call) => call.args.includes("dist/assets/"));
  assert.equal(option(home, "--cache-control"), "public,max-age=3600");
  assert.equal(option(assets, "--cache-control"), "public,max-age=31536000,immutable");
  assert.ok(!assets.args.includes("--delete"));
  assert.ok(!calls.some((call) => call.args.some((arg) => arg.includes("dist/download/"))));
  assert.ok(!calls.some((call) => call.args.some((arg) => arg.includes("unowned.txt"))));
  assert.deepEqual(refreshUrls(calls), ["https://ohos-node.com/"]);
});

test("download deployment caches HTML for one hour and refreshes both entry URLs", async () => {
  const calls = await runDeploy("download");
  const html = calls.find((call) => call.args.includes("dist/download/index.html"));
  const download = calls.find((call) => call.args.includes("dist/download/"));
  assert.equal(option(html, "--cache-control"), "public,max-age=3600");
  assert.equal(option(download, "--cache-control"), "public,max-age=600");
  assert.ok(!calls.some((call) => call.args.some((arg) => arg.includes("ohos-npm-ports"))));
  assert.deepEqual(refreshUrls(calls).sort(), [
    "https://ohos-node.com/download/",
    "https://ohos-node.com/download/releases.json",
  ]);
});

test("catalog deployment keeps metadata mutable and refreshes both entry URLs", async () => {
  const calls = await runDeploy("ohos-npm-ports");
  const html = calls.find((call) => call.args.includes("dist/ohos-npm-ports/index.html"));
  const catalog = calls.find((call) => call.args.includes("dist/ohos-npm-ports/"));
  const robots = calls.find((call) => call.args.includes("dist/ohos-npm-ports/robots.txt"));
  assert.equal(option(html, "--cache-control"), "public,max-age=3600");
  assert.equal(option(catalog, "--cache-control"), "public,max-age=600");
  assert.equal(option(robots, "--cache-control"), "public,max-age=3600");
  assert.deepEqual(refreshUrls(calls).sort(), [
    "https://ohos-node.com/ohos-npm-ports/",
    "https://ohos-node.com/ohos-npm-ports/data.json",
  ]);
});

test("incremental deployments upload and refresh only their own changed entries", async () => {
  for (const scope of Object.keys(entries)) {
    const calls = await runDeploy(scope, { incremental: true });
    const uploads = calls.filter((call) => call.args[0] === "cp");
    assert.equal(uploads.length, 1, scope);
    assert.ok(uploads[0].args.includes(entries[scope].source), scope);
    assert.ok(!calls.some((call) => call.args[0] === "sync"), scope);
    assert.deepEqual(refreshUrls(calls), [entries[scope].url], scope);
    assert.ok(!calls.some((call) => call.args.includes("oss://ohos-node/assets/old.js")), scope);
    const removals = calls.filter((call) => call.args[0] === "rm");
    assert.equal(removals.length, scope === "ohos-npm-ports" ? 1 : 0, scope);
  }
});

test("unchanged deployment skips uploads and CDN refreshes", async () => {
  const calls = await runDeploy("download", { unchanged: true });
  assert.deepEqual(calls, []);
});

test("CDN refresh can be disabled without changing uploads", async () => {
  const calls = await runDeploy("ohos-npm-ports", { refresh: false });
  assert.ok(calls.some((call) => call.command.endsWith("ossutil")));
  assert.ok(!calls.some((call) => call.command.endsWith("aliyun")));
});
