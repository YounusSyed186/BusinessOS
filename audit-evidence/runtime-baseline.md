# Sanitized Runtime Baseline

Audit date: 2026-08-03 (Asia/Calcutta). No secret values, authenticated records, or provider payloads are included.

| Command/check | Outcome |
| --- | --- |
| `npm.cmd test -- --runInBand` | 9/9 suites and 47/47 tests passed in 15.734 s |
| `npm.cmd run test:coverage -- --runInBand` | Failed the 70% thresholds: statements 10.97%, branches 11.34%, functions 9.29%, lines 10.71%; TSX instrumentation also emitted parser errors |
| `npm.cmd run typecheck` | Passed |
| `npm.cmd run lint` | Passed with no warnings/errors |
| `npm.cmd run build` | Compiled and entered validation; local Next worker then exhausted its JavaScript heap and exited 134 |
| `npm.cmd audit --omit=dev --json` | 3 production vulnerabilities: 2 high and 1 moderate; direct Next and UUID plus transitive PostCSS |

## HTTP smoke results

| Request | Result |
| --- | --- |
| `GET /auth/login` | 200; no CSP, HSTS, frame, content-type, referrer, or permissions security headers observed |
| `GET /dashboard` without session | 307 to `/auth/login?next=%2Fdashboard` |
| `GET /api/customers` without session | 401 JSON |
| Meta verification with invalid token | 403 JSON |

Supabase, Gemini, Groq, and Twilio variables were present; Meta secret/access values appeared placeholder-like. Because the environment was not confirmed disposable and no audit-user credentials were supplied, no database writes or outbound provider/AI calls were made.

`screenshots/login-390.png` is a confirmed public-login capture at 390×844. Failed captures made while the temporary server was unavailable were discarded.
