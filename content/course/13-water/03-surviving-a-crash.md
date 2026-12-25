---
title: Surviving a crash
db: none
minutes: 11
blurb: How can a commit be permanent if the pages are still only in memory?
---
Writing whole pages to scattered places at every commit would be very slow. So the database first writes a small note of what it is about to do, at the end of one file: the **log**. This is **write-ahead logging** (WAL), and its rule is simple:

> **The log record reaches the disk before the page does. A transaction is committed when its commit record is in the log.**

The pages can follow later, in any order. After a crash, the log says what is missing.

```sim crash
```

Try these:

1. Move 20, **commit**, pull the plug, recover. The change survives, though the pages were never written.
2. Move 20, **do not commit**, write Asha's page, pull the plug, recover. The disk held half a transfer, and recovery took it back.

## Two logs with two jobs

| InnoDB log | Holds | Used for |
|---|---|---|
| **Redo** | the new values | repeating committed work after a crash |
| **Undo** | the old values | rolling back, and older versions for readers |

Recovery, in the style of the famous **ARIES** method, has three passes: **analysis** (what was going on?), **redo** (repeat everything), **undo** (take back what never committed).

A **checkpoint** writes dirty pages out from time to time and notes the place, so that recovery does not have to start from the beginning of time.

MySQL also keeps a **binary log** (binlog) for replicas and for point-in-time recovery. A commit goes to both logs in two steps, so they can never disagree.

```quiz
`innodb_flush_log_at_trx_commit = 2` makes commits much faster. What do you give up?
- Atomicity
- Up to about a second of committed work if the machine loses power *
- Nothing
---
The log goes to the operating system but not to the disk at each commit. With 1, the default, a commit waits for the disk. Banks use 1.
```

```recall
What is write-ahead logging?
---
Changes are written to a sequential log on disk before the data pages are. A transaction is durable once its commit record is in the log.
```
```recall
Redo log or undo log: which does what?
---
Redo repeats committed changes that had not reached the data pages before a crash. Undo reverses uncommitted ones, and provides old versions for MVCC.
```
```recall
What is a checkpoint for?
---
It writes dirty pages to disk and marks a point in the log, so recovery only needs to read from there.
```
