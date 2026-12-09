<div align="center" id="top">
  <img src=".github/assets/cover.png" width="900" alt="Flow" />

  <a href="https://fragiola.com/flow/examples">Demo</a> &#xa0; | &#xa0; <a href="https://fragiola.com/flow/docs/getting-started/introduction">Docs</a> &#xa0; | &#xa0; <a href="https://www.npmjs.com/package/@fragiola/flow">npm</a>
</div>

<div align="center">
  <h1>Flow</h1>
  <h3>Node-based editors and diagrams for React, Vue, Svelte and Angular: all the behaviour, none of the CSS.</h3>
</div>

<p align="center">
  <a href="https://github.com/fragiola/flow/fork" target="_blank">
    <img src="https://img.shields.io/github/forks/fragiola/flow?" alt="Badge showing the total of project forks"/>
  </a>

  <a href="https://github.com/fragiola/flow/stargazers" target="_blank">
    <img src="https://img.shields.io/github/stars/fragiola/flow?" alt="Badge showing the total of project stars"/>
  </a>

  <a href="https://github.com/fragiola/flow/commits/main" target="_blank">
    <img src="https://img.shields.io/github/commit-activity/m/fragiola/flow?" alt="Badge showing average commit frequency per month"/>
  </a>

  <a href="https://github.com/fragiola/flow/commits/main" target="_blank">
    <img src="https://img.shields.io/github/last-commit/fragiola/flow?" alt="Badge showing when the last commit was made"/>
  </a>

  <a href="https://github.com/fragiola/flow/issues" target="_blank">
    <img src="https://img.shields.io/github/issues/fragiola/flow?" alt="Badge showing the total of project issues"/>
  </a>

  <a href="https://github.com/fragiola/flow/pulls" target="_blank">
    <img src="https://img.shields.io/github/issues-pr/fragiola/flow?" alt="Badge showing the total of project pull-requests"/>
  </a>

  <a href="https://www.npmjs.com/package/@fragiola/flow" target="_blank">
    <img src="https://img.shields.io/npm/v/@fragiola/flow?color=cb3837" alt="Badge showing the published package version"/>
  </a>

  <a href="https://www.npmjs.com/package/@fragiola/flow" target="_blank">
    <img src="https://img.shields.io/npm/dm/@fragiola/flow?color=cb3837" alt="Badge showing the package downloads per month"/>
  </a>

  <a href="https://github.com/fragiola/flow/blob/main/LICENSE" target="_blank">
    <img src="https://img.shields.io/github/license/fragiola/flow?color=f85149" alt="Badge showing project license type"/>
  </a>
</p>

<p align="center">
  <a href="#dart-about">About</a> &#xa0; | &#xa0;
  <a href="#sparkles-features">Features</a> &#xa0; | &#xa0;
  <a href="#package-packages">Packages</a> &#xa0; | &#xa0;
  <a href="#inbox_tray-installation">Installation</a> &#xa0; | &#xa0;
  <a href="#wrench-usage">Usage</a> &#xa0; | &#xa0;
  <a href="https://fragiola.com/flow/docs/getting-started/introduction">Docs</a> &#xa0; | &#xa0;
  <a href="#hammer_and_wrench-development">Development</a> &#xa0; | &#xa0;
  <a href="#memo-license">License</a>
</p>

## :dart: About ##

Workflow builders, data pipelines, state machines and mind maps all show nodes joined by edges on a canvas you pan and zoom, with handles to draw new connections from. **The gestures, the geometry and the accessibility are the hard part, and most diagram libraries ship them glued to their own node components and CSS.** 😩

**Flow is a headless library for node-based editors and diagrams: nodes, edges, handles and connections on a pannable, zoomable viewport.** It ships the behaviour, the accessibility and composable primitives under one namespace, `Flow.*`, for React, Vue, Svelte and Angular, and **no CSS, no icons and no text**. The state is exposed as `data-*` attributes, so Tailwind, plain CSS, CSS modules or CSS-in-JS all work. You style every part. 🎨

