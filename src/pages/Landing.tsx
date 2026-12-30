import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { USER_GUIDE_URL } from '../links';
import {
    DEFAULT_SEO_DESCRIPTION,
    DEFAULT_SEO_TITLE,
    INDEX_ROBOTS,
    usePageSeo,
} from '../hooks/usePageSeo';

const API_DOCS_URL = 'https://api.initai.site/docs';
const GITHUB_URL = 'https://github.com/cseanx/INIT.AI';

const FEATURES = [
    {
        icon: 'fa-earth-americas',
        title: 'Heat Map',
        body: 'NASA GIBS MODIS Aqua daily and 8-day land-surface temperature over Metro Manila and Oriental Mindoro barangays, with a fixed 28–42°C scale, day/night and cadence controls, and inspector readings.',
    },
    {
        icon: 'fa-location-dot',
        title: 'Hotspot ranking',
        body: 'Rank barangays by p90 land-surface temperature, residents exposed from WorldPop 2020, and canopy cover using city-relative severity thresholds.',
    },
    {
        icon: 'fa-tree',
        title: 'Canopy analysis',
        body: 'ESA WorldCover 2021 tree cover plus a 2019–2026 Sentinel-2 dry-season canopy proxy explorer, with validation, method, and caveats shown in context.',
    },
    {
        icon: 'fa-seedling',
        title: 'Mitigation planning',
        body: 'Rule-based cooling actions from measured heat and canopy data, plus tracked planned, in-progress, and completed interventions with budgets and owners.',
    },
    {
        icon: 'fa-wand-magic-sparkles',
        title: 'Climate Intelligence',
        body: 'A grounded assistant that answers from NCR and Oriental Mindoro snapshots with citations, conversation history, report and barangay mentions, and explicit out-of-scope refusals.',
    },
    {
        icon: 'fa-file-lines',
        title: 'Verifiable reports',
        body: 'Compose reports from pinned snapshots, export or print receipts, and record wallet-submitted SHA-256 attestations with revision history on Stellar Testnet.',
    },
];

const DATA_SOURCES = [
    'NASA MODIS Aqua MYD11A2 8-day daytime land-surface temperature with QC_Day clear-sky filtering; p90 per barangay on PSA/NAMRIA boundaries.',
    'ESA WorldCover 2021 land cover and a 2019–2026 Sentinel-2 dry-season canopy proxy with published validation caveats.',
    'WorldPop 2020 population exposure grouped by barangay heat severity.',
    'Stellar Testnet Soroban contract recording wallet-submitted report digests, submitter, ledger time, and optional previous hash.',
];

const LIMITS = [
    'The live pilot covers the 17 LGUs of Metro Manila (NCR) and 15 LGUs of Oriental Mindoro (2,141 barangays total); Quezon City is the primary demo dataset. Other regions are future work.',
    'A 1 km MODIS pixel is not a barangay sensor. Clear-sky coverage varies, and severity thresholds are city-relative quantiles, not an absolute standard.',
    'Cooling impact and cooling-per-peso are not modeled. Tracked mitigation projects are entered records, not verified outcomes.',
    'A wallet-submitted attestation proves a digest existed at a ledger time. It does not certify the science or represent official LGU certification.',
    'The live deployment runs on Stellar Testnet. No Mainnet contract, production audit, or official endorsement is claimed.',
];

const ROLES = [
    {
        icon: 'fa-user-tie',
        title: 'LGU Administrators',
        body: 'Read the citywide heat briefing, compare hotspots, review reports, and check which proofs are current before sharing them.',
    },
    {
        icon: 'fa-chart-line',
        title: 'Climate Analysts',
        body: 'Compose reports from pinned snapshots, explore canopy and heat trends, ask grounded questions, and attest exact report versions.',
    },
    {
        icon: 'fa-person-walking',
        title: 'Field Coordinators',
        body: 'Look up barangay conditions, exposure, and mitigation context on any screen and verify shared proof links in the field.',
    },
];

