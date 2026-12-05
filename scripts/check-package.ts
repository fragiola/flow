// From Splitter (fragiola/splitter, scripts/check-package.ts), same author and licence.
// Fails when a package cannot be published as it is. Run by `pnpm check:package`, after the
// packages built. Each package is packed with pnpm, which applies `publishConfig` as the publish
// does (npm would not: the packages are only ever packed and published through pnpm), then:
//
// - its packed `exports` (from `publishConfig.exports`) are the repo's `exports` without the source
//   condition, and use only the `types`, `import` and `default` conditions, with targets in `dist`
//   (the Angular adapter's too: ng-packagr builds into `dist`, its manifests there removed, Data
//   Grid's way). A package published from its build output (`publishConfig.directory`, Splitter's
//   Angular adapter) is packed from that directory: its packed `exports` are the repo's without
//   the source condition, relative to it (`./dist/x` is `./x`), and every target is a file of the
//   tarball;
// - publint (strict) and attw (`esm-only` profile) pass on the tarball;
// - every adapter (`ADAPTERS`: each package under packages/ but the core: React, Vue, Svelte,
//   Angular) depends on the core at its exact version, and passes its smoke test: a scratch app
//   outside the workspace installs that adapter's tarball (the core tarball comes as its
//   dependency), typechecks, builds and loads its dev server. React's is a Vite + React app at the pins of examples/react; Vue's a
//   Vite + Vue app whose single-file component vue-tsc checks, on TypeScript 6 (vue-tsc does not
//   run on TypeScript 7 yet); Svelte's a Vite + Svelte 5 app whose component svelte-check checks,
//   on TypeScript 6 too (svelte-check and svelte-package take TypeScript 5 or 6); Angular's a Vite
//   app with @analogjs/vite-plugin-angular and a standalone component checked by ngc (strict
//   templates) on TypeScript 6.0 (the Angular compiler's), Splitter's, at the pins of examples/angular. A consumer's dev server
//   adds the `development` condition, which once pointed Dockable's published `exports` at
//   sources that are not in the tarball.
//
// A Svelte package publishes its components as `.svelte` files (`@sveltejs/package`), under the
// `svelte` condition Svelte's tooling reads, beside `types` and `default`; its declarations import
// them as `./x.svelte` (each typed by its `x.svelte.d.ts`), which TypeScript resolves under
// `moduleResolution: bundler` (Vite, SvelteKit) but not under `node16`. attw reports those imports
// as an internal resolution error: for a Svelte package that rule alone is ignored, and only for
// `.svelte` imports (`svelteAttwProblems`), xyflow's Svelte package's choice.
//
// `--tarballs <dir>` checks the tarballs found in `dir` (at any depth) instead of packing: the
// release workflow passes the directory `changeset pack` wrote, so what is checked is what is
// published. A package with no tarball there (a publish plan may hold only some packages) is
// packed from the repo, as without the option.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
    closeSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    openSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { SOURCE_CONDITION } from "./source-condition.ts";

const root = join(import.meta.dirname, "..");

/**
 * The only conditions a published `exports` may use: ESM, with its types, and `svelte` (the
 * Svelte adapter's components, which Svelte's tooling resolves through it).
 */
const PUBLISHED_CONDITIONS = ["types", "import", "svelte", "default"];

/** A published target is in `dist` (`./dist/…`). */
const inDist = (target: string) => target.startsWith("./dist/");

/**
 * What is wrong with published `exports`: a condition other than `types`, `import` and `default`
 * (a source condition, `development`, …), or a target outside `dist` (`published` says what is
 * published, for a package packed from its build output: the tarball's files).
 */
export function exportProblems(
    exports: unknown,
    path = "exports",
    published: (target: string) => boolean = inDist,
): string[] {
    if (typeof exports === "string") {
        return published(exports) || exports === "./package.json"
            ? []
            : [`${path}: "${exports}" is not in dist`];
    }
    if (exports === null || typeof exports !== "object") {
        return [`${path}: not a string or an object`];
    }
    return Object.entries(exports).flatMap(([key, value]) => [
        ...(key.startsWith(".") || PUBLISHED_CONDITIONS.includes(key)
            ? []
            : [`${path}: the "${key}" condition is published`]),
        ...exportProblems(value, `${path}["${key}"]`, published),
    ]);
}

/**
 * `exports` with every target relative to `directory` (`./dist/x` is `./x` for `dist`): what a
 * package packed from `directory` (`publishConfig.directory`) publishes.
 */
export function relativeTo(exports: unknown, directory: string): unknown {
    const prefix = `./${directory.replace(/^\.\/|\/$/g, "")}/`;
    if (typeof exports === "string") {
        return exports.startsWith(prefix)
            ? `./${exports.slice(prefix.length)}`
            : exports;
    }
    if (exports === null || typeof exports !== "object") return exports;
    return Object.fromEntries(
        Object.entries(exports).map(([key, value]) => [
            key,
            relativeTo(value, directory),
        ]),
    );
}

/** `exports` without the source condition, at any depth (key order kept: it is the priority). */
export function withoutSource(exports: unknown): unknown {
    if (exports === null || typeof exports !== "object") return exports;
    return Object.fromEntries(
        Object.entries(exports)
            .filter(([key]) => key !== SOURCE_CONDITION)
            .map(([key, value]) => [key, withoutSource(value)]),
    );
}

/**
 * Whether the published `exports` (`publishConfig.exports`, a hand-written copy) are the repo's
 * `exports` without the source condition: the same subpaths, conditions, order and targets.
 */
export function publishedExportsProblems(
    exports: unknown,
    published: unknown,
): string[] {
    const expected = JSON.stringify(withoutSource(exports));
    const actual = JSON.stringify(published);
    return expected === actual
        ? []
        : [`published exports ${actual} are not the exports ${expected}`];
}

