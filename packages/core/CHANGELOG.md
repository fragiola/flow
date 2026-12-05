# @fragiola/flow

## 0.1.0

### Minor Changes

- [#72](https://github.com/fragiola/flow/pull/72) [`e3abda6`](https://github.com/fragiola/flow/commit/e3abda6bbb1422de6c06f9fad041d8c3cc6613c3) Thanks [@maurodesouza](https://github.com/maurodesouza)! - The framework-free core of Fragiola Flow, headless node-based editors and diagrams: the version 1
  document (nodes, edges, handles) and its JSON Schema with `validateFlow` and
  `FlowValidationError`; `createFlowModel`, a typed model whose every change is a command (`node.*`,
  `edge.*`, `batch`) behind the five verbs `run`, `can`, `check`, `get` and `is`, with middleware
  for connection rules; the engine that binds a flow to the DOM (the viewport with pan, zoom,
  `fit-view` and `center-on`, node and handle measurement, edge paths for `bezier`,
  `simplebezier`, `smoothstep`, `step` and `straight`, Pointer Events gestures for mouse, touch and
  pen, z-order, the part attributes); and the opt-in features, each on its own entry:
  `selection()`, `drag()`, `connection()`, `reconnection()`, `resize()`, `subflows()`,
  `keyboard()` and `minimap()`. Zero runtime dependencies, no CSS.
