import ArrowDownIcon from "@heroicons/vue/24/outline/esm/ArrowDownIcon.js";
import Bars3Icon from "@heroicons/vue/24/outline/esm/Bars3Icon.js";
import LanguageIcon from "@heroicons/vue/24/outline/esm/LanguageIcon.js";
import MoonIcon from "@heroicons/vue/24/outline/esm/MoonIcon.js";
import SunIcon from "@heroicons/vue/24/outline/esm/SunIcon.js";

const pathsOf = (icon) => icon().children.map((child) => child.props);

export const arrowDownPaths = pathsOf(ArrowDownIcon);
export const languageIconPaths = pathsOf(LanguageIcon);
export const menuIconPaths = pathsOf(Bars3Icon);
export const moonIconPaths = pathsOf(MoonIcon);
export const sunIconPaths = pathsOf(SunIcon);

export function iconSvg(paths, className = "") {
  return `<svg${className ? ` class="${className}"` : ""} viewBox="0 0 24 24" aria-hidden="true" data-slot="icon">${paths
    .map((path) => `<path d="${path.d}" />`)
    .join("")}</svg>`;
}

export function actionIconSvg(paths) {
  return iconSvg(paths, "hero-action-icon");
}
