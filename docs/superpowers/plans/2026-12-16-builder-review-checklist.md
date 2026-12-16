# Builder Review completion follow-up

After the original audit repairs reached green full CI at `1482205`, continue with the first unfinished audit improvement: make required follow-ups discoverable from Review and from the task navigator. The user authorized proceeding to the next task and pushing finished work.

1. Reproduce completed parent picks whose required source details are still missing, using synthetic rules and the production delegated-event path.
2. Share a builder-local mapping between tasks and their existing `featPlan` sources. Use the engine's `spec.missing` result; do not infer mechanics from warning prose.
3. Show pending detail status beside parent picks, include those tasks in Next unfinished choice, and navigate Review actions to the owning stage, task and selected option. Preserve source/occurrence identities and linked controls.
4. Preserve manual warnings, optional boundaries, per-caster summaries, incomplete saving, draft cancellation and the native render guard. Keep authored rules and persistence formats unchanged.
5. Run focused regressions, independent review, clean publication validation and native desktop/narrow browser checks. Commit and push, then wait for full CI and verify the deployed release.

Ownership: implementation agent owns `web/character-builder.js`; test agent owns the builder and delegated-event tests; parent owns documentation, integration, native checks and delivery. Keep fast publication independent of the full implementation regressions.
