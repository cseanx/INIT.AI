// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// https://astro.build/config
export default defineConfig({
    site: 'https://www.initai.site',
    base: '/docs',
    integrations: [
        starlight({
            title: 'INIT.AI',
            description:
                'User guide for INIT.AI — urban heat intelligence, mitigation planning, and verifiable reports for Philippine cities.',
            defaultLocale: 'root',
            locales: {
                root: { label: 'English', lang: 'en' },
                fil: { label: 'Filipino', lang: 'fil' },
            },
            logo: {
                src: './src/assets/logo.svg',
                alt: 'INIT.AI',
            },
            favicon: '/favicon.svg',
            customCss: ['./src/styles/custom.css'],
            components: {
                SiteTitle: './src/components/SiteTitle.astro',
                SocialIcons: './src/components/SocialIcons.astro',
                Hero: './src/components/Hero.astro',
            },
            head: [
                {
                    tag: 'link',
                    attrs: { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
                },
                {
                    tag: 'link',
                    attrs: {
                        rel: 'preconnect',
                        href: 'https://fonts.gstatic.com',
                        crossorigin: true,
                    },
                },
                {
                    tag: 'link',
                    attrs: {
                        rel: 'stylesheet',
                        href: 'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&display=swap',
                    },
                },
                { tag: 'meta', attrs: { name: 'theme-color', content: '#0a0a0c' } },
            ],
            sidebar: [
                {
                    label: 'Start here',
                    translations: { fil: 'Magsimula rito' },
                    items: [
                        {
                            label: 'Welcome',
                            translations: { fil: 'Panimula' },
                            slug: 'index',
                        },
                        {
                            label: 'Quick start',
                            translations: { fil: 'Mabilisang simula' },
                            slug: 'getting-started',
                        },
                        {
                            label: 'Workspace basics',
                            translations: { fil: 'Mga pangunahing kaalaman' },
                            slug: 'workspace-basics',
                        },
                        {
                            label: 'Demo roles & access',
                            translations: { fil: 'Mga demo role at pag-access' },
                            slug: 'roles-and-demo',
                        },
                    ],
                },
                {
                    label: 'Workspace guide',
                    translations: { fil: 'Gabay sa workspace' },
                    items: [
                        { label: 'Dashboard', slug: 'dashboard' },
                        { label: 'Heat Map', slug: 'heat-map' },
                        { label: 'Hotspots', slug: 'hotspots' },
                        { label: 'Canopy Analysis', slug: 'canopy-analysis' },
                        { label: 'Mitigation', slug: 'mitigation' },
                        { label: 'Climate Intelligence', slug: 'climate-intelligence' },
                        { label: 'Reports', slug: 'reports' },
                        {
                            label: 'Wallets & verification',
                            translations: { fil: 'Mga wallet at verification' },
                            slug: 'wallets-and-verification',
                        },
                        { label: 'Transactions', slug: 'transactions' },
                        { label: 'Settings', slug: 'settings' },
                    ],
                },
                {
                    label: 'Trust & data',
                    translations: { fil: 'Pagtiwala at data' },
                    items: [
                        {
                            label: 'Verify a proof',
                            translations: { fil: 'I-verify ang proof' },
                            slug: 'verify-a-proof',
                        },
                        {
                            label: 'Data sources & limits',
                            translations: { fil: 'Mga source at limitasyon' },
                            slug: 'data-and-limits',
                        },
                    ],
                },
                {
                    label: 'Help',
                    translations: { fil: 'Tulong' },
                    items: [
                        {
                            label: 'Troubleshooting & FAQ',
                            translations: { fil: 'Pag-troubleshoot at FAQ' },
                            slug: 'troubleshooting',
                        },
                        {
                            label: 'Glossary',
                            translations: { fil: 'Talasalitaan' },
                            slug: 'glossary',
                        },
                    ],
                },
            ],
        }),
    ],
});
