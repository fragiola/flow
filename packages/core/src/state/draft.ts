// What a command writes to: the committed document, copied on the first write, sharing every node
// and edge it does not touch (`before.nodes[i] === after.nodes[i]` for an untouched node, so an
// app's undo or a view can compare by identity). A dry run throws its draft away.
//
// A batch may run thousands of commands on one draft, so no write costs the size of the document:
// a removal leaves a hole in the list (closed once, by the next read of the whole list or by the
// commit), and what the rules ask about (an edge's twin, a node's edges, a node's children) is
// answered from an index the draft builds once and keeps as it writes.
import type { IdSource } from "../document/create-id";
import type { FlowDocument, FlowEdge, FlowNode } from "../document/types";
import type { FlowReader } from "../features/types";
import { deepFreeze } from "./deep-freeze";
import { type EdgeEnds, endsKey, sameEnds } from "./edge-ends";
import { recordReplaced } from "./replaced-items";

/** Each entity's index in its list, by id. */
export type EntityIndex = ReadonlyMap<string, number>;

/** A document and the indexes of its nodes and edges: what the model holds and queries read. */
export interface IndexedDocument {
    readonly document: FlowDocument;
    readonly nodeIndex: EntityIndex;
    readonly edgeIndex: EntityIndex;
}

/** The index of a list of entities, by id. */
export function indexOf(list: readonly { readonly id: string }[]): EntityIndex {
    return new Map(list.map((entity, i) => [entity.id, i]));
}

/** A reader of a committed document (no writes, no ids drawn). */
export function readerOf(indexed: IndexedDocument): FlowReader {
    const { document: flow, nodeIndex, edgeIndex } = indexed;
    return {
        nodes: () => flow.nodes,
        edges: () => flow.edges,
        node: (id) => {
            const at = nodeIndex.get(id);
            return at === undefined ? undefined : flow.nodes[at];
        },
        edge: (id) => {
            const at = edgeIndex.get(id);
            return at === undefined ? undefined : flow.edges[at];
        },
    };
}

/** Adds an id under a key of an index of id sets. */
function addTo(index: Map<string, Set<string>>, key: string, id: string) {
    const ids = index.get(key);
    if (ids) ids.add(id);
    else index.set(key, new Set([id]));
}

/** A copy-on-write document: what a command reads and changes. */
export class Draft implements FlowReader {
    readonly ids: IdSource;
    private readonly base: IndexedDocument;
    /** the draft's own lists: a removed item leaves `undefined` until the list is read whole */
    private nodeList: (FlowNode | undefined)[] | undefined;
    private edgeList: (FlowEdge | undefined)[] | undefined;
    private nodeHoles = 0;
    private edgeHoles = 0;
    private nodeIds: Map<string, number> | undefined;
    private edgeIds: Map<string, number> | undefined;
    /** the ids replaced in place; none once an item was added or removed */
    private replacedNodes: Set<string> | undefined = new Set();
    private replacedEdges: Set<string> | undefined = new Set();
    /** the edges by their ends, and by each node they touch; the child nodes by parent */
    private edgesByEnds: Map<string, Set<string>> | undefined;
    private edgesByNode: Map<string, Set<string>> | undefined;
    private childrenByParent: Map<string, Set<string>> | undefined;
    /** a question asked once is answered by a scan; asked again, by its index */
    private askedEnds = false;
    private askedEdgesOf = false;

    constructor(base: IndexedDocument, ids: IdSource) {
        this.base = base;
        this.ids = ids;
    }

    /** Whether a command changed anything. */
    get changed(): boolean {
        return this.nodeList !== undefined || this.edgeList !== undefined;
    }

    /** The nodes, in order. */
    nodes(): readonly FlowNode[] {
        if (this.nodeList && this.nodeHoles > 0) {
            this.nodeList = this.nodeList.filter((node) => node !== undefined);
            this.nodeIds = new Map(
                (this.nodeList as FlowNode[]).map((node, i) => [node.id, i]),
            );
            this.nodeHoles = 0;
        }
        return (this.nodeList as FlowNode[]) ?? this.base.document.nodes;
    }

    /** The edges, in order. */
    edges(): readonly FlowEdge[] {
        if (this.edgeList && this.edgeHoles > 0) {
            this.edgeList = this.edgeList.filter((edge) => edge !== undefined);
            this.edgeIds = new Map(
                (this.edgeList as FlowEdge[]).map((edge, i) => [edge.id, i]),
            );
            this.edgeHoles = 0;
        }
        return (this.edgeList as FlowEdge[]) ?? this.base.document.edges;
    }