const FAQS = [
    {
        question: 'What is INIT.AI?',
        answer: 'INIT.AI is an urban intelligence platform for Philippine local government units. It combines satellite-derived land-surface temperature, tree canopy, and population exposure data with mitigation planning, grounded climate Q&A, and reports whose integrity can be independently checked.',
    },
    {
        question: 'Which cities are covered by INIT.AI?',
        answer: 'The live pilot covers all 17 LGUs of Metro Manila (the National Capital Region) and all 15 LGUs of Oriental Mindoro, with Quezon City as the primary demo dataset. Other regions are not yet included.',
    },
    {
        question: 'What data sources does INIT.AI use?',
        answer: 'INIT.AI uses NASA MODIS Aqua MYD11A2 8-day land-surface temperature, ESA WorldCover 2021 land cover, a 2019–2026 Sentinel-2 canopy proxy, WorldPop 2020 population, and PSA/NAMRIA barangay boundaries.',
    },
    {
        question: 'Does a Stellar attestation prove the report is accurate or officially certified?',
        answer: 'No. A wallet-submitted attestation proves a specific report digest was recorded by a wallet at a ledger time and can be checked against its revision chain. It does not certify the science or represent LGU endorsement.',
    },
    {
        question: 'How can I verify an INIT.AI report?',
        answer: 'Open https://www.initai.site/verify and paste a report digest, Stellar transaction hash, proof link, Stellar Expert URL, or proof receipt file. The verifier performs a Soroban verify(hash) readback on Stellar Testnet.',
    },
    {
        question: 'Is INIT.AI live on Stellar Mainnet?',
        answer: 'No. The live deployment runs on Stellar Testnet with a prototype contract. No Mainnet contract or production audit is claimed.',
    },
];

const NAV_LINK_CLASSES =
    'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-[#ddd] transition hover:bg-white/8 hover:text-white';
const PRIMARY_CTA_CLASSES =
    'report-cta inline-flex min-h-11 items-center justify-center gap-2 rounded-[14px] border-none px-5 text-[13px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(var(--accent-glow),.42)]';
const SECONDARY_CTA_CLASSES =
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-[14px] border border-white/12 bg-white/[.05] px-5 text-[13px] font-semibold text-white transition duration-200 hover:bg-white/10';
const SECTION_CARD_CLASSES =
    'rounded-[22px] border border-white/8 bg-white/[.04] p-5 backdrop-blur-xl sm:p-6';

