<script setup vapor>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import { t } from "./preferences.mjs";
import {
  createInstallMethods,
  defaultArch,
  installMethodLinks,
  installMethodOrder,
} from "./install.mjs";
import { copyText } from "./clipboard.mjs";
import { highlightShell } from "./shell-highlight.mjs";
import { fallbackRelease, loadReleases } from "./releases.mjs";

const installMethod = ref("dist");
const releases = ref({ dist: [fallbackRelease], github: [fallbackRelease] });
const selections = reactive({
  dist: { version: fallbackRelease.version, arch: defaultArch },
  github: { version: fallbackRelease.version, arch: defaultArch },
});
const touched = new Set();
const toast = ref("");
let timer;
const source = computed(() => (installMethod.value === "github" ? "github" : "dist"));
const availableReleases = computed(() => releases.value[source.value]);
const selectedVersion = computed({
  get: () => selections[source.value].version,
  set: (value) => {
    selections[source.value].version = value;
  },
});
const selectedArch = computed({
  get: () => selections[source.value].arch,
  set: (value) => {
    selections[source.value].arch = value;
  },
});
const release = computed(
  () =>
    availableReleases.value.find((item) => item.version === selectedVersion.value) ||
    availableReleases.value[0],
);
const availableArchitectures = computed(() => release.value.architectures);
const command = computed(
  () => createInstallMethods(selectedVersion.value, selectedArch.value)[installMethod.value],
);
const highlightedCommand = computed(() => highlightShell(command.value));
const commandTitle = computed(() => t(`node.${installMethod.value}Title`));
const commandDescription = computed(() => t(`node.${installMethod.value}Description`));
const commandNote = computed(() =>
  ["dist", "github"].includes(installMethod.value)
    ? t("node.selectedRelease", { version: selectedVersion.value, arch: selectedArch.value })
    : t(`node.${installMethod.value}Note`),
);
const commandLink = computed(() => installMethodLinks[installMethod.value]);
const supportsArchitecture = computed(() => ["dist", "github"].includes(installMethod.value));
const methodLabel = (method) => (["nvm", "fnm"].includes(method) ? method : t(`node.${method}Tab`));

function normalizeArchitecture() {
  if (!availableArchitectures.value.includes(selectedArch.value))
    selectedArch.value = availableArchitectures.value[0] || defaultArch;
}
function onChannelKeydown(event) {
  const methods = installMethodOrder;
  let index = methods.indexOf(installMethod.value);
  if (["ArrowRight", "ArrowDown"].includes(event.key)) index = (index + 1) % methods.length;
  else if (["ArrowLeft", "ArrowUp"].includes(event.key))
    index = (index - 1 + methods.length) % methods.length;
  else if (event.key === "Home") index = 0;
  else if (event.key === "End") index = methods.length - 1;
  else return;
  event.preventDefault();
  installMethod.value = methods[index];
  void nextTick(() => document.getElementById(`channel-${installMethod.value}`)?.focus());
}

watch([selectedVersion, availableReleases], normalizeArchitecture, { immediate: true });
onMounted(async () => {
  const loaded = await loadReleases();
  releases.value = loaded;
  for (const name of ["dist", "github"]) {
    const selection = selections[name];
    if (!touched.has(name) || !loaded[name].some((item) => item.version === selection.version))
      selection.version = loaded[name][0].version;
    const current = loaded[name].find((item) => item.version === selection.version);
    if (!current.architectures.includes(selection.arch)) selection.arch = current.architectures[0];
  }
  normalizeArchitecture();
});
async function copyCommand() {
  clearTimeout(timer);
  try {
    await copyText(command.value);
    toast.value = t("action.copied");
  } catch {
    toast.value = t("action.copyFailed");
  }
  timer = setTimeout(() => {
    toast.value = "";
  }, 3500);
}

onUnmounted(() => clearTimeout(timer));
</script>

<template>
  <main id="main" class="node-main">
    <section class="shell node-intro">
      <h1>{{ t("node.title") }}</h1>
      <p>{{ t("node.description") }}</p>
    </section>
    <section class="shell download-workspace" :aria-label="t('node.downloadMethods')">
      <aside class="download-sidebar">
        <div class="download-channel-select">
          <span class="download-group-label">{{ t("node.channel") }}</span>
          <nav
            class="download-channels"
            role="tablist"
            :aria-label="t('node.downloadMethods')"
            @keydown="onChannelKeydown"
          >
            <button
              v-for="method in installMethodOrder"
              :key="method"
              :id="`channel-${method}`"
              role="tab"
              :aria-selected="installMethod === method"
              aria-controls="download-command-panel"
              :tabindex="installMethod === method ? 0 : -1"
              @click="installMethod = method"
            >
              {{ methodLabel(method) }}
            </button>
          </nav>
        </div>
        <div class="download-selectors">
          <label for="node-version">
            <span>{{ t("node.version") }}</span>
            <select id="node-version" v-model="selectedVersion" @change="touched.add(source)">
              <option v-for="item in availableReleases" :key="item.version" :value="item.version">
                {{ item.version }}{{ item.support ? ` · ${item.support}` : "" }}
              </option>
            </select>
          </label>
          <label v-if="supportsArchitecture" for="node-architecture">
            <span>{{ t("node.architecture") }}</span>
            <select id="node-architecture" v-model="selectedArch">
              <option v-for="arch in availableArchitectures" :key="arch" :value="arch">
                {{ arch }}
              </option>
            </select>
          </label>
        </div>
      </aside>
      <section
        id="download-command-panel"
        class="download-detail"
        role="tabpanel"
        :aria-labelledby="`channel-${installMethod}`"
      >
        <div class="method-overview">
          <h2>{{ commandTitle }}</h2>
          <p class="method-description">{{ commandDescription }}</p>
        </div>
        <div class="dist-terminal">
          <div class="command-toolbar">
            <span>{{ t("node.command") }}</span>
            <button id="copy-dist" class="copy-code" @click="copyCommand">
              {{ t("action.copy") }}
            </button>
          </div>
          <pre id="dist-command" tabindex="0"><code><template
                v-for="(line, lineIndex) in highlightedCommand"
                :key="lineIndex"
              ><span class="code-line"><span
                    v-for="(token, tokenIndex) in line"
                    :key="tokenIndex"
                    :class="`token-${token.className}`"
                    >{{ token.text }}</span
                  ></span
                >{{ lineIndex < highlightedCommand.length - 1 ? "\n" : "" }}</template
            ></code></pre>
        </div>
        <div class="command-meta">
          <p class="method-note command-note">{{ commandNote }}</p>
          <a class="method-link" :href="commandLink.url">{{ t(commandLink.label) }} ↗</a>
        </div>
      </section>
    </section>
  </main>
  <div id="home-toast" role="status" class="toast" :hidden="!toast">{{ toast }}</div>
</template>
