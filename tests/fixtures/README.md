# Stable engine test inputs

`engine-inputs.zip` contains reviewed YAML and source evidence captured at the revision in `engine-inputs.json`, including V's Fighter removals. It is a test corpus, outside the published rules. It is not automatically refreshed from `data/`.

Fixed expected calculations, names and example counts belong to this corpus or to small synthetic fixtures. A human editing the actual game rules does not need to update these examples. Developers add or change a fixture when they intentionally change the engine contract or add a new mechanical scenario.

Python mechanics tests use `tests.fixture_data`; browser mechanics tests use `tests/helpers/compiled-assets.cjs`. Run `python -m tests.build_browser_fixture` before browser tests. The build always uses the current compiler and current browser code with the frozen source inputs. Generated files stay in the ignored `.task-tools/test-fixtures/` cache.

Live integration checks remain separate. They compile the actual `data/`, compare current inventories and source exports, validate declared links and build the real site. Valid edits, additions, removals and renames are allowed; malformed YAML, unsupported fields and broken references still fail. Never copy a deleted ability back into published rules to satisfy a test.
