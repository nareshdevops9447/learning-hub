# Token-isolation spike (ADR-0008)

Google-free proof of what a script, a frame and a cookie can and cannot do. No product code is changed.

```
node docs/spikes/token-isolation/run.cjs
```

- Needs the pre-installed Playwright and Chromium (`NODE_PATH` as in ADR-0001). No `npm install`.
- Starts the **real LMS** on a temp DB (experiment A) and small mock servers on random loopback ports (B to E). All state lives in `os.tmpdir()` and is removed on exit, also on Ctrl-C or an exception.
- Every request that is not `localhost` or `127.0.0.1` is aborted by the browser context. Nothing reaches Google or any other third party.
- `localhost` and `127.0.0.1` stand for "two different hosts". Different ports on one host are the same site, which is itself one of the findings (D1, D3).
- Output is one PASS/FAIL line per claim; exit code 0 means all held. Last run: 20 of 20.

| Claim | Meaning |
|---|---|
| A1-A3 | Today a script in the LMS origin reads `localStorage.lms_token`, the token works, and no security headers exist |
| B1-B3 | An HttpOnly cookie is invisible to page script, yet authenticates `fetch` |
| C1-C4 | A cross-origin frame cannot read the parent's storage, DOM or API responses; our code can authenticate it by `event.origin` |
| C5 | A third-party `<script>` loaded into the LMS page can read the token (the reason Google's script must never run there) |
| C6-C7 | CSP `script-src` and `frame-src` block a foreign script/frame and fire `securitypolicyviolation` |
| C8 | `sandbox="allow-scripts"` frame: opaque origin `null`, no parent access, no own storage |
| D1-D2 | Cookies are scoped by host, not port. A relay needs a different host |
| D3-D5 | `SameSite=Strict` stops cross-site POSTs but not same-site cross-origin POSTs; `Origin` / `Sec-Fetch-Site` shows the difference |
| E1 | Chromium sends a `Secure` cookie on `http://localhost` |

Not provable here: whether any Google player works inside a sandboxed or cross-origin relay. That needs a Google request and is gated (risk register G6).
