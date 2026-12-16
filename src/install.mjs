export const defaultVersion = "v26.15.0";
export const defaultArch = "arm64";

export function createInstallMethods(version = defaultVersion, arch = defaultArch) {
  const archive = "node-$VERSION-openharmony-$ARCH.tar.gz";
  const download = (base) => `VERSION=${version}
ARCH=${arch}
curl -fLO "${base}/${archive}"
tar -zxf "${archive}"
export PATH="$PWD/node-$VERSION-openharmony-$ARCH/bin:$PATH"`;
  const major = version.slice(1).split(".")[0];
  return {
    dist: download("https://ohos-node.com/dist/$VERSION"),
    github: download("https://github.com/ohos-node/ohos-node/releases/download/$VERSION"),
    nvm: `export NVM_NODEJS_ORG_MIRROR=https://ohos-node.com/dist
nvm install ${major}`,
    fnm: `export FNM_NODE_DIST_MIRROR=https://ohos-node.com/dist
fnm install ${major}`,
  };
}

export const installMethods = createInstallMethods();

export const installMethodOrder = ["dist", "github", "nvm", "fnm"];
export const installMethodLinks = {
  dist: { url: "https://ohos-node.com/dist/", label: "node.openDist" },
  github: { url: "https://github.com/ohos-node/ohos-node/releases", label: "node.openReleases" },
  nvm: { url: "https://github.com/nvm-sh/nvm", label: "node.nvmProject" },
  fnm: { url: "https://atomgit.com/Harmonybrew", label: "node.harmonybrew" },
};
