import { afterEach, describe, expect, it, vi } from "vitest";
import { createClientScript, type ClientData, type ClientArticle } from "../src/client";
import { getDateKey, pickDailyArticle } from "../src/date";

interface FakeNode {
  nodeType: number;
  value?: string;
  children: FakeNode[];
  parentNode?: FakeNode | null;
}

class FakeText implements FakeNode {
  nodeType = 3;
  children: FakeNode[] = [];
  parentNode: FakeNode | null = null;

  constructor(readonly value: string) {}
}

class FakeElement implements FakeNode {
  nodeType = 1;
  children: FakeNode[] = [];
  parentNode: FakeNode | null = null;
  className = "";
  href = "";
  id = "";

  constructor(readonly tagName: string) {}

  appendChild(child: FakeNode): FakeNode {
    this.children.push(child);
    child.parentNode = this;
    return child;
  }

  replaceChildren(...children: FakeNode[]): void {
    this.children = [...children];
  }

  get textContent(): string {
    return this.children.map(nodeText).join("");
  }

  set textContent(value: string) {
    this.children = [new FakeText(value)];
  }
}

const nodeText = (node: FakeNode): string =>
  node.nodeType === 3 ? (node.value ?? "") : node.children.map(nodeText).join("");

const createDocument = (container: FakeElement) => {
  const elements = new Map<string, FakeElement>([[container.id, container]]);
  const listeners: Record<string, Array<() => void>> = {};
  let intervalCallback: (() => void) | null = null;

  const document = {
    readyState: "complete",
    getElementById: (id: string) => elements.get(id) ?? null,
    createElement: (tagName: string) => new FakeElement(tagName),
    createTextNode: (value: string) => new FakeText(value),
    addEventListener: (event: string, callback: () => void) => {
      (listeners[event] ??= []).push(callback);
    },
  };

  const window = {
    setInterval: (callback: () => void) => {
      intervalCallback = callback;
      return 1;
    },
  };

  return {
    document,
    window,
    triggerDomContentLoaded: () => listeners.DOMContentLoaded?.forEach((callback) => callback()),
    tickInterval: () => intervalCallback?.(),
  };
};

const findElements = (node: FakeNode, tagName: string): FakeElement[] => {
  const found: FakeElement[] = [];
  const visit = (current: FakeNode): void => {
    if (current.nodeType !== 1) return;
    const element = current as FakeElement;
    if (element.tagName === tagName) found.push(element);
    current.children.forEach(visit);
  };
  visit(node);
  return found;
};

const makeData = (overrides: Partial<ClientData> = {}): ClientData => ({
  divId: "random-featured-article",
  timeZone: "Europe/London",
  textOnly: true,
  showFullArticleLink: true,
  fullArticleText: "(Full article...)",
  articles: [
    { slug: "notes/alpha", title: "Alpha", summary: "First summary", href: "./notes/alpha" },
    { slug: "notes/beta", title: "Beta", summary: "Second summary", href: "./notes/beta" },
    {
      slug: "notes/gamma",
      title: "Gamma",
      summary: "Third summary",
      href: "./notes/gamma",
    },
  ],
  ...overrides,
});

const expectedArticle = (data: ClientData): ClientArticle | undefined => {
  const picked = pickDailyArticle(data.articles, getDateKey(data.timeZone));
  return picked ? data.articles.find((article) => article.slug === picked.slug) : undefined;
};

const runScript = (data: ClientData, container: FakeElement) => {
  const doc = createDocument(container);
  // eslint-disable-next-line no-new-func
  new Function("document", "window", createClientScript(data))(doc.document, doc.window);
  return doc;
};

afterEach(() => {
  vi.useRealTimers();
});

describe("client featured article", () => {
  it("renders only the text and full article link on load", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));

    const data = makeData();
    const container = new FakeElement("div");
    container.id = "random-featured-article";
    runScript(data, container);

    const expected = expectedArticle(data);
    expect(expected).toBeDefined();
    expect(container.textContent).toContain(expected!.summary);
    expect(container.textContent).toContain("(Full article...)");
    expect(container.textContent).not.toContain("Featured article");
    expect(container.textContent).not.toContain(expected!.title);

    const links = findElements(container, "a");
    expect(links).toHaveLength(1);
    expect(links[0]!.href).toBe(expected!.href);
    expect(links[0]!.textContent).toBe("(Full article...)");
  });

  it("changes the article when the date changes", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));

    const data = makeData();
    const container = new FakeElement("div");
    container.id = "random-featured-article";
    const doc = runScript(data, container);

    const first = container.textContent;
    expect(first).toContain(expectedArticle(data)!.summary);

    vi.setSystemTime(new Date("2026-12-16T12:00:00Z"));
    doc.tickInterval();

    const second = container.textContent;
    expect(second).not.toBe(first);
    expect(second).toContain(expectedArticle(data)!.summary);
  });

  it("uses the configured timezone for the daily date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-30T23:30:00Z"));

    const london = makeData({ timeZone: "Europe/London" });
    const utc = makeData({ timeZone: "UTC" });
    expect(expectedArticle(london)?.summary).not.toBe(expectedArticle(utc)?.summary);

    const container = new FakeElement("div");
    container.id = "random-featured-article";
    runScript(utc, container);

    expect(container.textContent).toContain(expectedArticle(utc)!.summary);
    expect(container.textContent).not.toContain(expectedArticle(london)!.summary);
  });

  it("renders the card when textOnly is disabled", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));

    const data = makeData({ textOnly: false, showFullArticleLink: false });
    const container = new FakeElement("div");
    container.id = "random-featured-article";
    runScript(data, container);

    const expected = expectedArticle(data);
    expect(container.textContent).toContain("Featured article");
    expect(container.textContent).toContain(expected!.title);
    expect(container.textContent).toContain(expected!.summary);
    expect(findElements(container, "a")).toHaveLength(1);
  });

  it("renders only the text when the full article link is disabled", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));

    const data = makeData({ textOnly: true, showFullArticleLink: false });
    const container = new FakeElement("div");
    container.id = "random-featured-article";
    runScript(data, container);

    expect(container.textContent).toContain(expectedArticle(data)!.summary);
    expect(container.textContent).not.toContain("Featured article");
    expect(findElements(container, "a")).toHaveLength(0);
  });

  it("falls back when there are no candidates", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));

    const data = makeData({ articles: [] });
    const container = new FakeElement("div");
    container.id = "random-featured-article";
    runScript(data, container);

    expect(container.textContent).toContain("No featured article");
    expect(findElements(container, "a")).toHaveLength(0);
  });
});
