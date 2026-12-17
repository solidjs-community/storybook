---
"storybook-solidjs-vite": patch
---

Support Storybook 11.0.8's list-based docgen and story docs provider APIs while keeping compatibility with Storybook 11.0.0–11.0.7.

- `createDocgenProvider` and `experimental_storyDocsProvider` check at runtime whether Storybook passes a single entry or a list, returning settled results per input when called with a list.
- Batch docgen and story docs calls share one module resolver across the batch, and docgen preloads each project's component files before TypeScript builds its program.
