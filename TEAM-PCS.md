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

## Notes per PC

**Team laptop 1 (added 2026-11-30).** Before this check PageProof would have called it Strong
(it saw "8 cores") and opened 3 search tabs and 4 photo checks at once on a 4-core laptop with
2.5 GB free. Now: Normal, and Strong needs 16 GB with 8 threads, or 12 GB with 12 or more
threads. Windows gives the browser the built-in Radeon unless told otherwise, so to use the
RTX 3050: Windows Settings › System › Display › Graphics › the browser › High performance,
then restart the browser. How PageProof is doing shows "a separate card" once it works.
On battery below 30% Keep searching waits by itself.
