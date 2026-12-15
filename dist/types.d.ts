import { QuartzTransformerPluginInstance, BuildCtx, TreeTransform } from '@quartz-community/types';
export { BuildCtx, CSSResource, ChangeEvent, JSResource, PageGenerator, PageMatcher, ProcessedContent, QuartzEmitterPlugin, QuartzEmitterPluginInstance, QuartzFilterPlugin, QuartzFilterPluginInstance, QuartzPageTypePlugin, QuartzPageTypePluginInstance, QuartzPluginData, QuartzTransformerPlugin, QuartzTransformerPluginInstance, StaticResources, TreeTransform, VirtualPage } from '@quartz-community/types';

interface FeaturedArticle {
    slug: string;
    title: string;
    summary: string;
}

interface RandomFeaturedArticleOptions {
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

interface RandomFeaturedArticlePluginInstance extends QuartzTransformerPluginInstance {
    renderTransforms: (ctx: BuildCtx) => {
        before?: TreeTransform[];
        after?: TreeTransform[];
    };
}

export type { FeaturedArticle, RandomFeaturedArticleOptions, RandomFeaturedArticlePluginInstance };
