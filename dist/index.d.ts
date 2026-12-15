import { RandomFeaturedArticleOptions, RandomFeaturedArticlePluginInstance } from './types.js';
export { FeaturedArticle } from './types.js';
export { BuildCtx, CSSResource, ChangeEvent, JSResource, PageGenerator, PageMatcher, ProcessedContent, QuartzComponent, QuartzComponentConstructor, QuartzComponentProps, QuartzEmitterPlugin, QuartzEmitterPluginInstance, QuartzFilterPlugin, QuartzFilterPluginInstance, QuartzPageTypePlugin, QuartzPageTypePluginInstance, QuartzPluginData, QuartzTransformerPlugin, QuartzTransformerPluginInstance, StaticResources, VirtualPage } from '@quartz-community/types';

/**
 * Inserts a randomly chosen article (one that has a frontmatter summary) into
 * the first element whose id matches `divId`. The article is chosen once per
 * page build, so the index page gets a stable featured article until the next
 * build, much like Wikipedia's featured article rotation.
 */
declare const RandomFeaturedArticle: (userOptions?: Partial<RandomFeaturedArticleOptions>) => RandomFeaturedArticlePluginInstance;

export { RandomFeaturedArticle, RandomFeaturedArticleOptions };
