import { afterEach, describe, expect, it, vi } from "vitest";
import type { QuartzPluginData } from "@quartz-community/types";
import type { Element, ElementContent, Root } from "hast";
import { RandomFeaturedArticle } from "../src/transformer";
import { getFeaturedArticleCandidates, pickRandom } from "../src/featured-article";
import { getDateKey, pickDailyArticle } from "../src/date";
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

const linksIn = (node: Element): Element[] => {
  const links: Element[] = [];
  const visit = (children: ElementContent[]): void => {
    for (const child of children) {
      if (child.type !== "element") continue;
      if (child.tagName === "a") links.push(child);
      visit(child.children);
    }
  };
  visit(node.children);
  return links;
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

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("RandomFeaturedArticle", () => {
  it("replaces the identified div with a random article that has a summary", () => {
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

    const article = root.children[1] as Element;
    expect(article.tagName).toBe("div");
    expect(article.properties.id).toBe("random-featured-article");
    expect(article.properties.className).toContain("random-featured-article");

    const rendered = textContent(article);
    expect(rendered).toContain("Featured article");
    expect(rendered).toMatch(/(Alpha[\s\S]*First summary)|(Beta[\s\S]*Second summary)/);

    const links = article.children.flatMap((child) =>
      child.type === "element" && child.tagName === "p" && Array.isArray(child.properties.className)
        ? child.properties.className.some((className) => String(className).endsWith("__title"))
          ? child.children.filter((grandchild) => grandchild.type === "element")
          : []
        : [],
    );
    expect(links).toHaveLength(1);
    const href = (links[0] as Element).properties.href;
    expect(["./notes/alpha", "./notes/beta"]).toContain(href);
    if (href === "./notes/alpha") expect(rendered).toContain("First summary");
    else expect(rendered).toContain("Second summary");
  });

  it("can render only the article text with a full article link", () => {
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
        showFullArticleLink: true,
        fullArticleText: "(Full article...)",
      },
      root,
      "index",
      files,
    );

    const article = root.children[1] as Element;
    expect(article.properties.className).toContain("random-featured-article--text-only");
    const rendered = textContent(article);
    expect(rendered).toContain("First summary");
    expect(rendered).not.toContain("Featured article");
    expect(rendered).not.toContain("Alpha");

    const links = linksIn(article);
    expect(links).toHaveLength(1);
    expect(links[0]!.properties.href).toBe("./notes/alpha");
    expect(textContent(links[0]!)).toBe("(Full article...)");
  });

  it("renders only the text when textOnly is enabled without a full article link", () => {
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

    const article = root.children[1] as Element;
    expect(article.properties.className).toContain("random-featured-article--text-only");
    expect(textContent(article)).toContain("First summary");
    expect(linksIn(article)).toHaveLength(0);
  });

  it("uses the Europe/London date and stays stable until the next day", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-30T23:30:00Z"));

    const files = [
      file("notes/alpha", { title: "Alpha", summary: "First summary" }),
      file("notes/beta", { title: "Beta", summary: "Second summary" }),
    ];
    const run = () => {
      const root = rootWithDiv("random-featured-article");
      runTransform(
        { divId: "random-featured-article", frontmatterSummaryKey: "summary" },
        root,
        "index",
        files,
      );
      return textContent(root.children[1]);
    };

    const first = run();
    expect(run()).toBe(first);

    // Next London date: 2026-07-02 00:30 BST.
    vi.setSystemTime(new Date("2026-07-01T23:30:00Z"));
    expect(run()).not.toBe(first);
  });

  it("uses the configured timeZone when choosing the day", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-30T23:30:00Z"));

    const files = [
      file("notes/alpha", { title: "Alpha", summary: "First summary" }),
      file("notes/beta", { title: "Beta", summary: "Second summary" }),
      file("notes/gamma", { title: "Gamma", summary: "Third summary" }),
    ];
    const candidates = getFeaturedArticleCandidates(files, "summary", "index");
    const londonPick = pickDailyArticle(candidates, getDateKey("Europe/London"));
    const utcPick = pickDailyArticle(candidates, getDateKey("UTC"));
    expect(londonPick?.title).not.toBe(utcPick?.title);

    const root = rootWithDiv("random-featured-article");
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

    const rendered = textContent(root.children[1] as Element);
    expect(rendered).toContain(utcPick?.title);
    expect(rendered).not.toContain(londonPick?.title);
  });

  it("uses a custom div id and summary frontmatter key", () => {
    const root = rootWithDiv("featured");
    const files = [file("notes/alpha", { title: "Alpha", description: "Custom summary" })];

    runTransform({ divId: "featured", frontmatterSummaryKey: "description" }, root, "index", files);

    const article = root.children[1] as Element;
    expect(article.properties.id).toBe("featured");
    expect(textContent(article)).toContain("Custom summary");
  });

  it("excludes the current page", () => {
    const root = rootWithDiv("random-featured-article");
    const files = [file("index", { title: "Home", summary: "Home summary" })];

    runTransform(
      { divId: "random-featured-article", frontmatterSummaryKey: "summary" },
      root,
      "index",
      files,
    );

    expect(textContent(root.children[1])).toContain("No featured article");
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

  it("renders a fallback when no article has a summary", () => {
    const root = rootWithDiv("random-featured-article");
    runTransform(
      { divId: "random-featured-article", frontmatterSummaryKey: "summary" },
      root,
      "index",
      [file("notes/alpha", { title: "Alpha" })],
    );

    expect(textContent(root.children[1])).toContain("No featured article");
    expect((root.children[1] as Element).properties.id).toBe("random-featured-article");
  });

  it("escapes summary text as text rather than markup", () => {
    const root = rootWithDiv("random-featured-article");
    runTransform(
      { divId: "random-featured-article", frontmatterSummaryKey: "summary" },
      root,
      "index",
      [file("notes/alpha", { title: "Alpha", summary: "<script>alert(1)</script>" })],
    );

    const article = root.children[1] as Element;
    expect(textContent(article)).toContain("<script>alert(1)</script>");
    const hasScriptElement = (node: unknown): boolean => {
      if (!node || typeof node !== "object") return false;
      const candidate = node as { type?: string; tagName?: string; children?: unknown[] };
      if (candidate.type === "element" && candidate.tagName === "script") return true;
      return Array.isArray(candidate.children) && candidate.children.some(hasScriptElement);
    };
    expect(hasScriptElement(article)).toBe(false);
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

    expect(textContent(root.children[1])).toContain("Alpha summary");
  });

  it("picks within bounds and handles empty lists", () => {
    expect(pickRandom([], () => 0)).toBeUndefined();
    expect(pickRandom(["a"], () => 1)).toBe("a");
    expect(pickRandom(["a", "b", "c"], () => 0)).toBe("a");
    expect(pickRandom(["a", "b", "c"], () => 0.999)).toBe("c");
  });
});
