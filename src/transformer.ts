import type { BuildCtx, FullSlug, QuartzComponentProps } from "@quartz-community/types";
import { resolveRelative } from "@quartz-community/utils";
import type { Element, ElementContent, Root, RootContent, Text } from "hast";
import type { PluggableList } from "unified";
import type { VFile } from "vfile";
import { createClientScript, type ClientPayload } from "./client";
import {
  getDiskArticles,
  getFeaturedArticleCandidates,
  type FeaturedArticle,
} from "./featured-article";
import { supportsRenderTransforms } from "./version";
import type { RandomFeaturedArticleOptions, RandomFeaturedArticlePluginInstance } from "./types";

const defaultOptions: Required<RandomFeaturedArticleOptions> = {
  divId: "random-featured-article",
  frontmatterSummaryKey: "summary",
  timeZone: "Europe/London",
  textOnly: false,
  showFullArticleLink: false,
  fullArticleText: "(Full article...)",
};

const css = `
.random-featured-article {
  margin: 1.5rem 0;
  padding: 1rem 1.25rem;
  border-left: 4px solid var(--secondary, #2b6cb0);
  border-radius: 4px;
  background: var(--light, #f6f6f6);
}

.random-featured-article__label {
  margin: 0 0 0.35rem;
  color: var(--darkgray, #5f6368);
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.random-featured-article__title {
  margin: 0 0 0.5rem;
  font-size: 1.35rem;
  line-height: 1.25;
}

.random-featured-article__title a {
  color: var(--dark, #1a1a1a);
  text-decoration: none;
}

.random-featured-article__title a:hover,
.random-featured-article__title a:focus {
  color: var(--secondary, #2b6cb0);
  text-decoration: underline;
}

.random-featured-article__summary {
  margin: 0;
  color: var(--darkgray, #5f6368);
}

.random-featured-article--text-only {
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
}

.random-featured-article__text {
  margin: 0;
  color: var(--dark, #1a1a1a);
}

.random-featured-article__text a,
.random-featured-article__summary a {
  color: var(--secondary, #2b6cb0);
  text-decoration: underline;
}
`;

const element = (
  tagName: string,
  properties: Element["properties"] = {},
  children: ElementContent[] = [],
): Element => ({ type: "element", tagName, properties, children });

const text = (value: string): Text => ({ type: "text", value });

const classNameArray = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value === "string") return value.split(/\s+/).filter(Boolean);
  return [];
};

interface RenderOptions {
  divId: string;
  timeZone: string;
  frontmatterSummaryKey: string;
  textOnly: boolean;
  showFullArticleLink: boolean;
  fullArticleText: string;
}

const createPayload = (
  articles: readonly FeaturedArticle[],
  currentSlug: FullSlug,
  options: RenderOptions,
): ClientPayload => ({
  timeZone: options.timeZone,
  textOnly: options.textOnly,
  showFullArticleLink: options.showFullArticleLink,
  fullArticleText: options.fullArticleText,
  articles: articles.map((article) => ({
    slug: article.slug,
    title: article.title,
    summary: article.summary,
    href: resolveRelative(currentSlug, article.slug as FullSlug),
  })),
});

/**
 * Configure the target div in place: keep its ID, add the plugin classes, store the
 * candidate payload in a data attribute, and leave a noscript fallback. The browser
 * script fills the div after the document has loaded.
 */
const configureDiv = (
  nodes: RootContent[],
  divId: string,
  payload: ClientPayload,
  textOnly: boolean,
): boolean => {
  for (const node of nodes) {
    if (!node) continue;

    if (node.type === "element") {
      const id = node.properties?.id;
      if (typeof id === "string" && id === divId) {
        const classes = classNameArray(node.properties.className);
        if (!classes.includes("random-featured-article")) classes.push("random-featured-article");
        if (textOnly && !classes.includes("random-featured-article--text-only")) {
          classes.push("random-featured-article--text-only");
        }

        node.properties.className = classes;
        node.properties["data-random-featured-article"] = JSON.stringify(payload);
        node.children = [
          element("noscript", {}, [
            element("p", { className: ["random-featured-article__summary"] }, [
              text("Enable JavaScript to see the featured article."),
            ]),
          ]),
        ];
        return true;
      }

      if (configureDiv(node.children, divId, payload, textOnly)) return true;
    }
  }

  return false;
};

const createDiskHtmlPlugin = (ctx: BuildCtx, options: RenderOptions): PluggableList => {
  const articles = getDiskArticles(ctx);
  return [
    () => (tree: Root, file: VFile) => {
      const currentSlug = (file.data.slug ?? "") as FullSlug;
      const candidates = getFeaturedArticleCandidates(
        articles,
        options.frontmatterSummaryKey,
        currentSlug,
      );

      if (
        !configureDiv(
          tree.children,
          options.divId,
          createPayload(candidates, currentSlug, options),
          options.textOnly,
        )
      ) {
        return;
      }

      tree.children.push(element("script", {}, [text(createClientScript())]));
    },
  ];
};

/**
 * Replace the target div with a data payload and a noscript fallback. The article
 * itself is chosen by the browser script after page load, so the build output does
 * not depend on the daily selection.
 */
export const RandomFeaturedArticle = (
  userOptions?: Partial<RandomFeaturedArticleOptions>,
): RandomFeaturedArticlePluginInstance => {
  const merged = { ...defaultOptions, ...userOptions };
  const options: RenderOptions = {
    divId: merged.divId,
    timeZone: merged.timeZone,
    frontmatterSummaryKey: merged.frontmatterSummaryKey,
    textOnly: merged.textOnly,
    showFullArticleLink: merged.showFullArticleLink,
    fullArticleText: merged.fullArticleText,
  };

  return {
    name: "RandomFeaturedArticle",
    markdownPlugins: () => [],
    // Quartz 5.0 has no renderTransforms; use a rehype plugin that reads the
    // markdown corpus from disk. Quartz 5.2+ has renderTransforms and passes
    // fully parsed files, so use that path when the version check says so.
    htmlPlugins: (ctx: BuildCtx) =>
      supportsRenderTransforms(ctx) ? [] : createDiskHtmlPlugin(ctx, options),
    renderTransforms: (ctx?: BuildCtx) => {
      if (ctx?.argv && !supportsRenderTransforms(ctx)) return {};

      return {
        after: [
          (root: Root, slug: FullSlug, componentData: QuartzComponentProps) => {
            if (!options.divId) return;

            const candidates = getFeaturedArticleCandidates(
              componentData.allFiles,
              options.frontmatterSummaryKey,
              slug,
            );

            configureDiv(
              root.children,
              options.divId,
              createPayload(candidates, slug, options),
              options.textOnly,
            );
          },
        ],
      };
    },
    externalResources() {
      return {
        css: [{ content: css, inline: true }],
        js: [{ script: createClientScript(), contentType: "inline", loadTime: "afterDOMReady" }],
      };
    },
  };
};