/** The directory of `--tarballs <dir>` (or `--tarballs=<dir>`), if given; any other argument throws. */
export function tarballsOption(args: string[]): string | undefined {
    let dir: string | undefined;
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === "--tarballs") {
            dir = args[++i];
            if (dir === undefined || dir.startsWith("--")) {
                throw new Error("--tarballs needs a directory");
            }
        } else if (arg?.startsWith("--tarballs=")) {
            dir = arg.slice("--tarballs=".length);
            if (dir === "") throw new Error("--tarballs needs a directory");
        } else {
            throw new Error(`unknown argument: ${arg}`);
        }
    }
    return dir;
}

/** The `.tgz` files under `dir`, at any depth, sorted. */
export function findTarballs(dir: string): string[] {
    return readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".tgz"))
        .map((entry) => join(entry.parentPath, entry.name))
        .sort();
}

function run(command: string, args: string[], cwd: string): void {
    execFileSync(command, args, { cwd, stdio: "inherit" });
}

/** `pnpm pack` of `packages/<name>` into `dir`; returns the tarball's path. */
function pack(name: string, dir: string): string {
    const output = execFileSync(
        "pnpm",
        ["pack", "--pack-destination", dir, "--json"],
        { cwd: join(root, "packages", name), encoding: "utf8" },
    );
    const { filename } = JSON.parse(output) as { filename: string };
    return filename;
}

interface PackedManifest {
    name: string;
    version: string;
    exports?: unknown;
    dependencies?: Record<string, string>;
}

function packedManifest(tarball: string): PackedManifest {
    return JSON.parse(
        execFileSync("tar", ["-xOzf", tarball, "package/package.json"], {
            encoding: "utf8",
        }),
    );
}

/** `packages/<name>/package.json`: its `exports` (the source condition included), what it packs. */
function repoManifest(name: string): {
    exports?: unknown;
    svelte?: string;
    publishConfig?: { directory?: string };
} {
    return JSON.parse(
        readFileSync(join(root, "packages", name, "package.json"), "utf8"),
    );
}

/** The files of a tarball, as `./path` relative to the package. */
function tarballFiles(tarball: string): Set<string> {
    return new Set(
        execFileSync("tar", ["-tzf", tarball], { encoding: "utf8" })
            .split("\n")
            .filter((line) => line.startsWith("package/"))
            .map((line) => `./${line.slice("package/".length)}`),
    );
}

/** One problem attw reports (`attw -f json`'s `analysis.problems`). */
export interface AttwProblem {
    readonly kind: string;
    /** the import a resolution problem is about (`./components/root.svelte`) */
    readonly moduleSpecifier?: string;
    /** the resolution of an internal import's problem (`node16`, `bundler`) */
    readonly resolutionOption?: string;
    /** the resolution of an entry point's problem (`node10`, `node16-cjs`, `node16-esm`, `bundler`) */
    readonly resolutionKind?: string;
}

/** The resolutions attw's `esm-only` profile ignores: an ESM-only package does not serve them. */
const ESM_ONLY_IGNORED = ["node10", "node16-cjs"];

/**
 * The problems of a Svelte package that attw's `esm-only` profile would fail it on, but the one
 * the package check accepts: an internal resolution error, under `node16`, of a `.svelte` import in
 * a declaration file, which `moduleResolution: bundler` resolves (to `x.svelte.d.ts`) and `node16`
 * does not. Any problem under `bundler` or `node16-esm` is kept; the profile's ignored resolutions
 * (`node10`, `node16-cjs`) stay ignored.
 */
export function svelteAttwProblems(
    problems: readonly AttwProblem[],
): AttwProblem[] {
    return problems.filter(
        (problem) =>
            !(
                problem.resolutionKind !== undefined &&
                ESM_ONLY_IGNORED.includes(problem.resolutionKind)
            ) &&
            !(
                problem.kind === "InternalResolutionError" &&
                problem.resolutionOption === "node16" &&
                problem.moduleSpecifier?.endsWith(".svelte") === true
            ),
    );
}

/** attw on a Svelte package's tarball: its one accepted exception (`svelteAttwProblems`). */
function attwSvelte(tarball: string): void {
    // into a file: attw exits as soon as it has written, and a pipe would lose all but its first
    // 64 KiB; it exits non-zero on any problem, the accepted ones too
    const dir = mkdtempSync(join(tmpdir(), "flow-attw-"));
    const file = join(dir, "report.json");
    const fd = openSync(file, "w");
    try {
        spawnSync(
            "pnpm",
            ["exec", "attw", tarball, "--profile", "esm-only", "-f", "json"],
            { cwd: root, stdio: ["ignore", fd, "inherit"] },
        );
    } finally {
        closeSync(fd);
    }
    const output = readFileSync(file, "utf8");
    rmSync(dir, { recursive: true, force: true });
    const report = JSON.parse(output) as {
        analysis?: { problems?: AttwProblem[] };
    };
    const left = svelteAttwProblems(report.analysis?.problems ?? []);
    if (left.length > 0) {
        throw new Error(
            `attw: ${tarball}:\n${left.map((problem) => JSON.stringify(problem)).join("\n")}`,
        );
    }
    console.log(
        "check-package: attw (esm-only) passes but for the .svelte imports node16 cannot resolve",
    );
}

function lint(name: string, tarball: string): string[] {
    const manifest = packedManifest(tarball);
    const repo = repoManifest(name);
    const directory = repo.publishConfig?.directory;
    const files = tarballFiles(tarball);
    const problems = (
        directory === undefined
            ? [
                  ...exportProblems(manifest.exports),
                  ...publishedExportsProblems(repo.exports, manifest.exports),
              ]
            : [
                  ...exportProblems(manifest.exports, "exports", (target) =>
                      files.has(target),
                  ),
                  ...publishedExportsProblems(
                      relativeTo(repo.exports, directory),
                      manifest.exports,
                  ),
              ]
    ).map((problem) => `${manifest.name}: ${problem}`);
    run("pnpm", ["exec", "publint", tarball, "--strict"], root);
    if (repo.svelte === undefined) {
        run("pnpm", ["exec", "attw", tarball, "--profile", "esm-only"], root);
    } else {
        attwSvelte(tarball);
    }
    return problems;
}

