export type {
  BuildCtx,
  ChangeEvent,
  CSSResource,
  JSResource,
  ProcessedContent,
  QuartzEmitterPlugin,
  QuartzEmitterPluginInstance,
  QuartzFilterPlugin,
  QuartzFilterPluginInstance,
  QuartzPluginData,
  QuartzTransformerPlugin,
  QuartzTransformerPluginInstance,
  StaticResources,
  PageMatcher,
  PageGenerator,
  VirtualPage,
  QuartzPageTypePlugin,
  QuartzPageTypePluginInstance,
  TreeTransform,
} from "@quartz-community/types";

export interface RandomFeaturedArticleOptions {
  /** id of the div that should receive the featured article. */
  divId: string;
  /** frontmatter key containing the article summary. */
  frontmatterSummaryKey: string;
  /** IANA timezone used to determine the current featured-article day. */
  timeZone: string;
  /** Render only the article text, without the label, title, or card styling. */
  textOnly: boolean;
  /** Append a link to the full article after the text/summary. */
  showFullArticleLink: boolean;
  /** Text for the full-article link. */
  fullArticleText: string;
}

import type {
  BuildCtx,
  QuartzTransformerPluginInstance,
  TreeTransform,
} from "@quartz-community/types";

export interface RandomFeaturedArticlePluginInstance extends QuartzTransformerPluginInstance {
  renderTransforms: (ctx: BuildCtx) => {
    before?: TreeTransform[];
    after?: TreeTransform[];
  };
}

export type { FeaturedArticle } from "./featured-article";
