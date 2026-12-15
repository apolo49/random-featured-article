import { afterEach, describe, expect, it, vi } from "vitest";
import { createClientScript, type ClientArticle, type ClientPayload } from "../src/client";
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
  private attributes = new Map<string, string>();

  constructor(readonly tagName: string) {}

  appendChild(child: FakeNode): FakeNode {
    this.children.push(child);
    child.parentNode = this;
    return child;
  }

  replaceChildren(...children: FakeNode[]): void {
    this.children = children;
    children.forEach((child) => (child.parentNode = this));
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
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
  const listeners: Record<string, Array<() => void>> = {};
  let intervalCallback: (() => void) | null = null;

  const document = {
    readyState: "complete",
    querySelectorAll: (_selector: string) => [container],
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
    triggerNav: () => listeners.nav?.forEach((callback) => callback()),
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

const makePayload = (overrides: Partial<ClientPayload> = {}): ClientPayload => ({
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

const expectedArticle = (payload: ClientPayload): ClientArticle | undefined => {
  const picked = pickDailyArticle(payload.articles, getDateKey(payload.timeZone));
  return picked ? payload.articles.find((article) => article.slug === picked.slug) : undefined;
};

const runScript = (payload: ClientPayload, container: FakeElement) => {
  container.setAttribute("data-random-featured-article", JSON.stringify(payload));
  const doc = createDocument(container);
  // eslint-disable-next-line no-new-func
  new Function("document", "window", createClientScript())(doc.document, doc.window);
  return doc;
};

afterEach(() => {
  vi.useRealTimers();
});

describe("client featured article", () => {
  it("reads candidates from the div and renders only text with a link on load", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));

    const payload = makePayload();
    const container = new FakeElement("div");
    runScript(payload, container);

    const expected = expectedArticle(payload);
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

    const payload = makePayload();
    const container = new FakeElement("div");
    const doc = runScript(payload, container);

    const first = container.textContent;
    expect(first).toContain(expectedArticle(payload)!.summary);

    vi.setSystemTime(new Date("2026-12-16T12:00:00Z"));
    doc.tickInterval();

    const second = container.textContent;
    expect(second).not.toBe(first);
    expect(second).toContain(expectedArticle(payload)!.summary);
  });

  it("uses the configured timezone for the daily date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-30T23:30:00Z"));

    const london = makePayload({ timeZone: "Europe/London" });
    const utc = makePayload({ timeZone: "UTC" });
    expect(expectedArticle(london)?.summary).not.toBe(expectedArticle(utc)?.summary);

    const container = new FakeElement("div");
    runScript(utc, container);

    expect(container.textContent).toContain(expectedArticle(utc)!.summary);
    expect(container.textContent).not.toContain(expectedArticle(london)!.summary);
  });

  it("renders the card when textOnly is disabled", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));

    const payload = makePayload({ textOnly: false, showFullArticleLink: false });
    const container = new FakeElement("div");
    runScript(payload, container);

    const expected = expectedArticle(payload);
    expect(container.textContent).toContain("Featured article");
    expect(container.textContent).toContain(expected!.title);
    expect(container.textContent).toContain(expected!.summary);
    expect(findElements(container, "a")).toHaveLength(1);
  });

  it("renders only the text when the full article link is disabled", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));

    const payload = makePayload({ textOnly: true, showFullArticleLink: false });
    const container = new FakeElement("div");
    runScript(payload, container);

    expect(container.textContent).toContain(expectedArticle(payload)!.summary);
    expect(container.textContent).not.toContain("Featured article");
    expect(findElements(container, "a")).toHaveLength(0);
  });

  it("falls back when there are no candidates", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));

    const payload = makePayload({ articles: [] });
    const container = new FakeElement("div");
    runScript(payload, container);

    expect(container.textContent).toContain("No featured article");
    expect(findElements(container, "a")).toHaveLength(0);
  });

  it("does not embed candidate data in the script", () => {
    const script = createClientScript();

    expect(script).not.toContain("First summary");
    expect(script).not.toContain("notes/alpha");
    expect(script).toContain("data-random-featured-article");
  });

  it("escapes text when rendering", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));

    const payload = makePayload({
      textOnly: false,
      showFullArticleLink: false,
      articles: [
        {
          slug: "notes/xss",
          title: "<script>alert(1)</script>",
          summary: "<script>alert(2)</script>",
          href: "./notes/xss",
        },
      ],
    });
    const container = new FakeElement("div");
    runScript(payload, container);

    expect(container.textContent).toContain("<script>alert(1)</script>");
    expect(findElements(container, "script")).toHaveLength(0);
  });
});
