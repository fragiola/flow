https://github.com/user-attachments/assets/d7aa50fc-5a8b-42f8-9d68-f2d3162ac9b4

# Flow

Headless node-based editors and diagrams for the web: nodes, edges, handles and connections on a
pannable, zoomable viewport. It ships behaviour, accessibility and composable primitives, and
**no CSS, no icons and no text**: you style every part. Part of [Fragiola](https://fragiola.com).

## Packages

| package | what it is |
| --- | --- |
| [`@fragiola/flow`](https://www.npmjs.com/package/@fragiola/flow) | the framework-free core: the document and its JSON Schema, the model and its commands, the opt-in features (`/selection`, `/subflows`, `/drag`, `/resize`, `/connection`, `/reconnection`, `/keyboard`, `/minimap`), the engine that binds a flow to the DOM |
| [`@fragiola/flow-react`](https://www.npmjs.com/package/@fragiola/flow-react) | the `Flow.*` primitives and their hooks for React 19, one entry per feature, and the whole core re-exported |
| [`@fragiola/flow-vue`](https://www.npmjs.com/package/@fragiola/flow-vue) | the `Flow.*` components and their composables for Vue 3.5, one entry per feature, and the whole core re-exported |
| [`@fragiola/flow-svelte`](https://www.npmjs.com/package/@fragiola/flow-svelte) | the `Flow.*` components and their `use*` functions for Svelte 5, one entry per feature, and the whole core re-exported |
| [`@fragiola/flow-angular`](https://www.npmjs.com/package/@fragiola/flow-angular) | the Flow directives (standalone, zoneless) and their injection functions for Angular 22, one secondary entry per feature, and the whole core re-exported |

An app installs its framework's package only (`pnpm add @fragiola/flow-react`, …). ESM only.

Documentation, guides and live examples: **<https://fragiola.com/flow>**. Releases go to npm
through Changesets and npm trusted publishing ([`docs/releasing.md`](docs/releasing.md)).

## Development

pnpm 11 and Node 24 or newer: `pnpm install`, then `pnpm check`, `pnpm typecheck`, `pnpm test`,
`pnpm build` and `pnpm check:package`. The project's rules are in [`AGENTS.md`](AGENTS.md).

Licence: MIT.
