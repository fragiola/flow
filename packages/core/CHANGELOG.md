# @fragiola/flow

## 0.1.1

### Patch Changes

- [#77](https://github.com/fragiola/flow/pull/77) [`f9c9f48`](https://github.com/fragiola/flow/commit/f9c9f48517862d28c4e6ecac6b80d6f36c068333) Thanks [@maurodesouza](https://github.com/maurodesouza)! - `model.get("commands-to", …)` gives a batch the model accepts when edges trade ends with
  `reconnection()` installed. An edge moved onto the ends another edge leaves (or a new edge added
  there) used to be refused ("already joins these handles"), so a controlled flow or an undo through
  `commands-to` lost the change. The moves now run before the adds, each after the edge that frees its
  ends; two edges swapping ends (or a longer ring) have one edge replaced: removed and added again
  with its id.

- [#77](https://github.com/fragiola/flow/pull/77) [`6044067`](https://github.com/fragiola/flow/commit/6044067fa0a089da864c0cda8f998ba4fc32517d) Thanks [@maurodesouza](https://github.com/maurodesouza)! - Removing many nodes or edges at once, and adding many edges in one `batch`, takes time in
  proportion to what changes instead of its square: `selection.remove` with `subflows()` (select all,
  then Delete), a batch of `node.remove` or `edge.remove`, and a batch of `edge.add`. Internal: no
  command, result, event or refusal changes.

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
