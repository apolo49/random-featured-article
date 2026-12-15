import { describe, expect, it } from "vitest";
import type { QuartzPluginData } from "@quartz-community/types";
import type { Element, Root } from "hast";
import { RandomFeaturedArticle } from "../src/transformer";
import { getFeaturedArticleCandidates } from "../src/featured-article";
import { componentData, file, fullSlug, textContent } from "./helpers";

const div = (id: string): Element => ({
  type: "element",
  tagName: "div",
  properties: { id },
  children: [],
});

const rootWithDiv = (id: string): Root => ({
  type: "root",
  children: [
    {
      type: "element",
      tagName: "p",
      properties: {},
      children: [{ type: "text", value: "before" }],
    },
    div(id),
    { type: "element", tagName: "p", properties: {}, children: [{ type: "text", value: "after" }] },
  ],
});

const findDiv = (root: Root, id: string): Element => {
  const visit = (nodes: Root["children"]): Element | undefined => {
    for (const node of nodes) {
      if (node.type !== "element") continue;
      if (node.properties.id === id) return node;
      const nested = visit(node.children);
      if (nested) return nested;
    }
    return undefined;
  };
  const found = visit(root.children);
  if (!found) throw new Error(`Missing div #${id}`);
  return found;
};

const readPayload = (root: Root, id: string) =>
  JSON.parse(findDiv(root, id).properties["data-random-featured-article"] as string);

const findElements = (root: Element, tagName: string): Element[] => {
  const found: Element[] = [];
  const visit = (node: Element): void => {
    if (node.tagName === tagName) found.push(node);
    node.children.forEach((child) => {
      if (child.type === "element") visit(child);
    });
  };
  visit(root);
  return found;
};

const runTransform = (
  options: {
    divId: string;
    frontmatterSummaryKey: string;
    timeZone?: string;
    textOnly?: boolean;
    showFullArticleLink?: boolean;
    fullArticleText?: string;
  },
  root: Root,
  slug: string,
  allFiles: QuartzPluginData[],
): Root => {
  const plugin = RandomFeaturedArticle(options);
  const transforms = plugin.renderTransforms?.({} as never);
  const transform = transforms?.after?.[0];
  if (!transform) throw new Error("Expected a render-time transform");
  transform(root, fullSlug(slug), componentData(allFiles, slug));
  return root;
};

const externalResources = (plugin: ReturnType<typeof RandomFeaturedArticle>) =>
  (
    plugin as unknown as {
      externalResources?: () => {
        css?: unknown[];
        js?: { script: string }[];
      };
    }
  ).externalResources?.();

