# Team PCs

Every computer on the team gets every PageProof feature. A smaller computer only does the same
work with less at once. This table lists the team's computers and what PageProof picks on each by
itself (Settings › Searching › This computer). Each row is also checked by
`node tests/app/checks-team-pcs.js`, so a later change can't quietly misjudge one of them.

"Threads" is what the browser sees: most processors run 2 threads per core, so a 4-core chip shows
as 8.

| PC | Processor | Memory | Graphics | PageProof picks | At once | While someone works on it |
| --- | --- | --- | --- | --- | --- | --- |
| Team laptop 1: Lenovo LOQ 15ARP9 (Windows 11) | AMD Ryzen 5 7235HS, 4 cores / 8 threads | 12 GB (about 2.5 GB free) | AMD Radeon built in + NVIDIA RTX 3050 laptop | Normal | 2 photo checks, 2 search tabs, 5 downloads, pace up to Faster | 1 photo check with a short rest, the RTX 3050 only once Windows gives it to the browser (see below) |
| Team laptop 2: Acer Swift 16 (Windows 11) | Intel Core Ultra 5 322, 6 cores / 6 threads | 16 GB (about 3 GB free) | Intel built in | Normal | 2 photo checks, 2 search tabs, pace up to Faster | 1 photo check with a short rest, no graphics chip (built-in graphics only once nobody is using it) |
| Team laptop 3: HP Laptop 15 (Windows 11) | AMD Ryzen 3 7320U, 4 cores / 8 threads | 8 GB, 7.2 usable (under 1 GB free) | AMD Radeon 610M built in | Normal, cut down while memory is this low | 1 photo check, 1 search tab, pace up to Steady | 1 photo check with a short rest, no graphics chip |

## Notes per PC

**Team laptop 1 (added 2026-11-30).** Before this check PageProof would have called it Strong
(it saw "8 cores") and opened 3 search tabs and 4 photo checks at once on a 4-core laptop with
2.5 GB free. Now: Normal, and Strong needs 16 GB with 8 threads, or 12 GB with 12 or more
threads. Windows gives the browser the built-in Radeon unless told otherwise, so to use the
RTX 3050: Windows Settings › System › Display › Graphics › the browser › High performance,
then restart the browser. How PageProof is doing shows "a separate card" once it works.
On battery below 30% Keep searching waits by itself.

**Team laptop 2 (added 2026-11-30).** Rated right as it was. While checking it, PageProof would
have taken the built-in graphics of the bigger Core Ultra chips ("Arc B370" / "Arc B390") for a
separate card; fixed.

**Team laptop 3 (added 2026-11-30).** The smallest so far: about 13% of its memory is free on a
normal day. Before, Keep searching waited whenever under 10% was free, so on this laptop it would
often have stood still. Now it only waits under 5% free; between 5 and 10% it carries on with one
photo check and one search tab. With under 1.5 GB free every PC also keeps Keep searching at
Steady or slower. Closing other browser tabs and programs gives it the most room.
