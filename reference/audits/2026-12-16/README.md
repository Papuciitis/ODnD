# Audit evidence — 16 December 2026

Read the [full audit report](../../../docs/audits/2026-12-16-full-system-audit.md) for impact, source locations, priorities and repair acceptance criteria.

All eleven findings and keyboard focus are implemented in the [repair follow-up](../../../docs/audits/2026-12-16-audit-fixes.md). The [repair receipt](repair-validation.json) records 2,113 passing tests. The diagnostic probes below retain the original dated defect assertions; current regression coverage lives in `tests/` and the separate prototype's test suite.

The [validation receipt](validation.json) records the audited versions, suite commands, counts and limitations. All 2,074 existing automated tests passed; the diagnostic probes demonstrate additional uncovered cases.

These are dated diagnostic probes, not new production features or part of the standard test suite. They operate on in-memory contexts or isolated temporary sources and do not read or modify personal browser saves. They target commit `e41aec62fa84dadbef4c6e3f1bdef44075f14971`, catalog `catalog-c0870443d765`.

Run from the repository root after building the live site and stable browser fixtures:

```powershell
.\.venv\Scripts\python.exe -m tests.build_browser_fixture
.\.venv\Scripts\python.exe -m odnd.build
node reference/audits/2026-12-16/audit-builder-repros.cjs
node reference/audits/2026-12-16/audit-engine-repros.cjs
node reference/audits/2026-12-16/audit-engine-matrix.cjs
node reference/audits/2026-12-16/audit-compendium-probes.cjs
.\.venv\Scripts\python.exe reference/audits/2026-12-16/audit-review-inventory.py
# Optional: requires the separately installed tabletop prototype.
node reference/audits/2026-12-16/audit-tabletop-backup.cjs
```

| Probe | Expected audited outcome |
| --- | --- |
| `audit-builder-repros.cjs` | Exit 0: confirms manual-sheet spell crash, invalid class-clear state, hosted missing grant, secondary caster Review omission, and disconnected focus |
| `audit-engine-repros.cjs` | **Exit 1 deliberately**: three assertions of intended behavior fail, reproducing lost duplicate casting route, Relic training and Quick Throw eligibility defects |
| `audit-engine-matrix.cjs` | Exit 0: 144 class/level smoke cases and full fresh HP checks; incomplete choices are deliberate |
| `audit-compendium-probes.cjs` | Exit 0: confirms magic-item cross-tab overwrite and action-category deduplication; scans current creature rows |
| `audit-review-inventory.py` | Exit 0: confirms source-rejected review is removed by compilation but still demanded by the validator |
| `audit-tabletop-backup.cjs` | Exit 0: confirms a legal exported campaign exceeds its own import limit; uses `.task-tools/tabletop-prototype` or `ODND_TABLETOP_PROJECT` |

The builder probe loads the existing delegated-event DOM harness in memory with current catalog/metadata. It demonstrates application logic, not native focus, layout, printing or screen-reader behavior. After repairs or content changes, these dated assertions may stop reproducing; promote controlled cases into proper regression tests during the corresponding fix.

The tabletop probe imports the installed prototype's server classes into memory, starts no server and writes no campaign data. Its audited prototype commit was `84c7759192a5d12602c324887626d5aa8c561a4a`. Existing tabletop regressions were also run separately with `node --test tests/tabletop-*.test.mjs` from that checkout: 101 passed.