    /** A node by its id. */
    node(id: string): FlowNode | undefined {
        const at = (this.nodeIds ?? this.base.nodeIndex).get(id);
        return at === undefined
            ? undefined
            : (this.nodeList ?? this.base.document.nodes)[at];
    }

    /** An edge by its id. */
    edge(id: string): FlowEdge | undefined {
        const at = (this.edgeIds ?? this.base.edgeIndex).get(id);
        return at === undefined
            ? undefined
            : (this.edgeList ?? this.base.document.edges)[at];
    }

    /** A fresh node id (`createId`). */
    nextNodeId(): string {
        return this.ids.next("node", (id) => this.node(id) !== undefined);
    }

    /** A fresh edge id (`createId`). */
    nextEdgeId(): string {
        return this.ids.next("edge", (id) => this.edge(id) !== undefined);
    }

    /** Appends a node (its id unused) or replaces the node of its id, in place. */
    putNode(node: FlowNode): void {
        const list = this.ownNodes();
        const at = (this.nodeIds ?? this.base.nodeIndex).get(node.id);
        if (at !== undefined) {
            // replaced in place: the index stays the base's (no copy of it per move)
            const before = list[at];
            if (before?.parentId !== node.parentId) {
                this.unlistChild(before);
                this.listChild(node);
            }
            list[at] = node;
            this.replacedNodes?.add(node.id);
            return;
        }
        this.replacedNodes = undefined;
        this.ownNodeIds().set(node.id, list.length);
        list.push(node);
        this.listChild(node);
    }

    /** Appends an edge (its id unused) or replaces the edge of its id, in place. */
    putEdge(edge: FlowEdge): void {
        const list = this.ownEdges();
        const at = (this.edgeIds ?? this.base.edgeIndex).get(edge.id);
        if (at !== undefined) {
            // replaced in place: the index stays the base's (no copy of it per move)
            this.unlistEdge(list[at]);
            list[at] = edge;
            this.listEdge(edge);
            this.replacedEdges?.add(edge.id);
            return;
        }
        this.replacedEdges = undefined;
        this.ownEdgeIds().set(edge.id, list.length);
        list.push(edge);
        this.listEdge(edge);
    }

    /**
     * Removes the nodes of these ids (their edges are the caller's to remove): the ids it removed,
     * in drawing order.
     */
    removeNodes(ids: ReadonlySet<string>): string[] {
        const found = this.placesOf(ids, this.nodeIds ?? this.base.nodeIndex);
        if (found.length === 0) {
            return [];
        }
        this.replacedNodes = undefined;
        const list = this.ownNodes();
        const index = this.ownNodeIds();
        const removed: string[] = [];
        for (const at of found) {
            const node = list[at] as FlowNode;
            list[at] = undefined;
            index.delete(node.id);
            this.unlistChild(node);
            removed.push(node.id);
        }
        this.nodeHoles += removed.length;
        return removed;
    }

    /** Removes the edges of these ids: the ids it removed, in drawing order. */
    removeEdges(ids: ReadonlySet<string>): string[] {
        const found = this.placesOf(ids, this.edgeIds ?? this.base.edgeIndex);
        if (found.length === 0) {
            return [];
        }
        this.replacedEdges = undefined;
        const list = this.ownEdges();
        const index = this.ownEdgeIds();
        const removed: string[] = [];
        for (const at of found) {
            const edge = list[at] as FlowEdge;
            list[at] = undefined;
            index.delete(edge.id);
            this.unlistEdge(edge);
            removed.push(edge.id);
        }
        this.edgeHoles += removed.length;
        return removed;
    }

    /**
     * The first edge, in drawing order, that joins these ends (the same handles of the same nodes,
     * in the same direction), `ignoreEdgeId` aside.
     */
    edgeJoining(ends: EdgeEnds, ignoreEdgeId?: string): FlowEdge | undefined {
        if (!this.edgesByEnds) {
            if (!this.askedEnds) {
                this.askedEnds = true;
                return this.edges().find(
                    (edge) => edge.id !== ignoreEdgeId && sameEnds(edge, ends),
                );
            }
            const index = new Map<string, Set<string>>();
            for (const edge of this.edgeList ?? this.base.document.edges) {
                if (edge) addTo(index, endsKey(edge), edge.id);
            }
            this.edgesByEnds = index;
        }
        const places = this.edgeIds ?? this.base.edgeIndex;
        let first: number | undefined;
        for (const id of this.edgesByEnds.get(endsKey(ends)) ?? []) {
            const at = places.get(id);
            if (
                id !== ignoreEdgeId &&
                at !== undefined &&
                (first === undefined || at < first)
            ) {
                first = at;
            }
        }
        return first === undefined
            ? undefined
            : (this.edgeList ?? this.base.document.edges)[first];
    }

