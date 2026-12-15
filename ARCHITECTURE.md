# Architecture Reference

Architecture overview for the Random Featured Article Quartz plugin.

## Plugin Lifecycle

Quartz plugins are factory functions that return an object with a `name` and lifecycle hooks.

1. **Loading**: Quartz imports the plugin from the plugin list in `quartz.config.yaml`.
2. **Initialization**: The factory function is called with user options.
3. **Build Integration**:
   - **Transformers**: On Quartz 5.2+, `renderTransforms` runs after the page content tree
     is complete and receives every published page (`componentData.allFiles`) with parsed
     frontmatter.
   - On Quartz 5.0/5.1, `htmlPlugins` runs earlier and sees only file paths; the plugin
     reads the markdown corpus from disk to recover frontmatter.
   - The plugin picks the implementation with a runtime Quartz version check
     (`supportsRenderTransforms` in `version.ts`), falling back to `htmlPlugins` when the
     version is unknown.
   - This plugin only uses the transformer category. It does not add filters, emitters, page
     types, or layout components.

The transformer configures the first element whose ID matches `divId` in place with a data
payload and a noscript fallback, and provides a shared client script that chooses and
renders the article in the browser after the DOM is ready, so the featured article changes
without a rebuild. The plugin injects its styles through Quartz's inline CSS resource hook.

## Daily Selection

Selection is deterministic: the article index is derived from a seeded PRNG whose seed is
the Europe/London calendar date (`YYYY-MM-DD`). The same date and candidate count therefore
produce the same article on every machine and load. A sequence starting at a fixed epoch
avoids repeating the previous day's article when there is more than one candidate.

The index calculation lives in `date.ts` for builds and is mirrored in `client.ts` for the
browser, so the page load and any build-time fallback use the same rule. `getDateKey` uses
`Intl.DateTimeFormat` with `timeZone`, defaulting to `Europe/London`, so the day boundary
follows GMT (winter) and BST (summer) without a timezone library. The `timeZone` option can
override the IANA zone.

## Display Options

The client script renders a card containing a "Featured article" label, a linked title, and the
summary. `textOnly: true` renders only the summary text (plus optional link) inside a plain
paragraph, with no label, title, or card styling. `showFullArticleLink: true` appends a link
to the chosen article after the text/summary; `fullArticleText` customizes its label. The
text-only variant adds the `random-featured-article--text-only` class and a matching CSS
override so the block inherits the surrounding page typography.

## Build System

The plugin uses `tsup` for bundling and declaration output.

- **Entry Points**:
  - `index.ts`: Main plugin exports.
  - `types.ts`: Shared type definitions.
- **Styling**: CSS is supplied through the transformer's `externalResources` hook as an inline
  resource. The client script is embedded per page, so there is no separate stylesheet or
  script asset.

## Type System

The template relies on `@quartz-community/types` for core Quartz types.

- **Branded Types**: `FullSlug` and `FilePath` are used for path safety.
- **vfile DataMap**: Augmented with `QuartzPluginData` for plugin-specific metadata.
- **Plugin Interfaces**: `QuartzTransformerPlugin`, `QuartzTransformerPluginInstance`,
  `TreeTransform`, `QuartzComponentProps`, and `QuartzPluginData`.
- **Render-Time Hook**: `RandomFeaturedArticlePluginInstance` extends the Quartz transformer
  instance with the optional `renderTransforms` hook used to configure the div payload and
  noscript fallback.
- **Client Payload**: `ClientPayload` and `ClientArticle` in `client.ts` carry the candidate
  list, timezone, display options, and per-article hrefs stored in the div's data attribute
  and used by the browser script.

## Export Conventions

- **Default Exports**: Used for components.
- **Named Exports**: Used for plugin factories and types.
- **Re-exports**: `src/index.ts` re-exports all public APIs.

## Dependency Management

- **peerDependencies**: `vfile` (optional).
- **dependencies**: `@quartz-community/types`, `@quartz-community/utils`, `gray-matter`.
- **devDependencies**: Build tools, linters, and test runners.

## Testing Infrastructure

- **vitest**: Test runner.
- **test helpers**: Build small HAST trees and mocked `QuartzComponentProps` values to exercise
  the render-time transform without a full Quartz build.

## CI/CD Pipeline

- **GitHub Actions**: Runs `bun run check` on PRs and publishes to npm on version tags (`v*`).
  Workflows use Bun (`oven-sh/setup-bun@v2`, `bun install`, `bun run ...`) and track
  `bun.lock`.

## Directory Structure

- `src/`: Source code.
  - `featured-article.ts`: Candidate filtering (including password-protected pages), random
    selection, disk-frontmatter loading, and article data types.
  - `date.ts`: Europe/London date keys, seeded PRNG, and the daily no-repeat sequence.
  - `client.ts`: Browser-side date key, seeded index, rendering, and fallback logic embedded
    into each page.
  - `version.ts`: Quartz version detection and the 5.0 vs 5.2 implementation choice.
  - `index.ts`: Main entry point.
  - `transformer.ts`: Quartz transformer with both the `htmlPlugins` and
    `renderTransforms` implementations; configures the div data payload and noscript
    fallback, and provides the client script resource.
  - `types.ts`: Public option/instance types.
- `test/`: Unit tests for candidate filtering, password exclusion, div data payloads,
  script injection, client rendering and date changes, disk loading, version detection, date
  boundaries, and daily selection.
- `dist/`: Build output.
- `package.json`: Manifest and dependencies.
- `tsup.config.ts`: Build configuration.
