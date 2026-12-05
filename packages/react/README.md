# @fragiola/flow-react

Composable, unstyled React primitives for **Flow**, headless node-based editors and diagrams:
`Flow.Root`, `Flow.Viewport`, `Flow.Nodes`, `Flow.Node`, `Flow.Handle`, `Flow.Edges`, `Flow.Edge`,
`Flow.Background`, `Flow.Controls`, … over the framework-free core
[`@fragiola/flow`](https://www.npmjs.com/package/@fragiola/flow) (re-exported whole, so a React app
installs this one package). The opt-in features are on their own entries
(`@fragiola/flow-react/selection`, `/drag`, `/connection`, `/reconnection`, `/resize`, `/subflows`,
`/keyboard`, `/minimap`). No CSS, no icons, no text: you style every part, through its
`data-flow-part` and state attributes.

```sh
pnpm add @fragiola/flow-react
```

Documentation: **<https://fragiola.com/flow>**. ESM only. React 19.

## Licence

MIT
