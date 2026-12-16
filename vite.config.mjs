import { defineConfig } from "vite-plus";
import vue from "@vitejs/plugin-vue";
import { generateStatic } from "./scripts/static-pages.mjs";
import { resolve } from "node:path";
import { pagesBase } from "./scripts/pages-base.mjs";

const catalogBase = pagesBase(process.env.GITHUB_REPOSITORY, process.env.PAGES_BASE_PATH);

export default defineConfig({
  base: "/",
  define: {
    "import.meta.env.CATALOG_BASE": JSON.stringify(catalogBase),
  },
  plugins: [
    vue(),
    {
      name: "catalog-static-pages",
      apply: "build",
      async closeBundle() {
        await generateStatic({
          outDir: resolve(import.meta.dirname, "dist"),
          base: catalogBase,
          siteOrigin: process.env.SITE_ORIGIN || "https://ohos-node.com",
          target: process.env.BUILD_TARGET || "all",
        });
      },
    },
  ],
  test: { include: ["tests/*.test.mjs"], pool: "threads" },
});
