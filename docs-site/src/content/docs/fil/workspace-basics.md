---
title: Mga pangunahing kaalaman sa workspace
description: I-navigate ang INIT.AI sidebar, top bar, location selector, theme controls, at mobile layout.
---

Ang INIT.AI ay isang fixed-viewport console. Nananatili ang sidebar sa puwesto nito, habang hawak ng main column ang top bar at ang pahinang bubuksan mo.

## Ang sidebar

Nasa itaas ng sidebar ang INIT.AI mark at wordmark. Sa desktop, ang maliit na chevron sa tabi nito ang nag-collapse sa sidebar para maging icon-only rail; kapag naka-collapse, nasa ilalim ng mark ang chevron at nakaturo pakanan para muling i-expand.

Nakapangkat ayon sa workflow ang pangunahing nabigasyon:

- **Monitor:** Dashboard, Heat Map, Hotspots
- **Analyze & act:** Canopy Analysis, Mitigation, Climate Intelligence
- **Report & verify:** Reports, Transactions

Sa ibaba makikita ang **Settings** at ang account card. Kapag pinili ang account card, magbubukas ang menu na may **User Guide** (nagbubukas sa bagong tab) at **Log Out**.

Sa mga screen na mas mababa sa 900 px, nagiging off-canvas drawer ang sidebar na binubuksan ng menu button sa top bar. Sa naka-collapse na desktop rail, i-hover ang icon para makita ang label tooltip.

## Ang top bar

Ipinapakita ng top bar ang kasalukuyang pahina at hawak nito ang mga control na applicable sa lahat:

- **Page title at subtitle:** maikling paalala kung ano ang saklaw ng pahina.
- **Location selector:** nagbubukas sa mga huli mong pinuntahan at puwedeng i-browse ayon sa rehiyon. Maghanap gamit ang lungsod, bayan, o probinsya; hindi kailangan ang tuldik, kaya lalabas ang Las Piñas kahit "las pinas" ang i-type. Saklaw ang 17 LGU ng Metro Manila (NCR) at 15 LGU ng Oriental Mindoro; lumalabas sa paghahanap ang ibang lugar bilang **Not covered yet**. Gamitin ang **Always open … first** para piliin ang unang lungsod sa device na ito.
- **Clock:** lokal na petsa at oras, nakatago sa napakakitid na screen.
- **TESTNET / wallet indicator:** ipinapakita ang kasalukuyang Stellar network (**Testnet Demo**) at binubuksan ang wallet connection controls.

## Pag-unawa sa visual language

Gumagamit ang INIT.AI ng kulay para sa kahulugan, hindi para sa dekorasyon:

- **Thermal red** ang tumutukoy sa active navigation, primary action, live signal, at critical severity.
- **Orange at gold** ang kumakatawan sa high at moderate heat severity.
- **Mint** ang tumutukoy sa canopy, positibong estado, at confirmed proof.
- **Sky blue** ang tumutukoy sa neutral na data at water-related context.
- **Gitling (—)** o malinaw na unavailable message ay nangangahulugang walang nasusukat na value. Hindi pinupunan ng INIT.AI ang gaps ng hula.

Sinasabi ng subtitles, badges, at method notes ng bawat pahina kung totoong snapshot ang data o malinaw na unavailable na value.

## Tema at sidebar preference

Buksan ang [Settings](/docs/fil/settings/) para lumipat sa pagitan ng dark obsidian theme at light theme, o para simulan ang bawat session na naka-collapse ang sidebar. Naka-save ang napiling tema sa browser preferences.

## Keyboard at accessibility

- Maaabot ang page content gamit ang **Skip to main content** link sa itaas ng page.
- May visible focus states ang form fields at major actions.
- May kasamang text summary at numeric readouts ang charts at maps.
- Nagagamit ang interface hanggang phone widths; naka-stack ang map at inspector sa halip na mag-clip.

## Mobile layout

Sa ilalim ng 900 px:

- Nagbabalik ang top bar controls sa pangalawang row sa halip na putulin ang title.
- Nagbubukas ang sidebar bilang drawer na may dimmed backdrop at close button.
- Nag-i-scroll ang primary links sa loob ng drawer sa maiikling screen para maabot pa rin ang Settings at account card.
