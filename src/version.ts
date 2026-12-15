import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { BuildCtx } from "@quartz-community/types";

export interface Semver {
  major: number;
  minor: number;
  patch: number;
}

export const parseSemver = (version: string | null | undefined): Semver | undefined => {
  if (!version) return undefined;
  const match = version
    .trim()
    .replace(/^v/i, "")
    .match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return undefined;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
};

export const isAtLeast = (
  version: string | null | undefined,
  major: number,
  minor: number,
  patch = 0,
): boolean => {
  const parsed = parseSemver(version);
  if (!parsed) return false;
  if (parsed.major !== major) return parsed.major > major;
  if (parsed.minor !== minor) return parsed.minor > minor;
  return parsed.patch >= patch;
};

interface PackageJson {
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

const readPackageJson = (filePath: string): PackageJson | undefined => {
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as PackageJson;
  } catch {
    return undefined;
  }
};

const versionFromRange = (range: string | undefined): string | undefined =>
  range?.match(/(\d+\.\d+\.\d+)/)?.[1];

/**
 * Quartz does not currently pass its own version through BuildCtx, so detect it
 * from the site package.json. This covers both the Quartz dev repo (name
 * `@jackyzha0/quartz`) and an installed Quartz dependency. If the version
 * cannot be determined, return undefined and let the caller fall back to the
 * htmlPlugins implementation, which works on every supported version.
 */
export const detectQuartzVersion = (ctx: BuildCtx): string | undefined => {
  const embedded = (ctx as BuildCtx & { quartzVersion?: string }).quartzVersion;
  if (embedded) return embedded;

  const root = dirname(ctx.argv.directory);
  const pkg = readPackageJson(join(root, "package.json"));
  if (!pkg) return undefined;

  if (pkg.name === "@jackyzha0/quartz") return pkg.version;

  const range =
    pkg.dependencies?.["@jackyzha0/quartz"] ?? pkg.devDependencies?.["@jackyzha0/quartz"];
  return versionFromRange(range);
};

export const supportsRenderTransforms = (ctx: BuildCtx): boolean =>
  isAtLeast(detectQuartzVersion(ctx), 5, 2);
