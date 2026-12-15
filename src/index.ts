export { RandomFeaturedArticle } from "./transformer";
export type { RandomFeaturedArticleOptions } from "./types";
export type { FeaturedArticle } from "./featured-article";

// Re-export shared types from @quartz-community/types
export type {
  BuildCtx,
  ChangeEvent,
  CSSResource,
  JSResource,
  ProcessedContent,
  QuartzComponent,
  QuartzComponentProps,
  QuartzComponentConstructor,
  QuartzEmitterPlugin,
  QuartzEmitterPluginInstance,
  QuartzFilterPlugin,
  QuartzFilterPluginInstance,
  QuartzPageTypePlugin,
  QuartzPageTypePluginInstance,
  QuartzPluginData,
  QuartzTransformerPlugin,
  QuartzTransformerPluginInstance,
  StaticResources,
  PageMatcher,
  PageGenerator,
  VirtualPage,
} from "@quartz-community/types";
