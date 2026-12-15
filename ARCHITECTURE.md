# Architecture Reference

Architecture overview for the Random Featured Article Quartz plugin.

## Plugin Lifecycle

Quartz plugins are factory functions that return an object with a `name` and lifecycle hooks.

1. **Loading**: Quartz imports the plugin from the plugin list in `quartz.config.yaml`.
2. **Initialization**: The factory function is called with user options.
3. **Build Integration**:
   - **Transformers**: Run during the `transform` phase (remark/rehype) and again at render time
     through `renderTransforms` (Quartz 5.2+).
   - This plugin only uses the transformer category. It does not add filters, emitters, page
     types, or layout components.

The transformer's `renderTransforms` hook runs after the page content tree is complete and with
access to every published page (`componentData.allFiles`), which is what makes selecting from
the full corpus possible.

## Build System

The plugin uses `tsup` for bundling and declaration output.

- **Entry Points**:
  - `index.ts`: Main plugin exports.
  - `types.ts`: Shared type definitions.
- **Styling**: CSS is supplied through the transformer's `externalResources` hook as an inline
  resource, so no separate stylesheet or client script is needed.

## Type System

The template relies on `@quartz-community/types` for core Quartz types.

- **Branded Types**: `FullSlug` and `FilePath` are used for path safety.
- **vfile DataMap**: Augmented with `QuartzPluginData` for plugin-specific metadata.
- **Plugin Interfaces**: `QuartzTransformerPlugin`, `QuartzTransformerPluginInstance`,
  `TreeTransform`, `QuartzComponentProps`, and `QuartzPluginData`.
- **Render-Time Hook**: `RandomFeaturedArticlePluginInstance` extends the Quartz transformer
  instance with the optional `renderTransforms` hook used to inject the article.

## Export Conventions

- **Default Exports**: Used for components.
- **Named Exports**: Used for plugin factories and types.
- **Re-exports**: `src/index.ts` re-exports all public APIs.

## Dependency Management

- **peerDependencies**: `preact`, `vfile`, and `@jackyzha0/quartz` (optional).
- **dependencies**: `@quartz-community/types`, `@quartz-community/utils`.
- **devDependencies**: Build tools, linters, and test runners.

## Testing Infrastructure

- **vitest**: Test runner.
- **test helpers**: Build small HAST trees and mocked `QuartzComponentProps` values to exercise
  the render-time transform without a full Quartz build.

## CI/CD Pipeline

- **GitHub Actions**: Runs `npm run check` on PRs and publishes to npm on version tags (`v*`).

## Directory Structure

- `src/`: Source code.
  - `featured-article.ts`: Candidate filtering, random selection, and article data types.
  - `index.ts`: Main entry point.
  - `transformer.ts`: Quartz transformer with the render-time div replacement.
  - `types.ts`: Public option/instance types.
- `test/`: Unit tests for candidate filtering, rendering, and fallback behavior.
- `dist/`: Build output.
- `package.json`: Manifest and dependencies.
- `tsup.config.ts`: Build configuration.
