// An edge's ends: the nodes it joins and the handle of each. Two edges with the same ends, in the
// same direction, are twins: the model refuses the second (`edge.add`, `edge.reconnect`).
import type { FlowEdge } from "../document/types";

/** The ends of an edge, or of one wanted. */
export type EdgeEnds = Pick<
    FlowEdge,
    "source" | "target" | "sourceHandle" | "targetHandle"
>;

/** Whether two edges join the same handles of the same nodes, in the same direction. */
export function sameEnds(a: EdgeEnds, b: EdgeEnds): boolean {
    return (
        a.source === b.source &&
        a.target === b.target &&
        a.sourceHandle === b.sourceHandle &&
        a.targetHandle === b.targetHandle
    );
}

/** One string per set of ends: equal for two edges exactly when `sameEnds` says so. */
export function endsKey(ends: EdgeEnds): string {
    return JSON.stringify([
        ends.source,
        ends.target,
        ends.sourceHandle,
        ends.targetHandle,
    ]);
}
