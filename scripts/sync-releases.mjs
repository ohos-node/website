import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const architectures = ["arm64", "x64"];
const versionPattern = /^v\d+\.\d+\.\d+$/;

function latestPerMajor(records) {
  const byVersion = new Map();
  for (const record of records) {
    const previous = byVersion.get(record.version);
    if (previous) {
      previous.architectures = architectures.filter((arch) =>
        new Set([...previous.architectures, ...record.architectures]).has(arch),
      );
      if (record.date && (!previous.date || record.date < previous.date))
        previous.date = record.date;
      if (record.lts && !previous.lts) previous.lts = record.lts;
    } else byVersion.set(record.version, { ...record });
  }
  const majors = new Set();
  return [...byVersion.values()]
    .sort((a, b) => {
      const major =
        Number(b.version.slice(1).split(".")[0]) - Number(a.version.slice(1).split(".")[0]);
      if (major) return major;
      const date = b.date.slice(0, 10).localeCompare(a.date.slice(0, 10));
      if (date) return date;
      const [, aMinor, aPatch] = a.version.slice(1).split(".").map(Number);
      const [, bMinor, bPatch] = b.version.slice(1).split(".").map(Number);
      return bMinor - aMinor || bPatch - aPatch;
    })
    .filter((record) => {
      const major = record.version.slice(1).split(".")[0];
      if (majors.has(major)) return false;
      majors.add(major);
      return record.architectures.length > 0;
    });
}

function parseDistIndex(text) {
  const records = [];
  for (const line of text.split("\n").slice(1)) {
    const columns = line.split("\t");
    const [version, date, files] = columns;
    if (!versionPattern.test(version || "")) continue;
    records.push({
      version,
      date,
      lts: columns[9] && columns[9] !== "-" ? columns[9] : null,
      architectures: (files || "")
        .split(",")
        .map((file) => file.match(/^openharmony-(arm64|x64)$/)?.[1])
        .filter(Boolean),
    });
  }
  return records;
}

function parseGithubReleases(data) {
  if (!Array.isArray(data)) return [];
  return data
    .filter((release) => versionPattern.test(release.tag_name || ""))
    .map((release) => ({
      version: release.tag_name,
      date: release.published_at || "",
      architectures: architectures.filter((arch) =>
        (release.assets || []).some(
          (asset) => asset.name === `node-${release.tag_name}-openharmony-${arch}.tar.gz`,
        ),
      ),
    }));
}

async function fetchJson(url, fetcher) {
  const headers = {};
  if (process.env.GITHUB_TOKEN && url.startsWith("https://api.github.com/")) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const response = await fetcher(url, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Release metadata returned ${response.status}: ${url}`);
  return response.json();
}

function applySupport(records, schedule, now) {
  for (const record of records) {
    const policy = schedule?.[`v${record.version.slice(1).split(".")[0]}`];
    if (policy?.end && Date.parse(`${policy.end}T23:59:59Z`) < now()) record.support = "EOL";
    else if (record.lts || (policy?.lts && Date.parse(policy.lts) <= now())) record.support = "LTS";
    else record.support = "";
  }
  return records;
}

export async function fetchReleaseMetadata({ fetcher = fetch, now = Date.now } = {}) {
  const [dist, github, schedule] = await Promise.all([
    fetcher("https://ohos-node.com/dist/index.tab", {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    }).then(async (response) => {
      if (!response.ok) throw new Error(`Dist index returned ${response.status}`);
      return latestPerMajor(parseDistIndex(await response.text()));
    }),
    fetchJson(
      "https://api.github.com/repos/ohos-node/ohos-node/releases?per_page=100",
      fetcher,
    ).then((data) => latestPerMajor(parseGithubReleases(data))),
    fetchJson("https://raw.githubusercontent.com/nodejs/Release/main/schedule.json", fetcher),
  ]);
  if (!dist.length || !github.length) throw new Error("Release metadata is incomplete");
  return {
    dist: applySupport(dist, schedule, now),
    github: applySupport(github, schedule, now),
  };
}

export async function syncReleases({
  output = join(root, "public/download"),
  fetcher = fetch,
  now = Date.now,
} = {}) {
  const releases = await fetchReleaseMetadata({ fetcher, now });
  const snapshot = { generatedAt: new Date(now()).toISOString(), ...releases };
  await mkdir(output, { recursive: true });
  await writeFile(join(output, "releases.json"), `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(
    JSON.stringify({
      dist: snapshot.dist.length,
      github: snapshot.github.length,
      generatedAt: snapshot.generatedAt,
    }),
  );
  return snapshot;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await syncReleases();
}
