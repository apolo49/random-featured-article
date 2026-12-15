import type { QuartzComponentProps, QuartzPluginData } from "@quartz-community/types";
import type { FullSlug } from "@quartz-community/types";

export const fullSlug = (value: string): FullSlug => value as FullSlug;

export const file = (slug: string, frontmatter: Record<string, unknown> = {}): QuartzPluginData =>
  ({ slug: fullSlug(slug), frontmatter }) as unknown as QuartzPluginData;

export const componentData = (allFiles: QuartzPluginData[], slug: string): QuartzComponentProps =>
  ({
    allFiles,
    fileData: { slug: fullSlug(slug) },
  }) as unknown as QuartzComponentProps;

export const textContent = (node: unknown): string => {
  if (!node || typeof node !== "object") return "";
  const candidate = node as { type?: string; value?: unknown; children?: unknown[] };
  if (candidate.type === "text") return typeof candidate.value === "string" ? candidate.value : "";
  if (Array.isArray(candidate.children)) {
    return candidate.children.map(textContent).join("");
  }
  return "";
};