/** A framework Flow has (or will have) an adapter for. */
export type Framework = "react" | "vue" | "svelte" | "angular";

/** What `check:package` checks of an adapter, besides what every package gets. */
export interface AdapterCheck {
    /** its directory, `packages/<dir>` */
    dir: string;
    /** the framework whose examples app (`examples/<framework>`) pins the smoke app's versions */
    framework: Framework;
    /**
     * Its smoke test, in an empty scratch directory outside the workspace: an app that installs
     * the adapter's tarball only (the core tarball comes as its dependency), typechecks, builds and
     * loads its dev server. Throws on any failure.
     */
    smoke: (
        app: string,
        tarballs: { core: string; adapter: string },
    ) => Promise<void>;
}

/**
 * The version of `name` a framework's smoke app installs, so that it installs nothing new: its
 * examples app's pin (examples/<framework>: React's Vite plugin and types, Vue's vue-tsc, its
 * Vite plugin and the TypeScript 6 vue-tsc runs on, Svelte's svelte, its Vite plugin,
 * svelte-check and TypeScript 6, Angular's Angular tools, Analog's plugin and TypeScript 6.0),
 * else its package's own (packages/<framework>: an adapter whose examples app does not exist yet,
 * as Svelte's in #12 and Angular's in #15; none today).
 */
export function smokeVersion(framework: Framework, name: string): string {
    const manifests = [
        join(root, "examples", framework, "package.json"),
        join(root, "packages", framework, "package.json"),
    ].map((manifestPath) =>
        existsSync(manifestPath)
            ? (JSON.parse(readFileSync(manifestPath, "utf8")) as {
                  dependencies?: Record<string, string>;
                  devDependencies?: Record<string, string>;
              })
            : undefined,
    );
    const pinOf = (manifest: (typeof manifests)[number]) => {
        const version =
            manifest?.dependencies?.[name] ?? manifest?.devDependencies?.[name];
        return version === undefined || version.startsWith("workspace:")
            ? undefined
            : version;
    };
    const pinned = pinOf(manifests[0]) ?? pinOf(manifests[1]);
    if (pinned === undefined) {
        throw new Error(`no pin of ${name} for the ${framework} smoke app`);
    }
    return pinned;
}

// The React package only, the core's names included: a React app installs that one only. A
// typed registry, a model with features from the package's subpaths, the primitives with a
// children function per node and per edge, the minimap's own entry, and a core rule.
const SMOKE_MAIN = `import {
    createFlowModel,
    Flow,
    type FlowJson,
    type FlowModel,
    type FlowTypes,
    useFlowRef,
} from "@fragiola/flow-react";
import { connection } from "@fragiola/flow-react/connection";
import { drag } from "@fragiola/flow-react/drag";
import { MiniMap, minimap } from "@fragiola/flow-react/minimap";
import { NodeResizer, resize } from "@fragiola/flow-react/resize";
import { selection } from "@fragiola/flow-react/selection";
import { createRoot } from "react-dom/client";

interface Types extends FlowTypes {
    readonly nodes: { task: { title: string } };
}

const features = [selection(), drag(), connection(), resize(), minimap()] as const;

const json: FlowJson<Types> = {
    version: 1,
    nodes: [
        { id: "a", type: "task", position: { x: 0, y: 0 }, data: { title: "A" } },
        { id: "b", type: "task", position: { x: 0, y: 200 }, data: { title: "B" } },
    ],
    edges: [{ id: "ab", source: "a", target: "b" }],
};

const model: FlowModel<Types, typeof features> = createFlowModel<Types, typeof features>(
    json,
    { features },
);

function App() {
    const flow = useFlowRef<Types, typeof features>();
    return (
        <Flow.Root<Types, typeof features> model={model} flowRef={flow} style={{ height: "100vh" }}>
            <Flow.Background variant="dots" />
            <Flow.Viewport>
                <Flow.Edges<Types>>
                    {(edge) => (
                        <Flow.Edge<Types> edge={edge}>
                            <Flow.EdgePath />
                        </Flow.Edge>
                    )}
                </Flow.Edges>
                <Flow.Nodes<Types>>
                    {(node) => (
                        <Flow.Node<Types> node={node} className={(state) => (state.selected ? "selected" : "")}>
                            {node.data.title}
                            <Flow.Handle type="target" side="top" />
                            <Flow.Handle type="source" side="bottom" />
                            <NodeResizer minWidth={40} />
                        </Flow.Node>
                    )}
                </Flow.Nodes>
                <Flow.ConnectionLine />
            </Flow.Viewport>
            <Flow.Controls>
                <Flow.ZoomIn aria-label="Zoom in">+</Flow.ZoomIn>
                <Flow.FitView aria-label="Fit view" onClick={() => console.log(flow.current?.engine.get("viewport"))}>
                    Fit
                </Flow.FitView>
            </Flow.Controls>
            <MiniMap width={200} height={150} />
        </Flow.Root>
    );
}

const container = document.getElementById("root");
if (container) createRoot(container).render(<App />);
`;

/**
 * A scratch Vite + React app in `dir` that depends on the React tarball only: the core tarball is
 * installed as its dependency, never declared by the app.
 */
