export interface ClientArticle {
  slug: string;
  title: string;
  summary: string;
  href: string;
}

export interface ClientPayload {
  timeZone: string;
  textOnly: boolean;
  showFullArticleLink: boolean;
  fullArticleText: string;
  articles: ClientArticle[];
}

const EPOCH = "2020-01-01";
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Return the browser script that renders the featured article. The candidate
 * list and display options live in a data attribute on the target div, so the
 * script is generic and can be shared by every page.
 */
export const createClientScript = (): string => {
  return `(function () {
  "use strict";

  var EPOCH = ${JSON.stringify(EPOCH)};
  var DATE_PATTERN = new RegExp(${JSON.stringify(DATE_PATTERN.source)});
  var renderedDates = new Map();

  function hashString(value) {
    var hash = 2166136261;
    for (var index = 0; index < value.length; index++) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function mulberry32(seed) {
    var state = seed >>> 0;
    return function () {
      state = (state + 0x6d2b79f5) >>> 0;
      var value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createSeededRandom(seed) {
    return mulberry32(hashString(seed));
  }

  function getDateKey(timeZone) {
    var parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());

    function value(type) {
      for (var index = 0; index < parts.length; index++) {
        if (parts[index].type === type) return parts[index].value;
      }
      return "";
    }

    var year = value("year");
    var month = value("month");
    var day = value("day");
    if (!year || !month || !day) return new Date().toISOString().slice(0, 10);
    return year + "-" + month + "-" + day;
  }

  function shiftDateKey(dateKey, days) {
    var match = DATE_PATTERN.exec(dateKey);
    if (!match) return dateKey;

    var date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function naiveIndex(dateKey, length) {
    return Math.floor(createSeededRandom("random-featured-article:" + dateKey)() * length);
  }

  function dailyIndex(dateKey, length) {
    if (!DATE_PATTERN.test(dateKey) || dateKey < EPOCH) return naiveIndex(dateKey, length);

    var index = naiveIndex(EPOCH, length);
    var cursor = EPOCH;

    while (cursor !== dateKey) {
      var next = shiftDateKey(cursor, 1);
      var naive = naiveIndex(next, length);
      index = naive === index ? (naive + 1) % length : naive;
      cursor = next;
    }

    return index;
  }

  function parsePayload(container) {
    var raw = container.getAttribute("data-random-featured-article");
    if (!raw) return undefined;

    try {
      var payload = JSON.parse(raw);
      if (
        !payload ||
        !Array.isArray(payload.articles) ||
        typeof payload.timeZone !== "string"
      ) {
        return undefined;
      }
      return payload;
    } catch {
      return undefined;
    }
  }

  function element(tagName, className) {
    var node = document.createElement(tagName);
    if (className) node.className = className;
    return node;
  }

  function render(container, payload) {
    if (!payload || payload.articles.length === 0) {
      container.textContent = "No featured article is available. Add a summary to at least one article.";
      return;
    }

    var article = payload.articles[dailyIndex(getDateKey(payload.timeZone), payload.articles.length)];
    if (!article) {
      container.textContent = "No featured article is available. Add a summary to at least one article.";
      return;
    }

    container.replaceChildren();

    if (payload.textOnly) {
      var text = element("p", "random-featured-article__text");
      text.appendChild(document.createTextNode(article.summary));

      if (payload.showFullArticleLink) {
        text.appendChild(document.createTextNode(" "));
        var fullLink = element("a");
        fullLink.href = article.href;
        fullLink.textContent = payload.fullArticleText;
        text.appendChild(fullLink);
      }

      container.appendChild(text);
      return;
    }

    var label = element("p", "random-featured-article__label");
    label.textContent = "Featured article";
    container.appendChild(label);

    var title = element("p", "random-featured-article__title");
    var titleLink = element("a");
    titleLink.href = article.href;
    titleLink.textContent = article.title;
    title.appendChild(titleLink);
    container.appendChild(title);

    var summary = element("p", "random-featured-article__summary");
    summary.appendChild(document.createTextNode(article.summary));
    container.appendChild(summary);
  }

  function renderAll() {
    var containers = document.querySelectorAll("[data-random-featured-article]");
    for (var index = 0; index < containers.length; index++) {
      var payload = parsePayload(containers[index]);
      if (payload) {
        renderedDates.set(containers[index], getDateKey(payload.timeZone));
        render(containers[index], payload);
      }
    }
  }

  function init() {
    renderedDates.clear();
    renderAll();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  document.addEventListener("nav", init);
  document.addEventListener("render", init);

  window.setInterval(function () {
    var containers = document.querySelectorAll("[data-random-featured-article]");
    for (var index = 0; index < containers.length; index++) {
      var payload = parsePayload(containers[index]);
      if (!payload) continue;

      var dateKey = getDateKey(payload.timeZone);
      if (renderedDates.get(containers[index]) !== dateKey) {
        renderedDates.set(containers[index], dateKey);
        render(containers[index], payload);
      }
    }
  }, 60000);
})();`;
};
