# AI Usage Report — GMT458 Final Project (DiDe)

**Student:** Doruk Öcal (`2220674036`) | **Course:** GMT458 Web GIS | **Live:** https://dide-web-gis.onrender.com | **Branch:** `2220674036-feature-extension` | **Date:** December 2026

## 1. AI Tool Used
I used **only Gemini** throughout this project (no other AI coding or writing tools were used). Gemini served as a technical collaborator for reviewing `index.js` and `services/environmentalEnrichment.js`, organizing deployment checklists, drafting `.github/workflows/ci-cd.yml`, troubleshooting Docker/PostgreSQL/Render errors, identifying Scopus-indexed references, and structuring documentation. All commands, secrets, SQL queries, JMeter tests, and live verifications were executed and confirmed directly in my local terminal, Docker, GitHub Actions, and Render dashboard. No real passwords, tokens, or private keys were shared with Gemini or committed to Git.

## 2. What I Learned
- **Cloud vs. local networking:** Separating Render's Internal and External PostgreSQL URLs, setting `PGSSLMODE=require`, and configuring `CORS_ORIGIN` without a trailing slash prevent silent connection and browser errors.
- **Database-enforced security rules:** PostgreSQL triggers (`app_api.users_totp_before` and the password-policy trigger) enforce TOTP encryption (`enc:v1:`) and password validation directly at the database layer, so administrative inserts must follow the trigger contract.
- **Observability in distributed GIS:** Adding explicit `[env-context]` failure logging immediately uncovered `HTTP 429` rate limits from `api.open-meteo.com` against Render's shared IP, confirming why `Promise.allSettled` graceful degradation and caching are essential.
- **CI/CD discipline:** Running syntax, secret-hygiene, and smoke checks before pushing Docker images—and disabling Render auto-deploy—prevents duplicate releases and keeps secrets out of version control.

## 3. Errors Encountered & How They Were Fixed
| Error / Issue | Root Cause | Fix Applied |
| :--- | :--- | :--- |
| `invalid connection option ""` in `psql` | PowerShell parsed `"$dbUrl?sslmode=require"` incorrectly | Passed `-e "PGSSLMODE=require"` to Docker instead of altering the URL string. |
| `Cannot find module 'pg'` on Windows | Node dependencies were only installed inside the Docker image | Executed the supervisor script via `docker run --rm -i --entrypoint node dorukocal13/dide-web:latest -`. |
| Password trigger rejected supervisor `INSERT` | DB trigger required plain password validation before hashing | Wrapped `INSERT` in `BEGIN/COMMIT` with `set_config('app.password_plain', $1, true)` and SQL `crypt($2, gen_salt('bf', 10))`. |
| `weather` and `elevation_m` returned `null` on Render | Shared Render IP hit `HTTP 429` on `api.open-meteo.com` (local calls returned `200 OK`) | Raised timeout to `8000 ms`, added `User-Agent` and `[env-context]` logs, kept `Promise.allSettled` partial responses, and documented the cloud finding. |
| Leftover merge markers in `README.md` | Conflict markers (`<<<<<<< HEAD`, `=======`, `>>>>>>>`) remained from an earlier merge | Removed the stale conflict block while keeping original content and license intact. |

## 4. Representative Prompts Used with Gemini (Turkish)
*(Original Turkish chat prompts, lightly edited for spelling and clarity.)*

- *"Render ortam değişkenlerini `KEY=VALUE` biçiminde `.env` olarak nasıl güvenli şekilde yükleyebilirim?"*
- *"Render Web Service ayarlarını ekran görüntüsündeki gibi yapılandırdım; ayrıca bir `Dockerfile` yolu (path) belirtmem gerekiyor mu?"*
- *"Oluşan canlı URL'yi paylaştım; Render'da `CORS_ORIGIN` değişkenini tam olarak hangi biçimde ayarlamam gerektiğini açıklar mısın?"*
- *"Canlı supervisor hesabında iki faktörlü doğrulama (2FA) aktif olsun, ancak Google Authenticator yerine Microsoft Authenticator ile kurulum yapalım."*
- *"Supervisor oluşturma betiğini Windows terminalinde çalıştırırken `Cannot find module 'pg'` hatası aldım; bu sorunu yerel ortama ekstra paket kurmadan nasıl çözebilirim?"*
- *"Veritabanına supervisor kaydı eklerken şifre doğrulama trigger'ı hata verdi; `app.password_plain` veya `crypt()` kullanarak bu kaydı nasıl oluşturabilirim?"*

*Note: All technical choices (keeping `Promise.allSettled` graceful degradation instead of adding an unrequested fallback API, enrolling Microsoft Authenticator 2FA, validating JMeter metrics and logs, and reviewing the final report) were made and verified by the author.*
