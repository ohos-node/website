<script setup vapor>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import {
  enrichPackage,
  buildFilesUrl,
  installGuide,
  installModes,
  managerGroups,
  searchPackages,
  readRoute,
  routeUrl,
  statusLabels,
  filterStatusLabels,
  PAGE_SIZE,
} from "./catalog.mjs";
import { locale, t } from "./preferences.mjs";
import { copyText } from "./clipboard.mjs";
import { catalogUrl, portDoc } from "./paths.mjs";

const base = catalogUrl;
const initial = readRoute(location.href);
const packages = ref([]);
const loading = ref(true);
const error = ref(false);
const ready = ref(false);
const generatedAt = ref("");
const selected = ref(null);
const toast = ref("");
const dialog = ref(null);
const query = ref(initial.query);
const status = ref(initial.status);
const page = ref(initial.page);
const version = ref(initial.version);
const manager = ref(initial.manager);
const mode = ref(initial.mode);
let ignoredCloseEvents = 0;
let timer;
let routing = false;

const labels = computed(() =>
  Object.fromEntries(Object.keys(statusLabels).map((value) => [value, t(statusLabels[value])])),
);
const filterLabels = computed(() =>
  Object.fromEntries(
    Object.keys(filterStatusLabels).map((value) => [value, t(filterStatusLabels[value])]),
  ),
);
const versionsCount = computed(() => packages.value.reduce((sum, p) => sum + p.versions.length, 0));
const filtered = computed(() =>
  searchPackages(packages.value, { query: query.value, status: status.value }),
);
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
const paginated = computed(() =>
  filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
);
const guide = computed(() =>
  selected.value
    ? installGuide(selected.value, {
        manager: manager.value,
        mode: mode.value,
        version: version.value,
        locale: locale.value,
      })
    : {},
);
const groups = computed(() => managerGroups(mode.value));
const activeManager = computed(
  () => groups.value.find((group) => group.members.includes(manager.value))?.key,
);
const code = computed(() => guide.value.code);
const deprecated = computed(
  () => selected.value?.versions.find((v) => v.version === version.value)?.deprecated,
);
const notes = computed(() =>
  (selected.value?.notes || []).filter((n) => !n.version || n.version === version.value),
);

