export { portDoc } from "./docs.mjs";

export const catalogBase = import.meta.env.CATALOG_BASE || "/ohos-npm-ports/";
export const catalogPath = new URL(catalogBase, location.origin).pathname;
export const catalogUrl = new URL(catalogBase, location.origin).href;
