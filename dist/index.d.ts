import { RandomFeaturedArticleOptions, RandomFeaturedArticlePluginInstance } from './types.js';
export { FeaturedArticle } from './types.js';
export { BuildCtx, CSSResource, ChangeEvent, JSResource, PageGenerator, PageMatcher, ProcessedContent, QuartzComponent, QuartzComponentConstructor, QuartzComponentProps, QuartzEmitterPlugin, QuartzEmitterPluginInstance, QuartzFilterPlugin, QuartzFilterPluginInstance, QuartzPageTypePlugin, QuartzPageTypePluginInstance, QuartzPluginData, QuartzTransformerPlugin, QuartzTransformerPluginInstance, StaticResources, VirtualPage } from '@quartz-community/types';

/**
 * Replace the target div with a data payload and a noscript fallback. The article
 * itself is chosen by the browser script after page load, so the build output does
 * not depend on the daily selection.
 */
declare const RandomFeaturedArticle: (userOptions?: Partial<RandomFeaturedArticleOptions>) => RandomFeaturedArticlePluginInstance;

export { RandomFeaturedArticle, RandomFeaturedArticleOptions };