function moveTab(event, keys, active, prefix) {
  let index = keys.indexOf(active);
  if (event.key === "ArrowRight") index = (index + 1) % keys.length;
  else if (event.key === "ArrowLeft") index = (index + keys.length - 1) % keys.length;
  else if (event.key === "Home") index = 0;
  else if (event.key === "End") index = keys.length - 1;
  else return;
  event.preventDefault();
  if (prefix === "mode-tab-") mode.value = keys[index];
  else manager.value = keys[index];
  void nextTick(() => document.getElementById(prefix + keys[index])?.focus());
}
function modeKeydown(event) {
  moveTab(event, Object.keys(installModes), mode.value, "mode-tab-");
}
function managerKeydown(event) {
  moveTab(
    event,
    groups.value.map((group) => group.key),
    activeManager.value,
    "manager-tab-",
  );
}
function formatDate(value) {
  return new Date(value).toLocaleString(locale.value, { hour12: false });
}
function packageMeta(pkg) {
  const items = [t("detail.versionCount", { count: pkg.versions.length })];
  if (pkg.publishedAt)
    items.push(t("detail.publishedShort", { date: pkg.publishedAt.slice(0, 10) }));
  return items.join(" · ");
}
function routeState(pkg = selected.value) {
  return {
    query: query.value,
    status: status.value,
    page: page.value,
    package: pkg?.name || "",
    version: pkg ? version.value : "",
    manager: manager.value,
    mode: mode.value,
  };
}
function syncUrl() {
  if (ready.value && !routing)
    history.replaceState(history.state, "", routeUrl(routeState(), base));
}
watch([query, status, version, manager, mode, page], syncUrl);
watch([query, status], () => {
  page.value = 1;
});
watch(pageCount, (value) => {
  if (page.value > value) page.value = value;
});
watch([selected, locale], () => {
  document.title = selected.value
    ? `${selected.value.shortName} · ${t("detail.staticMeta")}`
    : t("ports.pageTitle");
});
watch(locale, () => {
  toast.value = "";
});
function clear() {
  query.value = "";
  status.value = "all";
  page.value = 1;
}
async function load() {
  loading.value = true;
  error.value = false;
  try {
    const response = await fetch(`${base}data.json`, {
      signal: AbortSignal.timeout(15000),
      cache: "no-cache",
    });
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.packages)) throw Error("Invalid catalog");
    packages.value = data.packages.map(enrichPackage);
    generatedAt.value = data.generatedAt;
    ready.value = true;
    loading.value = false;
    const pkg = packages.value.find(
      (p) => p.name === initial.package || p.shortName === initial.package,
    );
    if (pkg) await openDetail(pkg, { navigation: false, route: initial });
    else if (initial.package) toast.value = t("detail.notFound");
  } catch {
    error.value = true;
  } finally {
    loading.value = false;
  }
}
async function openDetail(pkg, { navigation = true, route } = {}) {
  if (!pkg) return;
  routing = true;
  if (navigation)
    history.replaceState(
      { ...history.state, scrollY: window.scrollY, focus: pkg.name },
      "",
      location.href,
    );
  selected.value = pkg;
  version.value = route?.version || pkg.version || pkg.versions[0]?.version || "";
  manager.value = route?.manager || manager.value;
  mode.value = route?.mode || mode.value;
  await nextTick();
  if (!dialog.value.open) dialog.value.show();
  if (navigation) history.pushState({ catalogModal: true }, "", routeUrl(routeState(), base));
  routing = false;
}
function openEntry(event, name) {
  const pkg = packages.value.find((p) => p.name === name);
  if (pkg) {
    event.preventDefault();
    void openDetail(pkg);
  }
}
function closeDialog() {
  if (dialog.value.open) {
    ignoredCloseEvents++;
    dialog.value.close();
  }
}
function onDialogClosed() {
  if (ignoredCloseEvents > 0) {
    ignoredCloseEvents--;
    return;
  }
  closeDetail();
}
function closeDetail() {
  if (!selected.value) return;
  if (history.state?.catalogModal) {
    history.back();
    return;
  }
  selected.value = null;
  closeDialog();
  history.replaceState(null, "", routeUrl(routeState(null), base));
}
async function restoreRoute() {
  const state = readRoute(location.href);
  routing = true;
  query.value = state.query;
  status.value = state.status;
  page.value = state.page;
  manager.value = state.manager;
  mode.value = state.mode;
  await nextTick();
  const pkg = packages.value.find((p) => p.name === state.package || p.shortName === state.package);
  if (pkg) await openDetail(pkg, { navigation: false, route: state });
  else {
    selected.value = null;
    closeDialog();
    await nextTick();
    if (history.state?.focus)
      [...document.querySelectorAll(".package-row")]
        .find((el) => el.dataset.name === history.state.focus)
        ?.querySelector(".package-name")
        ?.focus({ preventScroll: true });
    window.scrollTo(0, history.state?.scrollY ?? 0);
  }
  routing = false;
}
async function copy(text) {
  clearTimeout(timer);
  try {
    if (!text) throw Error("No command");
    await copyText(text);
    toast.value = t("action.copied");
  } catch {
    toast.value = t("action.copyFailed");
  }
  timer = setTimeout(() => {
    toast.value = "";
  }, 3500);
}
function onDocumentKeydown(event) {
  if (event.key === "Escape" && selected.value) closeDetail();
}
onMounted(() => {
  window.addEventListener("popstate", restoreRoute);
  document.addEventListener("keydown", onDocumentKeydown);
  void load();
});
onUnmounted(() => {
  clearTimeout(timer);
  window.removeEventListener("popstate", restoreRoute);
  document.removeEventListener("keydown", onDocumentKeydown);
});
</script>

