# Storybook for SolidJS

[![npm version](https://img.shields.io/npm/v/storybook-solidjs-vite?style=flat-square)](https://www.npmjs.com/package/storybook-solidjs-vite)
[![npm downloads](https://img.shields.io/npm/dw/storybook-solidjs-vite?style=flat-square)](https://www.npmjs.com/package/storybook-solidjs-vite)
[![CI](https://img.shields.io/github/actions/workflow/status/solidjs-community/storybook/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/solidjs-community/storybook/actions/workflows/ci.yml)
[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square)](./LICENSE)

[Storybook](https://storybook.js.org/) framework adapter for [SolidJS](https://www.solidjs.com/) on Vite, with feature parity with Storybook for React. It supports Solid 1 and Solid 2.

![Storybook for SolidJS with the Controls panel and the Docs page](./docs/screenshot.png)

## ✨ Features

- 🤝 **React parity** — the same Storybook features you get with React
- 🔀 **Solid 1 and Solid 2** — one adapter for both major versions
- 🏭 **Type-safe stories** — [CSF 4](#csf-4) with `preview.meta()` and `meta.story()`, and CSF 3 still works
- 📚 **Docgen** — [props and descriptions](#docgen) in Controls and Docs, read from your TypeScript components
- 🧾 **Code snippets** — [JSX examples](#code-snippets) generated from your stories
- 🤖 **AI tools** — the [components manifest](#components-manifest) and [Storybook MCP](#mcp) for your agents
- 🧪 **Testing** — [stories as tests](./TESTING.md) with the Vitest addon, or as portable stories in Vitest and Jest
- ⚡ **Vite and addons** — the [Vite builder](https://storybook.js.org/docs/builders/vite) and the [Storybook addon ecosystem](https://storybook.js.org/docs/addons)

## 📦 Compatibility

| Tool | Supported versions |
| --- | --- |
| Storybook | 11.x: 11.0.0 or later, and the 11.1 to 11.4 prereleases |
| Solid 2 | `solid-js@^2`, `@solidjs/web@^2` and `@solidjs/vite-plugin@^3` |
| Solid 1 | `solid-js@^1.8` and `vite-plugin-solid@^2` |
| Vite | 6.3, 7 and 8 |
| Node.js | 22.12 or later |

Package majors follow Storybook: 11.x is for Storybook 11, 10.x for Storybook 10. See the [Migration Guide](./MIGRATION.md) to upgrade.

## 🚀 Getting Started

In your project, run:

```bash
npx create-storybook --type=solid
npm run storybook
```

Open the URL shown in the terminal.

`create-storybook` installs Storybook with this framework and adds example stories. You only need the Manual Configuration section below if you set Storybook up by hand or want to change the generated setup.

## ⚙️ Manual Configuration

Add the Solid plugin to your `vite.config.ts`: `@solidjs/vite-plugin` for Solid 2 or `vite-plugin-solid@^2` for Solid 1. Storybook uses your Vite config, so the plugin must be there.

Use CSF 4 (previously called CSF Next) to configure Storybook and write your first story. CSF 3 still works and is shown [below](#csf-3).

### CSF 4

```ts
// .storybook/main.ts
import { defineMain } from "storybook-solidjs-vite";

export default defineMain({
  framework: "storybook-solidjs-vite",
  stories: ["../src/**/*.stories.@(js|jsx|ts|tsx)"],
});
```

```ts
// .storybook/preview.tsx
import addonDocs from "@storybook/addon-docs";
import { definePreview } from "storybook-solidjs-vite";

export default definePreview({
  addons: [addonDocs()],
});
```

The `addons` field is required. Use `[]` if you have none.

```ts
// src/Button.stories.ts
import preview from "../.storybook/preview";
import { Button } from "./Button";

const meta = preview.meta({
  component: Button,
});

export const Primary = meta.story({
  args: { label: "Button" },
});
```

### CSF 3

<details>
<summary>Show the CSF 3 setup</summary>

```ts
// .storybook/main.ts
import type { StorybookConfig } from "storybook-solidjs-vite";

export default {
  framework: "storybook-solidjs-vite",
  stories: ["../src/**/*.stories.@(js|jsx|ts|tsx)"],
} satisfies StorybookConfig;
```

```ts
// src/Button.stories.ts
import { Button } from "./Button";

import type { Meta, StoryObj } from "storybook-solidjs-vite";

const meta = {
  component: Button,
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {
  args: { label: "Button" },
};
```

</details>

## 📚 Docgen & Code Snippets

### Docgen

Docgen fills in prop types and descriptions for **Controls**, **Docs**, and the **components manifest** from your TypeScript components. It's enabled by default. Check the output in the [manifest debugger](#components-manifest).

To disable docgen and generated code snippets:

```ts
// .storybook/main.ts
import type { StorybookConfig } from "storybook-solidjs-vite";

export default {
  framework: {
    name: "storybook-solidjs-vite",
    options: { docgen: false },
  },
} satisfies StorybookConfig;
```

### Code snippets

**Show code** blocks and the Code panel show how to use your component with the story's args. These JSX examples are generated automatically when [docgen](#docgen) is enabled.

To make them follow the controls as you change args, turn on Storybook's experimental live snippets:

```ts
// .storybook/main.ts
import type { StorybookConfig } from "storybook-solidjs-vite";

export default {
  framework: "storybook-solidjs-vite",
  features: {
    experimentalLiveServerSnippets: true,
  },
} satisfies StorybookConfig;
```

## 🤖 AI Tools

### MCP

Storybook MCP lets AI agents find components, read their props, and preview stories. For component docs, keep [docgen](#docgen) enabled and install `@storybook/addon-docs`.

```bash
npx storybook add @storybook/addon-mcp
```

Follow the [instructions on the Storybook website](https://storybook.js.org/docs/ai/reference/mcp-server) to configure your agent.

### Components Manifest

[Component manifests](https://storybook.js.org/docs/ai/reference/manifests) contain names, props, JSDoc, story IDs, and [generated snippets](#code-snippets). They're enabled by default (`features.componentsManifest`) and use [docgen](#docgen) for props.

Browse them in a running Storybook or a static build with the manifest debugger:

- **Debugger UI:** `http://localhost:6006/manifests/components.html` — inspect manifests, errors, and warnings
- **Components JSON:** `http://localhost:6006/manifests/components.json`
- **Docs JSON:** `http://localhost:6006/manifests/docs.json` (when MDX docs are present)

## 🧪 Testing

Run your stories as browser tests with the [Vitest addon](https://storybook.js.org/docs/writing-tests/integrations/vitest-addon), or reuse them as portable stories in Vitest or Jest. See the [testing guide](./TESTING.md) for setup, examples, and other ways to run tests.

## 🎨 Decorators

Decorators wrap stories with layout, providers, or other shared behavior. Save reusable decorators in `.storybook/decorators.tsx` and register them in your preview config.

### createJSXDecorator

Use `createJSXDecorator` whenever a decorator returns JSX, including a layout wrapper. Storybook normally re-runs decorators on updates, which can create duplicate Solid DOM nodes. This helper keeps the wrapper mounted while `context.args` and `context.globals` remain reactive.

```tsx
// .storybook/decorators.tsx
import { createJSXDecorator } from "storybook-solidjs-vite";

export const withLayout = createJSXDecorator((Story) => (
  <div style={{ margin: "3em" }}>
    <Story />
  </div>
));
```

### createDecorator

For side effects that run on every story update, use a plain function or `createDecorator`. The helper adds TypeScript typing and returns your function unchanged:

```tsx
// .storybook/decorators.tsx
import { createDecorator } from "storybook-solidjs-vite";

export const withTheme = createDecorator((Story, context) => {
  document.body.setAttribute("data-theme", context.globals.theme);
  return Story();
});
```

Add the decorators to `.storybook/preview.tsx` to apply them to all stories:

```tsx
// .storybook/preview.tsx
import { definePreview } from "storybook-solidjs-vite";
import { withLayout, withTheme } from "./decorators";

export default definePreview({
  addons: [],
  initialGlobals: { theme: "light" },
  decorators: [withLayout, withTheme],
});
```

With CSF 3, put the same `decorators` array in your exported preview object. See the [Storybook decorator docs](https://storybook.js.org/docs/writing-stories/decorators) for component-level and story-level decorators.

## 🔄 Migration

See the [Migration Guide](./MIGRATION.md) for 9 → 10 and 10 → 11.

## 🤝 Contributing

Issues and pull requests are welcome. [Report a bug or suggest a change](https://github.com/solidjs-community/storybook/issues).

For any agent-driven changes, follow [Briefback](https://github.com/reforma-ai/briefback). Agents work on this repository in [Clowdy](https://github.com/reforma-ai/clowdy).

## 📖 License

[MIT](./LICENSE)

## 👤 Maintainer

<img src="https://github.com/kachurun.png" width="100" height="100" alt="@kachurun's avatar" style="border-radius: 50%;">

Maintained with ❤️ by [@kachurun](https://github.com/kachurun)