    /** The ids of the edges that touch one of these nodes, in no order. */
    edgesOf(nodeIds: ReadonlySet<string>): Iterable<string> {
        const edges = this.edgeList ?? this.base.document.edges;
        if (!this.edgesByNode) {
            if (!this.askedEdgesOf) {
                this.askedEdgesOf = true;
                const found: string[] = [];
                for (const edge of edges) {
                    if (
                        edge &&
                        (nodeIds.has(edge.source) || nodeIds.has(edge.target))
                    ) {
                        found.push(edge.id);
                    }
                }
                return found;
            }
            const index = new Map<string, Set<string>>();
            for (const edge of edges) {
                if (edge) {
                    addTo(index, edge.source, edge.id);
                    addTo(index, edge.target, edge.id);
                }
            }
            this.edgesByNode = index;
        }
        const found = new Set<string>();
        for (const nodeId of nodeIds) {
            for (const id of this.edgesByNode.get(nodeId) ?? []) found.add(id);
        }
        return found;
    }

    /** The ids of a node's direct children (the nodes whose `parentId` it is), in drawing order. */
    childrenOf(nodeId: string): string[] {
        if (!this.childrenByParent) {
            const index = new Map<string, Set<string>>();
            for (const node of this.nodeList ?? this.base.document.nodes) {
                if (node?.parentId !== undefined) {
                    addTo(index, node.parentId, node.id);
                }
            }
            this.childrenByParent = index;
        }
        const children = this.childrenByParent.get(nodeId);
        if (!children || children.size === 0) {
            return [];
        }
        // a node given this parent later sits after the others in the set, not in the list
        const places = this.nodeIds ?? this.base.nodeIndex;
        return [...children].sort(
            (a, b) => (places.get(a) ?? 0) - (places.get(b) ?? 0),
        );
    }

    /** The document the draft holds now, frozen (or the base itself when nothing changed). */
    commit(freeze: boolean): IndexedDocument {
        if (!this.changed) {
            return this.base;
        }
        const flow: FlowDocument = {
            version: 1,
            nodes: this.nodes(),
            edges: this.edges(),
        };
        // what was only replaced in place, for the engine's geometry (replaced-items.ts)
        if (this.nodeList && this.replacedNodes) {
            recordReplaced(
                flow.nodes,
                this.base.document.nodes,
                this.replacedNodes,
            );
        }
        if (this.edgeList && this.replacedEdges) {
            recordReplaced(
                flow.edges,
                this.base.document.edges,
                this.replacedEdges,
            );
        }
        return {
            document: freeze ? deepFreeze(flow) : flow,
            nodeIndex: this.nodeIds ?? this.base.nodeIndex,
            edgeIndex: this.edgeIds ?? this.base.edgeIndex,
        };
    }

    /** Where the ids that exist are in their list, in drawing order. */
    private placesOf(ids: ReadonlySet<string>, index: EntityIndex): number[] {
        const places: number[] = [];
        for (const id of ids) {
            const at = index.get(id);
            if (at !== undefined) places.push(at);
        }
        return places.sort((a, b) => a - b);
    }

    private ownNodes(): (FlowNode | undefined)[] {
        this.nodeList ??= [...this.base.document.nodes];
        return this.nodeList;
    }

    private ownEdges(): (FlowEdge | undefined)[] {
        this.edgeList ??= [...this.base.document.edges];
        return this.edgeList;
    }

    private ownNodeIds(): Map<string, number> {
        this.nodeIds ??= new Map(this.base.nodeIndex);
        return this.nodeIds;
    }

    private ownEdgeIds(): Map<string, number> {
        this.edgeIds ??= new Map(this.base.edgeIndex);
        return this.edgeIds;
    }

    private listEdge(edge: FlowEdge): void {
        if (this.edgesByEnds) addTo(this.edgesByEnds, endsKey(edge), edge.id);
        if (this.edgesByNode) {
            addTo(this.edgesByNode, edge.source, edge.id);
            addTo(this.edgesByNode, edge.target, edge.id);
        }
    }

    private unlistEdge(edge: FlowEdge | undefined): void {
        if (!edge) return;
        this.edgesByEnds?.get(endsKey(edge))?.delete(edge.id);
        this.edgesByNode?.get(edge.source)?.delete(edge.id);
        this.edgesByNode?.get(edge.target)?.delete(edge.id);
    }

    private listChild(node: FlowNode): void {
        if (this.childrenByParent && node.parentId !== undefined) {
            addTo(this.childrenByParent, node.parentId, node.id);
        }
    }

    private unlistChild(node: FlowNode | undefined): void {
        if (node?.parentId !== undefined) {
            this.childrenByParent?.get(node.parentId)?.delete(node.id);
        }
    }
}
