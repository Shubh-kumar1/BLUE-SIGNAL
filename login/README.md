# Independent BlueSignal login

The production browser sends password checks and private-session validation to the bslogin function on the existing Neon Free project. The function uses the injected database URL with the bluesignal database name. Practice sign-in checks its own salted password hashes without SQL. A real session opens the app while the report API starts. Registration, live feeds, uploads and AI jobs still require Render.

The browser falls back to the previous login API after a network error, eight-second timeout or server error. Rejections and throttling do not trigger a fallback. Previously issued practice sessions can still be checked by Render. Frontend previews and local development continue using the configured backend.

## Deployment

Run npm ci, npm test and npm run build here. Package dist/index.mjs at the ZIP root for the production branch's bslogin function on Node 24. Git pushes alone do not update the Neon function. Preserve its write-only secrets on code-only deployments. LOGIN_KEY holds a PKCS8 Ed25519 private key. Only the matching public PEM belongs in backend/app/login-public.pem. PRACTICE_CITIZEN_NAME, PRACTICE_CITIZEN_HASH and the equivalent AUTHORITY settings must be kept in sync with Render when practice credentials change. Never store passwords or signing secrets in frontend configuration or Git. To disable a practice account, disable it on both services.

Tokens issued by Neon have distinct practice and API audiences. The API reads the current user and role from PostgreSQL. Each runtime instance limits concurrent password checks and repeated attempts by username. This is not a distributed rate limiter.

Run frontend/checks/independent-login.cjs from frontend with the private practice credentials in the environment. The test blocks Render in an isolated browser context and checks both practice logins and reloads. The free function and database can also scale down or reach quotas. No recurring wake-up job, paid service or guaranteed latency is assumed.
