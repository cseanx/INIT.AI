---
title: Mga demo role at pag-access
description: Unawain ang tatlong LGU role, gamitin ang demo access, gumawa ng account, at pamahalaan ang iyong sign-in details.
---

Dinisenyo ang INIT.AI para sa tatlong LGU role. Sa prototype na ito, inilalarawan ng role label ang responsibilidad mo sa organisasyon; hindi naka-lock ang mga screen ayon sa role.

## Ang tatlong role

| Role | Karaniwang pokus |
| --- | --- |
| **LGU Administrator** | Citywide na tanaw, priority hotspot, report, at pagdirekta sa response. Sa production, invitation-only ang role na ito. |
| **Climate Analyst** | Pagsusuri sa heat map, hotspot, canopy, mitigation, at report; bumubuo ng mga report na maaaring i-attest. |
| **Field Coordinator** | Barangay-level na kondisyon, mapa, at advisory na ginagamit sa field. |

## Demo access

May tatlong one-tap demo button sa sign-in screen:

- **Admin:** nag-sign in bilang LGU Administrator demo account.
- **Analyst:** nag-sign in bilang Climate Analyst demo account.
- **Coordinator:** nag-sign in bilang Field Coordinator demo account.

Gamitin ang mga ito para tuklasin ang buong workspace nang hindi gumagawa ng account. Pareho ang nakikitang workspace ng mga demo account sa prototype na ito, kaya lumipat ng role kapag gusto mo lang makita ang ibang pangalan, role label, o starting context.

## Paggawa ng account

Piliin ang **Create account** sa ibaba ng sign-in form. Hinihingi ng registration ang:

- Buong pangalan
- Organisasyon / LGU
- Role
- Email address
- Password at confirmation

Pagkatapos mag-register, hihilingin ng INIT.AI na tingnan ang iyong email para sa verification link. Kailangang i-verify bago mag-sign in. Kung hindi dumating ang mensahe, gamitin ang **Resend verification email** sa sign-in screen, o mag-resend mula sa Settings. Malinaw na ipinapakita ng interface kung hindi pa verified ang email mo.

## Nakalimutang password

1. Piliin ang **Forgot password?** sa sign-in screen.
2. Ilagay ang email ng iyong account.
3. Gamitin ang reset code o link na ibinigay ng deployment para pumili ng bagong password.

Kung naka-sign in ka na, mababago mo ang password sa [Settings](/docs/fil/settings/) sa pamamagitan ng paglagay ng kasalukuyang password at bagong password na may hindi bababa sa 8 character.

## Pag-troubleshoot sa sign-in

- **Masyadong maraming failed attempt:** pansamantalang naka-rate-limit ang sign-in. Hintayin ang countdown sa mensahe bago subukan muli.
- **Hindi pa verified ang account:** gamitin ang **Resend verification email** kapag lumitaw ito, o mag-resend mula sa Settings.
- **Nag-expire ang session:** bumalik sa sign-in screen at mag-sign in muli. Nasa HTTP-only cookie ang session; hindi kailanman iniimbak ng INIT.AI ang password mo sa browser.

## Pagbabago ng details

Buksan ang [Settings](/docs/fil/settings/) para baguhin ang display name, humiling ng pagbabago sa email address, palitan ang password, mag-link ng Stellar wallet, at ayusin ang appearance preferences. Read-only ang role at organisasyon sa prototype na ito.
