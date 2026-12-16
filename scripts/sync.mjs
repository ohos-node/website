import { normalizePackage } from "../src/normalize.mjs";
import { enrichPackage } from "../src/catalog.mjs";
export { normalizePackage } from "../src/normalize.mjs";
import { readdir, readFile, mkdir, writeFile, stat } from "node:fs/promises";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repository = root;
const scope = "@ohos-npm-ports/";

async function readTexts(path, files = []) {
  for (const entry of await readdir(path, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") await readTexts(join(path, entry.name), files);
    } else if (
      entry.isFile() &&
      (entry.name === "NPMBUILD" || /\.(?:sh|patch|json|js)$/.test(entry.name))
    )
      files.push(await readFile(join(path, entry.name), "utf8"));
  }
  return files;
}

async function hasFile(path) {
  return (await stat(path).catch(() => null))?.isFile() ?? false;
}

// Current layout is ports/<letter>/<name>/NPMBUILD; the legacy one is ports/<name>/<version>/.
async function listPortDirectories(portsRoot) {
  const ports = [];
  for (const entry of await readdir(portsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const path = join(portsRoot, entry.name);
    if (await hasFile(join(path, "NPMBUILD"))) {
      ports.push({ path, directory: `ports/${entry.name}`, name: entry.name, build: true });
      continue;
    }
    let bucket = false;
    for (const child of await readdir(path, { withFileTypes: true })) {
      if (child.isDirectory() && (await hasFile(join(path, child.name, "NPMBUILD")))) {
        bucket = true;
        ports.push({
          path: join(path, child.name),
          directory: `ports/${entry.name}/${child.name}`,
          name: child.name,
          build: true,
        });
      }
    }
    if (bucket) continue;
    for (const version of await readdir(path, { withFileTypes: true })) {
      if (version.isDirectory())
        ports.push({
          path: join(path, version.name),
          directory: `ports/${entry.name}/${version.name}`,
          name: entry.name,
          build: false,
        });
    }
  }
  return ports;
}

export async function discoverSources(portsRoot) {
  const sources = new Map();
  for (const port of await listPortDirectories(portsRoot)) {
    const text = (await readTexts(port.path)).join("\n");
    let portName = port.name;
    let original;
    if (port.build) {
      const build = await readFile(join(port.path, "NPMBUILD"), "utf8");
      const field = (key) => build.match(new RegExp(`^${key}=["']?([^"'\\s]+)`, "m"))?.[1];
      portName = field("pkgname") ?? port.name.replace(/@.*$/, "");
      original = field("upstream");
    } else {
      original =
        text.match(/^\/\/ @test-package: (\S+)/m)?.[1] ??
        text.match(/^-\s*"name":\s*"([^"]+)"/m)?.[1];
    }
    const names = new Set(
      [`${scope}${portName}`, ...text.matchAll(/@ohos-npm-ports\/[a-z0-9][a-z0-9._-]*/g)].map(
        (v) => (typeof v === "string" ? v : v[0]),
      ),
    );
    for (const name of names) {
      const existing = sources.get(name) ?? {
        directories: [],
        upstream: null,
      };
      existing.directories.push(port.directory);
      if (name === `${scope}${portName}` && original && !original.startsWith(scope))
        existing.upstream = original;
      sources.set(name, existing);
    }
  }
  for (const [name, source] of sources) {
    const primary = name.slice(scope.length);
    const isPrimary = (directory) =>
      directory
        .split("/")
        .slice(1)
        .some((part) => part.replace(/@.*$/, "") === primary);
    source.directories.sort(
      (a, b) => Number(isPrimary(b)) - Number(isPrimary(a)) || a.localeCompare(b),
    );
  }
  return sources;
}

export async function listOrgPackages({ fetcher = fetch } = {}) {
  const response = await fetcher(`https://registry.npmjs.org/-/org/${scope.slice(1, -1)}/package`, {
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error(`org listing returned ${response.status}`);
  return Object.keys(await response.json()).filter((name) => name.startsWith(scope));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const backoff = (attempt) => Math.min(1500 * 2 ** attempt, 15000);

function retryDelay(response, attempt) {
  const value = response.headers?.get("retry-after");
  const seconds = Number(value);
  if (value && Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = value ? Date.parse(value) : NaN;
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return backoff(attempt);
}

async function requestJson(url, { fetcher = fetch, sleep: wait = sleep, allow404 = false } = {}) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetcher(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(45000),
      });
      if (response.ok) return await response.json();
      if (allow404 && response.status === 404) return null;
      if ((response.status === 429 || response.status >= 500) && attempt < 3) {
        await wait(retryDelay(response, attempt));
        continue;
      }
      const error = new Error(`registry returned ${response.status}: ${url}`);
      error.response = response;
      throw error;
    } catch (error) {
      if (attempt === 3 || error.response) throw error;
      await wait(backoff(attempt));
    }
  }
  throw new Error(`registry request failed: ${url}`);
}

