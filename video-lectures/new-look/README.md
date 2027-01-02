# Baori video lectures: new look

The redrawn versions of the videos in `video-lectures/`. The old videos are kept as they were, so the two can be compared one by one.

Each video has its own place, colours, layout, hook and thumbnail, in a flat style. After the example there is a line-by-line walk-through of the code, a deeper technical part, interview questions with pauses to think, and the product name only at the end. The code shown on screen was run for real: SQL on MariaDB, and the MongoDB code in 12 and 13 on mongomock, an in-memory stand-in for MongoDB, because a real MongoDB server could not be downloaded where the videos were made.

- **long**: 1920x1080, 30 fps. **short**: 1080x1920, under 60 seconds.
- Each folder has `.vtt` captions, a 1280x720 thumbnail and `youtube.txt` (title, description, chapters, tags).

| # | Topic | Long | Short | Thumbnail |
|---|---|---|---|---|
| 01 | Order of Work | [long](01-order-of-work/order-of-work-long.mp4) | [short](01-order-of-work/order-of-work-short.mp4) | [thumbnail](01-order-of-work/order-of-work-thumbnail.jpg) |
| 02 | Primary and Foreign Keys | [long](02-keys/keys-long.mp4) | [short](02-keys/keys-short.mp4) | [thumbnail](02-keys/keys-thumbnail.jpg) |
| 03 | INNER JOIN vs LEFT JOIN | [long](03-joins/joins-long.mp4) | [short](03-joins/joins-short.mp4) | [thumbnail](03-joins/joins-thumbnail.jpg) |
| 04 | GROUP BY and HAVING | [long](04-group-by-having/group-by-having-long.mp4) | [short](04-group-by-having/group-by-having-short.mp4) | [thumbnail](04-group-by-having/group-by-having-thumbnail.jpg) |
| 05 | Window Functions | [long](05-window-functions/window-functions-long.mp4) | [short](05-window-functions/window-functions-short.mp4) | [thumbnail](05-window-functions/window-functions-thumbnail.jpg) |
| 06 | Normalization | [long](06-normalization/normalization-long.mp4) | [short](06-normalization/normalization-short.mp4) | [thumbnail](06-normalization/normalization-thumbnail.jpg) |
| 07 | The B+ Tree | [long](07-b-plus-tree/b-plus-tree-long.mp4) | [short](07-b-plus-tree/b-plus-tree-short.mp4) | [thumbnail](07-b-plus-tree/b-plus-tree-thumbnail.jpg) |
| 08 | Composite Index | [long](08-composite-index/composite-index-long.mp4) | [short](08-composite-index/composite-index-short.mp4) | [thumbnail](08-composite-index/composite-index-thumbnail.jpg) |
| 09 | Transactions and ACID | [long](09-acid/acid-long.mp4) | [short](09-acid/acid-short.mp4) | [thumbnail](09-acid/acid-thumbnail.jpg) |
| 10 | Isolation Levels | [long](10-isolation-levels/isolation-levels-long.mp4) | [short](10-isolation-levels/isolation-levels-short.mp4) | [thumbnail](10-isolation-levels/isolation-levels-thumbnail.jpg) |
| 11 | Deadlocks | [long](11-deadlocks/deadlocks-long.mp4) | [short](11-deadlocks/deadlocks-short.mp4) | [thumbnail](11-deadlocks/deadlocks-thumbnail.jpg) |
| 12 | MongoDB Documents | [long](12-documents/documents-long.mp4) | [short](12-documents/documents-short.mp4) | [thumbnail](12-documents/documents-thumbnail.jpg) |
| 13 | Aggregation Pipeline | [long](13-aggregation-pipeline/aggregation-pipeline-long.mp4) | [short](13-aggregation-pipeline/aggregation-pipeline-short.mp4) | [thumbnail](13-aggregation-pipeline/aggregation-pipeline-thumbnail.jpg) |
| 14 | NULL | - | [short](14-null/null-short.mp4) | [thumbnail](14-null/null-thumbnail.jpg) |
| 15 | EXPLAIN | - | [short](15-explain/explain-short.mp4) | [thumbnail](15-explain/explain-thumbnail.jpg) |
| 16 | Covering Index | - | [short](16-covering-index/covering-index-short.mp4) | [thumbnail](16-covering-index/covering-index-thumbnail.jpg) |
| 17 | Crash Recovery | - | [short](17-crash-recovery/crash-recovery-short.mp4) | [thumbnail](17-crash-recovery/crash-recovery-thumbnail.jpg) |
| 18 | CAP Theorem | - | [short](18-cap/cap-short.mp4) | [thumbnail](18-cap/cap-thumbnail.jpg) |

## YouTube links

Once a video is on YouTube, put its link in [`src/youtube-links.json`](../../src/youtube-links.json): `long` for the long video, `short` for the Short. The step named in `lesson` then shows "Watch it first" with a button that opens the video on YouTube, and the map adds "video" under that step. An empty link stays hidden. Any youtube.com, youtu.be or Shorts link works. The video opens on YouTube rather than inside the page, because Baori's content security policy allows no outside requests.
