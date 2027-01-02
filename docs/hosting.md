# Running the hosted classroom instance

The service uses [Render Web Services](https://render.com/docs/web-services), the student branch and a dedicated PostgreSQL database in the same region. Use a fresh database with PostGIS and pgcrypto available. The initial SQL runs only when the core DiDE tables are absent. Existing installations still use the upstream migrations. Back up an existing database before using this fork.

| Setting | Configuration |
| --- | --- |
| Runtime | Node, build with `npm ci`, start with `npm start` |
| Branch | `2220674024-docker` |
| Health check | `/health` |
| Deploy trigger | [After CI Checks Pass](https://render.com/docs/deploys#automatic-deploys) |
| `DATABASE_URL` | Internal connection string for this project's Render database |
| `JWT_SECRET`, `EMAIL_ENCRYPTION_KEY` | Two independent generated secrets. Keep the email key stable. Use 32–128 characters with both letters and digits. |
| `DIDE_DEMO_PASSWORD` | Optional private classroom test password. Use a unique random value with upper and lower case, a digit and a symbol, at least 16 characters and at most 72 bytes. |

[Deployment defaults](../deployment.js) select the Hacettepe boundary, allow manual map clicks and use the HTTPS service origin. Render provides the public certificate for the onrender.com domain. Do not put connection strings, local settings or passwords in Git, screenshots or the PR.

The demo option creates only the ordinary `dide_demo` reporter and a public point type. To rotate its password change the private variable and redeploy. Only the active, verified, non-2FA demo identity at the reserved example.invalid address follows that setting. Removing the variable stops provisioning. It does not delete the account. Deactivate the reporter if retiring the demo.

## Email and persistence

Local Compose uses a loopback-only Mailpit inbox. Public registration is unavailable until a sender is configured. [Free Render services block standard SMTP ports](https://render.com/articles/can-i-send-email-over-smtp-from-render). For hosted email, configure `RESEND_API_KEY` and `SMTP_FROM_EMAIL` from an authorised, verified sender. The application can then use the [Resend HTTPS endpoint](https://resend.com/docs/api-reference/emails/send-email). Verify the full flow with a controlled mailbox before inviting users. The live test used an explicitly provisioned reporter.

The [free service](https://render.com/docs/free) can sleep when idle, so the first request can take longer. Its filesystem is ephemeral. Media files can disappear after a restart or deployment. The point attributes are stored in PostgreSQL. The current free database is scheduled to expire on **21 January 2027**. Back up the database before then if the project must remain available. The reproducible Docker setup is independent of that date.

## Security review for pull request 7

The [automated review](https://github.com/banbar/GMT458-Final-Project-DiDE/runs/161807550262) flagged two earlier revisions. Neither flagged value was a working credential.

| Revision | Location | What the line contained | Current handling |
| --- | --- | --- | --- |
| `ab19824` | `compose.dide.yml`, line 46 | A reference to a required environment variable with an error message | Compose requires the local database variable and has no fallback password. |
| `1c97e0c` | `docs/original-guide.md`, line 161 | A placeholder and a sample alphabet sequence in a comment | The setup guide now describes where to configure SMTP without including a sample value. |

The local setup script generates per-installation values. The environment file is ignored by Git and excluded from the release archive. These checks concern the two reported lines only.
