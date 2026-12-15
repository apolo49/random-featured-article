import { afterEach, describe, expect, it, vi } from "vitest";
import type { QuartzPluginData } from "@quartz-community/types";
import type { Element, Root } from "hast";
import { RandomFeaturedArticle } from "../src/transformer";
import { getFeaturedArticleCandidates, pickRandom } from "../src/featured-article";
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

const getScript = (root: Root): Element | undefined =>
  root.children.find(
    (node): node is Element => node.type === "element" && node.tagName === "script",
  );

const scriptText = (root: Root): string => {
  const script = getScript(root);
  return script ? textContent(script) : "";
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("RandomFeaturedArticle", () => {
  it("replaces the div with a loading placeholder and a client script", () => {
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

    const placeholder = root.children[1] as Element;
    expect(placeholder.tagName).toBe("div");
    expect(placeholder.properties.id).toBe("random-featured-article");
    expect(placeholder.properties.className).toContain("random-featured-article");
    expect(textContent(placeholder)).toContain("Loading featured article");
    expect(textContent(placeholder)).not.toContain("First summary");

    expect(getScript(root)).toBeDefined();
    const source = scriptText(root);
    expect(source).toContain("First summary");
    expect(source).toContain("Second summary");
    expect(source).toContain('"textOnly":false');
  });

  it("embeds text-only and full article link options", () => {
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

    const placeholder = root.children[1] as Element;
    expect(placeholder.properties.className).toContain("random-featured-article--text-only");
    expect(textContent(placeholder)).not.toContain("First summary");

    const source = scriptText(root);
    expect(source).toContain('"textOnly":true');
    expect(source).toContain('"showFullArticleLink":true');
    expect(source).toContain('"(Read more...)"');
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

    const placeholder = root.children[1] as Element;
    expect(placeholder.properties.className).toContain("random-featured-article--text-only");
    expect(textContent(placeholder)).not.toContain("First summary");

    const source = scriptText(root);
    expect(source).toContain('"textOnly":true');
    expect(source).toContain('"showFullArticleLink":false');
  });

  it("embeds the configured timezone for the browser", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-30T23:30:00Z"));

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

    const source = scriptText(root);
    expect(source).toContain('"timeZone":"UTC"');
    expect(source).toContain("First summary");
  });

  it("uses a custom div id and summary frontmatter key", () => {
    const root = rootWithDiv("featured");
    const files = [file("notes/alpha", { title: "Alpha", description: "Custom summary" })];

    runTransform({ divId: "featured", frontmatterSummaryKey: "description" }, root, "index", files);

    const placeholder = root.children[1] as Element;
    expect(placeholder.properties.id).toBe("featured");
    expect(textContent(placeholder)).not.toContain("Custom summary");

    const source = scriptText(root);
    expect(source).toContain("Custom summary");
    expect(source).toContain('"divId":"featured"');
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

    const source = scriptText(root);
    expect(source).toContain("First summary");
    expect(source).not.toContain("Home summary");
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

    const placeholder = root.children[1] as Element;
    expect(placeholder.properties.id).toBe("random-featured-article");
    expect(textContent(placeholder)).toContain("Loading featured article");

    const source = scriptText(root);
    expect(source).toContain('"articles":[]');
  });

  it("escapes summary text instead of injecting it as markup", () => {
    const root = rootWithDiv("random-featured-article");
    runTransform(
      { divId: "random-featured-article", frontmatterSummaryKey: "summary" },
      root,
      "index",
      [file("notes/alpha", { title: "Alpha", summary: "<script>alert(1)</script>" })],
    );

    const placeholder = root.children[1] as Element;
    expect(textContent(placeholder)).not.toContain("alert(1)");

    const source = scriptText(root);
    expect(source).not.toContain("<script>alert(1)</script>");
    expect(source).toContain("\\u003cscript>");
    expect(source).toContain("\\u003c/script>");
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

    const placeholder = root.children[1] as Element;
    expect(placeholder.properties.id).toBe("random-featured-article");
    expect(textContent(placeholder)).toContain("Loading featured article");

    const source = scriptText(root);
    expect(source).toContain('"divId":"random-featured-article"');
    expect(source).toContain("Alpha summary");
  });

  it("picks within bounds and handles empty lists", () => {
    expect(pickRandom([], () => 0)).toBeUndefined();
    expect(pickRandom(["a"], () => 1)).toBe("a");
    expect(pickRandom(["a", "b", "c"], () => 0)).toBe("a");
    expect(pickRandom(["a", "b", "c"], () => 0.999)).toBe("c");
  });
});
