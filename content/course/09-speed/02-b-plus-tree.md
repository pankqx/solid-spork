---
title: The stepwell inside every index
db: none
minutes: 11
blurb: The one data structure to know well. Take a while with the simulator.
---
An **index** is a second, sorted copy of one or more columns, with a pointer back to each row. Sorted is good, but a sorted list of a million entries is still too big to read. So the database builds steps down to it: a **B+tree**.

- Every box is a **page**.
- Upper pages hold only **signposts**: "smaller than 30 goes left, 30 and above goes right".
- The bottom pages, the **leaves**, hold all the keys in order.
- The leaves are linked, so you can walk sideways through a range.

You always start at the top (the **root**) and take a few steps down. It is a stepwell.

```sim btree max=3 keys=10,20,30,40,50,60,70
```

Do this now:

1. Find **60**. Count the pages on the way.
2. Insert **65**, then **67**, then **68**. Watch a leaf fill up and **split**.
3. Keep pressing *Add six* until the tree gets a new level. It grows at the **top**, so every leaf always has the same depth.
4. Change *Keys per page* to 5. The tree becomes shorter.

## Why it is so flat

Real pages hold hundreds of keys, not three. If a page points to 400 others:

| Levels | Rows it can reach |
|---|---|
| 1 | 400 |
| 2 | 160,000 |
| 3 | 64,000,000 |
| 4 | 25,600,000,000 |

Three or four steps to any row among millions. The top levels stay in memory, so often only the last step touches the disk.

```quiz
Why not use a hash table, which finds a key in one step?
- Hash tables cannot be stored on disk
- A hash loses the order, so it cannot do ranges, sorting or prefixes *
- B+trees are always faster
---
`BETWEEN`, `<`, `ORDER BY` and `LIKE 'De%'` all need keys in order. InnoDB does keep a small hash of hot pages by itself, called the adaptive hash index.
```
```quiz
B-tree or B+tree: where does a B+tree keep its data?
- In every page
- Only in the leaves *
- Only in the root
---
Upper pages hold just keys, so more fit on a page and the tree is flatter. And linked leaves make range scans simple.
```

```note
Random keys, such as UUIDs, land all over the tree and split pages everywhere. Growing keys, such as AUTO_INCREMENT, always go to the last leaf. That is one reason a growing primary key is usually better.
```

```recall
What is a B+tree?
---
A balanced tree of pages. Upper pages hold signpost keys, leaves hold all keys in sorted order and are linked to each other. Every leaf is at the same depth.
```
```recall
What happens when a leaf page is full?
---
It splits in two, and a key goes up to the parent. If the parent is full it splits too. When the root splits, the tree gains a level.
```
```recall
Why is a B+tree good for range queries?
---
Go down once to the start of the range, then walk along the linked leaves.
```