**The flow is one JSON document, and every change is a command with a JSON Schema** that middleware can veto or rewrite: connection rules, undo, a back-end or an AI assistant all go through it. 🤖 It is part of [Fragiola](https://fragiola.com), documented with guides and live examples at [fragiola.com/flow](https://fragiola.com/flow).

&#xa0;

https://github.com/user-attachments/assets/d7aa50fc-5a8b-42f8-9d68-f2d3162ac9b4

## :sparkles: Features ##

- :mag: **Pannable, zoomable viewport**: drag the pane, the wheel, a pinch, a double click, and actions from code like `fit-view` and `center-on`.

- :point_up_2: **Gestures**: node drags with snapping, box selection and resizing, on one Pointer Events path for mouse, touch and pen.

- :electric_plug: **Connections**: edges drawn from handles and existing edges reconnected, with the line shown while you drag.

- :link: **Edges drawn for you**: bezier, smooth step, step and straight paths, recomputed whenever a node moves, with the point a label goes at.

- :vertical_traffic_light: **Rules as middleware**: a connection rule on `edge.add` marks a refused handle `data-invalid` before the drop, and code obeys the same rule.

- :file_folder: **Sub-flows**: nodes inside other nodes that move with their parent, stay inside it or make it grow.

- :world_map: **Minimap, controls and toolbars**: zoom, fit and lock buttons that know when they are disabled, a minimap that pans the flow, and node and edge toolbars.

- :keyboard: **Accessible by design**: focusable nodes and edges, arrow moves, Delete and Escape, and engine events your own live region turns into words.

- :zap: **Large flows**: thousands of nodes pan, zoom and drag smoothly, with culling through a spatial index.

- :jigsaw: **A typed model**: one JSON document with its JSON Schema, typed by your registry, and a command for every change.

- :art: **Your markup**: every node and edge is rendered by you, with a children function, a scoped slot, a snippet or an item template, and any element swapped with `render`.

- :feather: **Light core**: framework-agnostic, zero runtime dependencies, and opt-in features so a flow ships only what it imports.

## :package: Packages ##

| Package | Description | Version |
| --- | --- | --- |
| [`@fragiola/flow`](packages/core) | Framework-free core: the document and its JSON Schema, the model and its commands, the opt-in features (`/selection`, `/subflows`, `/drag`, `/resize`, `/connection`, `/reconnection`, `/keyboard`, `/minimap`), the engine that binds a flow to the DOM. | <img src="https://img.shields.io/npm/v/@fragiola/flow?color=cb3837" alt="@fragiola/flow version"/> |
| [`@fragiola/flow-react`](packages/react) | The `Flow.*` primitives and their hooks for React 19, one entry per feature, and the whole core re-exported. | <img src="https://img.shields.io/npm/v/@fragiola/flow-react?color=cb3837" alt="@fragiola/flow-react version"/> |
| [`@fragiola/flow-vue`](packages/vue) | The `Flow.*` components and their composables for Vue 3.5, one entry per feature, and the whole core re-exported. | <img src="https://img.shields.io/npm/v/@fragiola/flow-vue?color=cb3837" alt="@fragiola/flow-vue version"/> |
| [`@fragiola/flow-svelte`](packages/svelte) | The `Flow.*` components and their `use*` functions for Svelte 5, one entry per feature, and the whole core re-exported. | <img src="https://img.shields.io/npm/v/@fragiola/flow-svelte?color=cb3837" alt="@fragiola/flow-svelte version"/> |
| [`@fragiola/flow-angular`](packages/angular) | The Flow directives (standalone, zoneless) and their injection functions for Angular 22, one secondary entry per feature, and the whole core re-exported. | <img src="https://img.shields.io/npm/v/@fragiola/flow-angular?color=cb3837" alt="@fragiola/flow-angular version"/> |

## :inbox_tray: Installation ##

An app installs one package, the one for its framework: it brings the whole core with it.

```bash
# React
$ pnpm add @fragiola/flow-react

# Vue
$ pnpm add @fragiola/flow-vue

# Svelte
$ pnpm add @fragiola/flow-svelte

# Angular
$ pnpm add @fragiola/flow-angular
```

Code that renders nothing (a server handling flow JSON, a script, a test) can use the core alone: `pnpm add @fragiola/flow`.

* Peer dependencies: `react` and `react-dom` ^19, `vue` ^3.5, `svelte` ^5.29, or `@angular/core` ^22;
* Every package is ESM only;
* Each feature comes from its own entry (`@fragiola/flow-react/drag`, ...): a feature you do not import is not in your bundle.

## :wrench: Usage ##

Type your nodes, pick the features, then render the primitives: you own every node, every edge and every class name.

```tsx
import { Flow, type FlowNodeInput, type FlowTypes } from "@fragiola/flow-react";
import { connection } from "@fragiola/flow-react/connection";
import { drag } from "@fragiola/flow-react/drag";
import { selection } from "@fragiola/flow-react/selection";

// What the flow holds: each type of node and the type of its data.
interface Types extends FlowTypes {
  readonly nodes: { step: { label: string } };
}

// Opt-in features: a flow ships only what it imports.
const features = [selection(), drag(), connection()] as const;

const nodes: FlowNodeInput<Types>[] = [
  { id: "fetch", type: "step", position: { x: 0, y: 0 }, data: { label: "Fetch" } },
  { id: "save", type: "step", position: { x: 0, y: 140 }, data: { label: "Save" } },
];

export function Pipeline() {
  return (
    <Flow.Root<Types, typeof features>
      features={features}
      defaultNodes={nodes}
      defaultEdges={[{ id: "fetch-save", source: "fetch", target: "save" }]}
      fitView
      className="h-96"
    >
      <Flow.Viewport>
        <Flow.Edges<Types>>
          {(edge) => <Flow.Edge<Types> edge={edge} className="stroke-gray-400" />}
        </Flow.Edges>
        <Flow.Nodes<Types>>
          {(node) => (
            <Flow.Node<Types> node={node} className="rounded border bg-white px-3 py-2">
              {node.data.label}
              <Flow.Handle type="target" side="top" className="size-2 rounded-full bg-gray-500" />
              <Flow.Handle type="source" side="bottom" className="size-2 rounded-full bg-gray-500" />
            </Flow.Node>
          )}
        </Flow.Nodes>
        <Flow.ConnectionLine className="stroke-gray-400" />
      </Flow.Viewport>
    </Flow.Root>
  );
}
```

The same flow in Vue, Svelte and Angular, the styling guides and the full API are in the [documentation](https://fragiola.com/flow/docs/getting-started/introduction). Every example runs live on [fragiola.com](https://fragiola.com/flow/examples).

## :hammer_and_wrench: Development ##

Requires [Node](https://nodejs.org) 24 or newer and [pnpm](https://pnpm.io) 11.

```bash
# Clone this project
$ git clone https://github.com/fragiola/flow

# Access
$ cd flow

# Install dependencies
$ pnpm install

# Playground on http://localhost:5197: every example live
$ pnpm dev

# Lint + format, the source layout, and the generated command reference is up to date
$ pnpm check
$ pnpm typecheck

# Unit and component tests
$ pnpm test

# Build every package
$ pnpm build

# The packed packages: publint, attw and a smoke app
$ pnpm check:package

# End-to-end tests (Playwright)
$ pnpm e2e

# Frame times of a large flow, on your machine
$ pnpm perf
```

Releases go to npm through Changesets and npm trusted publishing ([docs/releasing.md](docs/releasing.md)). Contributors and agents: read [AGENTS.md](AGENTS.md) first.

## :memo: License ##

This project is licensed under the MIT License. For more details, please refer to the [LICENSE](LICENSE) file.


Made with :heart: by <a href="https://github.com/fragiola" target="_blank">Fragiola</a>

&#xa0;

<a href="#top">Back to top</a>
