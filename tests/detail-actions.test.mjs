import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vite-plus/test";
const app = readFileSync(new URL("../src/PortsPage.vue", import.meta.url), "utf8");
test("copy belongs to the code frame and the share control is removed", () => {
  const frame = app.slice(
    app.indexOf('<div class="code-frame">'),
    app.indexOf('<p v-if="code" class="dialog-note">'),
  );
  assert.ok(frame.includes('id="copy-detail"'));
  assert.ok(frame.includes('id="install-code"'));
  assert.ok(!frame.includes("button primary"));
  assert.ok(!app.includes('id="share-detail"'));
  assert.ok(!app.includes("quiet-share"));
});