async function fetchFullMetadata(name, options) {
  return requestJson(`https://registry.npmjs.org/${encodeURIComponent(name)}`, {
    ...options,
    allow404: true,
  });
}

export async function listLatestPackages({ maintainers, fetcher = fetch, sleep: wait = sleep }) {
  const latest = new Map();
  for (const maintainer of [...new Set(maintainers)].sort()) {
    let from = 0;
    let total = 0;
    do {
      const query = `maintainer:${maintainer}`;
      const data = await requestJson(
        `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=250&from=${from}`,
        { fetcher, sleep: wait },
      );
      const objects = Array.isArray(data.objects) ? data.objects : [];
      for (const { package: pkg } of objects) {
        if (pkg?.name?.startsWith(scope) && typeof pkg.version === "string")
          latest.set(pkg.name, pkg);
      }
      total = Number.isSafeInteger(data.total) ? data.total : from + objects.length;
      from += objects.length;
      if (!objects.length) break;
    } while (from < total);
  }
  return latest;
}

async function readPrevious(output) {
  try {
    const data = JSON.parse(await readFile(join(output, "data.json"), "utf8"));
    return Array.isArray(data.packages) ? data : null;
  } catch {
    return null;
  }
}

export async function syncData({
  mode = "incremental",
  fetchMetadata = fetchFullMetadata,
  fetchLatest = listLatestPackages,
  fetcher = fetch,
  fetchOrg = listOrgPackages,
  output = join(root, "public/ohos-npm-ports"),
  portsRoot = process.env.PORTS_ROOT ?? join(repository, ".sources/ports"),
  sleep: wait = sleep,
} = {}) {
  if (!["incremental", "full"].includes(mode)) throw new Error(`Unknown sync mode: ${mode}`);
  const previous = mode === "incremental" ? await readPrevious(output) : null;
  const previousByName = new Map((previous?.packages ?? []).map((pkg) => [pkg.name, pkg]));
  const maintainers = new Set(previous?.maintainers ?? []);
  if (mode === "incremental" && !maintainers.size) maintainers.add("hqzing");
  const latest = previous
    ? await fetchLatest({ maintainers: [...maintainers], fetcher, sleep: wait })
    : new Map();
  const sources = await discoverSources(portsRoot);
  try {
    for (const name of await fetchOrg()) {
      if (!sources.has(name)) sources.set(name, { directories: [], upstream: null });
    }
  } catch (error) {
    console.warn(`Org listing unavailable, using ports/ only: ${error.message}`);
    for (const [name, pkg] of previousByName) {
      if (!sources.has(name))
        sources.set(name, {
          directories: pkg.directories ?? [],
          upstream: pkg.upstream ?? null,
        });
    }
  }
  const entries = [...sources];
  const packages = [];
  const unpublished = [];
  let fullMetadataRequests = 0;
  let reused = 0;
  let next = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < entries.length) {
        const [name, source] = entries[next++];
        const previousPackage = previousByName.get(name);
        const current = latest.get(name);
        if (previousPackage && current?.version && current.version === previousPackage.version) {
          packages.push(
            enrichPackage({
              ...previousPackage,
              description: current.description || previousPackage.description,
              upstream: source.upstream ?? previousPackage.upstream,
              directories: source.directories.length
                ? source.directories
                : previousPackage.directories,
            }),
          );
          reused++;
          continue;
        }
        const metadata = await fetchMetadata(name, { fetcher, sleep: wait });
        fullMetadataRequests++;
        if (!metadata) {
          unpublished.push(name);
          continue;
        }
        if (metadata.name !== name) throw new Error(`Registry name mismatch: ${name}`);
        for (const { name: maintainer } of metadata.maintainers ?? []) maintainers.add(maintainer);
        packages.push(normalizePackage(metadata, source));
      }
    }),
  );
  if (!packages.length) throw new Error("Refusing to publish an empty catalog");
  await mkdir(output, { recursive: true });
  await writeFile(
    join(output, "data.json"),
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      repository: "https://github.com/ohos-node/ohos-npm-ports",
      maintainers: [...maintainers].sort(),
      packages: packages.sort((a, b) => a.name.localeCompare(b.name)),
    }),
  );
  const result = {
    mode,
    published: packages.length,
    fullMetadataRequests,
    reused,
    unpublished: unpublished.length,
  };
  console.log(JSON.stringify(result));
  return result;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const index = process.argv.indexOf("--mode");
  await syncData({ mode: index === -1 ? "incremental" : process.argv[index + 1] });
}
