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
