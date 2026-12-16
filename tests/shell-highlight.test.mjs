import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import { highlightShell } from "../src/shell-highlight.mjs";
import { installMethods } from "../src/install.mjs";

const flatten = (lines) =>
  lines
    .flat()
    .map((token) => token.text)
    .join("");

test("highlighting preserves every command byte", () => {
  for (const command of Object.values(installMethods)) {
    const lines = highlightShell(command);
    assert.equal(lines.map(flatten).join("\n"), command);
  }
});

test("commands, flags, variables and strings have distinct token classes", () => {
  const tokens = highlightShell(installMethods.dist).flat();
  const classes = new Set(tokens.map((token) => token.className));
  assert.deepEqual(classes, new Set(["plain", "command", "flag", "variable", "string"]));
  assert.ok(tokens.some((token) => token.className === "command" && token.text === "curl"));
  assert.ok(tokens.some((token) => token.className === "flag" && token.text === "-fLO"));
  assert.ok(tokens.some((token) => token.className === "variable" && token.text === "$VERSION"));
  assert.ok(tokens.some((token) => token.className === "variable" && token.text === "$ARCH"));
});

test("unquoted mirror URLs are not parsed as command options", () => {
  for (const method of ["nvm", "fnm"]) {
    const tokens = highlightShell(installMethods[method]).flat();
    assert.equal(
      tokens.some((token) => token.className === "flag"),
      false,
    );
    assert.ok(
      tokens.some(
        (token) => token.className === "plain" && token.text === "=https://ohos-node.com/dist",
      ),
    );
  }
});

test("version manager highlighting covers install commands and mirrors", () => {
  const nvm = highlightShell(installMethods.nvm).flat();
  assert.ok(nvm.some((token) => token.className === "command" && token.text === "nvm"));
  assert.ok(nvm.some((token) => token.className === "command" && token.text === "install"));
  assert.ok(
    nvm.some((token) => token.className === "variable" && token.text === "NVM_NODEJS_ORG_MIRROR"),
  );
});
