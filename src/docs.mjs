export function nodeGuideUrl(locale) {
  const file = locale === "zh-CN" ? "README.zh-CN.md" : "README.md";
  return `https://github.com/ohos-node/ohos-node/blob/main/${file}`;
}

export function portDoc(path, locale = "zh-CN") {
  const language = locale === "zh-CN" ? "zh-CN" : "en";
  return `https://github.com/ohos-node/ohos-npm-ports/blob/main/docs/${language}/${path}`;
}
