---
title: Mga pangunahing kaalaman sa workspace
description: I-navigate ang INIT.AI sidebar, top bar, city selector, theme controls, at mobile layout.
---

Ang INIT.AI ay isang fixed-viewport console. Nananatili ang sidebar sa puwesto nito, habang hawak ng main column ang top bar at ang pahinang bubuksan mo.

## Ang sidebar

Nasa itaas ng sidebar ang INIT.AI mark at wordmark. Sa desktop, ang maliit na chevron sa tabi nito ang nag-collapse sa sidebar para maging icon-only rail; kapag naka-collapse, nasa ilalim ng mark ang chevron at nakaturo pakanan para muling i-expand.

Ang pangunahing nabigasyon ay isang flat list, sa ganitong pagkakasunod-sunod:

- Dashboard
- Heat Map
- Hotspots
- Canopy Analysis
- Mitigation
- Climate Intelligence
- Reports
- Transactions

Sa ibaba makikita ang **User Guide** (ang site na ito), **Settings**, at ang account card. Pag pinili ang account card, magbubukas ang menu na may **Log Out**.

Kapag naka-collapse ang sidebar, i-hover ang icon para makita ang label nito sa tooltip. Sa mga screen na mas mababa sa 900 px, nagiging off-canvas drawer ang sidebar na binubuksan ng menu button sa top bar.

## Ang top bar

Ipinapakita ng top bar ang kasalukuyang pahina at hawak nito ang mga control na applicable sa lahat:

- **Page title at subtitle:** maikling paalala kung ano ang saklaw ng pahina.
- **Location selector:** lumilipat sa pagitan ng 17 LGU ng Metro Manila (NCR) at 15 LGU ng Oriental Mindoro, na pinangkat ayon sa rehiyon. May sariling totoong snapshot ang bawat supported na LGU; ang mga hindi supported na LGU ay may malinaw na unavailable state sa halip na hiram na numero.
- **Clock:** lokal na petsa at oras, nakatago sa napakakitid na screen.
- **TESTNET / wallet indicator:** ipinapakita ang kasalukuyang Stellar network at binubuksan ang wallet connection controls. Sa prototype na ito, **TESTNET DEMO** ang nakalagay sa badge.

## Pag-unawa sa visual language

Gumagamit ang INIT.AI ng kulay para sa kahulugan, hindi para sa dekorasyon:

- **Thermal red** ang tumutukoy sa active navigation, primary action, live signal, at critical severity.
- **Orange at gold** ang kumakatawan sa high at moderate heat severity.
- **Mint** ang tumutukoy sa canopy, positibong estado, at confirmed proof.
- **Sky blue** ang tumutukoy sa neutral na data at water-related context.
- **Gitling (—)** o malinaw na unavailable message ay nangangahulugang walang nasusukat na value. Hindi pinupunan ng INIT.AI ang gaps ng hula.

Sinasabi ng subtitle at badge ng bawat pahina kung ang data ay totoong snapshot, pilot-only module, o prototype.

## Tema at sidebar preference

Buksan ang [Settings](/docs/fil/settings/) para lumipat sa pagitan ng dark obsidian theme at light theme, o para simulan ang bawat session na naka-collapse ang sidebar. Naka-save ang napiling tema sa browser preferences.

## Keyboard at accessibility

- Maaabot ang content ng pahina sa pamamagitan ng **Skip to main content** link sa itaas ng pahina.
- May nakikitang focus state ang mga form field at mahahalagang action.
- May kasamang text summary at numeric readout ang mga chart at mapa.
- Gumagana ang interface hanggang sa lapad ng phone; nag-stack ang mapa at inspector sections sa halip na maputol.

## Mobile layout

Sa ibaba ng 900 px:

- Inilalagay ng top bar ang mga control sa ikalawang row sa halip na putulin ang title.
- Nagbubukas ang sidebar bilang 272 px drawer na may dimmed backdrop at close button.
- Nag-i-scroll ang mga primary link sa loob ng drawer sa maiikling screen para maabot pa rin ang Settings at account card.
