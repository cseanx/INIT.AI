import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { USER_GUIDE_URL } from '../links';
import {
    DEFAULT_SEO_DESCRIPTION,
    DEFAULT_SEO_TITLE,
    INDEX_ROBOTS,
    usePageSeo,
} from '../hooks/usePageSeo';
import Card from '../components/common/Card';
import { atlasColorAt, atlasGradientCss } from '../utils/atlas';
import {
    LANDING_QC,
    type LandingBarangay,
    type LandingSeverity,
} from './landingQcData';
import './Landing.css';

const API_DOCS_URL = 'https://api.initai.site/docs';
const GITHUB_URL = 'https://github.com/cseanx/INIT.AI';
const SOROBAN_CONTRACT =
    'CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3';

type LayerKey = 'heat' | 'canopy' | 'priority';

const LAYERS: Array<{
    key: LayerKey;
    label: string;
    representative: string;
}> = [
    { key: 'heat', label: 'Heat field', representative: 'Santo Domingo' },
    { key: 'canopy', label: 'Canopy change', representative: 'Old Capitol Site' },
    { key: 'priority', label: 'Priority zones', representative: 'Lourdes' },
];

const HEAT_FILLS: Record<'critical' | 'high' | 'moderate' | 'none', string> = {
    critical: '#ff2d55',
    high: '#ff8c42',
    moderate: 'rgba(255, 210, 63, .82)',
    none: '#2d2b33',
};

const LEGENDS: Record<
    LayerKey,
    Array<{ label: string; color?: string; gradient?: string }>
> = {
    heat: [
        { label: 'Critical', color: '#ff2d55' },
        { label: 'High', color: '#ff8c42' },
        { label: 'Moderate', color: 'rgba(255, 210, 63, .85)' },
        { label: 'Below threshold', color: '#2d2b33' },
    ],
    canopy: [{ label: 'Canopy proxy cover · 0–60%', gradient: atlasGradientCss('canopy') }],
    priority: [
        { label: 'Priority hotspot', color: '#ff2d55' },
        { label: 'Other active hotspot', color: 'rgba(255, 140, 66, .72)' },
        { label: 'Below threshold', color: '#2d2b33' },
    ],
};

const SOURCES = [
    {
        name: 'NASA MODIS Aqua',
        detail: '8-day daytime land-surface temperature, QC_Day clear-sky filtering; p90 per barangay.',
    },
    {
        name: 'ESA WorldCover 2021',
        detail: 'Land-cover reference for tree cover and built-up shares.',
    },
    {
        name: 'Sentinel-2 L2A',
        detail: '2019–2026 dry-season canopy proxy at 40 m, with validation caveats in context.',
    },
    {
        name: 'WorldPop 2020',
        detail: 'Population exposure grouped by barangay heat severity.',
    },
    {
        name: 'PSA/NAMRIA',
        detail: 'Barangay boundary polygons for Metro Manila and Oriental Mindoro.',
    },
    {
        name: 'Stellar Testnet',
        detail: 'Soroban registry for wallet-submitted report digests.',
    },
];

const MODULES = [
    {
        title: 'Heat Map',
        body: 'NASA GIBS MODIS Aqua daily and 8-day land-surface temperature over Metro Manila and Oriental Mindoro barangays, on a fixed 28–42°C scale with day/night and cadence controls and an inspector reading.',
        meta: 'MODIS Aqua · 1 km · 28–42°C',
    },
    {
        title: 'Hotspot ranking',
        body: 'Rank barangays by p90 land-surface temperature, WorldPop 2020 residents exposed, and canopy cover using city-relative severity thresholds.',
        meta: 'p90 LST · WorldPop 2020 · city quantiles',
    },
    {
        title: 'Canopy analysis',
        body: 'ESA WorldCover 2021 tree cover plus a 2019–2026 Sentinel-2 dry-season canopy proxy explorer, with validation, method, and caveats shown in context.',
        meta: 'WorldCover · Sentinel-2 · 40 m',
    },
    {
        title: 'Mitigation planning',
        body: 'Rule-based cooling actions from measured heat and canopy data, plus tracked planned, in-progress, and completed interventions with budgets, dates, and owners.',
        meta: 'Action rules · tracked projects',
    },
    {
        title: 'Climate Intelligence',
        body: 'A grounded assistant that answers from NCR and Oriental Mindoro snapshots with citations, conversation history, report and barangay mentions, and explicit out-of-scope refusals.',
        meta: 'Grounded Q&A · citations · refusals',
    },
    {
        title: 'Verifiable reports',
        body: 'Compose reports from pinned snapshots, export or print receipts, and record wallet-submitted SHA-256 attestations with revision history on Stellar Testnet.',
        meta: 'SHA-256 · Stellar Testnet · Soroban',
    },
];