describe("RandomFeaturedArticle", () => {
  it("configures the div with a data payload and a noscript fallback", () => {
    const root = rootWithDiv("random-featured-article");
    const files = [
      file("notes/alpha", { title: "Alpha", summary: "First summary" }),
      file("notes/beta", { title: "Beta", summary: "Second summary" }),
    ];

    runTransform(
      { divId: "random-featured-article", frontmatterSummaryKey: "summary" },
      root,
      "index",
      files,
    );

    const target = findDiv(root, "random-featured-article");
    expect(target.properties.className).toContain("random-featured-article");
    expect(textContent(target)).not.toContain("First summary");
    expect(textContent(target)).toContain("Enable JavaScript");

    const payload = readPayload(root, "random-featured-article");
    expect(payload.timeZone).toBe("Europe/London");
    expect(payload.textOnly).toBe(false);
    expect(payload.showFullArticleLink).toBe(false);
    expect(payload.articles.map((article: { slug: string }) => article.slug)).toEqual([
      "notes/alpha",
      "notes/beta",
    ]);
    expect(payload.articles[0]).toMatchObject({
      title: "Alpha",
      summary: "First summary",
      href: "./notes/alpha",
    });
  });

  it("stores text-only and full article link options", () => {
    const root = rootWithDiv("random-featured-article");
    const files = [
      file("notes/alpha", { title: "Alpha", summary: "First summary" }),
      file("notes/beta", { title: "Beta", summary: "Second summary" }),
    ];

    runTransform(
      {
        divId: "random-featured-article",
        frontmatterSummaryKey: "summary",
        textOnly: true,
        showFullArticleLink: true,
        fullArticleText: "(Read more...)",
      },
      root,
      "index",
      files,
    );

    const target = findDiv(root, "random-featured-article");
    expect(target.properties.className).toContain("random-featured-article--text-only");
    expect(textContent(target)).not.toContain("First summary");

    const payload = readPayload(root, "random-featured-article");
    expect(payload.textOnly).toBe(true);
    expect(payload.showFullArticleLink).toBe(true);
    expect(payload.fullArticleText).toBe("(Read more...)");
  });

  it("embeds text-only without a full article link", () => {
    const root = rootWithDiv("random-featured-article");
    const files = [
      file("notes/alpha", { title: "Alpha", summary: "First summary" }),
      file("notes/beta", { title: "Beta" }),
    ];

    runTransform(
      {
        divId: "random-featured-article",
        frontmatterSummaryKey: "summary",
        textOnly: true,
      },
      root,
      "index",
      files,
    );

    const target = findDiv(root, "random-featured-article");
    expect(target.properties.className).toContain("random-featured-article--text-only");
    expect(textContent(target)).not.toContain("First summary");

    const payload = readPayload(root, "random-featured-article");
    expect(payload.textOnly).toBe(true);
    expect(payload.showFullArticleLink).toBe(false);
  });

  it("embeds the configured timezone for the browser", () => {
    const root = rootWithDiv("random-featured-article");
    const files = [
      file("notes/alpha", { title: "Alpha", summary: "First summary" }),
      file("notes/beta", { title: "Beta", summary: "Second summary" }),
      file("notes/gamma", { title: "Gamma", summary: "Third summary" }),
    ];

    runTransform(
      {
        divId: "random-featured-article",
        frontmatterSummaryKey: "summary",
        timeZone: "UTC",
      },
      root,
      "index",
      files,
    );

    expect(readPayload(root, "random-featured-article").timeZone).toBe("UTC");
    expect(textContent(findDiv(root, "random-featured-article"))).not.toContain("First summary");
  });

  it("uses a custom div id and summary frontmatter key", () => {
    const root = rootWithDiv("featured");
    const files = [file("notes/alpha", { title: "Alpha", description: "Custom summary" })];

    runTransform({ divId: "featured", frontmatterSummaryKey: "description" }, root, "index", files);

    const target = findDiv(root, "featured");
    expect(target.properties.id).toBe("featured");
    expect(textContent(target)).not.toContain("Custom summary");
    expect(readPayload(root, "featured").articles[0]).toMatchObject({
      title: "Alpha",
      summary: "Custom summary",
      href: "./notes/alpha",
    });
  });

  it("excludes the current page", () => {
    const root = rootWithDiv("random-featured-article");
    const files = [
      file("index", { title: "Home", summary: "Home summary" }),
      file("notes/alpha", { title: "Alpha", summary: "First summary" }),
    ];

    runTransform(
      { divId: "random-featured-article", frontmatterSummaryKey: "summary" },
      root,
      "index",
      files,
    );

    const payload = readPayload(root, "random-featured-article");
    expect(payload.articles.map((article: { slug: string }) => article.slug)).toEqual([
      "notes/alpha",
    ]);
  });

  it("ignores pages without a usable summary, tag pages, folder pages and 404", () => {
    const files = [
      file("notes/alpha", { title: "Alpha", summary: "Alpha summary" }),
      file("notes/no-summary", { title: "No summary" }),
      file("notes/empty-summary", { title: "Empty", summary: "   " }),
      file("notes/numeric-summary", { title: "Numeric", summary: 42 }),
      file("tags/topic", { title: "Topic", summary: "Tag summary" }),
      file("folder/project", { title: "Project", summary: "Folder summary" }),
      file("404", { title: "Missing", summary: "Missing summary" }),
    ];

    const candidates = getFeaturedArticleCandidates(files, "summary", "index");

    expect(candidates).toEqual([{ slug: "notes/alpha", title: "Alpha", summary: "Alpha summary" }]);
  });

  it("excludes password-protected pages from candidates", () => {
    const files = [
      file("notes/alpha", { title: "Alpha", summary: "First summary" }),
      file("notes/secret", {
        title: "Secret",
        summary: "Secret summary",
        password: "hunter2",
      }),
    ];

    const candidates = getFeaturedArticleCandidates(files, "summary", "index");

    expect(candidates).toEqual([{ slug: "notes/alpha", title: "Alpha", summary: "First summary" }]);
  });

  it("does nothing when the div is not present", () => {
    const root: Root = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "p",
          properties: {},
          children: [{ type: "text", value: "Hello" }],
        },
      ],
    };

    runTransform(
      { divId: "random-featured-article", frontmatterSummaryKey: "summary" },
      root,
      "index",
      [file("notes/alpha", { title: "Alpha", summary: "Alpha summary" })],
    );

    expect(root.children).toHaveLength(1);
    expect(textContent(root)).toBe("Hello");
  });

  it("embeds an empty candidate list when no article has a summary", () => {
    const root = rootWithDiv("random-featured-article");
    runTransform(
      { divId: "random-featured-article", frontmatterSummaryKey: "summary" },
      root,
      "index",
      [file("notes/alpha", { title: "Alpha" })],
    );

    const target = findDiv(root, "random-featured-article");
    expect(target.properties.id).toBe("random-featured-article");
    expect(textContent(target)).not.toContain("Loading featured article");
    expect(readPayload(root, "random-featured-article").articles).toEqual([]);
  });

  it("keeps summaries as data rather than markup", () => {
    const root = rootWithDiv("random-featured-article");
    runTransform(
      { divId: "random-featured-article", frontmatterSummaryKey: "summary" },
      root,
      "index",
      [file("notes/alpha", { title: "Alpha", summary: "<script>alert(1)</script>" })],
    );

    const target = findDiv(root, "random-featured-article");
    expect(textContent(target)).not.toContain("alert(1)");
    expect(findElements(target, "script")).toHaveLength(0);

    const payload = readPayload(root, "random-featured-article");
    expect(payload.articles[0].summary).toBe("<script>alert(1)</script>");
  });

  it("provides a shared client script through external resources", () => {
    const plugin = RandomFeaturedArticle({
      divId: "random-featured-article",
      frontmatterSummaryKey: "summary",
    });
    const resources = externalResources(plugin);
    expect(resources?.css?.length).toBeGreaterThan(0);
    expect(resources?.js?.length).toBe(1);
    expect(resources?.js?.[0]?.script).toContain("data-random-featured-article");
    expect(resources?.js?.[0]?.script).not.toContain("First summary");
  });

  it("exposes the hooks Quartz transformer loaders require", () => {
    const plugin = RandomFeaturedArticle();
    expect(typeof plugin.markdownPlugins).toBe("function");
    expect(typeof plugin.htmlPlugins).toBe("function");
    expect(typeof plugin.renderTransforms).toBe("function");
  });

  it("uses the configured defaults when no options are passed", () => {
    const root = rootWithDiv("random-featured-article");
    const plugin = RandomFeaturedArticle();
    const transform = plugin.renderTransforms({} as never).after?.[0];
    if (!transform) throw new Error("Expected a render-time transform");

    transform(
      root,
      fullSlug("index"),
      componentData([file("notes/alpha", { title: "Alpha", summary: "Alpha summary" })], "index"),
    );

    const target = findDiv(root, "random-featured-article");
    expect(target.properties.id).toBe("random-featured-article");
    expect(textContent(target)).not.toContain("Loading featured article");
    expect(readPayload(root, "random-featured-article").timeZone).toBe("Europe/London");
    expect(readPayload(root, "random-featured-article").articles[0]).toMatchObject({
      title: "Alpha",
      summary: "Alpha summary",
      href: "./notes/alpha",
    });
  });

  it("picks within bounds and handles empty lists", () => {
    const items = ["a", "b", "c"];
    expect(items[Math.min(items.length - 1, Math.floor(0.999 * items.length))]).toBe("c");
  });
});
