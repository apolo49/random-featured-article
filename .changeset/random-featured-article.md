---
"@apolo49/random-featured-article": minor
---

Add a transformer that configures the target div with a data payload and noscript fallback,
and provides a shared client script that renders the article after the DOM is ready. The
script chooses a summarized article on page load from a Europe/London date-based seed (GMT/BST aware, configurable via `timeZone`), so the featured article changes
without a rebuild. Supports Quartz 5.2+ (`renderTransforms`) and Quartz 5.0/5.1
(`htmlPlugins` with disk-based frontmatter loading), with a runtime version check. Password
protected pages are excluded from the candidate pool. Add `textOnly: true` (with optional
`showFullArticleLink` and `fullArticleText`) to render Wikipedia-style text without the label,
title, or card.
