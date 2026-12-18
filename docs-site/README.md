# INIT.AI User Guide (`docs.initai.site`)

The public user manual for INIT.AI, built with [Astro Starlight](https://starlight.astro.build/). It is a static site with its own pages, search index, and styling, separate from the existing `docs/` evidence folder.

## Local development

From the repository root:

```bash
npm run docs:dev       # http://localhost:4321
npm run docs:build     # production build -> docs-site/dist
npm run docs:preview   # preview the production build
```

Or from this folder:

```bash
npm install
npm run dev
```

## Editing content

- Pages live in `src/content/docs/`. Navigation groups are defined in `astro.config.mjs`.
- The site is bilingual: English is the default locale at `/`, and Filipino translations live in `src/content/docs/fil/` at `/fil/`. UI strings are in `src/content/i18n/fil.json`, and sidebar labels are translated in `astro.config.mjs`.
- Screenshots live in `src/assets/screenshots/` and are imported through relative Markdown paths. The home hero uses `public/assets/hero-dashboard.webp`.
- The visual theme lives in `src/styles/custom.css`.
- `src/components/` holds small Starlight overrides for the header brand (`SiteTitle.astro`), app/GitHub links (`SocialIcons.astro`), and home/404 hero (`Hero.astro`).
- Search is generated at build time by Pagefind; no external search account is needed.

## Deployment on Vercel

Create a **new** Vercel project from this repository, separate from the main app:

| Setting | Value |
| --- | --- |
| Project name | `init-ai-docs` (or similar) |
| Root directory | `docs-site` |
| Framework preset | Astro |
| Build command | `npm run build` |
| Output directory | `dist` |
| Install command | `npm install` |

`vercel.json` in this folder repeats the build and output settings.

After the first deployment succeeds:

1. Open the project's **Domains** settings.
2. Add `docs.initai.site`.
3. Follow Vercel's verification if prompted. `initai.site` is already on Vercel nameservers and `docs.initai.site` resolves to Vercel, so no DNS record usually needs to be created. If Vercel reports the domain is already attached to another project, remove it there first.
4. HTTPS is issued automatically.

Once live, the main app's `/docs` and `/docs/*` paths redirect to `https://docs.initai.site` (see the root `vercel.json`).

## Scope and editorial rules

- Write for LGU staff using the product, not only for developers.
- Match the real UI and current prototype status. Do not describe unavailable data or unreleased features as live.
- Keep the terminology honest: **wallet-submitted attestation**, **Stellar Testnet**, **Quezon City pilot**, **prototype module**.
- Never copy internal documents (SOW, project brief, proposals) into this site. Only publish user-facing guidance and approved screenshots.
- Refresh screenshots when navigation or page layouts change.
