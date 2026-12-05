# Class and subclass abilities beside their mechanics

The user approved extending the Fighter trial across the other classes and subclasses, retaining file backups outside the site, tree views and stat calculations, and pushing directly to main.

Preserve all authored rules and existing mechanics. Move separate option declarations beside their actual printed options. Keep existing keyed option structures and advanced controls; simplify ordinary add effects into local bonuses. Flat choices and grouped choices retain their existing structure, rather than becoming prerequisite trees.

- [x] Snapshot all class sources byte-for-byte outside data/, with hashes and restoration instructions; capture generated catalog and character metadata.
- [x] Test local flat/grouped option rules and bonus edits, conditional upgrades, feature/keyed bonuses and invalid source forms.
- [x] Extend source adapters and migrate all separated class option effects, preserving comments and printed content.
- [x] Document human editing and restoration; record the data changes.
- [x] Compare the complete generated catalog and character metadata, run focused Python/JavaScript checks and rebuild.
- [x] Obtain independent code review and resolve findings. Deliver directly to main, verifying a clean workspace and matching remote.

## Verification

- 160 focused Python checks passed, covering source normalization, reader trees, list layouts, class mechanics, character rules, training, automation and references.
- 175 JavaScript reader, equipment, live data-effect, class-layout, training-progression, Occultist reward and Hex declaration checks passed.
- A complete build succeeds. The full catalog and character metadata compare equal, including exact printed strings, every option identity/parent and all 420 automatic sources. Only resolved catalog declaration selectors/order, diagnostic coverage order and empty equipment-upgrade defaults are normalized.
- All 90 backup byte hashes match the manifest; backup content matches source commit 06eacc28 after accounting for Git checkout line endings. Every YAML comment is retained in its own source file. No separated class option-effect maps remain.

Independent review identified duplicate-bullet and mixed heading/bullet cases that could attach local mechanics to another printed option. Regression tests now reject both. Before binding effects, the compiler validates every authored option against the final rendered menu, including manual options and layout transformations.

Final independent review confirms all reported binding cases are rejected, explicit layout routes remain supported, and no critical or important findings remain.
