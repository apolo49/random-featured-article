import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BuildCtx } from "@quartz-community/types";
import type { Element, Root } from "hast";
import type { VFile } from "vfile";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RandomFeaturedArticle } from "../src/transformer";
import type { RandomFeaturedArticleOptions } from "../src/types";
import { detectQuartzVersion, supportsRenderTransforms } from "../src/version";
import { componentData, file, textContent } from "./helpers";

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

const getScript = (root: Root): Element | undefined =>
  root.children.find(
    (node): node is Element => node.type === "element" && node.tagName === "script",
  );

const scriptText = (root: Root): string => {
  const script = getScript(root);
  return script ? textContent(script) : "";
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

const runRenderTransform = (
  root: Root,
  ctx: BuildCtx,
  slug: string,
  files: ReturnType<typeof file>[],
  options: Partial<RandomFeaturedArticleOptions> = {},
): void => {
  const plugin = RandomFeaturedArticle({
    divId: "random-featured-article",
    frontmatterSummaryKey: "summary",
    ...options,
  });
  const transform = plugin.renderTransforms?.(ctx)?.after?.[0];
  if (!transform) throw new Error("Expected a render-time transform");
  transform(root, slug as never, componentData(files, slug));
};

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop()!, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("RandomFeaturedArticle on Quartz 5.0", () => {
  it("configures the div with a data payload and appends a client script", () => {
    const root = makeSite("5.0.0");
    const ctx = makeCtx(root);

    const tree = rootWithDiv("random-featured-article");
    runHtmlPlugin(tree, ctx);

    const target = findDiv(tree, "random-featured-article");
    expect(target.properties.className).toContain("random-featured-article");
    expect(textContent(target)).not.toContain("First summary");
    expect(textContent(target)).toContain("Enable JavaScript");

    const payload = readPayload(tree, "random-featured-article");
    expect(payload.timeZone).toBe("Europe/London");
    expect(payload.articles.map((article: { slug: string }) => article.slug)).toEqual([
      "notes/alpha",
      "notes/beta",
    ]);
    expect(payload.articles[0]).toMatchObject({
      title: "Alpha",
      summary: "First summary",
      href: "./notes/alpha",
    });

    expect(getScript(tree)).toBeDefined();
    expect(scriptText(tree)).not.toContain("First summary");
    expect(scriptText(tree)).toContain("data-random-featured-article");
  });

  it("embeds text-only options in the 5.0 disk path", () => {
    const root = makeSite("5.0.0");
    writeFileSync(join(root, "content", "notes", "beta.md"), "---\ntitle: Beta\n---\n# Beta\n");
    const ctx = makeCtx(root);
    const tree = rootWithDiv("random-featured-article");
    runHtmlPlugin(tree, ctx, "index", {
      textOnly: true,
      showFullArticleLink: true,
      fullArticleText: "(Full article...)",
    });

    const target = findDiv(tree, "random-featured-article");
    expect(target.properties.className).toContain("random-featured-article--text-only");
    expect(textContent(target)).not.toContain("First summary");

    const payload = readPayload(tree, "random-featured-article");
    expect(payload.textOnly).toBe(true);
    expect(payload.showFullArticleLink).toBe(true);
    expect(payload.fullArticleText).toBe("(Full article...)");
    expect(payload.articles.map((article: { slug: string }) => article.slug)).toEqual([
      "notes/alpha",
    ]);
  });

  it("embeds an empty candidate list when no article has a summary", () => {
    const root = makeSite("5.0.0");
    writeFileSync(join(root, "content", "notes", "alpha.md"), "# Alpha\n");
    writeFileSync(join(root, "content", "notes", "beta.md"), "# Beta\n");
    const ctx = makeCtx(root);

    const tree = rootWithDiv("random-featured-article");
    runHtmlPlugin(tree, ctx);

    const target = findDiv(tree, "random-featured-article");
    expect(target.properties.id).toBe("random-featured-article");
    expect(textContent(target)).not.toContain("Loading featured article");
    expect(readPayload(tree, "random-featured-article").articles).toEqual([]);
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

    const target = findDiv(tree, "featured");
    expect(target.properties.id).toBe("featured");
    expect(textContent(target)).not.toContain("Custom summary");
    expect(readPayload(tree, "featured").articles[0]).toMatchObject({
      title: "Alpha",
      summary: "Custom summary",
      href: "./notes/alpha",
    });
  });

  it("excludes password-protected pages from the 5.0 candidates", () => {
    const root = makeSite("5.0.0");
    writeFileSync(
      join(root, "content", "notes", "secret.md"),
      "---\ntitle: Secret\nsummary: Secret summary\npassword: hunter2\n---\n# Secret\n",
    );
    const ctx = makeCtx(root);

    const tree = rootWithDiv("random-featured-article");
    runHtmlPlugin(tree, ctx);

    const payload = readPayload(tree, "random-featured-article");
    expect(payload.articles.map((article: { slug: string }) => article.slug)).toEqual([
      "notes/alpha",
      "notes/beta",
    ]);
    expect(JSON.stringify(payload)).not.toContain("Secret summary");
  });

  it("embeds the Europe/London timezone and candidates", () => {
    const root = makeSite("5.0.0");
    const ctx = makeCtx(root);

    const tree = rootWithDiv("random-featured-article");
    runHtmlPlugin(tree, ctx);

    expect(readPayload(tree, "random-featured-article").timeZone).toBe("Europe/London");
    expect(scriptText(tree)).not.toContain("First summary");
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

  it("writes the data payload on 5.2+ without embedding a script in the page", () => {
    const root = makeSite("5.2.0");
    const ctx = makeCtx(root);
    const tree = rootWithDiv("random-featured-article");

    runRenderTransform(tree, ctx, "index", [
      file("notes/alpha", { title: "Alpha", summary: "First summary" }),
      file("notes/beta", { title: "Beta", summary: "Second summary" }),
    ]);

    const payload = readPayload(tree, "random-featured-article");
    expect(payload.articles.map((article: { slug: string }) => article.slug)).toEqual([
      "notes/alpha",
      "notes/beta",
    ]);
    expect(getScript(tree)).toBeUndefined();
    expect(textContent(findDiv(tree, "random-featured-article"))).not.toContain("First summary");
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
