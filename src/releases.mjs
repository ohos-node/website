import { defaultVersion } from "./install.mjs";

const fallbackRelease = {
  version: defaultVersion,
  date: "2026-12-14",
  architectures: ["arm64", "x64"],
};

function usableReleases(records) {
  return (
    Array.isArray(records) &&
    records.length > 0 &&
    records.every(
      (record) =>
        typeof record.version === "string" &&
        Array.isArray(record.architectures) &&
        record.architectures.length > 0,
    )
  );
}

export async function loadReleases({ fetcher = fetch } = {}) {
  try {
    const response = await fetcher("/download/releases.json", {
      cache: "no-cache",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Release snapshot returned ${response.status}`);
    const { dist, github } = await response.json();
    if (!usableReleases(dist) || !usableReleases(github))
      throw new Error("Release snapshot is incomplete");
    return { dist, github };
  } catch {
    return {
      dist: [{ ...fallbackRelease }],
      github: [{ ...fallbackRelease }],
    };
  }
}

export { fallbackRelease };
