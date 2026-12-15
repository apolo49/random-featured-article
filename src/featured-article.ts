import { readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import matter from "gray-matter";
import type { BuildCtx, FilePath, FullSlug, QuartzPluginData } from "@quartz-community/types";
import { slugifyFilePath } from "@quartz-community/utils";

export interface FeaturedArticle {
  slug: string;
  title: string;
  summary: string;
}

const EXCLUDED_SLUG_PREFIXES = ["tags/", "tag/", "folders/", "folder/"];
const EXCLUDED_SLUGS = new Set(["404", "tags", "tag", "folders", "folder"]);

const normalizeSlug = (slug: unknown): string =>
  typeof slug === "string" ? slug.replace(/^\/+/, "").replace(/\/+$/, "") : "";

const getFrontmatter = (file: QuartzPluginData): Record<string, unknown> => {
  const frontmatter = file.frontmatter;
  return frontmatter && typeof frontmatter === "object"
    ? (frontmatter as Record<string, unknown>)
    : {};
};

const getNonEmptyString = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > 0 ? normalized : undefined;
};

export const getTitle = (file: QuartzPluginData): string => {
  const title = getNonEmptyString(getFrontmatter(file).title);
  if (title) return title;

  const slug = normalizeSlug(file.slug);
  return slug.split("/").filter(Boolean).pop() ?? "Untitled";
};

export const getSummary = (file: QuartzPluginData, summaryKey: string): string | undefined => {
  if (!summaryKey) return undefined;
  return getNonEmptyString(getFrontmatter(file)[summaryKey]);
};

/**
 * Quartz content pages have slugs; tag and folder indexes are virtual pages and
 * should not be featured as articles. Assets never reach this function because
 * they are not part of the published markdown content.
 */
export const isContentPage = (file: QuartzPluginData): boolean => {
  const slug = normalizeSlug(file.slug);
  if (!slug) return false;
  if (EXCLUDED_SLUGS.has(slug)) return false;
  return !EXCLUDED_SLUG_PREFIXES.some((prefix) => slug.startsWith(prefix));
};

export const getFeaturedArticleCandidates = (
  files: readonly QuartzPluginData[],
  summaryKey: string,
  currentSlug?: string,
): FeaturedArticle[] => {
  const current = normalizeSlug(currentSlug);

  return files
    .filter((file) => isContentPage(file))
    .filter((file) => !current || normalizeSlug(file.slug) !== current)
    .map((file) => {
      const summary = getSummary(file, summaryKey);
      if (!summary) return undefined;

      return {
        slug: normalizeSlug(file.slug),
        title: getTitle(file),
        summary,
      };
    })
    .filter((article): article is FeaturedArticle => article !== undefined);
};

export const pickRandom = <T>(
  items: readonly T[],
  random: () => number = Math.random,
): T | undefined => {
  if (items.length === 0) return undefined;
  const index = Math.min(items.length - 1, Math.floor(random() * items.length));
  return items[index];
};

export const getFeaturedArticle = (
  files: readonly QuartzPluginData[],
  summaryKey: string,
  currentSlug?: string,
  random: () => number = Math.random,
): FeaturedArticle | undefined => {
  const candidates = getFeaturedArticleCandidates(files, summaryKey, currentSlug);
  return pickRandom(candidates, random);
};

const readFrontmatter = (filePath: string): Record<string, unknown> => {
  const parsed = matter(readFileSync(filePath, "utf8"));
  return parsed.data && typeof parsed.data === "object"
    ? (parsed.data as Record<string, unknown>)
    : {};
};

const fileToQuartzData = (file: FilePath, directory: string): QuartzPluginData => {
  const absolute = isAbsolute(file) ? file : join(directory, file);
  return {
    slug: slugifyFilePath(file) as FullSlug,
    frontmatter: readFrontmatter(absolute),
    filePath: absolute,
  } as unknown as QuartzPluginData;
};

const articleCache = new WeakMap<BuildCtx, QuartzPluginData[]>();

/**
 * Quartz 5.0 passes only file paths (not parsed frontmatter) to transformers.
 * Read the markdown corpus from disk so the plugin can still choose from every
 * article. Quartz 5.1+ passes full `QuartzPluginData` objects through the
 * render-time transform instead.
 */
export const getDiskArticles = (ctx: BuildCtx): QuartzPluginData[] => {
  const cached = articleCache.get(ctx);
  if (cached) return cached;

  const articles = ctx.allFiles
    .filter((file) => file.endsWith(".md"))
    .map((file) => fileToQuartzData(file, ctx.argv.directory));
  articleCache.set(ctx, articles);
  return articles;
};
