# Temp servers: the no-leftover-process pattern (retro item 6)

Owner: qa-engineer (pattern) · scrum-master (end-of-group check) · Since Sprint 2

Every agent that needs a running LMS uses **one** of the three patterns below. Never start `server/server.js` with a bare `&`, and never use the repo's `data.db`.

## 1. API tests: in-process server (preferred for `test/*.test.js`)

No child process at all. The server object is imported and closed in `after`:

```js
const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-x-')), 'test.db');
process.env.LMS_DB = dbFile;                  // before the import
const { server } = await import('../server/server.js');
before(() => new Promise(r => server.listen(0, r)));   // port 0 = a free port
after(() => server.close());
```

## 2. E2E tests: the harness

Use `startServer()` from `test/e2e/helpers.cjs` (free port, fresh temp DB) and always stop it:

```js
let srv;
before(async () => { srv = await startServer(); });
after(async () => { await srv?.stop(); });
```

## 3. Manual browser or curl checks from a shell

One Bash call, with a trap so the server dies when the shell exits, even on error or timeout:

```bash
DB=$(mktemp -d)/x.db; PORT=3999
LMS_DB=$DB PORT=$PORT node --disable-warning=ExperimentalWarning server/server.js >"$DB.log" 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null; wait $PID 2>/dev/null' EXIT
for i in $(seq 50); do curl -fs localhost:$PORT/api/health >/dev/null && break; sleep 0.1; done
# ... checks here ...
```

Rules:
- The server and the checks run in the **same** shell invocation. Agent shells do not persist, so a server started in one call cannot be cleaned up by a trap in another.
- Pick a spare port (3999 or higher, or port 0 in code). If the port is busy, choose another; do not kill a process you did not start.
- Seed-only data checks (row counts, queries) need no server: import `server/db.js` with `LMS_DB` set to a temp file.

## End-of-group check (Scrum Master)

```bash
pgrep -af 'server/server.js' || echo "no stray LMS servers"
```

Expected output: `no stray LMS servers`. Anything else is reported to the agent that started it (the `LMS_DB` path in `/proc/<pid>/environ` identifies the temp directory) and that agent stops it.
