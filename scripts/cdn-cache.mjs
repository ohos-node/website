import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const domain = "ohos-node.com";
const commonArgs = {
  swift_origin_cache_high: "off",
  swift_no_cache_low: "off",
  swift_follow_cachetime: "on",
  force_revalidate: "off",
};
export const desiredCacheRules = [
  { path: "/", ttl: 3600, weight: 10 },
  { path: "/assets/", ttl: 31536000, weight: 90 },
  { path: "/download/", ttl: 3600, weight: 80 },
  { path: "/download/releases.json", ttl: 600, weight: 90 },
  { path: "/ohos-npm-ports/", ttl: 3600, weight: 80 },
  { path: "/ohos-npm-ports/data.json", ttl: 600, weight: 90 },
  { path: "/ohos-npm-ports/packages/", ttl: 600, weight: 90 },
  { path: "/dist/", ttl: 600, weight: 70 },
  { path: "/robots.txt", ttl: 3600, weight: 95 },
];

function functionArgs(rule) {
  return Object.entries({
    path: rule.path,
    ttl: rule.ttl,
    ...commonArgs,
    weight: rule.weight,
  }).map(([argName, argValue]) => ({ argName, argValue: String(argValue) }));
}

function configs(response) {
  return response.DomainConfigs?.DomainConfig || response;
}

function argMap(config) {
  return Object.fromEntries(
    config.FunctionArgs.FunctionArg.map(({ ArgName, ArgValue }) => [ArgName, String(ArgValue)]),
  );
}

function matches(config, rule) {
  const current = argMap(config);
  return functionArgs(rule).every(({ argName, argValue }) => current[argName] === argValue);
}

export function planCacheRules(response) {
  const existing = configs(response).filter(
    (config) => config.FunctionName === "path_based_ttl_set",
  );
  const byPath = new Map();
  for (const config of existing) {
    const path = argMap(config).path;
    if (byPath.has(path)) throw new Error(`Duplicate CDN cache rule: ${path}`);
    byPath.set(path, config);
  }
  return desiredCacheRules.flatMap((rule) => {
    const current = byPath.get(rule.path);
    if (current && matches(current, rule)) return [];
    if (current && !current.ConfigId) throw new Error(`CDN rule has no config ID: ${rule.path}`);
    return [
      {
        functionName: "path_based_ttl_set",
        functionArgs: functionArgs(rule),
        ...(current ? { configId: current.ConfigId } : {}),
      },
    ];
  });
}

export function missingCacheRules(response) {
  const existing = configs(response).filter(
    (config) => config.FunctionName === "path_based_ttl_set",
  );
  return desiredCacheRules.filter((rule) => !existing.some((config) => matches(config, rule)));
}

async function applyCacheRules() {
  for (const name of ["OSS_REGION", "OSS_AK", "OSS_SK"]) {
    if (!process.env[name]) throw new Error(`${name} is required`);
  }
  const auth = [
    "--region",
    process.env.OSS_REGION,
    "--access-key-id",
    process.env.OSS_AK,
    "--access-key-secret",
    process.env.OSS_SK,
  ];
  const call = (args) =>
    JSON.parse(
      execFileSync("aliyun", ["cdn", ...args, ...auth], {
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
      }),
    );
  const describe = () =>
    call([
      "DescribeCdnDomainConfigs",
      "--DomainName",
      domain,
      "--FunctionNames",
      "path_based_ttl_set",
    ]);
  const before = describe();
  const backup = process.env.CDN_BACKUP || join(root, ".cache", "cdn", "cache-before.json");
  await mkdir(dirname(backup), { recursive: true });
  await writeFile(backup, `${JSON.stringify(before, null, 2)}\n`);
  const changes = planCacheRules(before);
  if (changes.length) {
    call([
      "BatchSetCdnDomainConfig",
      "--DomainNames",
      domain,
      "--Functions",
      JSON.stringify(changes),
    ]);
  }
  for (let attempt = 0; attempt < 12; attempt++) {
    const missing = missingCacheRules(describe());
    if (!missing.length) {
      console.log(JSON.stringify({ updated: changes.length, backup }));
      return;
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 5000));
  }
  throw new Error("CDN cache rules did not converge");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await applyCacheRules();
}
