---
"@fragiola/flow": patch
---

`model.get("commands-to", …)` gives a batch the model accepts when edges trade ends with
`reconnection()` installed. An edge moved onto the ends another edge leaves (or a new edge added
there) used to be refused ("already joins these handles"), so a controlled flow or an undo through
`commands-to` lost the change. The moves now run before the adds, each after the edge that frees its
ends; two edges swapping ends (or a longer ring) have one edge replaced: removed and added again
with its id.
