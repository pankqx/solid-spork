---
title: Where a row lives
db: none
minutes: 9
blurb: You have reached the bottom of the well. Look closely at what is here.
---
On disk, a table is a file of **pages**, 16 KB each in InnoDB. Pages are grouped into **extents** of 1 MB, so that neighbours can be read together.

A page has:

- a **header**: page number, checksum, links to the page before and after
- the **rows**, added from the front
- a **directory** of small pointers, growing from the back, which lets the engine find a row inside the page quickly
- free space in between

This shape is called a **slotted page**, and nearly every database uses it. Rows can move inside the page without anyone outside noticing, because outsiders remember the slot (or, in InnoDB, the primary key) and not the exact place.

## Inside a row

- a few bytes of header, and a bitmap that says which columns are NULL. So a NULL costs nearly nothing.
- hidden columns: the id of the last transaction that changed it, and a pointer to its older version (this is how MVCC works)
- the values. A long `TEXT` is mostly stored on other pages, with a pointer.

```quiz
A row takes about 160 bytes. Roughly how many fit on a 16 KB page?
- 10
- 100 *
- 1000
---
16,384 / 160 is about 100. A table of a million rows is then about 10,000 pages: 160 MB. Being able to estimate like this is worth more than any trick.
```

## Fragmentation

Delete half the rows and the file does not shrink. The holes stay, to be reused. `OPTIMIZE TABLE` rebuilds it, at the price of a full copy.

## Rows or columns?

InnoDB stores whole rows together. That suits apps, which load one order with all its fields. **Column stores** such as ClickHouse, BigQuery and DuckDB keep each column together. A question such as "average fare of a billion rides" then reads one column instead of thirty, and similar values packed side by side compress very well.

| | Row store | Column store |
|---|---|---|
| Good at | one whole row, many small writes | sums over millions of rows |
| Called | OLTP, transactions | OLAP, analytics |

```quiz
Which work suits a column store?
- Saving a booking
- Showing a user's profile
- Revenue by month for five years *
---
It touches two columns and nearly every row.
```

```recall
What is a slotted page?
---
A page with rows filling from one end and a directory of pointers to them at the other. Rows can move within the page while outside references stay valid.
```
```recall
OLTP or OLAP: what is the difference?
---
OLTP: many small transactions touching few rows, best in a row store. OLAP: few large queries over many rows and few columns, best in a column store.
```
```recall
Estimate the size of a million rows of 200 bytes.
---
About 200 MB, or roughly 80 rows to a 16 KB page and 12,500 pages, plus indexes and free space.
```
