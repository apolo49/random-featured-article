export interface ClientArticle {
  slug: string;
  title: string;
  summary: string;
  href: string;
}

export interface ClientData {
  divId: string;
  timeZone: string;
  textOnly: boolean;
  showFullArticleLink: boolean;
  fullArticleText: string;
  articles: ClientArticle[];
}

/**
 * Build the browser-side script that chooses the article on page load. The
 * candidate list is embedded at build time so the site can stay static; the
 * date itself is read in the browser in the configured timezone.
 */
export const createClientScript = (data: ClientData): string => {
  const serialized = JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

  return `(function () {
  "use strict";

  var data = ${serialized};
  var EPOCH = "2020-01-01";
  var DATE_PATTERN = /^(\\d{4})-(\\d{2})-(\\d{2})$/;
  var currentDate = null;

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

  function element(tagName, className) {
    var node = document.createElement(tagName);
    if (className) node.className = className;
    return node;
  }

  function renderArticle(article) {
    var container = document.getElementById(data.divId);
    if (!container) return;

    var wrapper = element("div", "random-featured-article");
    if (data.textOnly) wrapper.className += " random-featured-article--text-only";

    var text = element(
      "p",
      data.textOnly ? "random-featured-article__text" : "random-featured-article__summary",
    );
    text.appendChild(document.createTextNode(article.summary));

    if (data.showFullArticleLink) {
      text.appendChild(document.createTextNode(" "));
      var fullLink = element("a");
      fullLink.href = article.href;
      fullLink.textContent = data.fullArticleText;
      text.appendChild(fullLink);
    }

    if (data.textOnly) {
      wrapper.appendChild(text);
    } else {
      var label = element("p", "random-featured-article__label");
      label.textContent = "Featured article";
      wrapper.appendChild(label);

      var title = element("p", "random-featured-article__title");
      var titleLink = element("a");
      titleLink.href = article.href;
      titleLink.textContent = article.title;
      title.appendChild(titleLink);
      wrapper.appendChild(title);

      wrapper.appendChild(text);
    }

    container.replaceChildren(wrapper);
  }

  function renderFallback() {
    var container = document.getElementById(data.divId);
    if (!container) return;

    var wrapper = element("div", "random-featured-article random-featured-article--empty");
    var message = element("p", "random-featured-article__summary");
    message.textContent =
      "No featured article is available. Add a summary to at least one article.";
    wrapper.appendChild(message);
    container.replaceChildren(wrapper);
  }

  function pick() {
    var dateKey = getDateKey(data.timeZone);
    if (dateKey === currentDate) return;

    currentDate = dateKey;

    if (data.articles.length === 0) {
      renderFallback();
      return;
    }

    var article = data.articles[dailyIndex(dateKey, data.articles.length)];
    if (article) renderArticle(article);
    else renderFallback();
  }

  function init() {
    currentDate = null;
    pick();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.setInterval(function () {
    var dateKey = getDateKey(data.timeZone);
    if (dateKey !== currentDate) pick();
  }, 60000);
})();
`;
};
