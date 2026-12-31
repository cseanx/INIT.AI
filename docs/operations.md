# Operations

## Monitoring

| What | How | You are told by |
|---|---|---|
| API, database or website down | `.github/workflows/uptime.yml`, every 15 minutes | GitHub's failed-workflow email |
| Server errors | Logged with a request ID in the Vercel logs | Sentry, if `SENTRY_DSN` is set |

A user who hits a server error sees `Reference: <id>`. Search the backend logs
for `request_id=<id>`.

To turn on error alerts, create a Python project in Sentry and add its DSN as
`SENTRY_DSN` to the backend's Vercel environment. Request bodies, headers,
cookies, query strings and local variables are not sent. Exception messages
are, so avoid putting personal data in them.

Browser errors are not monitored.

## Backups

`.github/workflows/backup.yml` dumps the `public` schema daily, restores it
into a throwaway database to prove it works, encrypts it and keeps it for 30
days as a workflow artifact.

Set these repository secrets (Settings, then Secrets and variables, then Actions):

- `BACKUP_DATABASE_URL`: the Neon connection string. `DATABASE_URL` is used if
  this is unset. A read-only role is enough.
- `BACKUP_PASSPHRASE`: a long random passphrase. **Store a copy outside
  GitHub.** Without it the backups cannot be opened.

Then run the workflow once from the Actions tab and check that it passes.

### Restore

Download the `database-backup` artifact from a workflow run, then restore into
a new Neon branch or an empty database first, never straight over production:

```bash
gpg --output db.dump --decrypt db.dump.gpg
pg_restore --dbname="$TARGET_DATABASE_URL" --clean --if-exists --no-owner --no-privileges db.dump
```

Delete `db.dump` afterwards: it contains personal data.

## Rate limits

Counted per client address in the `rate_limits` table. Over the limit, the API
answers `429` with `Retry-After`. Limits are in
`backend/app/services/rate_limit.py`.

| Routes | Limit |
|---|---|
| Register, forgot password, resend verification, change email | 10 per 15 minutes |
| Sign in, reset password, verify email, change password | 30 per 5 minutes |
| Public proof lookups (`/api/stellar/*`) | 60 per minute |
| Other writes | 120 per minute |

Set `RATE_LIMIT_ENABLED=false` to switch them off.

The client address comes from `X-Forwarded-For`. Vercel sets it itself; on a
host that passes through the client's own value, the limits can be bypassed.
