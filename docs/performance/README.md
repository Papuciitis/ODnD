# Performance measurements

Run these commands after building the intended output:

```powershell
node scripts/measure-payloads.cjs --site site --budget docs/performance/payload-budgets.json
node scripts/benchmark-review-render.cjs 7 --site site
```

Payload budgets are review warnings, not publication or test gates. They identify material size growth without coupling valid additions, removals or renames to a fixed live inventory. The initial limits allow roughly 20–25% growth above the measured large bundles. Review a warning in the context of the new content before changing either the output or its budget.

The payload report measures raw published files, an estimated gzip size, and warm desktop Node `JSON.parse` time. Gzip estimates do not establish the hosting service's transfer encoding; parse timings exclude file IO, decoding, browser layout and networking. Portable pages intentionally include their rules and assets. The hosted entry pages load sections separately.

The review benchmark runs the actual reader through the shared integration DOM with current built rule data, isolated memory storage and a discarded warmup. It excludes native layout, paint, networking and parsing. Native measurements must be reported separately with the viewport, CPU conditions, loaded release and instrumentation method. A narrow desktop viewport is not a physical-phone benchmark.

On 16 December, release `catalog-97b94b2a3bf6` measured 2,273,700 builder bytes (327,645 estimated gzip; median warm parse 8.289 ms) and 6,211,066 monster bytes (1,011,487 estimated gzip; median warm parse 16.784 ms). Review JSON was 374,895 bytes (70,987 estimated gzip; median warm parse 1.522 ms). The two standalone main pages were about 12.3 MB raw each, while hosted entry HTML was 3,484 and 7,106 bytes. These are local observations under concurrent work, not future timing guarantees.

The full review list initially created 202 feedback editors even with cards closed. Native Chromium at a 390×844 viewport, unthrottled desktop CPU, reported five warm route task-duration deltas of 1,792.977–2,119.350 ms (median 2,003.725 ms). CDP deltas include browser and automation overhead. The matching DOM benchmark attributed 81.3% of its reader nodes to closed comparison bodies. This supports testing lazy review bodies before introducing smaller rule projections or a new data-loading architecture.

After deferring closed bodies, the same native procedure measured 64.264–88.011 ms (median 76.086 ms), with zero closed feedback editors and 5,403 elements. This comparison used `catalog-803ed773c615` / `client-d3cfece95049`, before the subsequent source-filter change. Native printing prepared all 202 review bodies and restored their closed state. The coverage table retained focus while ArrowRight scrolled its 274-pixel region across a 512-pixel table. These observations establish the improvement on this machine, rather than a timing threshold for future builds.
