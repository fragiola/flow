# @fragiola/flow-svelte

## 0.1.0

### Minor Changes

- [#72](https://github.com/fragiola/flow/pull/72) [`e3abda6`](https://github.com/fragiola/flow/commit/e3abda6bbb1422de6c06f9fad041d8c3cc6613c3) Thanks [@maurodesouza](https://github.com/maurodesouza)! - The Svelte 5 adapter of Fragiola Flow (5.29 or later: runes, snippets, attachments): the same
  unstyled `Flow.*` primitives as Svelte components, published as `.svelte` files under the `svelte`
  condition, typed per flow with `typedFlow`, and their rune functions (`useFlow`, `useFlowRef`,
  `useFlowStore`, `useNodes`, `useEdges`, `useViewport`, `useConnection`, `useSelection`, …), one
  entry per feature with its parts (the minimap and the node resizer among them), and the whole core
  re-exported.

### Patch Changes

- Updated dependencies [[`e3abda6`](https://github.com/fragiola/flow/commit/e3abda6bbb1422de6c06f9fad041d8c3cc6613c3)]:
  - @fragiola/flow@0.1.0
