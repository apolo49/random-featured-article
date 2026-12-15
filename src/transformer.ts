import type {
  BuildCtx,
  FullSlug,
  QuartzComponentProps,
  QuartzPluginData,
} from "@quartz-community/types";
import { resolveRelative } from "@quartz-community/utils";
import type { Element, ElementContent, Root, RootContent, Text } from "hast";
import type { PluggableList } from "unified";
import type { VFile } from "vfile";
import { getDateKey, pickDailyArticle } from "./date";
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

.random-featured-article--empty {
  border-left-color: var(--gray, #8a8a8a);
}

.random-featured-article--text-only {
  margin: 1.5rem 0;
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

interface RenderOptions {
  textOnly: boolean;
  showFullArticleLink: boolean;
  fullArticleText: string;
}

const renderFeaturedArticle = (
  article: FeaturedArticle,
  currentSlug: FullSlug,
  divId: string,
  options: RenderOptions,
): Element => {
  const href = resolveRelative(currentSlug, article.slug as FullSlug);
  const textChildren: ElementContent[] = [text(article.summary)];

  if (options.showFullArticleLink) {
    textChildren.push(text(" "), element("a", { href }, [text(options.fullArticleText)]));
  }

  if (options.textOnly) {
    return element(
      "div",
      {
        id: divId,
        className: ["random-featured-article", "random-featured-article--text-only"],
      },
      [element("p", { className: ["random-featured-article__text"] }, textChildren)],
    );
  }

  return element(
    "div",
    {
      id: divId,
      className: ["random-featured-article"],
    },
    [
      element("p", { className: ["random-featured-article__label"] }, [text("Featured article")]),
      element("p", { className: ["random-featured-article__title"] }, [
        element("a", { href }, [text(article.title)]),
      ]),
      element("p", { className: ["random-featured-article__summary"] }, textChildren),
    ],
  );
};

const renderFallback = (divId: string): Element =>
  element(
    "div",
    {
      id: divId,
      className: ["random-featured-article", "random-featured-article--empty"],
    },
    [
      element("p", { className: ["random-featured-article__summary"] }, [
        text(
          "No featured article is available. Add a summary to at least one article and rebuild.",
        ),
      ]),
    ],
  );

const replaceDiv = (nodes: RootContent[], divId: string, replacement: Element): boolean => {
  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index];
    if (!node) continue;

    if (node.type === "element") {
      const id = node.properties?.id;
      if (typeof id === "string" && id === divId) {
        nodes[index] = replacement;
        return true;
      }

      if (replaceDiv(node.children, divId, replacement)) return true;
    }
  }

  return false;
};

const pickForDate = (
  files: readonly QuartzPluginData[],
  summaryKey: string,
  currentSlug: string,
  timeZone: string,
): FeaturedArticle | undefined => {
  const candidates = getFeaturedArticleCandidates(files, summaryKey, currentSlug);
  return pickDailyArticle(candidates, getDateKey(timeZone));
};

const createDiskHtmlPlugin = (
  ctx: BuildCtx,
  divId: string,
  summaryKey: string,
  timeZone: string,
  renderOptions: RenderOptions,
): PluggableList => {
  const articles = getDiskArticles(ctx);
  return [
    () => (tree: Root, file: VFile) => {
      const currentSlug = (file.data.slug ?? "") as FullSlug;
      const article = pickForDate(articles, summaryKey, currentSlug, timeZone);
      const replacement = article
        ? renderFeaturedArticle(article, currentSlug, divId, renderOptions)
        : renderFallback(divId);

      replaceDiv(tree.children, divId, replacement);
    },
  ];
};

/**
 * Inserts a randomly chosen article (one that has a frontmatter summary) into
 * the first element whose id matches `divId`. The article is chosen once per
 * page build, so the index page gets a stable featured article until the next
 * build, much like Wikipedia's featured article rotation.
 */
export const RandomFeaturedArticle = (
  userOptions?: Partial<RandomFeaturedArticleOptions>,
): RandomFeaturedArticlePluginInstance => {
  const options = { ...defaultOptions, ...userOptions };
  const { divId, frontmatterSummaryKey, timeZone, textOnly, showFullArticleLink, fullArticleText } =
    options;
  const renderOptions: RenderOptions = {
    textOnly,
    showFullArticleLink,
    fullArticleText,
  };

  return {
    name: "RandomFeaturedArticle",
    markdownPlugins: () => [],
    // Quartz 5.0 has no renderTransforms; use a rehype plugin that reads the
    // markdown corpus from disk. Quartz 5.2+ has renderTransforms and passes
    // fully parsed files, so use that path when the version check says so.
    htmlPlugins: (ctx: BuildCtx) =>
      supportsRenderTransforms(ctx)
        ? []
        : createDiskHtmlPlugin(ctx, divId, frontmatterSummaryKey, timeZone, renderOptions),
    renderTransforms: (ctx?: BuildCtx) => {
      if (ctx?.argv && !supportsRenderTransforms(ctx)) return {};

      return {
        after: [
          (root: Root, slug: FullSlug, componentData: QuartzComponentProps) => {
            if (!divId) return;

            const article = pickForDate(
              componentData.allFiles,
              frontmatterSummaryKey,
              slug,
              timeZone,
            );
            const replacement = article
              ? renderFeaturedArticle(article, slug, divId, renderOptions)
              : renderFallback(divId);

            replaceDiv(root.children, divId, replacement);
          },
        ],
      };
    },
    externalResources() {
      return {
        css: [{ content: css, inline: true }],
      };
    },
  };
};