function writeReactSmokeApp(dir: string, core: string, react: string): void {
    const version = (name: string) => smokeVersion("react", name);
    const manifest = {
        name: "flow-smoke",
        private: true,
        type: "module",
        dependencies: {
            "@fragiola/flow-react": `file:${react}`,
            react: version("react"),
            "react-dom": version("react-dom"),
        },
        devDependencies: {
            "@types/react": version("@types/react"),
            "@types/react-dom": version("@types/react-dom"),
            "@vitejs/plugin-react": version("@vitejs/plugin-react"),
            typescript: version("typescript"),
            vite: version("vite"),
        },
    };
    writeFileSync(
        join(dir, "package.json"),
        `${JSON.stringify(manifest, null, 4)}\n`,
    );
    // The React tarball depends on the core at its own version, which the registry may not have:
    // the packed core stands in for it. A file of its own also keeps the app out of any workspace.
    writeFileSync(
        join(dir, "pnpm-workspace.yaml"),
        `overrides:\n  "@fragiola/flow": "file:${core}"\n`,
    );
    writeFileSync(
        join(dir, "vite.config.js"),
        `import react from "@vitejs/plugin-react";\nimport { defineConfig } from "vite";\n\nexport default defineConfig({ plugins: [react()] });\n`,
    );
    writeFileSync(
        join(dir, "index.html"),
        `<!doctype html>\n<html lang="en">\n<body>\n<div id="root"></div>\n<script type="module" src="/src/main.tsx"></script>\n</body>\n</html>\n`,
    );
    // strict, with the published declarations checked too (no skipLibCheck)
    const tsconfig = {
        compilerOptions: {
            target: "ES2022",
            lib: ["ES2022", "DOM", "DOM.Iterable"],
            module: "ESNext",
            moduleResolution: "bundler",
            jsx: "react-jsx",
            strict: true,
            noUncheckedIndexedAccess: true,
            verbatimModuleSyntax: true,
            noEmit: true,
            types: [],
        },
        include: ["src"],
    };
    writeFileSync(
        join(dir, "tsconfig.json"),
        `${JSON.stringify(tsconfig, null, 4)}\n`,
    );
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "src/main.tsx"), SMOKE_MAIN);
}

// The Vue package only, the core's names included: a Vue app installs that one only. Its entry
// mounts the single-file component with a model made from the package's subpaths; the component
// renders the typed primitives (`typedFlow`) with a scoped slot per node and per edge, the
// minimap's and the resizer's own entries, `v-model:nodes` and a flow ref, checked by vue-tsc.
const VUE_SMOKE_MAIN = `import { createFlowModel, type FlowJson } from "@fragiola/flow-vue";
import { createApp } from "vue";
import App, { features, type Types } from "./App.vue";

const json: FlowJson<Types> = {
    version: 1,
    nodes: [
        { id: "a", type: "task", position: { x: 0, y: 0 }, data: { title: "A" } },
        { id: "b", type: "task", position: { x: 0, y: 200 }, data: { title: "B" } },
    ],
    edges: [{ id: "ab", source: "a", target: "b" }],
};

createApp(App, { model: createFlowModel<Types, typeof features>(json, { features }) }).mount(
    "#root",
);
`;

const VUE_SMOKE_APP = `<script lang="ts">
import type { FlowTypes } from "@fragiola/flow-vue";
import { connection } from "@fragiola/flow-vue/connection";
import { drag } from "@fragiola/flow-vue/drag";
import { minimap } from "@fragiola/flow-vue/minimap";
import { resize } from "@fragiola/flow-vue/resize";
import { selection } from "@fragiola/flow-vue/selection";

export interface Types extends FlowTypes {
    readonly nodes: { task: { title: string } };
}

export const features = [selection(), drag(), connection(), resize(), minimap()] as const;
</script>

<script setup lang="ts">
import {
    type FlowModel,
    type FlowNode,
    typedFlow,
    useFlowRef,
} from "@fragiola/flow-vue";
import { MiniMap } from "@fragiola/flow-vue/minimap";
import { NodeResizer } from "@fragiola/flow-vue/resize";
import { shallowRef } from "vue";

const Flow = typedFlow<Types, typeof features>();
const props = defineProps<{ model: FlowModel<Types, typeof features> }>();
const flow = useFlowRef<Types, typeof features>();
const nodes = shallowRef<readonly FlowNode<Types>[]>(props.model.get("all-nodes"));

function fit(): void {
    console.log(flow.value?.engine.get("viewport"), nodes.value.length);
}
</script>

<template>
    <Flow.Root
        v-model:nodes="nodes"
        :model="model"
        :flow-ref="flow"
        :style="{ height: '100vh' }"
        pan-on-scroll
    >
        <Flow.Background variant="dots" />
        <Flow.Viewport>
            <Flow.Edges v-slot="{ edge }">
                <Flow.Edge :edge="edge">
                    <Flow.EdgePath />
                </Flow.Edge>
            </Flow.Edges>
            <Flow.Nodes v-slot="{ node }">
                <Flow.Node :node="node" :class="{ task: node.type === 'task' }">
                    {{ node.data.title }}
                    <Flow.Handle type="target" side="top" />
                    <Flow.Handle type="source" side="bottom" />
                    <NodeResizer :min-width="40" />
                </Flow.Node>
            </Flow.Nodes>
            <Flow.ConnectionLine />
        </Flow.Viewport>
        <Flow.Controls>
            <Flow.ZoomIn aria-label="Zoom in">+</Flow.ZoomIn>
            <Flow.FitView aria-label="Fit view" @click="fit">Fit</Flow.FitView>
        </Flow.Controls>
        <MiniMap :width="200" :height="150" />
    </Flow.Root>
</template>
`;

/**
 * A scratch Vite + Vue app in `dir` that depends on the Vue tarball only (the core tarball comes
 * as its dependency). It typechecks with vue-tsc on TypeScript 6 (vue-tsc does not run on
 * TypeScript 7 yet).
 */
