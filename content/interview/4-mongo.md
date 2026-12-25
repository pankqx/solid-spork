---
title: MongoDB and scale
---
```recall
When would you choose MongoDB over MySQL?
---
When data comes in self-contained bundles that are read together, their shape varies, and you may need to spread over many servers. For heavily linked data with strict rules, choose MySQL.
```
```recall
Embedding or referencing: how do you decide?
---
Embed what is read together, belongs to one parent and stays small. Reference what is shared, grows without limit or is used on its own.
```
```recall
What is the ESR rule?
---
Order the fields of a compound index: equality, then sort, then range.
```
```recall
Does MongoDB support transactions?
---
Single-document writes are always atomic. Multi-document transactions exist since 4.0 on replica sets and 4.2 on sharded clusters.
```
```recall
What is the difference between find and aggregate?
---
find filters, projects, sorts and limits. aggregate runs a pipeline that can also group, join, reshape and compute.
```
```recall
What is a replica set?
---
A group of servers with the same data: one primary that takes writes and secondaries that copy its log. If the primary fails, a majority elects a new one.
```
```recall
What is a good shard key?
---
Many different values, spread evenly, not always growing, and used in most queries.
```
```recall
Explain CAP with an example.
---
If the network splits, a replica set that insists on a majority refuses writes on the small side (CP). A system like Cassandra in its usual settings keeps accepting them on both sides and settles differences later (AP).
```
```recall
How would you migrate a live table without downtime?
---
Expand, migrate, contract: add the new structure, write to both, copy old data in batches, switch reads, then remove the old.
```
