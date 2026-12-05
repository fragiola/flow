# @fragiola/flow-angular

Composable, unstyled Angular directives for **Flow**, headless node-based editors and diagrams:
`[flowRoot]`, `[flowViewport]`, `[flowNodes]`, `[flowNode]`, `[flowHandle]`, `[flowEdges]`,
`[flowEdge]`, `[flowBackground]`, `[flowControls]`, … on your own elements, over the framework-free
core [`@fragiola/flow`](https://www.npmjs.com/package/@fragiola/flow) (re-exported whole, so an
Angular app installs this one package). The opt-in features are on their own entries
(`@fragiola/flow-angular/selection`, `/drag`, `/connection`, `/reconnection`, `/resize`,
`/subflows`, `/keyboard`, `/minimap`). No CSS, no icons, no text: you style every part, through its
`data-flow-part` and state attributes.

```sh
pnpm add @fragiola/flow-angular
```

Documentation: **<https://fragiola.com/flow>**. ESM only. Angular 22 or later
(signals, standalone directives, zoneless).

## Licence

MIT
