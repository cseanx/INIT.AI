---
title: Demo roles & access
description: Understand the three LGU roles, use demo access, create an account, and manage your sign-in details.
---

INIT.AI is designed for three LGU roles. In this prototype, the role label describes your organizational responsibility; screens are not locked by role.

## The three roles

| Role | Typical focus |
| --- | --- |
| **LGU Administrator** | Citywide picture, priority hotspots, reports, and directing response. In production this role is invitation-only. |
| **Climate Analyst** | Heat map, hotspot, canopy, mitigation, and report analysis; composes reports that can be attested. |
| **Field Coordinator** | Barangay-level conditions, maps, and advisories used in the field. |

## Demo access

The sign-in screen includes three one-tap demo buttons:

- **Admin:** signs in as the LGU Administrator demo account.
- **Analyst:** signs in as the Climate Analyst demo account.
- **Coordinator:** signs in as the Field Coordinator demo account.

Use them to explore the full workspace without creating an account. Demo accounts share the same visible workspace in this prototype, so switch roles only when you want to see a different name, role label, or starting context.

## Creating an account

Select **Create account** below the sign-in form. Registration asks for:

- Full name
- Organization / LGU
- Role
- Email address
- Password and confirmation

After registering, INIT.AI asks you to check your email for a verification link. You must verify before signing in. If the message does not arrive, use **Resend verification email** on the sign-in screen, or resend from Settings. The interface clearly shows when your email is still unverified.

## Forgotten password

1. Select **Forgot password?** on the sign-in screen.
2. Enter your account email.
3. Use the reset code or link provided by the deployment to choose a new password.

If you are already signed in, you can change your password from [Settings](/docs/settings/) by entering your current password and a new password of at least 8 characters.

## Sign-in troubleshooting

- **Too many failed attempts:** sign-in is temporarily rate-limited. Wait for the countdown shown in the message before trying again.
- **Account not verified:** use **Resend verification email** when it appears, or resend from Settings.
- **Session expired:** return to the sign-in screen and sign in again. Sessions are held in an HTTP-only cookie; INIT.AI never stores your password in the browser.

## Changing your details

Open [Settings](/docs/settings/) to update your display name, request an email address change, change your password, link a Stellar wallet, and adjust appearance preferences. Role and organization are read-only in this prototype.