function writeVueSmokeApp(dir: string, core: string, vue: string): void {
    const version = (name: string) => smokeVersion("vue", name);
    const manifest = {
        name: "flow-smoke-vue",
        private: true,
        type: "module",
        dependencies: {
            "@fragiola/flow-vue": `file:${vue}`,
            vue: version("vue"),
        },
        devDependencies: {
            "@vitejs/plugin-vue": version("@vitejs/plugin-vue"),
            typescript: version("typescript"),
            vite: version("vite"),
            "vue-tsc": version("vue-tsc"),
        },
    };
    writeFileSync(
        join(dir, "package.json"),
        `${JSON.stringify(manifest, null, 4)}\n`,
    );
    writeFileSync(
        join(dir, "pnpm-workspace.yaml"),
        `overrides:\n  "@fragiola/flow": "file:${core}"\n`,
    );
    writeFileSync(
        join(dir, "vite.config.js"),
        `import vue from "@vitejs/plugin-vue";\nimport { defineConfig } from "vite";\n\nexport default defineConfig({ plugins: [vue()] });\n`,
    );
    writeFileSync(
        join(dir, "index.html"),
        `<!doctype html>\n<html lang="en">\n<body>\n<div id="root"></div>\n<script type="module" src="/src/main.ts"></script>\n</body>\n</html>\n`,
    );
    // strict, with the published declarations checked too (no skipLibCheck)
    const tsconfig = {
        compilerOptions: {
            target: "ES2022",
            lib: ["ES2022", "DOM", "DOM.Iterable"],
            module: "ESNext",
            moduleResolution: "bundler",
            jsx: "preserve",
            strict: true,
            noUncheckedIndexedAccess: true,
            verbatimModuleSyntax: true,
            noEmit: true,
            types: [],
        },
        include: ["src/**/*.ts", "src/**/*.vue"],
    };
    writeFileSync(
        join(dir, "tsconfig.json"),
        `${JSON.stringify(tsconfig, null, 4)}\n`,
    );
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "src/main.ts"), VUE_SMOKE_MAIN);
    writeFileSync(join(dir, "src/App.vue"), VUE_SMOKE_APP);
}

// The Svelte package only, the core's names included: a Svelte app installs that one only. Its
// entry mounts the component with a model made from the package's subpaths; the component renders
// the typed primitives (`typedFlow`) with a children snippet per node and per edge, the minimap's
// and the resizer's own entries, `bind:nodes`, a `class` function of the state, a `render`
// snippet and a flow ref, checked by svelte-check.
const SVELTE_SMOKE_MAIN = `import { createFlowModel, type FlowJson } from "@fragiola/flow-svelte";
import { mount } from "svelte";
import App, { features, type Types } from "./app.svelte";

const json: FlowJson<Types> = {
    version: 1,
    nodes: [
        { id: "a", type: "task", position: { x: 0, y: 0 }, data: { title: "A" } },
        { id: "b", type: "task", position: { x: 0, y: 200 }, data: { title: "B" } },
    ],
    edges: [{ id: "ab", source: "a", target: "b" }],
};

const target = document.getElementById("root");
if (target) {
    mount(App, {
        target,
        props: { model: createFlowModel<Types, typeof features>(json, { features }) },
    });
}
`;

const SVELTE_SMOKE_APP = `<script module lang="ts">
    import type { FlowTypes } from "@fragiola/flow-svelte";
    import { connection } from "@fragiola/flow-svelte/connection";
    import { drag } from "@fragiola/flow-svelte/drag";
    import { minimap } from "@fragiola/flow-svelte/minimap";
    import { resize } from "@fragiola/flow-svelte/resize";
    import { selection } from "@fragiola/flow-svelte/selection";

    export interface Types extends FlowTypes {
        readonly nodes: { task: { title: string } };
    }

    export const features = [selection(), drag(), connection(), resize(), minimap()] as const;
</script>

<script lang="ts">
    import {
        type FlowModel,
        type FlowNode,
        typedFlow,
        useFlowRef,
    } from "@fragiola/flow-svelte";
    import { MiniMap } from "@fragiola/flow-svelte/minimap";
    import { NodeResizer } from "@fragiola/flow-svelte/resize";

    let { model }: { model: FlowModel<Types, typeof features> } = $props();

    const Flow = typedFlow<Types, typeof features>();
    const flow = useFlowRef<Types, typeof features>();
    // svelte-ignore state_referenced_locally
    let nodes: readonly FlowNode<Types>[] = $state.raw(model.get("all-nodes"));

    function fit(): void {
        console.log(flow.current?.engine.get("viewport"), nodes.length);
    }
</script>

<Flow.Root bind:nodes {model} flowRef={flow} style="height: 100vh" panOnScroll>
    <Flow.Background variant="dots" />
    <Flow.Viewport>
        <Flow.Edges>
            {#snippet children(edge)}
                <Flow.Edge {edge}>
                    <Flow.EdgePath />
                </Flow.Edge>
            {/snippet}
        </Flow.Edges>
        <Flow.Nodes>
            {#snippet children(node)}
                <Flow.Node {node} class={(state) => (state.selected ? "selected" : "")}>
                    {node.data.title}
                    <Flow.Handle type="target" side="top" />
                    <Flow.Handle type="source" side="bottom" />
                    <NodeResizer minWidth={40} />
                </Flow.Node>
            {/snippet}
        </Flow.Nodes>
        <Flow.ConnectionLine />
    </Flow.Viewport>
    <Flow.Controls>
        <Flow.ZoomIn aria-label="Zoom in">+</Flow.ZoomIn>
        <Flow.FitView aria-label="Fit view" onclick={fit}>
            {#snippet render({ props, state })}
                <button {...props} title={state.disabled ? "Nothing to fit" : "Fit"}>Fit</button>
            {/snippet}
        </Flow.FitView>
    </Flow.Controls>
    <MiniMap width={200} height={150} />
</Flow.Root>
`;

/**
 * A scratch Vite + Svelte 5 app in `dir` that depends on the Svelte tarball only (the core tarball
 * comes as its dependency). It typechecks with svelte-check on TypeScript 6 (svelte-check takes
 * TypeScript 5 or 6, not 7 yet).
 */
