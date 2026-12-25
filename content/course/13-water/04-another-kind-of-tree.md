---
title: Another way to store: LSM trees
db: none
minutes: 9
blurb: Never change anything in place. Just keep writing, and tidy up later.
---
A B+tree updates pages **in place**. Each small write can change a page somewhere random. With a flood of writes, that hurts.

A **log-structured merge tree** (LSM) turns it round:

1. Write to a log (for safety) and to a sorted table in **memory**, the memtable.
2. When it is full, write it out as one sorted file, an **SSTable**. It is never changed again.
3. In the background, **merge** files together and throw away old versions. This is **compaction**.

All disk writes are long, sequential ones. An update is just a newer entry. A delete writes a **tombstone** that says "gone".

Reading is harder: the key could be in memory, or in any of several files. Two helpers:

- Each file is sorted and has a small index.
- A **Bloom filter** answers "is this key in this file?" with *no* or *maybe*. It is never wrong when it says no, so most files are skipped.

| | B+tree | LSM tree |
|---|---|---|
| Writes | random, in place | sequential, fast |
| Reads | one path down | several places to look |
| Space | some free space in pages | old versions until compaction |
| Used by | InnoDB, PostgreSQL, WiredTiger (default) | RocksDB, Cassandra, ScyllaDB, HBase |

```quiz
A Bloom filter says "maybe". What does that mean?
- The key is there
- The key could be there, so look *
- The key is not there
---
It can give false positives, never false negatives. It saves work by saying a certain "no".
```
```quiz
You collect a million sensor readings a second and read them rarely. Which engine suits you?
- B+tree
- LSM tree *
---
Heavy writes, few reads: that is what it was made for.
```

```recall
How does an LSM tree handle writes?
---
It adds them to a log and an in-memory sorted table, writes that out as immutable sorted files, and merges the files in the background.
```
```recall
What is a Bloom filter?
---
A small structure that says a key is definitely not present or possibly present. LSM databases use it to skip files.
```
