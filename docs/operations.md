# Operations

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
