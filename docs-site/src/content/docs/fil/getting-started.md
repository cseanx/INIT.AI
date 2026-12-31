---
title: Mabilisang simula
description: Mag-sign in sa INIT.AI at tapusin ang unang tour mula sa heat overview ng lungsod hanggang sa isang verifiable na report.
---

Dadalahin ka ng limang minutong tour na ito mula sa sign-in hanggang sa mga pangunahing workflow ng INIT.AI. Hindi mo kailangan ng wallet para tuklasin ang workspace; kailangan lang ito kapag handa ka nang mag-attest ng report.

## 1. Buksan ang INIT.AI

Pumunta sa [www.initai.site](https://www.initai.site). Mapupunta ka sa sign-in screen.

Ilagay ang iyong email at password. Bago ka pa lang? Piliin ang **Create account** sa ibaba ng form, saka buksan ang verification link na ipinadala sa email mo. Tingnan ang [Mga role at pag-access](/docs/fil/roles-and-demo/) para malaman kung ano ang kinakatawan ng bawat role.

## 2. Tiyaking nakapili ng LGU

Tingnan ang top bar. Naka-default ang location selector sa **Quezon City** at saklaw nito ang lahat ng 17 LGU ng Metro Manila (NCR) at lahat ng 15 LGU ng Oriental Mindoro. May sariling totoong hotspot at canopy snapshot ang bawat supported na LGU.

Kapag pumili ka ng ibang supported na LGU, gagamitin ng mga pahina ang snapshot ng LGU na iyon sa halip na hiramin ang numero ng Quezon City. Ang mga hindi supported na LGU ay may malinaw na unavailable state.

## 3. Gawin ang tour

1. **Dashboard:** Basahin ang mean p90 surface temperature, active hotspots, 2026 canopy proxy, residents sa hotspot barangays, at pinakamainit na barangay ng napiling LGU.
2. **Heat Map:** Buksan ang atlas overview o ang hotspot layer ng napiling LGU, pagkatapos i-click ang barangay para buksan ang inspector nito.
3. **Hotspots:** Ihambing ang mga barangay sa ranked list, i-filter ayon sa severity, at basahin ang detail rail ng napiling hotspot.
4. **Canopy Analysis:** Suriin ang kasalukuyang tree cover, built-up share, at mga barangay na may pinakamababang canopy.
5. **Mitigation:** Tingnan ang mga rule-based na ideya sa interbensyon para sa mga barangay na pinakamainit at pinakamababa ang canopy.
6. **Climate Intelligence:** Magtanong ng grounded na sagot tungkol sa snapshot, canopy, exposure, recommendations, o stored reports. May citations ang mga sagot, naka-save ang conversation history kada LGU, at tinatanggihan ang unavailable na data.
7. **Reports:** Buksan ang existing report o gumawa ng bago mula sa kasalukuyang snapshot. Itinatala ng mga report ang kanilang provenance at maaaring i-attest sa Stellar Testnet.
8. **I-verify ang proof:** Buksan ang public verification page mula sa login footer o sa shared proof link. Hindi kailangan ng account.

## 4. Alamin ang kahulugan ng mga label

| Label | Kahulugan |
| --- | --- |
| **Real LST** | NASA GIBS land-surface temperature imagery (MODIS Aqua, MODIS Terra, o VIIRS NOAA-20), na muling kinulayan sa INIT.AI 10–40 °C scale. |
| **Satellite hotspots** | Ang totoong 8-day MODIS Aqua snapshot para sa napiling LGU, na buod ayon sa barangay. |
| **8-day** | Ang composite window na ginagamit ng hotspot snapshot, karaniwang mga isang linggo ang luma kumpara sa totoong oras. |
| **Prototype module** | Screen o feature na preview pa lang o hindi pa konektado sa totoong processing. |
| **TESTNET** | Gumagamit ng Stellar Testnet. Walang mainnet contract o totoong halaga ng transaksyon na kasangkot. |

> **Mag-ingat: trust boundary.** Ang mga attestation ay **wallet-submitted**. Pinapatunayan ng mga ito na may wallet na nagtala ng partikular na report digest sa Stellar sa partikular na oras. Hindi nito pinapatunayan ang kawastuhan ng siyensya, pagkakakilanlan ng signer, o pag-endorso ng LGU.

## 5. Opsyonal: mag-connect ng wallet

Kapag handa ka nang mag-attest ng report, gamitin ang **Connect Wallet** sa top bar at pumili ng sinusuportahang Stellar wallet. Panatilihin ang network sa **Testnet** para sa prototype na ito. Tingnan ang [Mga wallet at verification](/docs/fil/wallets-and-verification/).

## Saan pumunta sunod

- [Mga pangunahing kaalaman sa workspace](/docs/fil/workspace-basics/): nabigasyon, controls, at layout.
- [Heat Map](/docs/fil/heat-map/): paano basahin ang satellite imagery at ang inspector.
- [Reports](/docs/fil/reports/): mula draft hanggang wallet-submitted attestation.
- [Mga source ng data at limitasyon](/docs/fil/data-and-limits/): ano ang kaya at hindi kayang suportahan ng mga numero.
