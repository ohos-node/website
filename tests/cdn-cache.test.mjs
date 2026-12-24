import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import { desiredCacheRules, missingCacheRules, planCacheRules } from "../scripts/cdn-cache.mjs";

const commonArgs = {
  swift_origin_cache_high: "off",
  swift_no_cache_low: "off",
  swift_follow_cachetime: "on",
  force_revalidate: "off",
};

function config(rule, ConfigId) {
  return {
    ConfigId,
    FunctionName: "path_based_ttl_set",
    FunctionArgs: {
      FunctionArg: Object.entries({
        path: rule.path,
        ttl: rule.ttl,
        ...commonArgs,
        weight: rule.weight,
      }).map(([ArgName, ArgValue]) => ({ ArgName, ArgValue: String(ArgValue) })),
    },
  };
}

function pathOf(change) {
  return change.functionArgs.find((arg) => arg.argName === "path").argValue;
}

test("CDN plan extends HTML TTL and adds mutable metadata exceptions", () => {
  const currentPaths = new Set([
    "/",
    "/assets/",
    "/download/",
    "/ohos-npm-ports/",
    "/dist/",
    "/robots.txt",
  ]);
  const current = desiredCacheRules
    .filter((rule) => currentPaths.has(rule.path))
    .map((rule, index) =>
      config(
        ["/download/", "/ohos-npm-ports/"].includes(rule.path) ? { ...rule, ttl: 600 } : rule,
        100 + index,
      ),
    );
  const changes = planCacheRules({ DomainConfigs: { DomainConfig: current } });
  assert.equal(changes.length, 5);
  assert.deepEqual(changes.map(pathOf), [
    "/download/",
    "/download/releases.json",
    "/ohos-npm-ports/",
    "/ohos-npm-ports/data.json",
    "/ohos-npm-ports/packages/",
  ]);
  for (const path of ["/download/", "/ohos-npm-ports/"]) {
    const change = changes.find((item) => pathOf(item) === path);
    assert.ok(change.configId);
    assert.equal(change.functionArgs.find((arg) => arg.argName === "ttl").argValue, "3600");
  }
  for (const change of changes.filter(
    (item) => !["/download/", "/ohos-npm-ports/"].includes(pathOf(item)),
  )) {
    assert.equal(change.configId, undefined);
    assert.equal(change.functionArgs.find((arg) => arg.argName === "ttl").argValue, "600");
    assert.equal(change.functionArgs.find((arg) => arg.argName === "weight").argValue, "90");
  }
});

test("CDN plan is idempotent and validates the complete desired state", () => {
  const current = desiredCacheRules.map((rule, index) => config(rule, 200 + index));
  const response = { DomainConfigs: { DomainConfig: current } };
  assert.deepEqual(planCacheRules(response), []);
  assert.deepEqual(missingCacheRules(response), []);
});
