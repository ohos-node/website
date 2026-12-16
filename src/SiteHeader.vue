<script setup vapor>
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { supportedLocales } from "./i18n.mjs";
import { languageIconPaths, menuIconPaths, moonIconPaths, sunIconPaths } from "./icons.mjs";
import { locale, t, theme, toggleTheme } from "./preferences.mjs";

defineProps({ current: { type: String, default: "home" } });
const menuOpen = ref(false);
const languageOpen = ref(false);
const languageRoot = ref(null);
const languageButton = ref(null);
const locales = [
  { value: "en", label: "language.english" },
  { value: "zh-CN", label: "language.chinese" },
];

async function openLanguageMenu() {
  languageOpen.value = true;
  await nextTick();
  languageRoot.value?.querySelector(`[data-locale="${locale.value}"]`)?.focus();
}
function closeLanguageMenu(focus = false) {
  languageOpen.value = false;
  if (focus) languageButton.value?.focus();
}
function toggleLanguageMenu() {
  if (languageOpen.value) closeLanguageMenu();
  else void openLanguageMenu();
}
function chooseLocale(value) {
  if (!supportedLocales.includes(value)) return;
  locale.value = value;
  closeLanguageMenu(true);
}
function onDocumentPointerDown(event) {
  if (!languageRoot.value?.contains(event.target)) closeLanguageMenu();
}
function onLanguageKeydown(event) {
  if (event.key === "Escape") closeLanguageMenu(true);
  else if (event.key === "ArrowDown") {
    event.preventDefault();
    void openLanguageMenu();
  }
}
function onMenuKeydown(event) {
  if (event.key === "Escape") {
    event.stopPropagation();
    closeLanguageMenu(true);
    return;
  }
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const buttons = [...languageRoot.value.querySelectorAll("[role=menuitemradio]")];
  const current = buttons.indexOf(document.activeElement);
  const index = current < 0 ? locales.findIndex((item) => item.value === locale.value) : current;
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? buttons.length - 1
        : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
  buttons[next]?.focus();
}
onMounted(() => document.addEventListener("pointerdown", onDocumentPointerDown));
onUnmounted(() => document.removeEventListener("pointerdown", onDocumentPointerDown));
</script>

<template>
  <header class="header">
    <div class="shell nav">
      <a class="brand" href="/" aria-label="ohos-node home">
        <img src="/logo.svg" width="38" height="38" alt="" />
        <span>ohos-node</span>
      </a>
      <button
        class="mobile-menu icon-button"
        :aria-label="menuOpen ? t('nav.close') : t('nav.open')"
        :aria-expanded="menuOpen"
        @click="menuOpen = !menuOpen"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <template v-if="!menuOpen">
            <path v-for="path in menuIconPaths" :key="path.d" v-bind="path" />
          </template>
          <path v-else d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
      <nav :aria-label="t('nav.main')" :class="{ expanded: menuOpen }">
        <a :class="{ 'nav-current': current === 'home' }" href="/" @click="menuOpen = false">
          {{ t("nav.home") }}
        </a>
        <a
          :class="{ 'nav-current': current === 'node' }"
          href="/download/"
          @click="menuOpen = false"
        >
          {{ t("nav.node") }}
        </a>
        <a
          :class="{ 'nav-current': current === 'ports' }"
          href="/ohos-npm-ports/"
          @click="menuOpen = false"
        >
          {{ t("nav.ports") }}
        </a>
        <div class="nav-controls">
          <div ref="languageRoot" class="language-select">
            <button
              id="language"
              ref="languageButton"
              class="language-button"
              :aria-label="t('action.language')"
              :title="t('action.language')"
              aria-haspopup="menu"
              :aria-expanded="languageOpen"
              aria-controls="language-menu"
              @click="toggleLanguageMenu"
              @keydown="onLanguageKeydown"
            >
              <svg
                class="language-icon"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke-width="1.5"
                stroke="currentColor"
                aria-hidden="true"
                data-slot="icon"
              >
                <path v-for="path in languageIconPaths" :key="path.d" v-bind="path" />
              </svg>
            </button>
            <div
              v-if="languageOpen"
              id="language-menu"
              class="language-menu"
              role="menu"
              :aria-label="t('language.menu')"
              @keydown="onMenuKeydown"
            >
              <button
                v-for="item in locales"
                :key="item.value"
                type="button"
                role="menuitemradio"
                :aria-checked="locale === item.value"
                :data-locale="item.value"
                :tabindex="locale === item.value ? 0 : -1"
                @click="chooseLocale(item.value)"
              >
                <span>{{ t(item.label) }}</span>
                <span class="language-check" aria-hidden="true">{{
                  locale === item.value ? "✓" : ""
                }}</span>
              </button>
            </div>
          </div>
          <button
            id="theme"
            class="icon-button"
            :aria-label="t('action.theme')"
            :title="t('action.theme')"
            @click="toggleTheme"
          >
            <svg v-if="theme === 'light'" viewBox="0 0 24 24" aria-hidden="true">
              <path v-for="path in sunIconPaths" :key="path.d" v-bind="path" />
            </svg>
            <svg v-else viewBox="0 0 24 24" aria-hidden="true">
              <path v-for="path in moonIconPaths" :key="path.d" v-bind="path" />
            </svg>
          </button>
          <a
            class="icon-button nav-github"
            href="https://github.com/ohos-node"
            aria-label="GitHub"
            title="GitHub"
            @click="menuOpen = false"
          >
            <img
              :src="theme === 'dark' ? '/github-mark-white.svg' : '/github-mark.svg'"
              width="22"
              height="22"
              alt=""
            />
          </a>
        </div>
      </nav>
    </div>
  </header>
</template>
