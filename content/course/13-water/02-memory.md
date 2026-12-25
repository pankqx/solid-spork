---
title: The pool in memory
db: none
minutes: 8
blurb: InnoDB really does call it a pool.
---
Disks are slow, so the database keeps recently used pages in memory, in the **buffer pool**. A query never reads from the disk directly. It asks the pool, and the pool fetches the page if it is not there.

- **Hit**: the page was in memory.
- **Miss**: it had to come from disk.
- **Dirty page**: changed in memory, not yet written to disk.

When the pool is full, something must leave. The simplest rule is **LRU**: throw out the page that has gone unused for longest. Try it.

```sim buffer
```

Did you see what the full scan did? One big report pushed out all the popular pages. So InnoDB changes the rule: new pages go in at a point about three-eighths from the end, and move to the front only if they are used again a little later. A page touched once by a scan falls out quickly.

```quiz
The server has 32 GB of memory and does nothing but MySQL. What is a sensible buffer pool size?
- 128 MB, the default
- About 20 to 24 GB *
- 32 GB
---
Common advice is 60 to 75% of memory, leaving room for connections, sorting and the operating system. The default of 128 MB on a big server is one of the commonest mistakes there is.
```

The number to watch is the **hit rate**. A healthy busy server is above 99%. When your working data no longer fits, it falls, and everything slows down at once.

```note
MongoDB's engine, WiredTiger, does the same with its own cache: by default half of (memory minus 1 GB).
```

```recall
What is the buffer pool?
---
The area of memory where InnoDB keeps copies of pages. All reads and writes go through it.
```
```recall
What is a dirty page?
---
A page changed in memory but not yet written back to its place on disk.
```
```recall
How does InnoDB stop one full scan from flushing the pool?
---
New pages enter in the middle of the LRU list, not at the front, and are promoted only if they are used again.
```
