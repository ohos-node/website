<script setup vapor>
import { watch } from "vue";
import HomePage from "./HomePage.vue";
import NodePage from "./NodePage.vue";
import PortsPage from "./PortsPage.vue";
import SiteFooter from "./SiteFooter.vue";
import SiteHeader from "./SiteHeader.vue";
import { locale, t } from "./preferences.mjs";
import { catalogPath } from "./paths.mjs";

const normalizedBase = catalogPath.endsWith("/") ? catalogPath : `${catalogPath}/`;
const matches = (base) =>
  location.pathname === base.slice(0, -1) || location.pathname.startsWith(base);
const page = matches(normalizedBase) ? "ports" : matches("/download/") ? "node" : "home";

watch(
  locale,
  () => {
    document.title =
      page === "ports"
        ? t("ports.pageTitle")
        : page === "node"
          ? t("node.pageTitle")
          : "ohos-node · Node.js for OpenHarmony";
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        "content",
        page === "ports"
          ? t("ports.staticMeta")
          : page === "node"
            ? t("node.description")
            : t("home.description"),
      );
  },
  { immediate: true },
);
</script>

<template>
  <a class="skip" href="#main">{{ t("action.skip") }}</a>
  <SiteHeader :current="page" />
  <HomePage v-if="page === 'home'" />
  <NodePage v-else-if="page === 'node'" />
  <PortsPage v-else />
  <SiteFooter v-if="page === 'home'" />
</template>
