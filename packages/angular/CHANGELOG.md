# @fragiola/flow-angular

## 0.1.0

### Minor Changes

- [#72](https://github.com/fragiola/flow/pull/72) [`e3abda6`](https://github.com/fragiola/flow/commit/e3abda6bbb1422de6c06f9fad041d8c3cc6613c3) Thanks [@maurodesouza](https://github.com/maurodesouza)! - The Angular 22 adapter of Fragiola Flow (standalone, signals, zoneless): the unstyled primitives as
  directives on the app's own elements (`[flowRoot]`, `[flowViewport]`, `[flowNodes]`, `[flowNode]`,
  `[flowHandle]`, `[flowEdges]`, `[flowEdge]`, `[flowBackground]`, `[flowControls]`, …) and their
  injection functions (`injectFlow`, `injectFlowRef`, `injectFlowStore`, `injectNodes`,
  `injectEdges`, `injectViewport`, `injectConnection`, …), one secondary entry per feature with its
  directives (the minimap and the node resizer among them), and the whole core re-exported.

### Patch Changes

- Updated dependencies [[`e3abda6`](https://github.com/fragiola/flow/commit/e3abda6bbb1422de6c06f9fad041d8c3cc6613c3)]:
  - @fragiola/flow@0.1.0
