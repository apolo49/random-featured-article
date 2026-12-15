import { RandomFeaturedArticleOptions, RandomFeaturedArticlePluginInstance } from './types.js';
export { FeaturedArticle } from './types.js';
export { BuildCtx, CSSResource, ChangeEvent, JSResource, PageGenerator, PageMatcher, ProcessedContent, QuartzComponent, QuartzComponentConstructor, QuartzComponentProps, QuartzEmitterPlugin, QuartzEmitterPluginInstance, QuartzFilterPlugin, QuartzFilterPluginInstance, QuartzPageTypePlugin, QuartzPageTypePluginInstance, QuartzPluginData, QuartzTransformerPlugin, QuartzTransformerPluginInstance, StaticResources, VirtualPage } from '@quartz-community/types';

/**
 * Replaces the target div with a loading placeholder and injects a small
 * client script. The script embeds the candidate list and chooses the article
 * in the browser on load, so the featured article changes without a rebuild.
 */
declare const RandomFeaturedArticle: (userOptions?: Partial<RandomFeaturedArticleOptions>) => RandomFeaturedArticlePluginInstance;

export { RandomFeaturedArticle, RandomFeaturedArticleOptions };
