# @fragiola/flow

The framework-free core of **Flow**, headless node-based editors and diagrams: the flow document
with its JSON Schema, a typed model whose every change is a command (`run`, `can`, `check`, `get`,
`is`), opt-in features and the engine that binds a flow to the DOM (viewport, measurement, handles,
edge paths, gestures). Zero runtime dependencies, no CSS.

The opt-in features are on their own entries: `@fragiola/flow/selection`, `/subflows`, `/drag`,
`/resize`, `/connection`, `/reconnection`, `/keyboard`, `/minimap`.

An app installs its framework's package instead, which re-exports all of this:
[`@fragiola/flow-react`](https://www.npmjs.com/package/@fragiola/flow-react),
[`@fragiola/flow-vue`](https://www.npmjs.com/package/@fragiola/flow-vue),
[`@fragiola/flow-svelte`](https://www.npmjs.com/package/@fragiola/flow-svelte) or
[`@fragiola/flow-angular`](https://www.npmjs.com/package/@fragiola/flow-angular).
Install the core alone for Node, tests or another framework:

```sh
pnpm add @fragiola/flow
```

Documentation: **<https://fragiola.com/flow>**. ESM only.

## Licence

MIT
