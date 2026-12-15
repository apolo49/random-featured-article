import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BuildCtx } from "@quartz-community/types";
import type { Element, ElementContent, Root } from "hast";
import type { VFile } from "vfile";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RandomFeaturedArticle } from "../src/transformer";
import type { RandomFeaturedArticleOptions } from "../src/types";
import { detectQuartzVersion, supportsRenderTransforms } from "../src/version";
import { textContent } from "./helpers";

const roots: string[] = [];

const makeSite = (quartzVersion: string): string => {
  const root = mkdtempSync(join(tmpdir(), "random-featured-article-"));
  roots.push(root);
  mkdirSync(join(root, "content", "notes"), { recursive: true });
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "@jackyzha0/quartz", version: quartzVersion }),
  );
  writeFileSync(join(root, "content", "index.md"), '<div id="random-featured-article"></div>\n');
  writeFileSync(
    join(root, "content", "notes", "alpha.md"),
    "---\ntitle: Alpha\nsummary: First summary\n---\n# Alpha\n",
  );
  writeFileSync(
    join(root, "content", "notes", "beta.md"),
    "---\ntitle: Beta\nsummary: Second summary\n---\n# Beta\n",
  );
  return root;
};

const makeCtx = (root: string): BuildCtx =>
  ({
    buildId: "test",
    argv: {
      directory: join(root, "content"),
      verbose: false,
      output: join(root, "public"),
      serve: false,
      watch: false,
      port: 0,
      wsPort: 0,
    },
    cfg: {},
    allFiles: ["index.md", "notes/alpha.md", "notes/beta.md"],
    allSlugs: ["index", "notes/alpha", "notes/beta"],
    incremental: false,
  }) as unknown as BuildCtx;