const LIMITS = [
    {
        label: 'Coverage',
        text: 'The live pilot covers the 17 LGUs of Metro Manila (NCR) and 15 LGUs of Oriental Mindoro (2,141 barangays total); Quezon City is the primary demo dataset. Other regions are future work.',
    },
    {
        label: 'Scale',
        text: 'A 1 km MODIS pixel is not a barangay sensor. Clear-sky coverage varies, and severity thresholds are city-relative quantiles, not an absolute standard.',
    },
    {
        label: 'Impact',
        text: 'Cooling impact and cooling-per-peso are not modeled. Tracked mitigation projects are entered records, not verified outcomes.',
    },
    {
        label: 'Proof',
        text: 'A wallet-submitted attestation proves a digest existed at a ledger time. It does not certify the science or represent official LGU certification.',
    },
    {
        label: 'Network',
        text: 'The live deployment runs on Stellar Testnet. No Mainnet contract, production audit, or official endorsement is claimed.',
    },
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

function severityLabel(severity: LandingSeverity): string {
    if (severity === 'critical') return 'Critical hotspot';
    if (severity === 'high') return 'High hotspot';
    if (severity === 'moderate') return 'Moderate hotspot';
    return 'Below hotspot threshold';
}

function fillForLayer(barangay: LandingBarangay, layer: LayerKey): string {
    if (layer === 'heat') {
        return HEAT_FILLS[barangay.sev ?? 'none'];
    }
    if (layer === 'canopy') {
        const t = Math.max(0, Math.min(1, (barangay.c26 ?? 0) / 60));
        return atlasColorAt('canopy', Math.pow(t, 0.68));
    }
    if (barangay.priority) return '#ff2d55';
    return barangay.sev ? 'rgba(255, 140, 66, .72)' : '#2d2b33';
}

function formatDelta(value: number | null): string {
    if (value == null) return 'Unavailable';
    const sign = value > 0 ? '+' : value < 0 ? '−' : '';
    return `${sign}${Math.abs(value).toFixed(1)} pp`;
}

function formatPeriod(start: string, end: string): string {
    const startDate = new Date(`${start}T00:00:00Z`);
    const endDate = new Date(`${end}T00:00:00Z`);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
        return `${start} → ${end}`;
    }
    const day = new Intl.DateTimeFormat('en-PH', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
    });
    return `${day.format(startDate)} – ${day.format(endDate)}, ${endDate.getUTCFullYear()}`;
}

function compactNumber(value: number | null): string {
    if (value == null) return '—';
    return value.toLocaleString('en-US');
}

