import { describe, expect, it } from "vitest";
import type { BatchEntry } from "../../src/commands/types";
import { connection } from "../../src/connection/index";
import { createFlowModel } from "../../src/model/create-flow-model";
import { reconnection } from "../../src/reconnection/index";
import { selection } from "../../src/selection/index";
import { subflows } from "../../src/subflows/index";
import { chain, task } from "../fixture";

const features = () => [selection(), subflows(), connection(), reconnection()];

/** A batch entry. */
function step(command: string, payload: object): BatchEntry {
    return { command, payload } as BatchEntry;
}

describe("the draft: many commands of one batch on one document", () => {
    it("removes and adds the same ids in one batch, in the list and by id", () => {
        const model = createFlowModel(chain());
        const before = model.get("all-nodes");
        const result = model.run("batch", {
            commands: [
                step("node.remove", { nodeId: "a" }),
                step("node.add", task("a", 5, 5)),
                step("edge.add", { id: "ab", source: "a", target: "b" }),
                step("node.remove", { nodeId: "c" }),
                step("node.add", task("d")),
                step("edge.add", { source: "d", target: "a" }),
                step("edge.remove", { edgeId: "ab" }),
            ],
        });
        expect(result.ok).toBe(true);
        expect(model.get("all-nodes").map((node) => node.id)).toEqual([
            "b",
            "a",
            "d",
        ]);
        expect(model.get("all-edges").map((edge) => edge.id)).toEqual([
            "edge-1",
        ]);
        expect(model.get("node-by", { id: "a" })?.position).toEqual({
            x: 5,
            y: 5,
        });
        expect(model.get("node-by", { id: "c" })).toBeUndefined();
        expect(model.get("edge-by", { id: "ab" })).toBeUndefined();
        expect(model.get("edge-by", { id: "edge-1" })?.source).toBe("d");
        // the node no command touched is the same object
        expect(model.get("node-by", { id: "b" })).toBe(before[1]);
    });

    it("tells what each removal took, in drawing order, later removals too", () => {
        const model = createFlowModel({
            version: 1,
            nodes: ["a", "b", "c", "d"].map((id) => task(id)),
            edges: [
                { id: "cd", source: "c", target: "d" },
                { id: "ab", source: "a", target: "b" },
                { id: "bc", source: "b", target: "c" },
                { id: "da", source: "d", target: "a" },
            ],
        });
        const result = model.run("batch", {
            commands: [
                step("node.remove", { nodeId: "a" }),
                step("node.remove", { nodeId: "c" }),
                step("node.remove", { nodeId: "b" }),
            ],
        });
        expect(result).toEqual({
            ok: true,
            value: {
                results: [
                    { removedNodeIds: ["a"], removedEdgeIds: ["ab", "da"] },
                    { removedNodeIds: ["c"], removedEdgeIds: ["cd", "bc"] },
                    { removedNodeIds: ["b"], removedEdgeIds: [] },
                ],
            },
        });
        expect(model.get("flow-json")).toEqual({
            version: 1,
            nodes: [task("d")],
            edges: [],
        });
    });

    it("refuses a twin of an edge added in the same batch, and leaves the model as it was", () => {
        const model = createFlowModel(chain());
        const edges = model.get("all-edges");
        const result = model.run("batch", {
            commands: [
                step("edge.add", { source: "a", target: "c" }),
                step("edge.add", { id: "x", source: "c", target: "a" }),
                step("edge.add", { source: "a", target: "c" }),
            ],
        });
        expect(result).toMatchObject({
            ok: false,
            error: {
                code: "refused",
                message: 'edge "edge-1" already joins these handles',
                path: "/commands/2/payload/source",
            },
        });
        expect(model.get("all-edges")).toBe(edges);
    });

    it("accepts an edge on ends freed in the same batch: removed, moved away, or its node replaced", () => {
        const model = createFlowModel(chain(), { features: features() });
        const result = model.run("batch", {
            commands: [
                step("edge.add", { id: "ac", source: "a", target: "c" }),
                // a handle is part of the ends
                step("edge.add", {
                    id: "ac-out",
                    source: "a",
                    target: "c",
                    sourceHandle: "out",
                }),
                step("edge.remove", { edgeId: "ab" }),
                step("edge.add", { id: "ab2", source: "a", target: "b" }),
                step("edge.reconnect", {
                    edgeId: "bc",
                    source: "c",
                    target: "b",
                }),
                step("edge.add", { id: "bc2", source: "b", target: "c" }),
                step("node.remove", { nodeId: "a" }),
                step("node.add", task("a")),
                step("edge.add", { id: "ac3", source: "a", target: "c" }),
            ],
        });
        expect(result.ok).toBe(true);
        expect(model.get("all-edges").map((edge) => edge.id)).toEqual([
            "bc",
            "bc2",
            "ac3",
        ]);
        // and a twin is still a twin after all of it
        expect(
            model.run("batch", {
                commands: [
                    step("edge.remove", { edgeId: "bc2" }),
                    step("edge.add", { source: "a", target: "c" }),
                ],
            }),
        ).toMatchObject({
            ok: false,
            error: { message: 'edge "ac3" already joins these handles' },
        });
        // an edge moved back onto ends held is refused, its own ends aside
        expect(
            model.run("batch", {
                commands: [
                    step("edge.reconnect", {
                        edgeId: "bc",
                        source: "c",
                        target: "b",
                    }),
                    step("edge.reconnect", {
                        edgeId: "bc",
                        source: "b",
                        target: "c",
                    }),
                ],
            }),
        ).toMatchObject({
            ok: false,
            error: { message: 'edge "bc2" already joins these handles' },
        });
    });

    it("follows the children as a batch moves them between parents", () => {
        const model = createFlowModel(
            {
                version: 1,
                nodes: [
                    task("p"),
                    task("q"),
                    task("kid", 0, 0, { parentId: "p" }),
                    task("grandkid", 0, 0, { parentId: "kid" }),
                    task("other", 0, 0, { parentId: "p" }),
                ],
                edges: [{ id: "e", source: "grandkid", target: "q" }],
            },
            { features: features() },
        );
        const result = model.run("batch", {
            commands: [
                // asked once, so the children are indexed before they move
                step("node.remove", { nodeId: "other" }),
                step("node.set-parent", { nodeId: "kid", parentId: "q" }),
                step("node.add", task("late", 0, 0, { parentId: "p" })),
                step("node.remove", { nodeId: "p" }),
                step("node.add", task("p")),
                step("node.remove", { nodeId: "q" }),
            ],
        });
        expect(result).toMatchObject({
            ok: true,
            value: {
                results: [
                    { removedNodeIds: ["other"], removedEdgeIds: [] },
                    {},
                    { nodeId: "late" },
                    { removedNodeIds: ["p", "late"], removedEdgeIds: [] },
                    { nodeId: "p" },
                    {
                        removedNodeIds: ["q", "kid", "grandkid"],
                        removedEdgeIds: ["e"],
                    },
                ],
            },
        });
        expect(model.get("all-nodes").map((node) => node.id)).toEqual(["p"]);
    });

    it("names the first child, in drawing order, that keeps its parent, one moved in meanwhile too", () => {
        const model = createFlowModel(
            {
                version: 1,
                nodes: [
                    task("x"),
                    task("a"),
                    task("first", 0, 0, { deletable: false }),
                    task("second", 0, 0, { parentId: "a", deletable: false }),
                ],
                edges: [],
            },
            { features: features() },
        );
        expect(
            model.run("batch", {
                commands: [
                    step("node.remove", { nodeId: "x" }),
                    step("node.set-parent", { nodeId: "first", parentId: "a" }),
                    step("node.remove", { nodeId: "a" }),
                ],
            }),
        ).toMatchObject({
            ok: false,
            error: {
                message: 'node "a" holds node "first", which is not deletable',
            },
        });
    });

    it("selection.remove keeps a node that holds one that is not deletable, and takes the rest", () => {
        const model = createFlowModel(
            {
                version: 1,
                nodes: [
                    task("p", 0, 0, { selected: true }),
                    task("locked", 0, 0, { parentId: "p", deletable: false }),
                    task("free", 0, 0, { parentId: "p", selected: true }),
                    task("deep", 0, 0, { parentId: "free" }),
                    task("alone", 0, 0, { selected: true }),
                ],
                edges: [
                    { id: "one", source: "deep", target: "alone" },
                    { id: "two", source: "p", target: "locked" },
                ],
            },
            { features: features() },
        );
        expect(model.run("selection.remove", {})).toEqual({
            ok: true,
            value: {
                removedNodeIds: ["free", "deep", "alone"],
                removedEdgeIds: ["one"],
            },
        });
        expect(model.get("all-nodes").map((node) => node.id)).toEqual([
            "p",
            "locked",
        ]);
    });

    it("gives one batch the document its commands give one by one", () => {
        // a seeded walk: the same commands, each on a fresh draft (a scan answers) and all on one
        // (the draft's indexes answer), must give the same results and the same document
        let seed = 7;
        const random = (below: number) => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return Math.floor((seed / 2 ** 32) * below);
        };
        const nodeIds = ["a", "b", "c", "d", "e", "f"];
        const edgeIds = ["e1", "e2", "e3", "e4", "e5", "e6", "e7"];
        const node = () => nodeIds[random(nodeIds.length)] as string;
        const edge = () => edgeIds[random(edgeIds.length)] as string;
        const handle = () => (random(3) === 0 ? { sourceHandle: "out" } : {});
        const command = (): BatchEntry => {
            switch (random(8)) {
                case 0:
                    return step(
                        "node.add",
                        task(node(), 0, 0, {
                            ...(random(2) ? { parentId: node() } : {}),
                            ...(random(3) ? {} : { selected: true }),
                        }),
                    );
                case 1:
                    return step("node.remove", { nodeId: node() });
                case 2:
                    return step("edge.remove", { edgeId: edge() });
                case 3:
                    return step("edge.reconnect", {
                        edgeId: edge(),
                        source: node(),
                        target: node(),
                        ...handle(),
                    });
                case 4:
                    return step("node.set-parent", {
                        nodeId: node(),
                        parentId: random(3) ? node() : null,
                    });
                case 5:
                    return step("selection.remove", {});
                default:
                    return step("edge.add", {
                        id: edge(),
                        source: node(),
                        target: node(),
                        ...handle(),
                        ...(random(4) ? {} : { selected: true }),
                    });
            }
        };
        for (let round = 0; round < 300; round++) {
            const start = {
                version: 1 as const,
                nodes: nodeIds.slice(0, 1 + random(6)).map((id) => task(id)),
                edges: [],
            };
            const oneByOne = createFlowModel(start, { features: features() });
            const atOnce = createFlowModel(start, { features: features() });
            const accepted: BatchEntry[] = [];
            const results: unknown[] = [];
            for (let i = 0; i < 40; i++) {
                const entry = command();
                const result = oneByOne.run("batch", { commands: [entry] });
                if (result.ok) {
                    accepted.push(entry);
                    results.push(...result.value.results);
                }
            }
            const where = JSON.stringify({ start, accepted });
            expect(atOnce.run("batch", { commands: accepted }), where).toEqual({
                ok: true,
                value: { results },
            });
            expect(atOnce.get("flow-json"), where).toEqual(
                oneByOne.get("flow-json"),
            );
            for (const id of nodeIds) {
                expect(atOnce.get("node-by", { id }), where).toEqual(
                    oneByOne.get("node-by", { id }),
                );
            }
        }
    });
});
