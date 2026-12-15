import type { FeaturedArticle } from "./featured-article";

/**
 * FNV-1a 32-bit hash. Kept local so the daily seed depends only on the date
 * string and produces the same article on every machine and build.
 */
const hashString = (value: string): number => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

/** mulberry32: small, fast, deterministic PRNG. */
const mulberry32 = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

export const createSeededRandom = (seed: string): (() => number) => mulberry32(hashString(seed));

/**
 * Return the calendar date as YYYY-MM-DD in the requested IANA timezone.
 * Europe/London automatically switches between GMT (winter) and BST (summer).
 */
export const getDateKey = (timeZone = "Europe/London", now: Date = new Date()): string => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const value = (type: string): string | undefined =>
    parts.find((part) => part.type === type)?.value;
  const year = value("year");
  const month = value("month");
  const day = value("day");

  if (!year || !month || !day) return now.toISOString().slice(0, 10);
  return `${year}-${month}-${day}`;
};

export const shiftDateKey = (dateKey: string, days: number): string => {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateKey;

  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const EPOCH = "2020-01-01";
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const indexCache = new Map<string, number>();

const naiveIndex = (dateKey: string, length: number): number =>
  Math.floor(createSeededRandom(`random-featured-article:${dateKey}`)() * length);

/**
 * Build the no-repeat sequence from a fixed epoch. Each day starts from its
 * seeded index; if that would repeat the previous day, advance one slot. The
 * epoch keeps the computation finite and makes the result depend only on the
 * date and candidate count.
 */
const dailyIndex = (dateKey: string, length: number): number => {
  const cacheKey = `${length}:${dateKey}`;
  const cached = indexCache.get(cacheKey);
  if (cached !== undefined) return cached;

  let index: number;
  if (!DATE_PATTERN.test(dateKey) || dateKey < EPOCH) {
    index = naiveIndex(dateKey, length);
  } else {
    index = naiveIndex(EPOCH, length);
    let cursor = EPOCH;

    while (cursor !== dateKey) {
      const next = shiftDateKey(cursor, 1);
      const naive = naiveIndex(next, length);
      index = naive === index ? (naive + 1) % length : naive;
      cursor = next;
    }
  }

  indexCache.set(cacheKey, index);
  return index;
};

/**
 * Pick the article for a calendar date. The same date and candidate count always
 * produces the same article. The sequence avoids repeating the previous day's
 * article when there is more than one candidate.
 */
export const pickDailyArticle = (
  articles: readonly FeaturedArticle[],
  dateKey: string,
): FeaturedArticle | undefined => {
  if (articles.length === 0) return undefined;
  return articles[dailyIndex(dateKey, articles.length)];
};
