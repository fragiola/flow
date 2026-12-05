import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
    ADAPTERS,
    corePinProblem,
    exportProblems,
    findTarballs,
    publishedExportsProblems,
    relativeTo,
    servedImports,
    smokeVersion,
    svelteAttwProblems,
    tarballsOption,
    unlistedPackages,
    withoutSource,
} from "../../scripts/check-package.ts";
import { SOURCE_CONDITION } from "../../scripts/source-condition.ts";

// From Splitter (fragiola/splitter, site/tests/check-package.test.ts), same author and licence.
// `pnpm check:package` runs scripts/check-package.ts over the packed packages.
describe("the packed package check", () => {
    const published = {
        ".": {
            types: "./dist/index.d.ts",
            import: "./dist/index.js",
            default: "./dist/index.js",
        },
        "./package.json": "./package.json",
    };
    const repo = {
        ".": { [SOURCE_CONDITION]: "./src/index.ts", ...published["."] },
        "./package.json": "./package.json",
    };

    it("accepts dist-only exports with the types, import and default conditions", () => {
        expect(exportProblems(published)).toEqual([]);
    });

    it("accepts the svelte condition a Svelte package publishes its components under", () => {
        expect(
            exportProblems({
                ".": {
                    types: "./dist/index.d.ts",
                    svelte: "./dist/index.js",
                    default: "./dist/index.js",
                },
            }),
        ).toEqual([]);
    });

    it("accepts, for a Svelte package, attw's internal resolution errors of .svelte imports only", () => {
        expect(
            svelteAttwProblems([
                { kind: "NoResolution", resolutionKind: "node10" },
                { kind: "CJSResolvesToESM", resolutionKind: "node16-cjs" },
                {
                    kind: "InternalResolutionError",
                    moduleSpecifier: "./components/root.svelte",
                    resolutionOption: "node16",
                },
            ]),
        ).toEqual([]);
        // a missing entry under the resolutions an ESM-only package serves, a .svelte import
        // bundler cannot resolve, any other internal import: reported
        expect(
            svelteAttwProblems([
                { kind: "NoResolution", resolutionKind: "node16-esm" },
                { kind: "NoResolution", resolutionKind: "bundler" },
                {
                    kind: "InternalResolutionError",
                    moduleSpecifier: "./components/root.svelte",
                    resolutionOption: "bundler",
                },
                {
                    kind: "InternalResolutionError",
                    moduleSpecifier: "./utils/render.js",
                    resolutionOption: "node16",
                },
                { kind: "FalseESM", resolutionKind: "node16-esm" },
            ]).map((problem) => problem.kind),
        ).toEqual([
            "NoResolution",
            "NoResolution",
            "InternalResolutionError",
            "InternalResolutionError",
            "FalseESM",
        ]);
    });

    it("rejects any other condition, and a target outside dist", () => {
        expect(
            exportProblems({
                ".": {
                    "@fragiola/source": "./src/index.ts",
                    development: "./dist/index.js",
                    "@acme/anything": "./dist/index.js",
                    import: "./dist/index.js",
                },
            }),
        ).toEqual([
            'exports["."]: the "@fragiola/source" condition is published',
            'exports["."]["@fragiola/source"]: "./src/index.ts" is not in dist',
            'exports["."]: the "development" condition is published',
            'exports["."]: the "@acme/anything" condition is published',
        ]);
        expect(exportProblems(undefined)).toHaveLength(1);
    });

    it("takes the published exports for the repo's, without the source condition", () => {
        expect(withoutSource(repo)).toEqual(published);
        expect(publishedExportsProblems(repo, published)).toEqual([]);
    });

    it("finds published exports that drifted from the repo's", () => {
        const { default: _, ...noDefault } = published["."];
        expect(
            publishedExportsProblems(repo, { ...published, ".": noDefault }),
        ).toHaveLength(1);
        expect(
            publishedExportsProblems(repo, {
                ...published,
                "./extra": "./dist/extra.js",
            }),
        ).toHaveLength(1);
        expect(
            publishedExportsProblems(repo, {
                ".": { ...published["."], import: "./dist/other.js" },
                "./package.json": "./package.json",
            }),
        ).toHaveLength(1);
    });

    it("takes a package packed from its build output as publishing that directory's files", () => {
        // ng-packagr's output: packed from dist (publishConfig.directory), targets relative to it
        const angularRepo = {
            ".": {
                [SOURCE_CONDITION]: "./src/public-api.ts",
                types: "./dist/types/x.d.ts",
                default: "./dist/fesm2022/x.mjs",
            },
            "./package.json": "./package.json",
        };
        const packed = {
            ".": { types: "./types/x.d.ts", default: "./fesm2022/x.mjs" },
            "./package.json": "./package.json",
        };
        expect(
            publishedExportsProblems(relativeTo(angularRepo, "dist"), packed),
        ).toEqual([]);
        const files = new Set(["./types/x.d.ts", "./fesm2022/x.mjs"]);
        expect(
            exportProblems(packed, "exports", (target) => files.has(target)),
        ).toEqual([]);
        expect(
            exportProblems(
                { ".": { default: "./src/public-api.ts" } },
                "exports",
                (target) => files.has(target),
            ),
        ).toHaveLength(1);
        // a package packed from its folder keeps its dist targets
        expect(relativeTo(published, "out")).toEqual(published);
    });

    it("lists the absolute imports of a module the dev server served", () => {
        expect(
            servedImports(
                'import "/@vite/client";\nimport { Flow } from "/node_modules/.vite/deps/x.js?v=1";\nimport React from "react";',
            ),
        ).toEqual(["/@vite/client", "/node_modules/.vite/deps/x.js?v=1"]);
    });

    it("passes on the core's own manifest", () => {
        const core = JSON.parse(
            readFileSync(
                join(import.meta.dirname, "../../packages/core/package.json"),
                "utf8",
            ),
        ) as { exports: unknown; publishConfig: { exports: unknown } };
        expect(exportProblems(core.publishConfig.exports)).toEqual([]);
        expect(
            publishedExportsProblems(core.exports, core.publishConfig.exports),
        ).toEqual([]);
    });

    it("reads the tarballs directory of --tarballs, and nothing else", () => {
        expect(tarballsOption([])).toBeUndefined();
        expect(tarballsOption(["--tarballs", "out"])).toBe("out");
        expect(tarballsOption(["--tarballs=out"])).toBe("out");
        expect(() => tarballsOption(["--tarballs"])).toThrow();
        expect(() => tarballsOption(["--tarballs", "--other"])).toThrow();
        expect(() => tarballsOption(["--tarballs="])).toThrow();
        expect(() => tarballsOption(["out"])).toThrow();
    });

    it("finds the tarballs at any depth of a directory, as changeset pack writes them", () => {
        const dir = mkdtempSync(join(tmpdir(), "flow-tarballs-"));
        try {
            mkdirSync(join(dir, "packages"));
            writeFileSync(join(dir, "publish-plan.json"), "{}");
            writeFileSync(join(dir, "packages", "b-0.1.0.tgz"), "");
            writeFileSync(join(dir, "packages", "a-0.1.0.tgz"), "");
            writeFileSync(join(dir, "packages", "notes.txt"), "");
            expect(findTarballs(dir)).toEqual([
                join(dir, "packages", "a-0.1.0.tgz"),
                join(dir, "packages", "b-0.1.0.tgz"),
            ]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

// What npm shows of each package: its README, its changelog and its licence, and this repository
// (npm's trusted publisher matches the packages' `repository.url`, docs/releasing.md).
describe("the published manifests", () => {
    const packages = join(import.meta.dirname, "../../packages");
    for (const dir of readdirSync(packages)) {
        it(`packages/${dir} ships its dist, README, changelog and licence, from fragiola/flow`, () => {
            const manifest = JSON.parse(
                readFileSync(join(packages, dir, "package.json"), "utf8"),
            ) as {
                files: string[];
                license: string;
                repository: { type: string; url: string; directory: string };
            };
            expect(manifest.files).toEqual(
                expect.arrayContaining([
                    "dist",
                    "README.md",
                    "CHANGELOG.md",
                    "LICENSE",
                ]),
            );
            expect(manifest.license).toBe("MIT");
            expect(manifest.repository).toEqual({
                type: "git",
                url: "git+https://github.com/fragiola/flow.git",
                directory: `packages/${dir}`,
            });
            expect(existsSync(join(packages, dir, "LICENSE"))).toBe(true);
            const readme = readFileSync(
                join(packages, dir, "README.md"),
                "utf8",
            );
            // npm renders the README alone: no link into the repository
            expect(readme).not.toMatch(/\]\((?!https:)/);
            expect(readme).toContain(
                "Documentation: **<https://fragiola.com/flow>**. ESM only.",
            );
        });
    }
});

// Every package under packages/ but the core is an adapter, and each adapter is checked the same
// way: its exact core pin and its own smoke app. Each adapter Epic adds its entry to ADAPTERS.
describe("the adapters the package check covers", () => {
    it("are every package of packages/ but the core, React first", () => {
        const dirs = readdirSync(join(import.meta.dirname, "../../packages"));
        expect(dirs).toContain("core");
        expect(unlistedPackages(dirs)).toEqual([]);
        expect(ADAPTERS.map((adapter) => adapter.dir).sort()).toEqual(
            dirs.filter((dir) => dir !== "core").sort(),
        );
        expect(ADAPTERS[0]?.dir).toBe("react");
    });

    it("smoke-test each adapter with its own framework's app", () => {
        expect(ADAPTERS.map(({ dir, framework }) => [dir, framework])).toEqual([
            ["react", "react"],
            ["vue", "vue"],
            ["svelte", "svelte"],
            ["angular", "angular"],
        ]);
    });

    it("pin the React smoke app at the examples app's versions, so it installs nothing new", () => {
        const app = JSON.parse(
            readFileSync(
                join(import.meta.dirname, "../../examples/react/package.json"),
                "utf8",
            ),
        ) as {
            dependencies: Record<string, string>;
            devDependencies: Record<string, string>;
        };
        const pins = { ...app.dependencies, ...app.devDependencies };
        for (const name of [
            "react",
            "react-dom",
            "@types/react",
            "@types/react-dom",
            "@vitejs/plugin-react",
            "typescript",
            "vite",
        ]) {
            expect(smokeVersion("react", name), name).toBe(pins[name]);
        }
        expect(() => smokeVersion("react", "left-pad")).toThrow(/no pin/);
    });

    it("pin the Vue smoke app at examples/vue's pins: vue-tsc on TypeScript 6", () => {
        const app = JSON.parse(
            readFileSync(
                join(import.meta.dirname, "../../examples/vue/package.json"),
                "utf8",
            ),
        ) as {
            dependencies: Record<string, string>;
            devDependencies: Record<string, string>;
        };
        const pkg = JSON.parse(
            readFileSync(
                join(import.meta.dirname, "../../packages/vue/package.json"),
                "utf8",
            ),
        ) as { devDependencies: Record<string, string> };
        const pins = { ...app.dependencies, ...app.devDependencies };
        for (const name of [
            "vue",
            "vite",
            "@vitejs/plugin-vue",
            "typescript",
            "vue-tsc",
        ]) {
            expect(smokeVersion("vue", name), name).toBe(pins[name]);
        }
        // the app and the package agree on Vue and Vite
        expect(pins.vue).toBe(pkg.devDependencies.vue);
        expect(pins.vite).toBe(pkg.devDependencies.vite);
        // vue-tsc does not run on TypeScript 7, which the package builds with
        expect(pkg.devDependencies.typescript).toMatch(/^7\./);
        expect(smokeVersion("vue", "typescript")).toMatch(/^6\./);
        expect(() => smokeVersion("vue", "left-pad")).toThrow(/no pin/);
    });

    it("pin the Svelte smoke app at examples/svelte's pins: svelte-check on TypeScript 6", () => {
        const read = (path: string) =>
            JSON.parse(
                readFileSync(join(import.meta.dirname, "../..", path), "utf8"),
            ) as {
                dependencies?: Record<string, string>;
                devDependencies?: Record<string, string>;
            };
        const examples = read("examples/svelte/package.json");
        const pins = { ...examples.dependencies, ...examples.devDependencies };
        for (const name of [
            "svelte",
            "vite",
            "@sveltejs/vite-plugin-svelte",
            "svelte-check",
            "typescript",
        ]) {
            expect(pins[name], name).toBeDefined();
            expect(smokeVersion("svelte", name), name).toBe(pins[name]);
        }
        // svelte-check does not run on TypeScript 7: the app and the package pin 6
        expect(smokeVersion("svelte", "typescript")).toMatch(/^6\./);
        expect(
            read("packages/svelte/package.json").devDependencies?.typescript,
        ).toBe(pins.typescript);
        expect(() => smokeVersion("svelte", "left-pad")).toThrow(/no pin/);
    });

    it("pin the Angular smoke app at examples/angular's pins: ngc on TypeScript 6.0", () => {
        const read = (path: string) =>
            JSON.parse(
                readFileSync(join(import.meta.dirname, "../..", path), "utf8"),
            ) as {
                dependencies?: Record<string, string>;
                devDependencies?: Record<string, string>;
            };
        const examples = read("examples/angular/package.json");
        const pins = { ...examples.dependencies, ...examples.devDependencies };
        for (const name of [
            "@angular/common",
            "@angular/compiler",
            "@angular/core",
            "@angular/platform-browser",
            "@angular/build",
            "@angular/compiler-cli",
            "@analogjs/vite-plugin-angular",
            "rxjs",
            "typescript",
            "vite",
        ]) {
            expect(pins[name], name).toBeDefined();
            expect(smokeVersion("angular", name), name).toBe(pins[name]);
        }
        // the Angular compiler takes TypeScript `>=6.0 <6.1`: the app and the package pin 6.0
        expect(smokeVersion("angular", "typescript")).toMatch(/^6\.0\./);
        const pkg = read("packages/angular/package.json").devDependencies;
        expect(pkg?.typescript).toBe(pins.typescript);
        expect(pkg?.["@angular/core"]).toBe(pins["@angular/core"]);
        expect(() => smokeVersion("angular", "left-pad")).toThrow(/no pin/);
    });

    it("finds a package that is neither the core nor a listed adapter", () => {
        const dirs = ["core", "react", "vue", "svelte", "angular", "solid"];
        expect(unlistedPackages(dirs)).toEqual(["solid"]);
        expect(
            unlistedPackages(
                dirs,
                ADAPTERS.filter((adapter) => adapter.dir !== "angular"),
            ),
        ).toEqual(["angular", "solid"]);
    });

    it("require each adapter to pin the core at its exact version", () => {
        const adapter = (pin?: string) => ({
            name: "@fragiola/flow-react",
            ...(pin ? { dependencies: { "@fragiola/flow": pin } } : {}),
        });
        expect(corePinProblem(adapter("1.2.3"), "1.2.3")).toBeUndefined();
        expect(corePinProblem(adapter("^1.2.3"), "1.2.3")).toBe(
            '@fragiola/flow-react depends on the core at "^1.2.3", not at 1.2.3',
        );
        expect(corePinProblem(adapter(), "1.2.3")).toMatch(/"undefined"/);
    });
});
