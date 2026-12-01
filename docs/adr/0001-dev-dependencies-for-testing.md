# ADR-0001: Allow dev-only dependencies for testing (Playwright)

- **Status:** Accepted, Sprint 1 planning, 2026-11-30. **Amended** Sprint 2, 2026-12-01 (LMS-12): items 5 and 7 superseded, sandbox path corrected; see Amendments.
- **Deciders:** tech-lead (the stakeholder pre-approved LMS-2, which assumes this)
- **Story:** LMS-2

## Context
The engineering rule says "zero runtime dependencies (Node ≥ 22.13: `node:http`, `node:sqlite`). Adding one needs an ADR."

LMS-2 needs a real browser to cover the key journeys:
- video anti-skip;
- quiz UI;
- the certificate and appraisal flows;
- detecting page errors.

`node:test` and `fetch` cannot drive a browser, and there is no built-in Node alternative.

Facts about the environments:
- **Dev sandbox:** Playwright 1.63.0 is installed globally. `NODE_PATH` is `/usr/local/lib/node_modules_global`, where `playwright` is a symlink to `/opt/node-tools/node_modules/playwright` (corrected 2026-12-01; the original text named only the symlink target). Chromium is installed under `/opt/pw-browsers` (`PLAYWRIGHT_BROWSERS_PATH`). Running `npm install` or `playwright install` here is not allowed or needed.
- **CI (GitHub Actions)** starts from a clean runner, so it must install Playwright and Chromium itself.
- `package.json` is `"type": "module"`. ESM `import` does **not** honour `NODE_PATH`, while CommonJS `require()` does.

## Decision
1. **Playwright may be a `devDependency`, and only that.** Add `"devDependencies": { "playwright": "1.63.0" }`, pinned exactly to the pre-installed version. The rules for `dependencies`:
   - `package.json` must keep **no `dependencies` key**, or an empty one.
   - The zero-*runtime*-dependency rule is unchanged.
   - Any future runtime dependency still needs its own ADR.
2. **No production code may import a devDependency.** Only files under `test/e2e/` may `require('playwright')`.
3. E2E specs are **CommonJS** files named `test/e2e/*.e2e.cjs`, so `require('playwright')` resolves through the global install in the sandbox and through `node_modules` in CI. They run with `npm run e2e` (`node --test --test-concurrency=1 test/e2e/*.e2e.cjs`). They are kept out of `npm test` (glob `test/*.test.js`), so `npm test` stays dependency-free and fast.
4. **The Docker image never contains devDependencies.** The Dockerfile runs no `npm install` at all, because nothing is needed at runtime.
5. ~~**CI**: the `e2e` job runs `npm install --no-audit --no-fund && npx playwright install --with-deps chromium && npm run e2e`.~~ *Superseded 2026-12-01 (LMS-12, LMS-14), see Amendments.* The `test` job installs nothing.
6. **Locally (this sandbox)**: do not run `npm install`, `npm install playwright` or `npx playwright install`. Use the global install as it is.
7. *Superseded 2026-12-01 (LMS-12): `package-lock.json` is now committed, see Amendments.* ~~No lockfile is committed this sprint, because creating one needs an `npm install`, which is not allowed here. The exact pin makes resolution effectively deterministic: `playwright` pins `playwright-core` exactly. Follow-up: commit `package-lock.json` when it can be generated, and switch CI to `npm ci`.~~

## Consequences
- **Positive:**
  - Real-browser regression coverage.
  - The runtime footprint is unchanged and the container image stays tiny.
  - The rule is easy to check in review: `jq .dependencies package.json` must be empty or null.
- **Negative:**
  - Version drift between the global sandbox install and CI if either changes. To mitigate, bump the pin and the sandbox together, and note the version in the runbook.
  - ~~Without a lockfile, CI resolves at install time.~~ Resolved by the 2026-12-01 amendment (lockfile committed, `npm ci`).
  - E2E files use CommonJS while the app uses ESM. This is a small inconsistency, confined to `test/e2e/`.
  - CI e2e adds about 1 to 2 minutes, and the browser download is cached by the Playwright action or the cache.
- **Review checklist addition:** reject any PR that adds `dependencies`, imports `playwright` outside `test/e2e/`, or adds `npm install` to the Dockerfile.

## Amendments

### 2026-12-01, Sprint 2 (LMS-12, LMS-14; tech-lead T11)
- **Item 7 superseded: the lockfile is committed.** `package-lock.json` (`lockfileVersion: 3`) was generated with `npm install --package-lock-only --ignore-scripts --no-audit --no-fund`, which writes only the lockfile: no `node_modules`, no install scripts, so item 6 still holds. It locks exactly `playwright` and `playwright-core` 1.63.0 (both `dev: true`, `resolved` on `registry.npmjs.org`, sha512 `integrity` matching `npm view <pkg>@1.63.0 dist.integrity`). `packages[""]` has no `dependencies`, and `devDependencies` is exactly `{ "playwright": "1.63.0" }`. Item 1 is unchanged.
- **Item 5 superseded: CI uses `npm ci`.** The `e2e` job now runs `npm ci --no-audit --no-fund` (fails if the lockfile and `package.json` disagree), then caches `~/.cache/ms-playwright` with `actions/cache` keyed on `runner.os` + the exact Playwright pin, and installs browsers with a 3-attempt retry: `npx playwright install --with-deps chromium` on a cache miss, `npx playwright install-deps chromium` on a hit. Then `npm run e2e`. The `test` and `docker` jobs still install nothing.
- **Item 4 unchanged:** the `Dockerfile` copies only `package.json`, never `package-lock.json`, and runs no `npm install`/`npm ci`.
- **Guard:** `test/ci-config.test.js` (in `npm test`) enforces items 1, 4, 5 and 7: no runtime dependencies, exact pin, lockfile root matches, only the `e2e` job installs and uses `npm ci`, no lockfile or npm install in the `Dockerfile`.
- **Updates:** `.github/dependabot.yml` proposes weekly `npm` (Playwright), `docker` (Node 22 line only) and `github-actions` updates. A Playwright bump arrives as one PR changing `package.json` and `package-lock.json` together; the sandbox global install must then be bumped to match (negative consequence 1 still applies).
- **Context correction:** in this sandbox `NODE_PATH=/usr/local/lib/node_modules_global` (see Context).
