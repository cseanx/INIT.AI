# INIT.AI User Guide (`www.initai.site/docs`)

The public user manual for INIT.AI, built with [Astro Starlight](https://starlight.astro.build/). It is a static site with its own pages, search index, and styling, separate from the existing `docs/` evidence folder.

The canonical guide URL is **https://www.initai.site/docs/**. The main app's Vercel build embeds `docs-site/dist` into `dist/docs` using `scripts/embed-docs.mjs`; the legacy `docs.initai.site` project redirects to the `/docs` path.

## Local development

From the repository root:

```bash
npm run docs:dev       # http://localhost:4321/docs/
npm run docs:build     # production build -> docs-site/dist (base /docs)
npm run docs:preview   # preview the production build
npm run build:full     # app build + embedded docs under dist/docs
```

Or from this folder:

```bash
npm install
npm run dev
```

`astro.config.mjs` sets `site: https://www.initai.site` and `base: /docs`. Internal guide links are authored under `/docs/...` so they resolve correctly under the main domain.

## Editing content

- Pages live in `src/content/docs/`. Navigation groups are defined in `astro.config.mjs`.
- The site is bilingual: English is the default locale at `/docs/`, and Filipino translations live in `src/content/docs/fil/` at `/docs/fil/`. UI strings are in `src/content/i18n/fil.json`, and sidebar labels are translated in `astro.config.mjs`.
- Screenshots live in `src/assets/screenshots/` and are imported through relative Markdown paths. The home hero uses `public/assets/hero-dashboard.webp`.
- The visual theme lives in `src/styles/custom.css`.
- `src/components/` holds small Starlight overrides for the header brand (`SiteTitle.astro`), app/GitHub links (`SocialIcons.astro`), and home/404 hero (`Hero.astro`).
- Search is generated at build time by Pagefind; no external search account is needed.

## Deployment on Vercel

The main `www.initai.site` Vercel project builds and embeds this guide; no separate docs deployment is required for the canonical URL. Root `vercel.json` runs `scripts/embed-docs.mjs`, which builds this guide with `base: /docs` and copies the output into `dist/docs`.

The existing separate `docs-site` Vercel project (`init-ai-docs`) is retained only to redirect the legacy `docs.initai.site` domain to `https://www.initai.site/docs/...`.

## Scope and editorial rules

- Write for LGU staff using the product, not only for developers.
- Match the real UI and current prototype status. Do not describe unavailable data or unreleased features as live.
- Keep the terminology honest: **wallet-submitted attestation**, **Stellar Testnet**, **Quezon City pilot**, **prototype module**.
- Never copy internal documents (SOW, project brief, proposals) into this site. Only publish user-facing guidance and approved screenshots.
- Refresh screenshots when navigation or page layouts change.
