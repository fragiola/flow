# @fragiola/flow-svelte

Composable, unstyled Svelte 5 primitives for **Flow**, headless node-based editors and diagrams:
`Flow.Root`, `Flow.Viewport`, `Flow.Nodes`, `Flow.Node`, `Flow.Handle`, `Flow.Edges`, `Flow.Edge`,
`Flow.Background`, `Flow.Controls`, … over the framework-free core
[`@fragiola/flow`](https://www.npmjs.com/package/@fragiola/flow) (re-exported whole, so a Svelte app
installs this one package). The opt-in features are on their own entries
(`@fragiola/flow-svelte/selection`, `/drag`, `/connection`, `/reconnection`, `/resize`, `/subflows`,
`/keyboard`, `/minimap`). No CSS, no icons, no text: you style every part, through its
`data-flow-part` and state attributes.

```sh
pnpm add @fragiola/flow-svelte
```

Documentation: **<https://fragiola.com/flow>**. ESM only. Svelte 5.29 or later
(runes, snippets, attachments).

## Licence

MIT