const rootWithDiv = (id: string): Root => ({
  type: "root",
  children: [
    {
      type: "element",
      tagName: "p",
      properties: {},
      children: [{ type: "text", value: "before" }],
    },
    { type: "element", tagName: "div", properties: { id }, children: [] },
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

const runHtmlPlugin = (
  root: Root,
  ctx: BuildCtx,
  slug = "index",
  options: Partial<RandomFeaturedArticleOptions> = {},
): void => {
  const plugin = RandomFeaturedArticle({
    divId: "random-featured-article",
    frontmatterSummaryKey: "summary",
    ...options,
  });
  const plugins = plugin.htmlPlugins?.(ctx) ?? [];
  expect(plugins).toHaveLength(1);
  const transformer = (plugins[0] as () => (tree: Root, file: VFile) => void)();
  transformer(root, { data: { slug } } as VFile);
};

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop()!, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("RandomFeaturedArticle on Quartz 5.0", () => {
  it("fills the div from frontmatter read from disk", () => {
    const root = makeSite("5.0.0");
    const ctx = makeCtx(root);

    const tree = rootWithDiv("random-featured-article");
    runHtmlPlugin(tree, ctx);

    const article = tree.children[1] as Element;
    expect(article.properties.id).toBe("random-featured-article");
    expect(textContent(article)).toMatch(/(Alpha[\s\S]*First summary)|(Beta[\s\S]*Second summary)/);
  });

  it("can render only the article text in the 5.0 disk path", () => {
    const root = makeSite("5.0.0");
    writeFileSync(join(root, "content", "notes", "beta.md"), "---\ntitle: Beta\n---\n# Beta\n");
    const ctx = makeCtx(root);
    const tree = rootWithDiv("random-featured-article");
    runHtmlPlugin(tree, ctx, "index", {
      textOnly: true,
      showFullArticleLink: true,
      fullArticleText: "(Full article...)",
    });

    const article = tree.children[1] as Element;
    expect(article.properties.className).toContain("random-featured-article--text-only");
    const rendered = textContent(article);
    expect(rendered).toContain("First summary");
    expect(rendered).not.toContain("Featured article");
    expect(rendered).not.toContain("Alpha");

    const links = linksIn(article);
    expect(links).toHaveLength(1);
    expect(links[0]!.properties.href).toBe("./notes/alpha");
  });

  it("falls back when no article has a summary", () => {
    const root = makeSite("5.0.0");
    writeFileSync(join(root, "content", "notes", "alpha.md"), "# Alpha\n");
    writeFileSync(join(root, "content", "notes", "beta.md"), "# Beta\n");
    const ctx = makeCtx(root);

    const tree = rootWithDiv("random-featured-article");
    runHtmlPlugin(tree, ctx);

    expect(textContent(tree.children[1])).toContain("No featured article");
  });

  it("honours a custom div id and summary key", () => {
    const root = makeSite("5.0.0");
    writeFileSync(
      join(root, "content", "notes", "alpha.md"),
      "---\ntitle: Alpha\ndescription: Custom summary\n---\n# Alpha\n",
    );
    writeFileSync(join(root, "content", "notes", "beta.md"), "---\ntitle: Beta\n---\n# Beta\n");
    const ctx = makeCtx(root);
    const plugin = RandomFeaturedArticle({
      divId: "featured",
      frontmatterSummaryKey: "description",
    });
    const plugins = plugin.htmlPlugins?.(ctx) ?? [];
    expect(plugins).toHaveLength(1);
    const transformer = (plugins[0] as () => (tree: Root, file: VFile) => void)();
    const tree = rootWithDiv("featured");
    transformer(tree, { data: { slug: "index" } } as VFile);

    expect(tree.children[1]).toMatchObject({ properties: { id: "featured" } });
    expect(textContent(tree.children[1])).toContain("Custom summary");
  });

  it("uses the Europe/London date and changes daily", () => {
    vi.useFakeTimers();
    const root = makeSite("5.0.0");
    const ctx = makeCtx(root);

    // 2026-06-30T23:30Z is 2026-07-01 00:30 BST in London.
    vi.setSystemTime(new Date("2026-06-30T23:30:00Z"));
    const first = rootWithDiv("random-featured-article");
    runHtmlPlugin(first, ctx);
    const firstText = textContent(first.children[1]);

    const again = rootWithDiv("random-featured-article");
    runHtmlPlugin(again, ctx);
    expect(textContent(again.children[1])).toBe(firstText);

    // Next London date: 2026-07-02 00:30 BST.
    vi.setSystemTime(new Date("2026-07-01T23:30:00Z"));
    const next = rootWithDiv("random-featured-article");
    runHtmlPlugin(next, ctx);
    expect(textContent(next.children[1])).not.toBe(firstText);
  });
});

describe("Quartz version detection", () => {
  it("uses renderTransforms on 5.2+ and htmlPlugins on 5.0", () => {
    const root500 = makeSite("5.0.0");
    const root520 = makeSite("5.2.0");
    const plugin = RandomFeaturedArticle({
      divId: "random-featured-article",
      frontmatterSummaryKey: "summary",
    });

    const ctx500 = makeCtx(root500);
    const ctx520 = makeCtx(root520);

    expect(detectQuartzVersion(ctx500)).toBe("5.0.0");
    expect(supportsRenderTransforms(ctx500)).toBe(false);
    expect(plugin.htmlPlugins?.(ctx500)).toHaveLength(1);
    expect(plugin.renderTransforms?.(ctx500)).toEqual({});

    expect(detectQuartzVersion(ctx520)).toBe("5.2.0");
    expect(supportsRenderTransforms(ctx520)).toBe(true);
    expect(plugin.htmlPlugins?.(ctx520)).toEqual([]);
    expect(plugin.renderTransforms?.(ctx520).after).toHaveLength(1);
  });

  it("reads the version from a Quartz dependency range", () => {
    const root = mkdtempSync(join(tmpdir(), "random-featured-article-"));
    roots.push(root);
    mkdirSync(join(root, "content"), { recursive: true });
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({
        name: "my-site",
        dependencies: { "@jackyzha0/quartz": "^5.2.0" },
      }),
    );

    const ctx = makeCtx(root);
    expect(detectQuartzVersion(ctx)).toBe("5.2.0");
    expect(supportsRenderTransforms(ctx)).toBe(true);
  });

  it("falls back to htmlPlugins when the version cannot be detected", () => {
    const root = mkdtempSync(join(tmpdir(), "random-featured-article-"));
    roots.push(root);
    mkdirSync(join(root, "content", "notes"), { recursive: true });
    writeFileSync(join(root, "content", "index.md"), '<div id="random-featured-article"></div>\n');
    writeFileSync(
      join(root, "content", "notes", "alpha.md"),
      "---\ntitle: Alpha\nsummary: Alpha summary\n---\n# Alpha\n",
    );
    writeFileSync(join(root, "content", "notes", "beta.md"), "---\ntitle: Beta\n---\n# Beta\n");

    const ctx = makeCtx(root);
    expect(detectQuartzVersion(ctx)).toBeUndefined();
    expect(supportsRenderTransforms(ctx)).toBe(false);

    const plugin = RandomFeaturedArticle({
      divId: "random-featured-article",
      frontmatterSummaryKey: "summary",
    });
    expect(plugin.htmlPlugins?.(ctx)).toHaveLength(1);
  });
});