function writeSvelteSmokeApp(dir: string, core: string, svelte: string): void {
    const version = (name: string) => smokeVersion("svelte", name);
    const manifest = {
        name: "flow-smoke-svelte",
        private: true,
        type: "module",
        dependencies: {
            "@fragiola/flow-svelte": `file:${svelte}`,
            svelte: version("svelte"),
        },
        devDependencies: {
            "@sveltejs/vite-plugin-svelte": version(
                "@sveltejs/vite-plugin-svelte",
            ),
            "svelte-check": version("svelte-check"),
            typescript: version("typescript"),
            vite: version("vite"),
        },
    };
    writeFileSync(
        join(dir, "package.json"),
        `${JSON.stringify(manifest, null, 4)}\n`,
    );
    writeFileSync(
        join(dir, "pnpm-workspace.yaml"),
        `overrides:\n  "@fragiola/flow": "file:${core}"\n`,
    );
    writeFileSync(
        join(dir, "vite.config.js"),
        `import { svelte } from "@sveltejs/vite-plugin-svelte";\nimport { defineConfig } from "vite";\n\nexport default defineConfig({ plugins: [svelte()] });\n`,
    );
    writeFileSync(
        join(dir, "index.html"),
        `<!doctype html>\n<html lang="en">\n<body>\n<div id="root"></div>\n<script type="module" src="/src/main.ts"></script>\n</body>\n</html>\n`,
    );
    // strict, with the published declarations checked too (no skipLibCheck)
    const tsconfig = {
        compilerOptions: {
            target: "ES2022",
            lib: ["ES2022", "DOM", "DOM.Iterable"],
            module: "ESNext",
            moduleResolution: "bundler",
            strict: true,
            noUncheckedIndexedAccess: true,
            verbatimModuleSyntax: true,
            noEmit: true,
            types: [],
        },
        include: ["src/**/*.ts", "src/**/*.svelte"],
    };
    writeFileSync(
        join(dir, "tsconfig.json"),
        `${JSON.stringify(tsconfig, null, 4)}\n`,
    );
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "src/main.ts"), SVELTE_SMOKE_MAIN);
    writeFileSync(join(dir, "src/app.svelte"), SVELTE_SMOKE_APP);
}

// The Angular package only, the core's names included: an Angular app installs that one only. One
// standalone component with the directives on its own elements: a typed model from the package's
// subpaths, a template per node and per edge typed by the model (`[flowNodesItem]="model"`),
// `[(nodes)]`, a flow ref, a class from a part's state (`#n="flowNode"`), the minimap's and the
// resizer's own entries, an injection function, bootstrapped zoneless, checked by ngc.
const ANGULAR_SMOKE_MAIN = `import {
    Component,
    provideZonelessChangeDetection,
    signal,
} from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import {
    createFlowModel,
    createFlowRef,
    FLOW,
    type FlowJson,
    type FlowNode,
    type FlowTypes,
    injectViewport,
} from "@fragiola/flow-angular";
import { connection } from "@fragiola/flow-angular/connection";
import { drag } from "@fragiola/flow-angular/drag";
import { FLOW_MINIMAP, minimap } from "@fragiola/flow-angular/minimap";
import { FLOW_RESIZE, resize } from "@fragiola/flow-angular/resize";
import { selection } from "@fragiola/flow-angular/selection";

interface Types extends FlowTypes {
    readonly nodes: { task: { title: string } };
}

const features = [selection(), drag(), connection(), resize(), minimap()] as const;

const json: FlowJson<Types> = {
    version: 1,
    nodes: [
        { id: "a", type: "task", position: { x: 0, y: 0 }, data: { title: "A" } },
        { id: "b", type: "task", position: { x: 0, y: 200 }, data: { title: "B" } },
    ],
    edges: [{ id: "ab", source: "a", target: "b" }],
};

@Component({
    selector: "app-zoom",
    template: "{{ viewport().zoom }}",
})
class Zoom {
    readonly viewport = injectViewport();
}

@Component({
    selector: "app-root",
    imports: [FLOW, FLOW_MINIMAP, FLOW_RESIZE, Zoom],
    template: \`
        <div flowRoot [model]="model" [flowRef]="flow" [(nodes)]="nodes" panOnScroll style="height: 100vh">
            <svg flowBackground variant="dots"></svg>
            <div flowViewport>
                <div flowEdges>
                    <ng-template [flowEdgesItem]="model" let-edge>
                        <svg:g [flowEdge]="edge"><svg:path flowEdgePath /></svg:g>
                    </ng-template>
                </div>
                <div flowNodes>
                    <ng-template [flowNodesItem]="model" let-node>
                        <div [flowNode]="node" #n="flowNode" [class.selected]="n.state()?.selected">
                            {{ node.data.title }}
                            <div flowHandle type="target" side="top"></div>
                            <div flowHandle type="source" side="bottom"></div>
                            <div flowNodeResizer [minWidth]="40"></div>
                        </div>
                    </ng-template>
                </div>
                <svg flowConnectionLine></svg>
            </div>
            <div flowControls>
                <button flowZoomIn aria-label="Zoom in">+</button>
                <button flowFitView aria-label="Fit view" (click)="fit()">Fit</button>
                <app-zoom />
            </div>
            <svg flowMiniMap [width]="200" [height]="150"></svg>
        </div>
    \`,
})
class App {
    readonly model = createFlowModel<Types, typeof features>(json, { features });
    readonly flow = createFlowRef<Types, typeof features>();
    readonly nodes = signal<readonly FlowNode<Types>[]>(this.model.get("all-nodes"));

    fit(): void {
        console.log(this.flow.current?.engine.get("viewport"), this.nodes().length);
    }
}

bootstrapApplication(App, {
    providers: [provideZonelessChangeDetection()],
}).catch((error: unknown) => console.error(error));
`;

/**
 * A scratch Vite + Angular app in `dir` (@analogjs/vite-plugin-angular) that depends on the
 * Angular tarball only (the core tarball comes as its dependency), on the Angular tools and the
 * TypeScript 6.0 its pins name (`smokeVersion`: examples/angular's).
 */
