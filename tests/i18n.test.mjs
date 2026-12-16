import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import { defaultLocale, messages, normalizeLocale, translate } from "../src/i18n.mjs";
import { installGuide } from "../src/catalog.mjs";

const pkg = {
  name: "@ohos-npm-ports/sqlite3",
  upstream: "sqlite3",
  version: "5.1.7-7",
  versions: [{ version: "5.1.7-7" }],
};

test("English is the default and Chinese browser languages select simplified Chinese", () => {
  assert.equal(defaultLocale, "en");
  assert.equal(normalizeLocale(), "en");
  assert.equal(normalizeLocale("en-US"), "en");
  assert.equal(normalizeLocale("fr-FR"), "en");
  assert.equal(normalizeLocale("zh-CN"), "zh-CN");
  assert.equal(normalizeLocale("zh-Hant-HK"), "zh-CN");
});

test("both locales expose the same complete message catalog", () => {
  assert.deepEqual(Object.keys(messages["zh-CN"]).sort(), Object.keys(messages.en).sort());
  for (const key of Object.keys(messages.en)) {
    assert.equal(typeof messages.en[key], "string", key);
    assert.ok(messages.en[key].length, key);
    assert.ok(messages["zh-CN"][key].length, key);
  }
  assert.equal(
    translate("en", "ports.results", { shown: 2, total: 4 }),
    "2 packages shown / 4 total",
  );
  assert.equal(translate("fr", "nav.home"), "Home");
});

test("site copy avoids repetitive familiarity marketing", () => {
  for (const locale of Object.keys(messages))
    for (const [key, value] of Object.entries(messages[locale]))
      assert.doesNotMatch(value, /familiar|熟悉|favorite|usual/i, `${locale}:${key}`);
});

test("version manager descriptions leave prerequisites to their notes", () => {
  for (const locale of ["en", "zh-CN"]) {
    const description =
      locale === "en"
        ? "Point the Node.js download mirror to ohos-node, then install."
        : "将 Node.js 下载镜像指向 ohos-node 后进行安装。";
    for (const method of ["nvm", "fnm"])
      assert.equal(messages[locale][`node.${method}Description`], description);
    assert.match(messages[locale]["node.nvmNote"], /official|官方/);
    assert.match(messages[locale]["node.fnmNote"], /Harmonybrew/);
  }
});

test("installation guidance follows the requested locale without changing commands", () => {
  const english = installGuide(pkg);
  const chinese = installGuide(pkg, { locale: "zh-CN" });
  assert.equal(english.file, "Terminal");
  assert.equal(chinese.file, "终端");
  assert.equal(english.code, chinese.code);
  assert.match(english.note, /npm alias preserves/);
  assert.match(chinese.note, /保留原来的 import/);
  assert.equal(
    installGuide(pkg, { mode: "dependencies" }).note,
    "Works with npm / pnpm / bun; merge this into your existing dependencies.",
  );
});