<template>
  <main id="main" class="shell ports-main">
    <section class="ports-intro" aria-labelledby="ports-title">
      <div>
        <h1 id="ports-title">{{ t("ports.introTitle") }}</h1>
        <p>{{ t("ports.description") }}</p>
        <p class="architecture-note">{{ t("ports.architecture") }}</p>
      </div>
    </section>

    <section class="stats" :aria-label="t('ports.catalogTitle')">
      <div>
        <strong id="total-count">{{ ready ? packages.length : "—" }}</strong
        ><span>{{ t("ports.statsPackages") }}</span>
      </div>
      <div>
        <strong id="versions-count">{{ ready ? versionsCount : "—" }}</strong
        ><span>{{ t("ports.statsVersions") }}</span>
      </div>
      <p>
        <span class="dot"></span>{{ t("ports.statsSnapshot") }}<br />
        <time id="updated" :datetime="generatedAt">{{
          generatedAt ? formatDate(generatedAt) : t("ports.statsLoading")
        }}</time>
      </p>
    </section>

    <section class="catalog-section" id="catalog" aria-labelledby="catalog-title">
      <div class="section-heading">
        <div class="heading-line">
          <h2 id="catalog-title">{{ t("ports.catalogTitle") }}</h2>
          <div class="heading-links">
            <a href="https://www.npmjs.com/org/ohos-npm-ports">{{ t("ports.viewNpm") }} ↗</a>
            <a class="contribute-link" :href="portDoc('contributor/contributing.md')">
              {{ t("ports.contribute") }} <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </div>
      <div class="catalog-layout">
        <aside class="sidebar">
          <h3>{{ t("ports.statusTitle") }}</h3>
          <div id="filters" class="filters" role="group" :aria-label="t('ports.statusTitle')">
            <button
              v-for="(label, value) in filterLabels"
              :key="value"
              :data-status="value"
              :aria-pressed="status === value"
              @click="status = value"
            >
              {{ label }}
              <span :id="'filter-' + value">{{
                value === "all"
                  ? packages.length
                  : packages.filter((p) => p.status === value).length
              }}</span>
            </button>
          </div>
        </aside>
        <div class="catalog-main">
          <div class="toolbar">
            <label class="search">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
              <input
                id="search"
                v-model="query"
                type="search"
                :placeholder="t('ports.searchPlaceholder')"
                :aria-label="t('ports.searchAria')"
              />
            </label>
          </div>
          <div class="results-meta">
            <p id="result-count" role="status">
              {{
                loading
                  ? t("ports.loading")
                  : error
                    ? t("ports.loadFailed")
                    : t("ports.results", { shown: filtered.length, total: packages.length })
              }}
            </p>
            <span>{{ t("ports.resultHint") }}</span>
          </div>
          <div class="list-head" aria-hidden="true">
            <span>{{ t("ports.listPackage") }}</span
            ><span>{{ t("ports.listLatest") }}</span>
          </div>
          <div id="packages" class="packages" :aria-busy="loading" :hidden="error">
            <div v-if="loading" class="empty">{{ t("ports.loadingShort") }}</div>
            <div v-else-if="!filtered.length" class="empty">
              <h3>{{ t("ports.emptyTitle") }}</h3>
              <p>{{ t("ports.emptyText") }}</p>
              <p>
                <a :href="portDoc('contributor/porting-guide.md')"
                  >{{ t("ports.checkUpstream") }} ↗</a
                >
                ·
                <a href="https://github.com/ohos-node/ohos-npm-ports/issues"
                  >{{ t("ports.requestPort") }} ↗</a
                >
              </p>
              <button class="button" @click="clear">{{ t("ports.clear") }}</button>
            </div>
            <template v-else>
              <article
                v-for="pkg in paginated"
                :key="pkg.name"
                class="package-row"
                :data-name="pkg.name"
              >
                <div class="package-main">
                  <div class="package-icon" aria-hidden="true">
                    {{ pkg.shortName.replace(/[^a-z]/gi, "").slice(0, 2) }}
                  </div>
                  <div class="package-info">
                    <button
                      class="package-name"
                      :aria-label="t('detail.view', { name: pkg.upstream || pkg.shortName })"
                      @click="openDetail(pkg)"
                    >
                      {{ pkg.upstream || pkg.shortName }}
                    </button>
                    <p class="upstream">↳ {{ pkg.name }}</p>
                    <p class="package-description">{{ pkg.description }}</p>
                    <p class="package-meta">{{ packageMeta(pkg) }}</p>
                  </div>
                </div>
                <div class="package-version">
                  {{ pkg.version || "—"
                  }}<template v-if="pkg.status !== 'active'"
                    ><br /><span :class="['status-badge', pkg.status]"
                      ><span v-if="pkg.status === 'deprecated'" class="dot"></span
                      >{{ labels[pkg.status] }}</span
                    ></template
                  >
                </div>
              </article>
            </template>
          </div>
          <nav id="pagination" class="pagination" :aria-label="t('pagination.label')">
            <button id="page-prev" class="page-button" :disabled="page === 1" @click="page--">
              ← {{ t("pagination.previous") }}
            </button>
            <span>{{ t("pagination.status", { page, count: pageCount }) }}</span>
            <button
              id="page-next"
              class="page-button"
              :disabled="page === pageCount"
              @click="page++"
            >
              {{ t("pagination.next") }} →
            </button>
          </nav>
          <div id="error" class="error" :hidden="!error">
            <h3>{{ t("ports.errorTitle") }}</h3>
            <p>{{ t("ports.errorText") }}</p>
            <button class="button" id="retry" @click="load">{{ t("ports.retry") }}</button>
          </div>
        </div>
      </div>
    </section>
  </main>

  <dialog
    ref="dialog"
    id="detail"
    aria-labelledby="detail-title"
    @close="onDialogClosed"
    @cancel.prevent="closeDetail"
  >
    <template v-if="selected">
      <div class="dialog-head">
        <h2 id="detail-title">{{ selected.shortName }}</h2>
        <button
          id="close-detail"
          class="icon-button"
          :aria-label="t('detail.close')"
          @click="closeDetail"
        >
          ×
        </button>
      </div>
      <p id="detail-description">{{ selected.description }}</p>
      <p id="detail-warning" class="warning" :hidden="!deprecated">
        {{ t("detail.deprecated", { message: deprecated }) }}
      </p>
      <div id="detail-links" class="detail-links">
        <a :href="`https://www.npmjs.com/package/${selected.name}`"
          >{{ t("detail.npmPackage") }} ↗</a
        >
        <a v-if="selected.upstream" :href="`https://www.npmjs.com/package/${selected.upstream}`"
          >{{ t("detail.upstreamPackage") }} ↗</a
        >
        <a v-if="buildFilesUrl(selected)" :href="buildFilesUrl(selected)"
          >{{ t("detail.buildFiles") }} ↗</a
        >
      </div>
      <p class="warning" v-for="item in notes" :key="item.url">
        {{ item.text }} <a :href="item.url">{{ t("detail.source") }} ↗</a>
      </p>
      <div class="version-control">
        <label for="version">{{ t("detail.version") }}</label>
        <select id="version" v-model="version">
          <option
            v-if="version && !selected.versions.some((v) => v.version === version)"
            :value="version"
          >
            {{ version }} · {{ t("detail.versionMissing") }}
          </option>
          <option v-for="v in selected.versions" :key="v.version" :value="v.version">
            {{ v.version }}{{ v.tags.length ? ` · ${v.tags.join(", ")}` : ""
            }}{{ v.deprecated ? ` · ${t("detail.deprecatedTag")}` : "" }}
          </option>
        </select>
      </div>
      <p v-if="selected.kind === 'platform'" class="warning">
        {{ t("detail.platform") }}
        <a
          v-if="selected.entry"
          :href="routeUrl({ package: selected.entry }, base).href"
          @click="openEntry($event, selected.entry)"
          >{{ t("detail.viewEntry", { name: selected.entry }) }}</a
        >
      </p>
      <div
        id="install-modes"
        class="install-tabs mode-tabs"
        role="tablist"
        :aria-label="t('detail.installModes')"
        @keydown="modeKeydown"
      >
        <button
          v-for="(label, value) in installModes"
          :key="value"
          :id="'mode-tab-' + value"
          type="button"
          role="tab"
          :aria-selected="mode === value"
          :tabindex="mode === value ? 0 : -1"
          aria-controls="install-panel"
          @click="mode = value"
        >
          {{ label }}
        </button>
      </div>
      <div
        v-if="groups.length"
        class="install-tabs manager-tabs"
        role="tablist"
        :aria-label="t('detail.managers')"
        @keydown="managerKeydown"
      >
        <button
          v-for="group in groups"
          :key="group.key"
          :id="'manager-tab-' + group.key"
          type="button"
          role="tab"
          :aria-selected="group.members.includes(manager)"
          :tabindex="group.members.includes(manager) ? 0 : -1"
          aria-controls="install-panel"
          @click="manager = group.key"
        >
          {{ group.label }}
        </button>
      </div>
      <section
        id="install-panel"
        role="tabpanel"
        :aria-labelledby="
          'mode-tab-' + mode + (activeManager ? ' manager-tab-' + activeManager : '')
        "
      >
        <div class="code-frame">
          <div class="code-toolbar">
            <p class="guide-file">{{ guide.file || t("detail.instructions") }}</p>
            <button
              id="copy-detail"
              class="copy-code"
              type="button"
              :disabled="!code"
              :aria-label="mode === 'alias' ? t('detail.copyCommand') : t('detail.copyConfig')"
              :title="mode === 'alias' ? t('detail.copyCommand') : t('detail.copyConfig')"
              @click="copy(code)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="8" y="8" width="12" height="12" rx="2" />
                <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
              </svg>
              {{ t("action.copy") }}
            </button>
          </div>
          <pre id="install-code" tabindex="0">{{ code || guide.note }}</pre>
        </div>
        <p v-if="code" class="dialog-note">{{ guide.note }}</p>
      </section>
    </template>
  </dialog>
  <div id="toast" role="status" class="toast" :hidden="!toast">{{ toast }}</div>
</template>