export default function Landing() {
    const { user, loading } = useAuth();

    usePageSeo({
        title: DEFAULT_SEO_TITLE,
        description: DEFAULT_SEO_DESCRIPTION,
        path: '/',
        robots: INDEX_ROBOTS,
    });

    if (!loading && user) {
        return <Navigate to="/dashboard" replace />;
    }

    return (
        <div className="background fixed inset-0 overflow-y-auto">
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.03)_1px,transparent_1px)] bg-[size:50px_50px]"
            ></div>
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-24 top-[-140px] h-[620px] w-[620px] rounded-full bg-[rgba(var(--accent-glow),.2)] blur-[120px]"
            ></div>
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-[220px] -right-[120px] h-[620px] w-[620px] rounded-full bg-[rgba(var(--accent-glow),.12)] blur-[120px]"
            ></div>

            <a href="#main-content" className="skip-link">
                Skip to main content
            </a>

            <div className="relative z-10 mx-auto w-full max-w-[1120px] px-4 pb-8 pt-5 sm:px-6 sm:pb-12 sm:pt-7">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <Link
                        to="/"
                        className="flex min-w-0 items-center gap-3 rounded-[16px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
                        aria-label="INIT.AI home"
                    >
                        <span className="logo-circle flex h-12 w-12 shrink-0 items-center justify-center">
                            <img
                                src="/assets/images/logo.svg"
                                alt=""
                                width={48}
                                height={48}
                                className="h-full w-full object-contain drop-shadow-[0_0_14px_rgba(var(--accent-glow),.35)]"
                            />
                        </span>
                        <span className="min-w-0">
                            <span className="block text-[17px] font-bold leading-none">
                                INIT.AI
                            </span>
                            <span className="mt-1 block text-[12px] text-[#999]">
                                Urban Intelligence Platform
                            </span>
                        </span>
                    </Link>

                    <nav
                        aria-label="Public navigation"
                        className="flex flex-wrap items-center gap-1"
                    >
                        <Link to="/verify" className={NAV_LINK_CLASSES}>
                            Verify a proof
                        </Link>
                        <a
                            href={USER_GUIDE_URL}
                            target="_blank"
                            rel="noreferrer"
                            className={NAV_LINK_CLASSES}
                        >
                            User guide
                            <i
                                className="fa-solid fa-arrow-up-right-from-square text-[10px] opacity-70"
                                aria-hidden="true"
                            ></i>
                        </a>
                        <Link to="/login" className={`${PRIMARY_CTA_CLASSES} ml-1`}>
                            Sign in
                        </Link>
                    </nav>
                </header>

                <main id="main-content">
                    <section className="mt-10 grid items-center gap-8 lg:mt-16 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-12">
                        <div>
                            <h1 className="text-[36px] font-bold leading-[1.04] tracking-[-.025em] sm:text-[48px]">
                                Urban heat intelligence for{' '}
                                <span className="text-accent">Philippine cities</span>.
                            </h1>
                            <p className="mt-4 max-w-[62ch] text-[15px] leading-relaxed text-[#bbb]">
                                INIT.AI turns NASA MODIS land-surface temperature,
                                ESA canopy data, and WorldPop exposure into
                                barangay-level heat maps, mitigation plans, and
                                reports whose integrity can be independently
                                checked on Stellar.
                            </p>
                            <div className="mt-6 flex flex-wrap gap-3">
                                <Link to="/login" className={PRIMARY_CTA_CLASSES}>
                                    Sign in to workspace
                                    <i
                                        className="fa-solid fa-arrow-right text-[11px]"
                                        aria-hidden="true"
                                    ></i>
                                </Link>
                                <Link to="/verify" className={SECONDARY_CTA_CLASSES}>
                                    <i
                                        className="fa-solid fa-shield-halved text-[12px] text-accent"
                                        aria-hidden="true"
                                    ></i>
                                    Verify a report proof
                                </Link>
                            </div>
                            <p className="mt-4 max-w-[62ch] text-[12px] leading-relaxed text-[#999]">
                                NCR + Oriental Mindoro pilot: 32 LGUs,
                                2,141 barangays · Quezon City demo dataset ·
                                Wallet-submitted attestations on Stellar Testnet.
                            </p>
                        </div>

                        <figure className="min-w-0">
                            <div className="rounded-[22px] border border-white/10 bg-white/[.04] p-2 shadow-[0_20px_60px_rgba(0,0,0,.35)] backdrop-blur-2xl">
                                <img
                                    src="/assets/images/preview_image.png"
                                    alt="INIT.AI dashboard showing the Quezon City heat briefing, p90 temperature, priority hotspots, and canopy-versus-heat chart"
                                    width={1200}
                                    height={630}
                                    loading="eager"
                                    decoding="async"
                                    className="aspect-[1200/630] w-full rounded-[16px] border border-white/8 object-cover"
                                />
                            </div>
                            <figcaption className="mt-3 text-[12px] leading-relaxed text-[#999]">
                                Quezon City heat briefing: MODIS land-surface
                                temperature, canopy proxy, and priority hotspots
                                from real pilot snapshots.
                            </figcaption>
                        </figure>
                    </section>

                    <section className="mt-14 sm:mt-20" aria-labelledby="features-title">
                        <h2
                            id="features-title"
                            className="text-[26px] font-bold leading-tight tracking-[-.02em] sm:text-[32px]"
                        >
                            What INIT.AI does
                        </h2>
                        <p className="mt-3 max-w-[68ch] text-[14px] leading-relaxed text-[#bbb]">
                            One workspace for the full local climate loop: see
                            where heat concentrates, understand the drivers,
                            decide what to do, and publish evidence that others
                            can re-check.
                        </p>
                        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {FEATURES.map((feature) => (
                                <article key={feature.title} className={SECTION_CARD_CLASSES}>
                                    <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[rgba(var(--accent-glow),.14)] text-[15px] text-accent">
                                        <i
                                            className={`fa-solid ${feature.icon}`}
                                            aria-hidden="true"
                                        ></i>
                                    </span>
                                    <h3 className="mt-3 text-[16px] font-semibold">
                                        {feature.title}
                                    </h3>
                                    <p className="mt-2 text-[13px] leading-relaxed text-[#bbb]">
                                        {feature.body}
                                    </p>
                                </article>
                            ))}
                        </div>
                    </section>

                    <section className="mt-14 sm:mt-20" aria-labelledby="verification-title">
                        <div className={`${SECTION_CARD_CLASSES} sm:p-8`}>
                            <h2
                                id="verification-title"
                                className="text-[26px] font-bold leading-tight tracking-[-.02em] sm:text-[30px]"
                            >
                                Verifiable reports, without overclaiming
                            </h2>
                            <p className="mt-3 max-w-[68ch] text-[14px] leading-relaxed text-[#bbb]">
                                Reports are hashed from their canonical payload
                                and may be attested by a wallet on Stellar
                                Testnet. Anyone can re-run the check — no login
                                required.
                            </p>
                            <ol className="mt-6 grid gap-4 md:grid-cols-3">
                                {[
                                    {
                                        step: '1',
                                        title: 'Hash the report',
                                        body: 'INIT.AI computes a SHA-256 digest from the canonical report payload, including its pinned snapshot provenance.',
                                    },
                                    {
                                        step: '2',
                                        title: 'Sign and submit',
                                        body: 'A Stellar wallet signs the attestation transaction. The Soroban registry stores the digest, submitter, time, and optional previous hash.',
                                    },
                                    {
                                        step: '3',
                                        title: 'Verify independently',
                                        body: 'Paste a digest, transaction hash, or receipt at /verify to run a verify(hash) readback against Stellar Testnet.',
                                    },
                                ].map((item) => (
                                    <li
                                        key={item.step}
                                        className="rounded-[16px] border border-white/8 bg-white/[.03] p-4"
                                    >
                                        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[rgba(var(--accent-glow),.35)] bg-[rgba(var(--accent-glow),.12)] text-[12px] font-semibold tabular-nums text-accent">
                                            {item.step}
                                        </span>
                                        <h3 className="mt-3 text-[15px] font-semibold">
                                            {item.title}
                                        </h3>
                                        <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#bbb]">
                                            {item.body}
                                        </p>
                                    </li>
                                ))}
                            </ol>
                            <p className="mt-5 flex items-start gap-2 rounded-[14px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 p-3 text-[12.5px] leading-relaxed text-[#ffb03a]">
                                <i
                                    className="fa-solid fa-circle-info mt-0.5 text-[12px]"
                                    aria-hidden="true"
                                ></i>
                                <span>
                                    The chain proves existence, not truth. An
                                    attestation proves a wallet submitted a
                                    digest at a time; it does not certify the
                                    science or represent LGU endorsement.
                                </span>
                            </p>
                            <div className="mt-5 flex flex-wrap gap-3">
                                <Link to="/verify" className={SECONDARY_CTA_CLASSES}>
                                    Open the public verifier
                                </Link>
                                <a
                                    href={`${USER_GUIDE_URL}/verify-a-proof/`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={NAV_LINK_CLASSES}
                                >
                                    Read how verification works
                                    <i
                                        className="fa-solid fa-arrow-up-right-from-square text-[10px] opacity-70"
                                        aria-hidden="true"
                                    ></i>
                                </a>
                            </div>
                        </div>
                    </section>

                    <section className="mt-14 sm:mt-20" aria-labelledby="data-title">
                        <h2
                            id="data-title"
                            className="text-[26px] font-bold leading-tight tracking-[-.02em] sm:text-[32px]"
                        >
                            Data, coverage, and honest limits
                        </h2>
                        <p className="mt-3 max-w-[68ch] text-[14px] leading-relaxed text-[#bbb]">
                            Every claim in INIT.AI traces to a dataset, report,
                            or ledger entry — and the gaps are stated plainly.
                        </p>
                        <div className="mt-6 grid gap-4 lg:grid-cols-2">
                            <article className={SECTION_CARD_CLASSES}>
                                <h3 className="text-[16px] font-semibold">
                                    Satellite data and coverage
                                </h3>
                                <ul className="mt-3 space-y-2.5">
                                    {DATA_SOURCES.map((item) => (
                                        <li
                                            key={item}
                                            className="flex items-start gap-2 text-[13px] leading-relaxed text-[#bbb]"
                                        >
                                            <i
                                                className="fa-solid fa-satellite mt-0.5 text-[12px] text-accent"
                                                aria-hidden="true"
                                            ></i>
                                            <span>{item}</span>
                                        </li>
                                    ))}
                                </ul>
                            </article>
                            <article className={SECTION_CARD_CLASSES}>
                                <h3 className="text-[16px] font-semibold">
                                    What INIT.AI does not claim
                                </h3>
                                <ul className="mt-3 space-y-2.5">
                                    {LIMITS.map((item) => (
                                        <li
                                            key={item}
                                            className="flex items-start gap-2 text-[13px] leading-relaxed text-[#bbb]"
                                        >
                                            <i
                                                className="fa-solid fa-circle-exclamation mt-0.5 text-[12px] text-[#ffb03a]"
                                                aria-hidden="true"
                                            ></i>
                                            <span>{item}</span>
                                        </li>
                                    ))}
                                </ul>
                            </article>
                        </div>
                    </section>

                    <section className="mt-14 sm:mt-20" aria-labelledby="roles-title">
                        <h2
                            id="roles-title"
                            className="text-[26px] font-bold leading-tight tracking-[-.02em] sm:text-[32px]"
                        >
                            Built for LGU teams
                        </h2>
                        <div className="mt-6 grid gap-4 md:grid-cols-3">
                            {ROLES.map((role) => (
                                <article key={role.title} className={SECTION_CARD_CLASSES}>
                                    <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-white/[.06] text-[14px] text-[#ddd]">
                                        <i
                                            className={`fa-solid ${role.icon}`}
                                            aria-hidden="true"
                                        ></i>
                                    </span>
                                    <h3 className="mt-3 text-[15px] font-semibold">
                                        {role.title}
                                    </h3>
                                    <p className="mt-2 text-[13px] leading-relaxed text-[#bbb]">
                                        {role.body}
                                    </p>
                                </article>
                            ))}
                        </div>
                    </section>

                    <section className="mt-14 sm:mt-20" aria-labelledby="faq-title">
                        <h2
                            id="faq-title"
                            className="text-[26px] font-bold leading-tight tracking-[-.02em] sm:text-[32px]"
                        >
                            Frequently asked questions
                        </h2>
                        <div className={`${SECTION_CARD_CLASSES} mt-6 sm:p-8`}>
                            <dl className="grid gap-x-8 gap-y-5 md:grid-cols-2">
                                {FAQS.map((faq) => (
                                    <div key={faq.question}>
                                        <dt className="text-[14px] font-semibold leading-snug">
                                            {faq.question}
                                        </dt>
                                        <dd className="mt-1.5 text-[13px] leading-relaxed text-[#bbb]">
                                            {faq.answer}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </div>
                    </section>

                    <section className="mt-14 overflow-hidden rounded-[24px] border border-[rgba(var(--accent-glow),.3)] bg-[rgba(var(--accent-glow),.1)] p-6 sm:mt-20 sm:p-8">
                        <div className="flex flex-wrap items-center justify-between gap-5">
                            <div>
                                <h2 className="text-[24px] font-bold leading-tight tracking-[-.02em] sm:text-[28px]">
                                    Start with the NCR and Oriental Mindoro pilot
                                </h2>
                                <p className="mt-2 max-w-[62ch] text-[13.5px] leading-relaxed text-[#bbb]">
                                    Sign in to explore Quezon City, Calapan
                                    City, and other pilot LGUs' heat and canopy
                                    data, or check a report proof without an account.
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-3">
                                <Link to="/login" className={PRIMARY_CTA_CLASSES}>
                                    Sign in
                                </Link>
                                <Link to="/verify" className={SECONDARY_CTA_CLASSES}>
                                    Verify a proof
                                </Link>
                            </div>
                        </div>
                    </section>
                </main>

                <footer className="mt-12 border-t border-white/8 pt-6 sm:mt-16">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-[12px] leading-relaxed text-[#999]">
                            INIT.AI — Urban Intelligence Platform · Stellar
                            Testnet prototype · Wallet-submitted attestations,
                            not LGU certification.
                        </p>
                        <nav
                            aria-label="Resources"
                            className="flex flex-wrap gap-x-4 gap-y-2 text-[12.5px]"
                        >
                            <Link to="/verify" className="text-accent hover:underline">
                                Public verifier
                            </Link>
                            <a
                                href={USER_GUIDE_URL}
                                target="_blank"
                                rel="noreferrer"
                                className="text-accent hover:underline"
                            >
                                User guide
                            </a>
                            <a
                                href={API_DOCS_URL}
                                target="_blank"
                                rel="noreferrer"
                                className="text-accent hover:underline"
                            >
                                API docs
                            </a>
                            <a
                                href={GITHUB_URL}
                                target="_blank"
                                rel="noreferrer"
                                className="text-accent hover:underline"
                            >
                                GitHub
                            </a>
                        </nav>
                    </div>
                </footer>
            </div>
        </div>
    );
}
