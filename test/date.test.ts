import { describe, expect, it } from "vitest";
import type { FeaturedArticle } from "../src/featured-article";
import { getFeaturedArticleCandidates } from "../src/featured-article";
import { getDateKey, pickDailyArticle, shiftDateKey } from "../src/date";
import { file } from "./helpers";

const articles: FeaturedArticle[] = [
  { slug: "notes/alpha", title: "Alpha", summary: "First summary" },
  { slug: "notes/beta", title: "Beta", summary: "Second summary" },
  { slug: "notes/gamma", title: "Gamma", summary: "Third summary" },
];

describe("daily date key", () => {
  it("uses Europe/London so the date follows GMT/BST", () => {
    // 23:30 UTC is 00:30 the next day in London (BST, UTC+1).
    expect(getDateKey("Europe/London", new Date("2026-07-01T23:30:00Z"))).toBe("2026-07-02");
    expect(getDateKey("Europe/London", new Date("2026-06-30T23:30:00Z"))).toBe("2026-07-01");

    // The same instant in UTC is still the previous calendar date.
    expect(getDateKey("UTC", new Date("2026-07-01T23:30:00Z"))).toBe("2026-07-01");

    // Winter is GMT (UTC+0).
    expect(getDateKey("Europe/London", new Date("2026-01-01T12:00:00Z"))).toBe("2026-01-01");
  });

  it("shifts date keys across month and year boundaries", () => {
    expect(shiftDateKey("2026-01-01", -1)).toBe("2025-12-31");
    expect(shiftDateKey("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("daily article selection", () => {
  it("is deterministic for the same date", () => {
    expect(pickDailyArticle(articles, "2026-01-01")).toEqual(
      pickDailyArticle(articles, "2026-01-01"),
    );
  });

  it("changes on consecutive days when possible", () => {
    const dates = Array.from(
      { length: 10 },
      (_, index) => `2026-01-${String(index + 1).padStart(2, "0")}`,
    );
    const picks = dates.map((date) => pickDailyArticle(articles, date));

    for (let index = 1; index < picks.length; index++) {
      expect(picks[index]).not.toEqual(picks[index - 1]);
    }
  });

  it("does not repeat yesterday when the seeded pick would", () => {
    for (let day = 1; day <= 28; day++) {
      const date = `2026-02-${String(day).padStart(2, "0")}`;
      const current = pickDailyArticle(articles, date);
      const previous = pickDailyArticle(articles, shiftDateKey(date, -1));
      expect(current).not.toEqual(previous);
    }
  });

  it("sorts candidates before picking so file order cannot change the result", () => {
    const candidates = getFeaturedArticleCandidates(
      [articles[2]!, articles[0]!, articles[1]!].map((article) =>
        file(article.slug, { title: article.title, summary: article.summary }),
      ),
      "summary",
      "index",
    );

    expect(candidates.map((article) => article.slug)).toEqual([
      "notes/alpha",
      "notes/beta",
      "notes/gamma",
    ]);
    expect(pickDailyArticle(candidates, "2026-03-01")).toEqual(
      pickDailyArticle(articles, "2026-03-01"),
    );
  });
});
