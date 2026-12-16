# Stable engine test inputs

`engine-inputs.zip` contains reviewed YAML and source evidence captured at the revision in `engine-inputs.json`, including V's Fighter removals. It is a test corpus, outside the published rules. It is not automatically refreshed from `data/`.

Fixed expected calculations, names and example counts belong to this corpus or to small synthetic fixtures. A human editing the actual game rules does not need to update these examples. Developers add or change a fixture when they intentionally change the engine contract or add a new mechanical scenario.

Python mechanics tests use `tests.fixture_data`; browser mechanics tests use `tests/helpers/compiled-assets.cjs`. Run `python -m tests.build_browser_fixture` before browser tests. The build always uses the current compiler and current browser code with the frozen source inputs. Generated files stay in the ignored `.task-tools/test-fixtures/` cache.

The reviewed corpus predates the optional spell workbook package. Its temporary browser project declares an empty workbook target list so the normal staged publication validator can run. Preparation preserves archived targets when present and rejects an archived workbook snapshot without its targets. It never copies workbook evidence from live `reference/`, and the reviewed archive remains unchanged. Clean-cache preparation has its own integration regressions.

Live integration checks remain separate. They compile the actual `data/`, compare current inventories and source exports, validate declared links and build the real site. Valid edits, additions, removals and renames are allowed; malformed YAML, unsupported fields and broken references still fail. Never copy a deleted ability back into published rules to satisfy a test.

Synthetic Python rule tests inherit `FixtureTestCase` and use `compile_fixture_data` for temporary catalogs. This keeps both their configuration and their content under test control. A bare production `compile_data` call without a local configuration falls back to the current authored rules configuration; reserve that behavior for live integration checks. Keep publication smoke tests small and independent of the engine archive, deriving their example spell's tradition from the configuration used to build it.

Browser behavior tests locate choices by stable IDs or accessible names. Generate enough synthetic records for the page size offered by the controls, and derive membership counts from that local corpus. Positional assertions belong in tests that explicitly verify ordering or sequential slots. Fixed expected calculations and known fixture examples remain deliberate contracts.

Simple rendering tests that inject an element factory share `tests/helpers/render-dom.cjs`, so attribute, event, focus and disclosure behavior stays consistent across the creature checks. Reader and editor integration harnesses retain the additional browser behavior they need.
