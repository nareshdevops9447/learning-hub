# ADR-0001: Allow dev-only dependencies for testing (Playwright)

- **Status:** Accepted, Sprint 1 planning, 2026-11-30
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
- **Dev sandbox:** Playwright 1.63.0 is installed globally (`/opt/node-tools/node_modules/playwright`, resolvable through `NODE_PATH`). Chromium is installed under `/opt/pw-browsers` (`PLAYWRIGHT_BROWSERS_PATH`). Running `npm install` or `playwright install` here is not allowed or needed.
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
5. **CI**: the `e2e` job runs `npm install --no-audit --no-fund && npx playwright install --with-deps chromium && npm run e2e`. The `test` job installs nothing.
6. **Locally (this sandbox)**: do not run `npm install`, `npm install playwright` or `npx playwright install`. Use the global install as it is.
7. No lockfile is committed this sprint, because creating one needs an `npm install`, which is not allowed here. The exact pin makes resolution effectively deterministic: `playwright` pins `playwright-core` exactly. Follow-up: commit `package-lock.json` when it can be generated, and switch CI to `npm ci`.

## Consequences
- **Positive:**
  - Real-browser regression coverage.
  - The runtime footprint is unchanged and the container image stays tiny.
  - The rule is easy to check in review: `jq .dependencies package.json` must be empty or null.
- **Negative:**
  - Version drift between the global sandbox install and CI if either changes. To mitigate, bump the pin and the sandbox together, and note the version in the runbook.
  - Without a lockfile, CI resolves at install time. This is accepted until the follow-up above.
  - E2E files use CommonJS while the app uses ESM. This is a small inconsistency, confined to `test/e2e/`.
  - CI e2e adds about 1 to 2 minutes, and the browser download is cached by the Playwright action or the cache.
- **Review checklist addition:** reject any PR that adds `dependencies`, imports `playwright` outside `test/e2e/`, or adds `npm install` to the Dockerfile.