function writeAngularSmokeApp(
    dir: string,
    core: string,
    angular: string,
): void {
    const version = (name: string) => smokeVersion("angular", name);
    const manifest = {
        name: "flow-smoke-angular",
        private: true,
        type: "module",
        dependencies: {
            "@angular/common": version("@angular/common"),
            "@angular/compiler": version("@angular/compiler"),
            "@angular/core": version("@angular/core"),
            "@angular/platform-browser": version("@angular/platform-browser"),
            "@fragiola/flow-angular": `file:${angular}`,
            rxjs: version("rxjs"),
        },
        devDependencies: {
            "@analogjs/vite-plugin-angular": version(
                "@analogjs/vite-plugin-angular",
            ),
            "@angular/build": version("@angular/build"),
            "@angular/compiler-cli": version("@angular/compiler-cli"),
            typescript: version("typescript"),
            vite: version("vite"),
        },
    };
    writeFileSync(
        join(dir, "package.json"),
        `${JSON.stringify(manifest, null, 4)}\n`,
    );
    // the core tarball for the version the Angular tarball pins; the Analog plugin's TypeScript is
    // the app's (6.0), and @angular/build's native helpers keep their prebuilt binaries
    writeFileSync(
        join(dir, "pnpm-workspace.yaml"),
        [
            "overrides:",
            `  "@fragiola/flow": "file:${core}"`,
            "packageExtensions:",
            '  "@analogjs/vite-plugin-angular":',
            "    peerDependencies:",
            '      typescript: "*"',
            "allowBuilds:",
            "  esbuild: true",
            '  "@parcel/watcher": false',
            "  lmdb: false",
            "  msgpackr-extract: false",
            "",
        ].join("\n"),
    );
    writeFileSync(
        join(dir, "vite.config.js"),
        `import angular from "@analogjs/vite-plugin-angular";\nimport { defineConfig } from "vite";\n\nexport default defineConfig({ plugins: [angular({ tsconfig: "tsconfig.json" })] });\n`,
    );
    writeFileSync(
        join(dir, "index.html"),
        `<!doctype html>\n<html lang="en">\n<body>\n<app-root></app-root>\n<script type="module" src="/src/main.ts"></script>\n</body>\n</html>\n`,
    );
    // strict, strict templates, with the published declarations checked too (no skipLibCheck)
    const tsconfig = {
        compilerOptions: {
            target: "ES2022",
            lib: ["ES2022", "DOM", "DOM.Iterable"],
            module: "ESNext",
            moduleResolution: "bundler",
            strict: true,
            noUncheckedIndexedAccess: true,
            verbatimModuleSyntax: true,
            useDefineForClassFields: false,
            types: [],
        },
        angularCompilerOptions: {
            strictTemplates: true,
            strictInjectionParameters: true,
            strictInputAccessModifiers: true,
        },
        include: ["src"],
    };
    writeFileSync(
        join(dir, "tsconfig.json"),
        `${JSON.stringify(tsconfig, null, 4)}\n`,
    );
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "src/main.ts"), ANGULAR_SMOKE_MAIN);
}

function freePort(): Promise<number> {
    return new Promise((resolve, reject) => {
        const server = createServer();
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => {
            const address = server.address();
            const port =
                typeof address === "object" && address ? address.port : 0;
            server.close(() => resolve(port));
        });
    });
}

async function fetchOk(url: string): Promise<string> {
    const response = await fetch(url);
    const body = await response.text();
    if (!response.ok) {
        throw new Error(`${url}: ${response.status}\n${body.slice(0, 2000)}`);
    }
    return body;
}

/** The absolute imports of a module served by Vite (`/node_modules/.vite/deps/…`, `/@id/…`). */
export function servedImports(code: string): string[] {
    return [...code.matchAll(/(?:from|import)\s*["'](\/[^"']+)["']/g)].flatMap(
        ([, path]) => (path === undefined ? [] : [path]),
    );
}

/**
 * Starts the app's dev server, loads its entry (`/src/main.tsx`, `/src/main.ts`) and every module
 * it imports, then stops it.
 */
async function loadThroughDevServer(
    dir: string,
    entryPath: string,
): Promise<void> {
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const server = spawn(
        process.execPath,
        [
            join(dir, "node_modules/vite/bin/vite.js"),
            "--host",
            "127.0.0.1",
            "--port",
            String(port),
            "--strictPort",
        ],
        { cwd: dir, stdio: "inherit" },
    );
    const exited = new Promise<void>((resolve) => {
        server.once("exit", () => resolve());
    });
    try {
        const deadline = Date.now() + 30_000;
        for (;;) {
            try {
                await fetchOk(`${base}/`);
                break;
            } catch (error) {
                if (Date.now() > deadline) throw error;
                await new Promise((resolve) => setTimeout(resolve, 250));
            }
        }
        const entry = await fetchOk(`${base}${entryPath}`);
        const imports = servedImports(entry);
        if (!imports.some((path) => path.includes("@fragiola"))) {
            throw new Error(
                `the dev server's entry imports no package:\n${entry}`,
            );
        }
        for (const path of imports) {
            await fetchOk(`${base}${path}`);
        }
        console.log(
            `check-package: the dev server loads the entry (${imports.length} imports)`,
        );
    } finally {
        // the app's directory is removed next: the server must be gone first
        server.kill();
        await exited;
    }
}

/**
 * The React smoke test: the scratch Vite + React app installs the React tarball, typechecks,
 * builds and loads its dev server.
 */
async function reactSmoke(
    app: string,
    tarballs: { core: string; adapter: string },
): Promise<void> {
    writeReactSmokeApp(app, tarballs.core, tarballs.adapter);
    run("pnpm", ["install", "--no-frozen-lockfile"], app);
    run("pnpm", ["exec", "tsc", "--noEmit"], app);
    run("pnpm", ["exec", "vite", "build"], app);
    await loadThroughDevServer(app, "/src/main.tsx");
}

/**
 * The Vue smoke test: the scratch Vite + Vue app installs the Vue tarball, typechecks (vue-tsc),
 * builds and loads its dev server.
 */
async function vueSmoke(
    app: string,
    tarballs: { core: string; adapter: string },
): Promise<void> {
    writeVueSmokeApp(app, tarballs.core, tarballs.adapter);
    run("pnpm", ["install", "--no-frozen-lockfile"], app);
    run("pnpm", ["exec", "vue-tsc", "--noEmit"], app);
    run("pnpm", ["exec", "vite", "build"], app);
    await loadThroughDevServer(app, "/src/main.ts");
}

