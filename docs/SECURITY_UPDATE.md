# Dependency maintenance — 2026-12-22

The initial inherited dependency tree reported 9 vulnerable packages: 2 moderate,
4 high and 3 critical. This maintenance update addresses known published package
advisories; it is not an audit or exploitation test of DiDE.

Changes:

- body-parser minimum raised to 2.4.0; installed 2.4.0.
- multer minimum raised to 2.5.0; installed 2.5.0.
- nodemailer minimum raised from major 9 to 10.1.4; lockfile resolved 10.6.11.
  This is an intentional major-version change and needs a real SMTP check later.
- Lockfile refreshed within the declared dependency ranges without `--force`.
  Updated affected transitive packages include cross-spawn, proxy-addr, qs,
  brace-expansion, shell-quote and semver.
- Declared Node.js >=22; user's Node 24 installation and CI/Docker Node 22 match this requirement.
- CI now checks `npm audit --audit-level=moderate` and has read-only repository permissions.

Verification in the development environment:

- Clean installation from lockfile succeeded.
- `npm test`: 31 passed, 0 failed, 0 skipped.
- JavaScript syntax checks passed.
- Automated demo browser interaction checks passed.
- Updated `npm audit`: 0 reported vulnerabilities at scan time.

Offline email composition uses Nodemailer's documented JSON transport: it does not
send email, establish an SMTP connection or test registration end to end.
Real PostGIS, SMTP, hosting and the updated GitHub run remain to be verified.

Recheck the registry audit regularly. Zero known dependency findings does not establish
the absence of application vulnerabilities or make the current demo a production system.

Primary implementation references:

- https://docs.npmjs.com/cli/v11/commands/npm-audit/
- https://expressjs.com/en/resources/middleware/body-parser/
- https://expressjs.com/en/resources/middleware/multer/
- https://nodemailer.com/transports/stream
