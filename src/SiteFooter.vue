<script setup vapor>
import { nodeGuideUrl, portDoc } from "./docs.mjs";
import { locale, t } from "./preferences.mjs";
</script>

<template>
  <footer class="site-footer">
    <div class="shell footer">
      <nav class="footer-links" :aria-label="t('footer.documents')">
        <a :href="nodeGuideUrl(locale)">{{ t("footer.nodeGuide") }} ↗</a>
        <a :href="portDoc('user/usage.md', locale)">{{ t("footer.portUsage") }} ↗</a>
        <a :href="portDoc('contributor/porting-guide.md', locale)">
          {{ t("footer.portingGuide") }} ↗
        </a>
      </nav>
    </div>
  </footer>
</template>
