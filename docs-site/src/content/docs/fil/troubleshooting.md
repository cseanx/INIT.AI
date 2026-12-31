---
title: Pag-troubleshoot at FAQ
description: Mga sagot sa karaniwang tanong tungkol sa lungsod, mapa, report, wallet, proof, at access.
---

## Mga lungsod at data

### Bakit unavailable ang value sa isang LGU?

May sariling totoong hotspot at canopy snapshot ang bawat supported na LGU sa NCR at Oriental Mindoro. Hindi nanghihiram ng reading ang INIT.AI sa pagitan ng LGUs. Ang mga hindi supported na LGU ay may malinaw na unavailable state; pumili ng supported na LGU sa top bar.

### Bakit kulang ang reading ng isang barangay?

Kailangan ng barangay ng hindi bababa sa **30% valid clear-sky pixels** sa 8-day composite. Ang mga barangay na mas mababa sa threshold na iyon ay ire-report bilang missing data sa halip na i-estimate. Ipinapakita ng Dashboard status row kung ilan sa mga barangay ng napiling LGU ang nakakuha ng valid reading.

### Bakit may stale-snapshot banner ang Dashboard?

Mas luma ang snapshot kaysa inaasahang refresh window. Sinasabi ng banner ang edad nito sa mga araw. Mula pa rin sa dated snapshot na iyon ang mga value at malinaw na naka-label bilang stale; hindi ito tahimik na nire-refresh o ni-estimate.

### Bakit blangko ang Heat Map sa ilang lugar?

Walang valid land-surface temperature retrieval ang mga makapal na ulap at ocean gap. Kapag na-click ang mga lugar na iyon, **No retrieval** ang nakalagay. Subukan ang ibang petsa, lumipat sa pagitan ng **Daily** at **8-day** cadence, pumili ng ibang pass (Day/Night), o lumipat ng platform sa MODIS Aqua, MODIS Terra, at VIIRS NOAA-20. Nagbubukas ang date picker sa pinakabagong petsa na may malinaw na city retrieval.

### Bakit hindi eksaktong tugma ang petsa ng Heat Map at hotspot?

Ang LST layer ng mapa ay totoong NASA GIBS imagery para sa petsang pipiliin mo. Ang hotspot layer ay mula sa hiwalay na 8-day snapshot ng napiling LGU. Magkaugnay ang mga observation na ito, hindi parehong raster, kaya tingnan ang mga badge at legend para malaman kung anong period ang kinakatawan ng bawat layer.

### Paano babasahin ang 2019–2026 canopy change?

Nagko-compare ang Canopy Analysis ng kahit aling dalawang taon sa Sentinel-2 dry-season proxy series (2019–2026), isang screening estimate na naka-calibrate sa ESA WorldCover 2021. Kasama sa year-to-year shifts ang phenology, atmosphere, at cloud-mask noise; hindi ito claim ng verified tree loss, canopy sa labas ng 2019–2026, o species/height/health. Nananatiling blangko ang barangay-years na walang malinaw na observation sa halip na i-impute. Nananatiling reference tree-cover map ang WorldCover 2021.

## Reports

### Bakit sinasabing unavailable ang report metrics sa New Report?

Kailangan ng report metrics ang totoong snapshot ng LGU ng report. Kapag hindi ma-load ang snapshot, sadyang hindi available ang report generation sa halip na gumawa ng estimate.

### Bakit hindi ko ma-edit o ma-attest ang report?

Ang **owner** ng report o isang **LGU Administrator** lang ang makakapag-edit, mag-delete, o mag-attest nito. Ang ibang user ay nagbubukas ng report sa read-only mode. Tiyakin din na naka-save na ang report sa database; sa mga saved report lang lumilitaw ang attestation panel.

### Bakit naka-markang "Outdated" ang report?

Na-edit ang report pagkatapos ng huling attestation nito, kaya hindi na tumutugma ang kasalukuyang digest sa digest na naitala on-chain. I-attest ang bagong bersyon para magdagdag ng naka-link na revision.

### Paano mag-export ng report?

Buksan ang report at piliin ang **Print / Export PDF**. Magbubukas ang browser print dialog; piliin ang "Save as PDF" para i-download ito.

### Ano ang ginagawa ng Delete?

Kailangan ng pangalawang confirmation click sa loob ng ilang segundo bago mag-delete. Tinatanggal ng deletion ang saved report; hindi binubura ng pag-delete sa app record ang on-chain revision record.

