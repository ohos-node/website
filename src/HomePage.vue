<script setup vapor>
import { t } from "./preferences.mjs";
import { arrowDownPaths } from "./icons.mjs";
</script>

<template>
  <main id="main" class="home-main">
    <section class="shell home-hero" aria-labelledby="home-title">
      <div class="home-hero-copy">
        <h1 id="home-title">
          {{ t("home.title") }}<br /><span class="gradient-text">{{ t("home.titleAccent") }}</span>
        </h1>
        <p class="home-hero-description">{{ t("home.description") }}</p>
        <div class="hero-actions">
          <a class="button primary" href="/download/">
            {{ t("home.primary") }}
            <svg class="hero-action-icon" viewBox="0 0 24 24" aria-hidden="true" data-slot="icon">
              <path v-for="path in arrowDownPaths" :key="path.d" v-bind="path" />
            </svg>
          </a>
          <a class="button secondary" href="/ohos-npm-ports/">
            {{ t("home.secondary") }}
          </a>
        </div>
      </div>
      <div class="runtime-visual" :aria-label="t('runtime.exampleAria')" role="img">
        <div class="runtime-glow"></div>
        <div class="runtime-topline"><span class="runtime-label">OHOS-NODE</span></div>
        <div class="runtime-brand">
          <img class="runtime-logo" src="/logo.svg" width="220" height="220" alt="" />
          <div class="runtime-example">
            <div class="runtime-code">
              <div><span class="code-prompt">$</span> node -p "process.platform"</div>
              <div class="code-output">openharmony</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>
</template>