export default function Landing() {
    const { user, loading } = useAuth();
    const [layer, setLayer] = useState<LayerKey>('heat');
    const [hoveredPsgc, setHoveredPsgc] = useState<string | null>(null);
    const [pinnedPsgc, setPinnedPsgc] = useState<string | null>(null);
    const [pausedByPointer, setPausedByPointer] = useState(false);
    const [autoCycle, setAutoCycle] = useState(true);
    const [reduceMotion, setReduceMotion] = useState(false);
    const [openFaq, setOpenFaq] = useState<number | null>(0);

    const byPsgc = useMemo(
        () => new Map(LANDING_QC.barangays.map((item) => [item.psgc, item])),
        [],
    );
    const byName = useMemo(
        () => new Map(LANDING_QC.barangays.map((item) => [item.name, item])),
        [],
    );
    const layerDefinition = LAYERS.find((item) => item.key === layer) ?? LAYERS[0];
    const selectedBarangay =
        (hoveredPsgc ? byPsgc.get(hoveredPsgc) : null) ??
        (pinnedPsgc ? byPsgc.get(pinnedPsgc) : null) ??
        byName.get(layerDefinition.representative) ??
        LANDING_QC.barangays[0];

    usePageSeo({
        title: DEFAULT_SEO_TITLE,
        description: DEFAULT_SEO_DESCRIPTION,
        path: '/',
        robots: INDEX_ROBOTS,
    });

    useEffect(() => {
        const revealItems = Array.from(
            document.querySelectorAll<HTMLElement>('.landing-root .landing-reveal'),
        );
        if (!('IntersectionObserver' in window)) {
            revealItems.forEach((item) => item.classList.add('is-inview'));
            return;
        }
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-inview');
                        observer.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
        );
        revealItems.forEach((item) => observer.observe(item));
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const media = window.matchMedia('(prefers-reduced-motion: reduce)');
        const update = () =>
            setReduceMotion(
                media.matches ||
                    document.documentElement.dataset.reduceMotion === 'true',
            );
        update();
        media.addEventListener('change', update);
        window.addEventListener('initai:reduce-motion-change', update);
        return () => {
            media.removeEventListener('change', update);
            window.removeEventListener('initai:reduce-motion-change', update);
        };
    }, []);

    useEffect(() => {
        if (reduceMotion || !autoCycle || pausedByPointer) return;
        const timer = window.setInterval(() => {
            setLayer((current) => {
                const index = LAYERS.findIndex((item) => item.key === current);
                return LAYERS[(index + 1) % LAYERS.length].key;
            });
        }, 6500);
        return () => window.clearInterval(timer);
    }, [autoCycle, pausedByPointer, reduceMotion]);

    useEffect(() => {
        setPinnedPsgc(null);
        setHoveredPsgc(null);
    }, [layer]);

    if (!loading && user) {
        return <Navigate to="/dashboard" replace />;
    }

    function selectLayer(next: LayerKey) {
        setLayer(next);
        setAutoCycle(false);
    }

    function pinBarangay(psgc: string) {
        setPinnedPsgc(psgc);
        setAutoCycle(false);
    }

    const readoutBlocks = selectedBarangay
        ? [
              {
                  label: 'Inspecting · Quezon City',
                  value: selectedBarangay.name,
                  note:
                      layer === 'heat'
                          ? selectedBarangay.driver || severityLabel(selectedBarangay.sev)
                          : layer === 'canopy'
                            ? `WorldCover 2021 reference ${selectedBarangay.tree.toFixed(1)}%`
                            : selectedBarangay.priority
                              ? 'Priority hotspot'
                              : severityLabel(selectedBarangay.sev),
              },
              layer === 'canopy'
                  ? {
                        label: 'Canopy proxy · 2026',
                        value: `${selectedBarangay.c26?.toFixed(1) ?? '—'}%`,
                        note: 'Sentinel-2 dry-season proxy',
                    }
                  : {
                        label: 'p90 surface temperature',
                        value:
                            selectedBarangay.p90 != null
                                ? `${selectedBarangay.p90.toFixed(1)}°C`
                                : '—',
                        note: severityLabel(selectedBarangay.sev),
                    },
              layer === 'canopy'
                  ? {
                        label: 'Change · 2021→2026',
                        value: formatDelta(selectedBarangay.chg),
                        note: 'Percentage points',
                    }
                  : {
                        label: 'Residents exposed',
                        value: compactNumber(selectedBarangay.pop),
                        note: 'WorldPop 2020 estimate',
                    },
          ]
        : [];

    const mapAriaLabel = selectedBarangay
        ? `${layerDefinition.label} map of Quezon City barangays from the pilot snapshot. Highlighted: ${selectedBarangay.name}, ${severityLabel(selectedBarangay.sev)}.`
        : `${layerDefinition.label} map of Quezon City barangays from the pilot snapshot.`;

    return (
        <div className="background landing-root fixed inset-0 overflow-y-auto">
            <a href="#main-content" className="skip-link">
                Skip to main content
            </a>

            <header className="landing-header">
                <div className="landing-header-inner">
                    <Link to="/" className="landing-brand" aria-label="INIT.AI home">
                        <img
                            src="/assets/images/logo.svg"
                            alt=""
                            width={44}
                            height={44}
                            className="landing-brand-mark"
                        />
                        <span className="landing-brand-copy">
                            <strong>INIT.AI</strong>
                            <span>Urban Intelligence Platform</span>
                        </span>
                    </Link>

                    <nav className="landing-nav" aria-label="Page sections">
                        <a href="#workspace">Workspace</a>
                        <a href="#proof">Proof</a>
                        <a href="#evidence">Evidence</a>
                        <a href="#faq">FAQ</a>
                    </nav>

                    <div className="landing-header-actions">
                        <Link to="/verify" className="landing-header-link">
                            Verify a proof
                        </Link>
                        <Link
                            to="/login"
                            className="report-cta landing-btn-primary landing-btn-primary--small"
                        >
                            Sign in
                            <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                        </Link>
                    </div>
                </div>
            </header>

            <main id="main-content" className="landing-main">
                <div className="landing-wrap">
                    <section className="landing-hero" aria-labelledby="landing-title">
                        <div className="landing-hero-copy">
                            <h1 id="landing-title" className="landing-title">
                                <span className="landing-title-line">
                                    <span>Heat has</span>
                                </span>
                                <span className="landing-title-line">
                                    <span>
                                        an <em>address.</em>
                                    </span>
                                </span>
                            </h1>
                            <p className="landing-lede">
                                INIT.AI turns NASA satellite heat, canopy, and
                                population data into barangay-level decisions for
                                Philippine cities — and reports whose integrity
                                anyone can re-check.
                            </p>
                            <div className="landing-actions">
                                <Link
                                    to="/login"
                                    className="report-cta landing-btn-primary"
                                >
                                    Sign in to workspace
                                    <i
                                        className="fa-solid fa-arrow-right"
                                        aria-hidden="true"
                                    ></i>
                                </Link>
                                <Link to="/verify" className="landing-btn-secondary">
                                    <i
                                        className="fa-solid fa-shield-halved"
                                        aria-hidden="true"
                                    ></i>
                                    Verify a report proof
                                </Link>
                            </div>
                            <p className="landing-hero-meta">
                                <span>Metro Manila + Oriental Mindoro pilot · 32 LGUs · 2,141 barangays</span>
                                <span>Quezon City demo dataset</span>
                                <span>Wallet-submitted attestations on Stellar Testnet</span>
                            </p>
                        </div>

                        <Card className="landing-field">
                            <div className="landing-field-head">
                                <div className="landing-field-meta">
                                    <span className="landing-snapshot-status">
                                        <span className="landing-pulse-dot" aria-hidden="true"></span>
                                        Quezon City pilot snapshot
                                    </span>
                                    <span className="landing-meta-sep" aria-hidden="true">
                                        /
                                    </span>
                                    <span>
                                        {formatPeriod(
                                            LANDING_QC.snapshot.periodStart,
                                            LANDING_QC.snapshot.periodEnd,
                                        )}
                                    </span>
                                </div>
                                <div
                                    className="landing-layer-tabs"
                                    role="group"
                                    aria-label="Map layer"
                                >
                                    {LAYERS.map((item) => (
                                        <button
                                            key={item.key}
                                            type="button"
                                            aria-pressed={layer === item.key}
                                            onClick={() => selectLayer(item.key)}
                                            className="landing-layer-tab"
                                        >
                                            {item.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div
                                className="landing-map-shell"
                                onPointerEnter={() => setPausedByPointer(true)}
                                onPointerLeave={() => {
                                    setPausedByPointer(false);
                                    setHoveredPsgc(null);
                                }}
                            >
                                <svg
                                    className="landing-map-svg"
                                    viewBox={LANDING_QC.viewBox}
                                    role="img"
                                    aria-label={mapAriaLabel}
                                >
                                    <g
                                        className="landing-map-paths"
                                        onPointerLeave={() => setHoveredPsgc(null)}
                                    >
                                        {LANDING_QC.barangays.map((barangay, index) => (
                                            <path
                                                key={barangay.psgc}
                                                d={barangay.d}
                                                className={`landing-map-path ${
                                                    selectedBarangay?.psgc === barangay.psgc
                                                        ? 'is-selected'
                                                        : ''
                                                }`}
                                                fill={fillForLayer(barangay, layer)}
                                                style={{
                                                    animationDelay: `${Math.min(
                                                        index * 6,
                                                        780,
                                                    )}ms`,
                                                }}
                                                onPointerEnter={() =>
                                                    setHoveredPsgc(barangay.psgc)
                                                }
                                                onClick={() => pinBarangay(barangay.psgc)}
                                            />
                                        ))}
                                    </g>
                                    {selectedBarangay ? (
                                        <>
                                            <path
                                                d={selectedBarangay.d}
                                                className="landing-map-outline"
                                                fill="none"
                                            />
                                            <g
                                                aria-hidden="true"
                                                transform={`translate(${selectedBarangay.cx} ${selectedBarangay.cy})`}
                                            >
                                                <circle
                                                    r="10"
                                                    className="landing-map-ping"
                                                    fill="none"
                                                    stroke="#ffffff"
                                                    strokeWidth="1"
                                                />
                                                <circle
                                                    r="3.1"
                                                    fill="#ffffff"
                                                    stroke="rgba(7,6,7,.85)"
                                                    strokeWidth="1"
                                                />
                                            </g>
                                        </>
                                    ) : null}
                                </svg>
                                <div className="landing-map-scan" aria-hidden="true" />
                            </div>

                            <div
                                className="landing-map-legend"
                                role="group"
                                aria-label="Map legend"
                            >
                                {LEGENDS[layer].map((item) =>
                                    item.gradient ? (
                                        <div
                                            key={item.label}
                                            className="landing-legend-scale"
                                        >
                                            <span>{item.label}</span>
                                            <span
                                                className="landing-legend-bar"
                                                style={{ background: item.gradient }}
                                                aria-hidden="true"
                                            ></span>
                                        </div>
                                    ) : (
                                        <span key={item.label} className="landing-legend-item">
                                            <span
                                                className="landing-legend-swatch"
                                                style={{ background: item.color }}
                                                aria-hidden="true"
                                            ></span>
                                            {item.label}
                                        </span>
                                    ),
                                )}
                                <span className="landing-map-hint">
                                    Hover or tap a barangay to inspect.
                                </span>
                            </div>

                            <div
                                className="landing-readout"
                                role="group"
                                aria-label="Selected barangay readout"
                            >
                                {readoutBlocks.map((block) => (
                                    <div key={block.label} className="landing-readout-block">
                                        <span className="landing-readout-label">
                                            {block.label}
                                        </span>
                                        <strong className="landing-readout-value">
                                            {block.value}
                                        </strong>
                                        <span className="landing-readout-note">
                                            {block.note}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    </section>
                </div>

                <div className="landing-source-band">
                    <div className="landing-wrap landing-source-inner">
                        <div className="landing-source-marquee">
                            <div className="landing-source-track">
                                {[0, 1].map((copy) => (
                                    <div
                                        key={copy}
                                        className="landing-source-group"
                                        aria-hidden={copy === 1 ? true : undefined}
                                    >
                                        {SOURCES.map((source) => (
                                            <span
                                                key={`${copy}-${source.name}`}
                                                className="landing-source-item"
                                            >
                                                {source.name}
                                            </span>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="landing-wrap">
                    <section
                        id="workspace"
                        className="landing-section landing-modules"
                        aria-labelledby="workspace-title"
                    >
                        <div className="landing-modules-intro landing-reveal">
                            <h2 id="workspace-title" className="landing-section-title">
                                One workspace, from satellite pass to public
                                record.
                            </h2>
                            <p className="landing-section-lede">
                                See where heat concentrates, understand the
                                drivers, decide what to do, and publish evidence
                                that others can re-check — without stitching six
                                tools together.
                            </p>
                            <p className="landing-modules-note">
                                Built for the full local climate loop in Metro
                                Manila, with Quezon City as the working demo
                                dataset.
                            </p>
                        </div>

                        <div className="landing-module-list">
                            {MODULES.map((module) => (
                                <article
                                    key={module.title}
                                    className="landing-module landing-reveal"
                                >
                                    <h3>{module.title}</h3>
                                    <p>{module.body}</p>
                                    <span className="landing-module-meta">
                                        {module.meta}
                                    </span>
                                </article>
                            ))}
                        </div>
                    </section>

                    <section
                        id="proof"
                        className="landing-section landing-proof"
                        aria-labelledby="proof-title"
                    >
                        <div className="landing-proof-grid">
                        <div className="landing-proof-copy landing-reveal">
                            <h2 id="proof-title" className="landing-section-title">
                                A report you can re-check.
                            </h2>
                            <p className="landing-section-lede">
                                Reports are hashed from their canonical payload
                                and may be attested by a wallet on Stellar
                                Testnet. Anyone can re-run the check — no login
                                required.
                            </p>

                            <div className="landing-proof-boundary">
                                <div className="landing-boundary-line">
                                    <span className="landing-boundary-label">
                                        What it proves
                                    </span>
                                    <span>
                                        A specific report digest was recorded by
                                        a wallet at a ledger time, and can be
                                        checked against its revision history.
                                    </span>
                                </div>
                                <div className="landing-boundary-line">
                                    <span className="landing-boundary-label landing-boundary-label--not">
                                        What it does not
                                    </span>
                                    <span>
                                        It does not certify the science or
                                        represent official LGU endorsement.
                                    </span>
                                </div>
                            </div>

                            <div className="landing-proof-actions">
                                <Link
                                    to="/verify"
                                    className="landing-btn-secondary"
                                >
                                    <i
                                        className="fa-solid fa-shield-halved"
                                        aria-hidden="true"
                                    ></i>
                                    Open the public verifier
                                </Link>
                                <a
                                    href={`${USER_GUIDE_URL}/verify-a-proof/`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="landing-text-link"
                                >
                                    How verification works
                                    <i
                                        className="fa-solid fa-arrow-up-right-from-square"
                                        aria-hidden="true"
                                    ></i>
                                </a>
                            </div>
                        </div>

                        <div className="landing-reveal landing-reveal-delay-1">
                            <Card className="landing-proof-card">
                                <div className="landing-proof-head">
                                    <span className="landing-proof-title">
                                        Report attestation
                                    </span>
                                    <span className="landing-network">
                                        <span
                                            className="landing-network-dot"
                                            aria-hidden="true"
                                        ></span>
                                        Stellar Testnet
                                    </span>
                                </div>

                                <div className="landing-proof-trace">
                                    <div className="landing-trace-rail" aria-hidden="true">
                                        <span className="landing-trace-line"></span>
                                    </div>
                                    <ol className="landing-proof-steps">
                                        <li className="landing-proof-step">
                                            <span
                                                className="landing-step-marker"
                                                aria-hidden="true"
                                            ></span>
                                            <div>
                                                <h3>Hash the report</h3>
                                                <p>
                                                    INIT.AI computes a SHA-256
                                                    digest from the canonical
                                                    report payload, including its
                                                    pinned snapshot provenance.
                                                </p>
                                            </div>
                                        </li>
                                        <li className="landing-proof-step">
                                            <span
                                                className="landing-step-marker"
                                                aria-hidden="true"
                                            ></span>
                                            <div>
                                                <h3>Sign and submit</h3>
                                                <p>
                                                    A Stellar wallet signs the
                                                    attestation transaction. The
                                                    Soroban registry stores the
                                                    digest, submitter, time, and
                                                    optional previous hash.
                                                </p>
                                            </div>
                                        </li>
                                        <li className="landing-proof-step">
                                            <span
                                                className="landing-step-marker"
                                                aria-hidden="true"
                                            ></span>
                                            <div>
                                                <h3>Verify independently</h3>
                                                <p>
                                                    Paste a digest, transaction
                                                    hash, or receipt at /verify
                                                    to run a verify(hash)
                                                    readback against Stellar
                                                    Testnet.
                                                </p>
                                            </div>
                                        </li>
                                    </ol>
                                </div>

                                <div className="landing-proof-foot">
                                    <span title={SOROBAN_CONTRACT}>
                                        Contract {SOROBAN_CONTRACT.slice(0, 6)}…
                                        {SOROBAN_CONTRACT.slice(-4)}
                                    </span>
                                    <span>Prototype · Testnet only</span>
                                </div>
                            </Card>
                        </div>
                        </div>
                    </section>
                    <section
                        id="evidence"
                        className="landing-section landing-evidence"
                        aria-labelledby="evidence-title"
                    >
                        <div className="landing-section-head landing-reveal">
                            <h2 id="evidence-title" className="landing-section-title">
                                Evidence first. Then the boundary.
                            </h2>
                            <p className="landing-section-lede">
                                Every claim in INIT.AI traces to a dataset,
                                report, or ledger entry — and the gaps are stated
                                plainly.
                            </p>
                        </div>

                        <div className="landing-evidence-grid">
                            <div className="landing-evidence-col landing-reveal">
                                <h3>Sources in the pilot</h3>
                                <p className="landing-evidence-note">
                                    Satellite, population, and boundary inputs
                                    behind the current Metro Manila and Oriental Mindoro snapshots.
                                </p>
                                <dl className="landing-evidence-list">
                                    {SOURCES.map((source) => (
                                        <div
                                            key={`source-${source.name}`}
                                            className="landing-evidence-row"
                                        >
                                            <dt>{source.name}</dt>
                                            <dd>{source.detail}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>

                            <div className="landing-evidence-col landing-reveal landing-reveal-delay-1">
                                <h3>What INIT.AI does not claim</h3>
                                <p className="landing-evidence-note">
                                    Prototype honesty is part of the product,
                                    not fine print.
                                </p>
                                <dl className="landing-evidence-list">
                                    {LIMITS.map((limit) => (
                                        <div
                                            key={limit.label}
                                            className="landing-evidence-row landing-evidence-row--limit"
                                        >
                                            <dt>{limit.label}</dt>
                                            <dd>{limit.text}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        </div>
                    </section>

                    <section
                        className="landing-section landing-roles"
                        aria-labelledby="roles-title"
                    >
                        <div className="landing-section-head landing-reveal">
                            <h2 id="roles-title" className="landing-section-title">
                                Built for the people who act on it.
                            </h2>
                        </div>
                        <div className="landing-roles-grid landing-reveal">
                            {ROLES.map((role) => (
                                <article key={role.title} className="landing-role">
                                    <i
                                        className={`fa-solid ${role.icon} landing-role-icon`}
                                        aria-hidden="true"
                                    ></i>
                                    <h3>{role.title}</h3>
                                    <p>{role.body}</p>
                                </article>
                            ))}
                        </div>
                    </section>

                    <section
                        id="faq"
                        className="landing-section landing-faq"
                        aria-labelledby="faq-title"
                    >
                        <div className="landing-faq-intro landing-reveal">
                            <h2 id="faq-title" className="landing-section-title">
                                Questions worth asking before a pilot.
                            </h2>
                            <p className="landing-section-lede">
                                Coverage, sources, verification, and the limits
                                of a wallet-submitted attestation.
                            </p>
                            <a
                                href={USER_GUIDE_URL}
                                target="_blank"
                                rel="noreferrer"
                                className="landing-text-link landing-faq-guide"
                            >
                                Read the user guide
                                <i
                                    className="fa-solid fa-arrow-up-right-from-square"
                                    aria-hidden="true"
                                ></i>
                            </a>
                        </div>

                        <div className="landing-faq-list landing-reveal landing-reveal-delay-1">
                            {FAQS.map((faq, index) => {
                                const open = openFaq === index;
                                const panelId = `landing-faq-panel-${index}`;
                                const triggerId = `landing-faq-trigger-${index}`;
                                return (
                                    <div
                                        key={faq.question}
                                        className={`landing-faq-item ${
                                            open ? 'is-open' : ''
                                        }`}
                                    >
                                        <h3 className="landing-faq-question">
                                            <button
                                                type="button"
                                                id={triggerId}
                                                aria-expanded={open}
                                                aria-controls={panelId}
                                                onClick={() =>
                                                    setOpenFaq(open ? null : index)
                                                }
                                                className="landing-faq-trigger"
                                            >
                                                <span>{faq.question}</span>
                                                <span
                                                    className="landing-faq-icon"
                                                    aria-hidden="true"
                                                ></span>
                                            </button>
                                        </h3>
                                        <div
                                            id={panelId}
                                            role="region"
                                            aria-labelledby={triggerId}
                                            aria-hidden={!open}
                                            className="landing-faq-panel"
                                        >
                                            <div className="landing-faq-panel-inner">
                                                <p>{faq.answer}</p>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                </div>

                <section className="landing-closer" aria-labelledby="closer-title">
                    <div className="landing-wrap landing-closer-inner landing-reveal">
                        <h2 id="closer-title" className="landing-closer-title">
                            Start with <em>Quezon City.</em>
                        </h2>
                        <p className="landing-closer-copy">
                            The NCR and Oriental Mindoro pilot is live on Stellar
                            Testnet. Sign in to explore Quezon City, Calapan
                            City, and other pilot LGUs' heat and canopy data, or
                            check a report proof without an account.
                        </p>
                        <div className="landing-actions">
                            <Link
                                to="/login"
                                className="report-cta landing-btn-primary"
                            >
                                Sign in to workspace
                                <i
                                    className="fa-solid fa-arrow-right"
                                    aria-hidden="true"
                                ></i>
                            </Link>
                            <Link to="/verify" className="landing-btn-secondary">
                                Verify a report proof
                            </Link>
                        </div>
                    </div>
                </section>

                <div className="landing-instawards-band">
                    <section
                        className="landing-instawards"
                        aria-labelledby="instawards-title"
                    >
                        <div className="landing-instawards-inner landing-reveal">
                            <div className="landing-instawards-lead">
                                <h2
                                    id="instawards-title"
                                    className="landing-instawards-title"
                                >
                                    <span>INIT.AI is part of the</span>
                                    <em>Stellar Instawards.</em>
                                </h2>
                                <div
                                    className="landing-instawards-lockup"
                                    aria-label="INIT.AI and Stellar"
                                >
                                    <span className="landing-lockup-brand">
                                        <img
                                            src="/assets/images/logo.svg"
                                            alt=""
                                            width={44}
                                            height={44}
                                            className="landing-lockup-mark"
                                        />
                                        <span className="landing-lockup-wordmark">
                                            INIT.AI
                                        </span>
                                    </span>
                                    <span
                                        className="landing-lockup-x"
                                        aria-hidden="true"
                                    >
                                        ×
                                    </span>
                                    <img
                                        src="/assets/images/stellar-logo.svg"
                                        alt="Stellar"
                                        width={124}
                                        height={30}
                                        className="landing-lockup-stellar"
                                    />
                                </div>
                            </div>
                            <div className="landing-instawards-copy">
                                <p>
                                    Instawards are small grants from the Stellar
                                    Community Fund for early builders, offered
                                    through local Stellar Ambassador Chapters.
                                </p>
                                <a
                                    href="https://stellar.gitbook.io/scf-handbook/scf-awards/instawards"
                                    target="_blank"
                                    rel="noreferrer"
                                    className="landing-instawards-link"
                                >
                                    About Instawards
                                    <i
                                        className="fa-solid fa-arrow-up-right-from-square"
                                        aria-hidden="true"
                                    ></i>
                                </a>
                                <p className="landing-instawards-legal">
                                    “Stellar” is a trademark of the Stellar
                                    Development Foundation. INIT.AI is an
                                    independent project, not affiliated with,
                                    sponsored or endorsed by the Stellar
                                    Development Foundation.
                                </p>
                            </div>
                        </div>
                    </section>
                </div>
            </main>

            <footer className="landing-footer">
                <div className="landing-wrap landing-footer-inner">
                    <p className="landing-footer-copy">
                        INIT.AI — Urban Intelligence Platform · Stellar Testnet
                        prototype · Wallet-submitted attestations, not LGU
                        certification.
                    </p>
                    <nav aria-label="Resources" className="landing-footer-links">
                        <Link to="/verify">Public verifier</Link>
                        <a href={USER_GUIDE_URL} target="_blank" rel="noreferrer">
                            User guide
                        </a>
                        <a href={API_DOCS_URL} target="_blank" rel="noreferrer">
                            API docs
                        </a>
                        <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                            GitHub
                        </a>
                    </nav>
                </div>
            </footer>
        </div>
    );
}
