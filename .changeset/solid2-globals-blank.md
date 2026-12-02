---
"storybook-solidjs-vite": patch
---

Fix Solid 2 stories disappearing when a toolbar global changes. Toggling Outline or Grid, or changing the Background, emptied the story canvas, and any story that re-ran this way lost its live Controls. The story now runs once, as a component body does, and later args and globals reach it through the stores.