/**
 * The Svelte smoke test: the scratch Vite + Svelte app installs the Svelte tarball, typechecks
 * (svelte-check, warnings failing it), builds and loads its dev server.
 */
async function svelteSmoke(
    app: string,
    tarballs: { core: string; adapter: string },
): Promise<void> {
    writeSvelteSmokeApp(app, tarballs.core, tarballs.adapter);
    run("pnpm", ["install", "--no-frozen-lockfile"], app);
    run(
        "pnpm",
        [
            "exec",
            "svelte-check",
            "--tsconfig",
            "./tsconfig.json",
            "--fail-on-warnings",
        ],
        app,
    );
    run("pnpm", ["exec", "vite", "build"], app);
    await loadThroughDevServer(app, "/src/main.ts");
}

/**
 * The Angular smoke test: the scratch Vite + Angular app installs the Angular tarball, typechecks
 * (ngc, strict templates), builds and loads its dev server.
 */
async function angularSmoke(
    app: string,
    tarballs: { core: string; adapter: string },
): Promise<void> {
    writeAngularSmokeApp(app, tarballs.core, tarballs.adapter);
    run("pnpm", ["install", "--no-frozen-lockfile"], app);
    run("pnpm", ["exec", "ngc", "-p", "tsconfig.json", "--noEmit"], app);
    run("pnpm", ["exec", "vite", "build"], app);
    await loadThroughDevServer(app, "/src/main.ts");
}

/**
 * Every adapter, one per package under packages/ but the core (`unlistedPackages` checks it):
 * React, Vue, Svelte, Angular.
 */
export const ADAPTERS: readonly AdapterCheck[] = [
    { dir: "react", framework: "react", smoke: reactSmoke },
    { dir: "vue", framework: "vue", smoke: vueSmoke },
    { dir: "svelte", framework: "svelte", smoke: svelteSmoke },
    { dir: "angular", framework: "angular", smoke: angularSmoke },
];

/** The packages/ directories that are neither the core nor an adapter of `adapters`. */
export function unlistedPackages(
    dirs: readonly string[],
    adapters: readonly AdapterCheck[] = ADAPTERS,
): string[] {
    return dirs.filter(
        (dir) =>
            dir !== "core" && !adapters.some((adapter) => adapter.dir === dir),
    );
}

/**
 * Why an adapter's packed manifest does not pin the core at its exact version, or nothing: one
 * core per page, whatever the adapters a page loads.
 */
export function corePinProblem(
    adapter: { name: string; dependencies?: Record<string, string> },
    coreVersion: string,
): string | undefined {
    const pinned = adapter.dependencies?.["@fragiola/flow"];
    return pinned === coreVersion
        ? undefined
        : `${adapter.name} depends on the core at "${pinned}", not at ${coreVersion}`;
}

/** The name of `packages/<name>/package.json` (`@fragiola/…`). */
function packageName(name: string): string {
    const manifest = JSON.parse(
        readFileSync(join(root, "packages", name, "package.json"), "utf8"),
    ) as { name: string };
    return manifest.name;
}

/**
 * A tarball for each of `packages/*`, by directory name: the one in `given` (`--tarballs`) when
 * there is one, else `pnpm pack` into `packs`. A given tarball of no package of the repo throws.
 */
function tarballsFor(
    names: string[],
    packs: string,
    given: string | undefined,
): Map<string, string> {
    const byPackage = new Map<string, string>();
    if (given !== undefined) {
        const found = findTarballs(resolve(given));
        if (found.length === 0) {
            throw new Error(`--tarballs: no .tgz file under ${given}`);
        }
        for (const tarball of found) {
            byPackage.set(packedManifest(tarball).name, tarball);
        }
    }
    const tarballs = new Map<string, string>();
    for (const name of names) {
        const manifestName = packageName(name);
        const tarball = byPackage.get(manifestName);
        byPackage.delete(manifestName);
        console.log(
            `check-package: ${manifestName} from ${tarball ?? "pnpm pack"}`,
        );
        tarballs.set(name, tarball ?? pack(name, packs));
    }
    if (byPackage.size > 0) {
        throw new Error(
            `--tarballs: no package of the repo is ${[...byPackage.keys()].join(", ")}`,
        );
    }
    return tarballs;
}

async function main() {
    const given = tarballsOption(process.argv.slice(2));
    const packs = mkdtempSync(join(tmpdir(), "flow-pack-"));
    const apps: string[] = [];
    try {
        const names = readdirSync(join(root, "packages"));
        const tarballs = tarballsFor(names, packs, given);
        const problems = [...tarballs].flatMap(([name, tarball]) =>
            lint(name, tarball),
        );
        if (problems.length > 0) {
            throw new Error(
                `The packed exports are wrong:\n${problems.join("\n")}`,
            );
        }
        const unlisted = unlistedPackages(names);
        if (unlisted.length > 0) {
            throw new Error(
                `packages/${unlisted.join(", packages/")}: not the core and not in ADAPTERS (scripts/check-package.ts)`,
            );
        }
        const core = tarballs.get("core");
        if (core === undefined) throw new Error("packages/core is expected");
        const coreVersion = packedManifest(core).version;
        for (const adapter of ADAPTERS) {
            const tarball = tarballs.get(adapter.dir);
            if (tarball === undefined) {
                throw new Error(`packages/${adapter.dir} is expected`);
            }
            const problem = corePinProblem(
                packedManifest(tarball),
                coreVersion,
            );
            if (problem) throw new Error(problem);
            const app = mkdtempSync(
                join(tmpdir(), `flow-smoke-${adapter.dir}-`),
            );
            apps.push(app);
            await adapter.smoke(app, { core, adapter: tarball });
            console.log(`check-package: ${adapter.dir}: the smoke app passes`);
        }
        console.log("check-package: every package can be published");
    } finally {
        for (const dir of [packs, ...apps]) {
            rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
        }
    }
}

// only when run, not when a test imports it (`import.meta.main` holds through a symlinked path)
if (import.meta.main) {
    await main();
}
