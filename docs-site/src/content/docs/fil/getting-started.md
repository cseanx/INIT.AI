---
title: Mabilisang simula
description: Mag-sign in sa INIT.AI at tapusin ang unang tour mula sa heat overview ng lungsod hanggang sa isang verifiable na report.
---

Dadalahin ka ng limang minutong tour na ito mula sa sign-in hanggang sa mga pangunahing workflow ng INIT.AI. Hindi mo kailangan ng wallet para tuklasin ang workspace; kailangan lang ito kapag handa ka nang mag-attest ng report.

## 1. Buksan ang INIT.AI

Pumunta sa [www.initai.site](https://www.initai.site). Mapupunta ka sa sign-in screen.

- Ilagay ang iyong email at password, **o**
- Pumili sa tatlong **Demo access** button: **Admin**, **Analyst**, o **Coordinator**.

Awtomatikong magsi-sign in ang mga demo button gamit ang sample LGU account. Tingnan ang [Mga demo role at pag-access](/docs/fil/roles-and-demo/) para malaman kung ano ang kinakatawan ng bawat role.

## 2. Tiyaking nasa Quezon City pilot ka

Tingnan ang top bar. Naka-default ang city selector sa **Quezon City**, ang tanging lungsod na may totoong hotspot at canopy data sa prototype na ito.

Kapag lumipat ka sa Manila, Pasig, o Caloocan, hindi manghihiram ang INIT.AI ng numero mula sa Quezon City. Magpapakita ang mga pahina ng malinaw na unavailable state at mag-aalok ng **Switch to Quezon City** shortcut.

## 3. Gawin ang tour

1. **Dashboard:** Basahin ang citywide snapshot: average surface temperature, active hotspot, canopy coverage, at pinakamainit na barangay sa pinakabagong 8-day period.
2. **Heat Map:** Buksan ang mapa para makita ang totoong NASA land-surface temperature imagery at ang Quezon City hotspot layer. I-click ang barangay para buksan ang area inspector.
3. **Hotspots:** Ihambing ang mga barangay sa ranked list, i-filter ayon sa severity, at basahin ang detail rail ng napiling hotspot.
4. **Canopy Analysis:** Suriin ang kasalukuyang tree cover, built-up share, at mga barangay na may pinakamababang canopy.
5. **Mitigation:** Tingnan ang mga rule-based na ideya sa interbensyon para sa mga barangay na pinakamainit at pinakamababa ang canopy.
6. **Reports:** Buksan ang existing report o gumawa ng bago mula sa kasalukuyang snapshot. Itinatala ng mga report ang kanilang provenance at maaaring i-attest sa Stellar Testnet.
7. **I-verify ang proof:** Buksan ang public verification page mula sa login footer o sa shared proof link. Hindi kailangan ng account.

## 4. Alamin ang kahulugan ng mga label

| Label | Kahulugan |
| --- | --- |
| **Real LST** | NASA GIBS land-surface temperature imagery (MODIS Aqua, MODIS Terra, o VIIRS NOAA-20), na muling kinulayan sa INIT.AI 10–40 °C scale. |
| **Satellite hotspots** | Ang totoong 8-day MODIS Aqua snapshot para sa Quezon City, na buod ayon sa barangay. |
| **8-day** | Ang composite window na ginagamit ng hotspot snapshot, karaniwang mga isang linggo ang luma kumpara sa totoong oras. |
| **Prototype module** | Screen na nagpapakita ng direksyon pero hindi pa konektado sa totoong processing, tulad ng Climate Intelligence. |
| **TESTNET** | Gumagamit ng Stellar Testnet. Walang mainnet contract o totoong halaga ng transaksyon na kasangkot. |

> **Mag-ingat: trust boundary.** Ang mga attestation ay **wallet-submitted**. Pinapatunayan ng mga ito na may wallet na nagtala ng partikular na report digest sa Stellar sa partikular na oras. Hindi nito pinapatunayan ang kawastuhan ng siyensya, pagkakakilanlan ng signer, o pag-endorso ng LGU.

## 5. Opsyonal: mag-connect ng wallet

Kapag handa ka nang mag-attest ng report, gamitin ang **Connect Wallet** sa top bar at pumili ng sinusuportahang Stellar wallet. Panatilihin ang network sa **Testnet** para sa prototype na ito. Tingnan ang [Mga wallet at verification](/docs/fil/wallets-and-verification/).

## Saan pumunta sunod

- [Mga pangunahing kaalaman sa workspace](/docs/fil/workspace-basics/): nabigasyon, controls, at layout.
- [Heat Map](/docs/fil/heat-map/): paano basahin ang satellite imagery at ang inspector.
- [Reports](/docs/fil/reports/): mula draft hanggang wallet-submitted attestation.
- [Mga source ng data at limitasyon](/docs/fil/data-and-limits/): ano ang kaya at hindi kayang suportahan ng mga numero.
