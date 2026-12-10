# Deployment checks

Every push to `main` runs **Build and deploy rules**. Pull requests run its build and validation without publishing. Manual runs publish only when the selected ref is `main`.

Publication installs Python and the existing YAML parser, runs the small publication-checker tests, compiles current `data/` once with `python -m odnd.build`, then runs `python -m odnd.check_site` against those generated files. Uploads and deployment happen only after these steps succeed. There is no frozen test-input build, Node setup or full regression suite in this workflow.

The compiler rejects malformed authoring, unsupported mechanical declarations and unresolved rule links. The checker verifies the generated manifest counts and referenced files, complete character-metadata owner inventories, automation owners and definitions, current source inventory and workbook comparison targets. It also checks relative page assets, including PNGs and CSS references, local navigation, readable page bodies, normal bootstrap/configuration scripts against current source templates, and portable page resources. The portable catalog, each portable main page's embedded data, and the configuration bundle must agree with the manifest data. Expected inventories come from current YAML and saved review decisions, without historical counts or names. A renamed or removed spell with a stale target in `reference/spells/workbook/matches.yaml` fails before publication.

**Engine and browser regressions** is a separate workflow. It runs the existing full Python and Node commands, including stable fixture preparation and the live site build needed by browser live checks. Pushes and pull requests trigger it for `odnd/`, `web/`, `tests/`, `scripts/`, workflow/action definitions, dependencies, shared `data/rules-config.yaml`, and runtime/build configuration. Ordinary rules YAML, documentation and reference-backup edits do not trigger it. A mixed content-and-code change still does. Its manual trigger is available for any edit that warrants the full suites.

The regression workflow is visible independently in GitHub Actions and on the commit or pull request. Pages has no dependency on its result. A code regression can therefore be reported after a fast deployment; inspect the regression result when changing implementation. Repository branch protection and required checks are unchanged. GitHub documents that [path-filtered workflows can leave required checks pending](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onpushpull_requestpull_request_targetpathspaths-ignore); this workflow should not be made an unconditional required check for content-only pull requests.

New builds cancel older builds for the same ref; new regression runs cancel older regression runs for that ref. Deployments use a separate shared concurrency group with `cancel-in-progress: false`, so an active deployment finishes and GitHub replaces an older pending deployment. Build and regression groups are distinct from each other and from deployment. These use [GitHub's documented concurrency behavior](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency).

For a local authoring check, run these from the repository root with the project's Python environment:

```powershell
.venv/Scripts/python.exe -m odnd.build
.venv/Scripts/python.exe -m odnd.check_site
```

The checker can inspect an existing output directory with `--output-dir PATH`; it does not rebuild or load the frozen engine fixtures. After changing the checker, run `.venv/Scripts/python.exe -m unittest tests.test_site_validation -v` to exercise small temporary publications, including a real build of four synthetic entries with the current static web files. This integration case checks the actual writer's output format without building the live catalog or frozen fixtures.

For full implementation checks, use the separate workflow, or run the same preparation and suites locally when resources permit:

```powershell
.venv/Scripts/python.exe -m tests.build_browser_fixture
.venv/Scripts/python.exe -m unittest discover -s tests
.venv/Scripts/python.exe -m odnd.build
node --test tests/*.test.cjs
```

Measure improvement using GitHub Actions timestamps: compare push-to-deployment completion and the build, validator, artifact and deployment step durations with the previous workflow. The baseline run `48609093516` spent about 357 seconds in Python tests, additional minutes in Node tests and about 14 seconds building the site. Setup, runner queues and GitHub Pages processing remain variable, so the first hosted run is the useful end-to-end measurement. Code changes should show both workflows; a later content-only edit should show Pages alone. No full-suite or deployment speed claim follows merely from the workflow edit.

The first hosted run of this design, [48630599520](https://github.com/Papuciitis/ODnD/actions/runs/48630599520) on `746a4bf`, deployed successfully on 10 December 2026. Its publishing build job took 30.061 seconds, including 19 validator tests in 0.600 seconds. Push-command start to completed Pages job was 107.736 seconds, including the 55.678-second Pages deployment job and runner/network overhead. The previous publishing build job took 994.867 seconds before deployment. All 56 checked published files matched the local build. The separate regression workflow was still in its Python suite when publication succeeded. This is one observed run, not a deployment-time guarantee; the timing receipt is in `reference/reviews/2026-12-10-shadow-followup/hosted-publication.json`.
