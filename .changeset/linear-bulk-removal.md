---
"@fragiola/flow": patch
---

Removing many nodes or edges at once, and adding many edges in one `batch`, takes time in
proportion to what changes instead of its square: `selection.remove` with `subflows()` (select all,
then Delete), a batch of `node.remove` or `edge.remove`, and a batch of `edge.add`. Internal: no
command, result, event or refusal changes.
