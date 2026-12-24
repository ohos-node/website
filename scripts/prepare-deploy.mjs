import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const shared = ["logo.svg", "github-mark.svg", "github-mark-white.svg"];
const scopes = {
  root: {
    files: ["index.html", "robots.txt", "sitemap.xml", ...shared],
    prefixes: ["assets/"],
    entries: { "index.html": "/" },
  },
  download: {
    files: shared,
    prefixes: ["assets/", "download/"],
    entries: {
      "download/index.html": "/download/",
      "download/releases.json": "/download/releases.json",
    },
  },
  "ohos-npm-ports": {
    files: ["robots.txt", "sitemap.xml", ...shared],
    prefixes: ["assets/", "ohos-npm-ports/"],
    entries: {
      "ohos-npm-ports/index.html": "/ohos-npm-ports/",
      "ohos-npm-ports/data.json": "/ohos-npm-ports/data.json",
    },
  },
};

async function listFiles(directory, base = directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(path, base)));
    else if (entry.isFile()) files.push(relative(base, path).split(sep).join("/"));
    else throw new Error(`Unsupported deployment file: ${path}`);
  }
  return files;
}

export async function deploymentManifest(directory, scope) {
  const config = scopes[scope];
  if (!config) throw new Error(`Unknown deployment scope: ${scope}`);
  const files = (await listFiles(directory))
    .filter(
      (file) =>
        config.files.includes(file) || config.prefixes.some((prefix) => file.startsWith(prefix)),
    )
    .sort();
  const entries = [];
  for (const file of files) {
    entries.push([
      file,
      createHash("sha256")
        .update(await readFile(join(directory, file)))
        .digest("hex"),
    ]);
  }
  return Object.fromEntries(entries);
}

export function deploymentChanges(previous, current) {
  return {
    upload: Object.keys(current)
      .filter((file) => previous?.[file] !== current[file])
      .sort(),
    remove: Object.keys(previous || {})
      .filter((file) => !(file in current))
      .sort(),
  };
}

async function readPrevious(directory) {
  try {
    const state = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8"));
    if (
      state.version !== 1 ||
      !state.files ||
      typeof state.files !== "object" ||
      Object.values(state.files).some((hash) => typeof hash !== "string")
    ) {
      throw new Error("Invalid deployment manifest");
    }
    return state.files;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export async function prepareDeploy({ dist = join(root, "dist"), output, scope } = {}) {
  const config = scopes[scope];
  if (!config) throw new Error(`Unknown deployment scope: ${scope}`);
  const destination = output || join(root, ".cache", "deploy", scope);
  const [previous, current] = await Promise.all([
    readPrevious(destination),
    deploymentManifest(dist, scope),
  ]);
  if (!Object.keys(current).length) throw new Error(`Refusing to deploy an empty scope: ${scope}`);
  const changes = deploymentChanges(previous, current);
  const refresh = [
    ...new Set(
      [...changes.upload, ...changes.remove]
        .map((file) => config.entries[file])
        .filter(Boolean)
        .map((path) => new URL(path, "https://ohos-node.com").href),
    ),
  ];
  await mkdir(destination, { recursive: true });
  await Promise.all([
    writeFile(join(destination, "upload.txt"), changes.upload.map((file) => `${file}\n`).join("")),
    writeFile(join(destination, "remove.txt"), changes.remove.map((file) => `${file}\n`).join("")),
    writeFile(join(destination, "refresh.txt"), refresh.map((url) => `${url}\n`).join("")),
    writeFile(
      join(destination, "manifest.next.json"),
      `${JSON.stringify({ version: 1, files: current }, null, 2)}\n`,
    ),
    writeFile(join(destination, "strategy.txt"), previous ? "incremental\n" : "full\n"),
  ]);
  const result = {
    scope,
    strategy: previous ? "incremental" : "full",
    files: Object.keys(current).length,
    upload: changes.upload.length,
    remove: changes.remove.length,
    refresh: refresh.length,
  };
  console.log(JSON.stringify(result));
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await prepareDeploy({ dist: process.argv[2], output: process.argv[3], scope: process.argv[4] });
}
