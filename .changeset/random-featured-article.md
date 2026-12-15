---
"@apolo49/random-featured-article": minor
---

Add a transformer that renders a random summarized article into a configured div, with
configurable div ID and frontmatter summary key. Supports Quartz 5.2+ (`renderTransforms`)
and Quartz 5.0/5.1 (`htmlPlugins` with disk-based frontmatter loading), with a runtime
version check to select the implementation. The article is seeded from the Europe/London
calendar date (GMT/BST aware) so it is stable for the day and changes daily; `timeZone`
can override the timezone. Add `textOnly: true` (with optional `showFullArticleLink` and
`fullArticleText`) to render Wikipedia-style text without the label, title, or card.