## Wallet at attestation

### Hindi mag-connect ang wallet o mali ang network

Buksan ang wallet extension, i-unlock ito, at ilipat ang network sa **Stellar Testnet**. Pagkatapos, mag-connect muli mula sa **Connect Wallet** sa top bar. I-refresh ang pahina kapag lumang state pa rin ang nakikita ng wallet indicator.

### Bakit hinihiling na mag-sign ng message para mag-link ng wallet?

Pinapatunayan ng pag-sign sa one-time message na kontrolado mo ang wallet address. **Hindi ito transaksyon**, walang inililipat na pondo, at walang network fee.

### Nag-sign na ako ng attestation pero Pending pa rin

May sandaling bago mag-confirm ang mga transaksyon sa Stellar, at vine-verify ng backend ang transaksyon sa Horizon bago ito iimbak bilang confirmed. Kapag naantala ang signing attempt, gamitin ang pending-attestation notice para i-resume o i-discard ito. Huwag paulit-ulit na i-submit ang parehong report habang pending pa ito.

### Nabigo ang attestation ko

I-expand ang failed row sa [Transactions](/docs/fil/transactions/) para basahin ang error. Karaniwang dahilan: mali ang network ng wallet, tinanggihan ang signature, hindi tinawag ng transaksyon ang inaasahang contract function, o na-attest na ang report digest. Kapag nagbago ang report mula noong huling proof, i-attest ang bagong bersyon bilang revision.

### Bakit wala pang transaction hash?

Umiiral lang ang transaction hash pagkatapos ma-submit sa Stellar ang signed attestation. Bago iyon, maaaring magpakita ang app ng signing o verification state.

### Sinasabing "not found" ng proof verifier

- Tiyaking kumpleto ang na-paste na **64-character** value.
- Tiyaking pareho ang napiling **network** (Testnet para sa prototype na ito) sa network na ginamit noong na-attest ang report.
- Suriin kung nabibilang ang digest sa kasalukuyang bersyon ng report. Pagkatapos ng edit, kailangan ng bagong attestation ang bagong digest.
- Kung sinusundan mo ang lumang shared link, maaaring kailangan nito ang contract override parameter na kasama sa link.

## Access at account

### Sinasabing "Too many failed attempts" sa sign-in

Pansamantalang naka-rate-limit ang sign-in pagkatapos ng paulit-ulit na pagkabigo. Hintayin ang countdown sa mensahe, pagkatapos subukan muli o gamitin ang **Forgot password?**.

### Hindi ako nakatanggap ng verification message

Gamitin ang **Resend verification email** sa sign-in screen kapag lumitaw ito, o mag-resend mula sa [Settings](/docs/fil/settings/). Depende sa deployment ng prototype, maaaring hindi pa naka-configure ang transactional email; patuloy na ipapakitang unverified ang email mo sa interface hanggang makumpirma ito.

### Nawala ang label ng sidebar

Malamang nasa collapsed desktop rail ka. I-hover ang icon para makita ang label tooltip, o i-click ang maliit na chevron sa ilalim ng logo para i-expand. Maaari mo ring i-off ang **Sidebar Collapse** sa [Settings](/docs/fil/settings/).

## Climate Intelligence

### Bakit tumatahimik o bumabalik sa rules ang assistant?

Grounded assistant ang Climate Intelligence na sumasagot mula sa snapshot at stored reports ng napiling LGU. Tumatahimik ito sa mga tanong na hindi masasagot mula sa data — tulad ng hourly o air temperature, weather forecasts, cooling/cost estimates, health o legal advice, canopy sa labas ng 2019–2026, o mga lugar sa labas ng supported na NCR at Oriental Mindoro LGUs — sa halip na manghula. Kapag hindi naka-configure ang Gemini, over quota, o hindi pumasa sa validation ang output, ang deterministic rules engine ang sumasagot; nakikita ang source badge at fallback reason sa bawat sagot. Hindi supported ang attachments at images. Tingnan ang [Climate Intelligence](/docs/fil/climate-intelligence/) para sa detalye.

## Hindi pa rin maayos?

Kapag may mukhang mali, tandaan ang pahina, lungsod, snapshot period (o report ID), eksaktong mensahe sa screen, at kung may naka-connect na wallet. Malaking tulong ang impormasyong iyon para masubaybayan ang isyu.
