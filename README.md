# Random Featured Article

A Quartz v5 plugin that adds a randomly chosen article to a div with a configured ID. It is
designed for the kind of "featured article" panel on the English Wikipedia index page: one
article, its title, a link, and a frontmatter summary. The article is chosen in the browser
on page load from a date-based seed, so it changes without a rebuild.

Each candidate article must include a summary in its frontmatter. Password-protected pages
are excluded from the candidate pool.

## Features

- The build embeds the candidate list and a small client script; the article is chosen in the
  browser on load, so the site does not need to be rebuilt for the daily rotation.
- Configurable target div ID and frontmatter summary key.
- Excludes the current page, password-protected pages, tag/folder index pages, the 404 page,
  and pages without a usable summary.
- Adds the candidate payload and a noscript fallback; a shared client script fills the div
  after the document has loaded.
- No runtime data fetching; the candidate list is embedded at build time.

## Install

```bash
npx quartz plugin add github:apolo49/random-featured-article
```

Or add the package to your Quartz project and reference it in `quartz.config.yaml`.

## Usage

### 1. Add the div to your page

For the index page, add the div to `content/index.md` (or use any other ID you configure):

```md
---
title: Home
---

# Welcome

<div id="random-featured-article"></div>
```

The plugin replaces the first element with that ID. If the div is not present, the plugin does
nothing.

### 2. Configure the plugin

The defaults already use `random-featured-article` and the `summary` frontmatter key, so a bare
plugin entry works:

```yaml
plugins:
  - source: github:apolo49/random-featured-article
    enabled: true
    order: 60
```

To customize both values:

```yaml
plugins:
  - source: github:apolo49/random-featured-article
    enabled: true
    order: 60
    options:
      divId: featured-article
      frontmatterSummaryKey: summary
      timeZone: Europe/London
```

## Options

| Option                  | Default                   | Description                                             |
| ----------------------- | ------------------------- | ------------------------------------------------------- |
| `divId`                 | `random-featured-article` | ID of the div that receives the featured article.       |
| `frontmatterSummaryKey` | `summary`                 | Frontmatter key containing the article summary.         |
| `timeZone`              | `Europe/London`           | IANA timezone used to determine the featured day.       |
| `textOnly`              | `false`                   | Render only the article text, without label/title/card. |
| `showFullArticleLink`   | `false`                   | Append a link to the full article after the text.       |
| `fullArticleText`       | `(Full article...)`       | Text for the full-article link.                         |

### Text-only mode

By default the plugin's client script renders a card with a label, linked title, and summary.
Set `textOnly: true` to render only the article text, with no label, title, or card styling.
Add `showFullArticleLink: true` and customize `fullArticleText` for a Wikipedia-style excerpt and
"(Full article...)" link:

```yaml
plugins:
  - source: github:apolo49/random-featured-article
    enabled: true
    order: 60
    options:
      divId: featured-article
      frontmatterSummaryKey: summary
      textOnly: true
      showFullArticleLink: true
      fullArticleText: "(Full article...)"
```

## Frontmatter

Articles need a title (or a slug-derived title) and a non-empty string summary:

```md
---
title: Alpha Article
summary: A short summary of what the article covers.
---

Article body...
```

The summary is rendered as plain text. Whitespace is normalized, and markup in the summary is
escaped rather than interpreted as HTML.

## Behavior

- On each page load, the client script picks one article with a summary from the candidate list
  embedded at build time. The index page therefore shows a featured article as soon as the
  script runs, without waiting for a rebuild.
- The article is seeded from the Europe/London calendar date in the browser, so everyone sees
  the same featured article on the same day. It changes daily and avoids repeating the previous
  day's article when there is more than one candidate.
- `timeZone` defaults to `Europe/London`, so the day boundary follows GMT in winter and
  BST in summer. Set another IANA timezone if the site is not UK-based.
- With `textOnly: true`, the rendered div contains only the article text (and optional
  full-article link); the label, title, and card styling are omitted.
- The current page is never featured as its own featured article.
- Password-protected pages are never featured.
- Tag pages, folder index pages, and the 404 page are excluded.
- Pages without a string summary (missing, empty, or non-string) are not candidates.
- If there is no candidate, the client renders a fallback message. Without JavaScript, the
  noscript message is shown instead.

## Requirements

Quartz 5.0 or newer. The plugin supports both transformer APIs:

- **Quartz 5.2+**: uses `renderTransforms`, which receives every page and its parsed
  frontmatter after the content tree is complete.
- **Quartz 5.0/5.1**: uses `htmlPlugins`, which runs earlier and only sees file paths.
  The plugin reads the markdown corpus from disk (including frontmatter) at build time.

The plugin detects the host version from the site's `package.json` (or a
`@jackyzha0/quartz` dependency range). If the version cannot be determined, it safely
uses the `htmlPlugins` path, which works on every supported version.

JavaScript must be enabled in the browser for the article to appear. The built page
includes a noscript fallback message.

## Development

```bash
bun install
bun run check
bun run build
```

`bun run check` runs typechecking, linting, formatting, and tests. The build outputs the
plugin to `dist/` and regenerates type declarations.

## How it works

`RandomFeaturedArticle` is a Quartz transformer. On every page containing the div, it finds
the first element whose ID matches `divId` and configures it in place with a data attribute
holding the candidate articles and options, plus a noscript fallback. It also provides a
shared client script that runs after the DOM is ready and renders the chosen article into
the div.

On Quartz 5.2+ the candidate list comes from `renderTransforms` and Quartz's fully parsed
`allFiles`, including each page's frontmatter. On Quartz 5.0/5.1 the same list is built in an
`htmlPlugins` rehype plugin by reading the markdown corpus and its frontmatter from disk.

When the page loads, the script computes the current date in the configured timezone, derives
the same deterministic article index used at build time, and renders the article into the div.
The article is therefore chosen on load and changes without a rebuild. Password-protected
pages are filtered out before the list is embedded. The plugin injects its styles through
Quartz's inline CSS resource hook.
