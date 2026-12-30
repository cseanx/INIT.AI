import type { CityName } from '../../contexts/CityContext';
import type { NcrOverview } from '../../services/ncrAtlas';
import AtlasSearch from './AtlasSearch';

interface AtlasTopbarProps {
    overview: NcrOverview;
    city: CityName | null;
    barangayName: string | null;
    periodLabel: string;
    railHidden: boolean;
    onOverview: () => void;
    onSelectCity: (slug: string) => void;
    onSelectBarangay: (slug: string, psgc: string) => void;
    onCopyLink: () => void;
    onToggleRail: () => void;
    onOpenNav: () => void;
}

/** Floating navigation + universal search over the map. */
export default function AtlasTopbar({
    overview,
    city,
    barangayName,
    periodLabel,
    railHidden,
    onOverview,
    onSelectCity,
    onSelectBarangay,
    onCopyLink,
    onToggleRail,
    onOpenNav,
}: AtlasTopbarProps) {
    const cityStat = city
        ? overview.cities.find((item) => item.name === city) ?? null
        : null;
    const backToCity = Boolean(city && barangayName && cityStat);
    const backLabel = city
        ? backToCity
            ? `Back to ${cityStat?.name ?? city}`
            : 'Back to pilot overview'
        : null;

    return (
        <header className="atlas-topbar" id="atlas-topbar">
            <button
                type="button"
                className="atlas-icon-btn atlas-glass bento-card bento-card--border-glow atlas-mobile-nav"
                title="Open navigation"
                aria-label="Open navigation"
                onClick={onOpenNav}
            >
                <i className="fa-solid fa-bars" aria-hidden="true"></i>
            </button>

            <nav
                className="atlas-breadcrumb atlas-glass bento-card bento-card--border-glow"
                aria-label="Map location"
            >
                {city ? (
                    <button
                        type="button"
                        className="atlas-crumb-back"
                        onClick={() => {
                            if (backToCity && cityStat) onSelectCity(cityStat.slug);
                            else onOverview();
                        }}
                        aria-label={backLabel ?? 'Back to pilot overview'}
                        title={backLabel ?? 'Back to pilot overview'}
                    >
                        <i
                            className="fa-solid fa-arrow-left"
                            aria-hidden="true"
                        ></i>
                    </button>
                ) : null}
                <span className="atlas-crumb-dot" aria-hidden="true"></span>
                {!city ? (
                    <span className="atlas-crumb-current" aria-current="page">
                        Pilot overview
                    </span>
                ) : (
                    <>
                        <button type="button" onClick={onOverview}>
                            Pilot
                        </button>
                        <span className="atlas-crumb-sep" aria-hidden="true">
                            /
                        </span>
                        {barangayName && cityStat ? (
                            <>
                                <button
                                    type="button"
                                    onClick={() => onSelectCity(cityStat.slug)}
                                >
                                    {cityStat.name}
                                </button>
                                <span
                                    className="atlas-crumb-sep"
                                    aria-hidden="true"
                                >
                                    /
                                </span>
                                <span
                                    className="atlas-crumb-current"
                                    aria-current="page"
                                >
                                    {barangayName}
                                </span>
                            </>
                        ) : (
                            <span
                                className="atlas-crumb-current"
                                aria-current="page"
                            >
                                {cityStat?.name ?? city}
                            </span>
                        )}
                    </>
                )}
            </nav>

            <AtlasSearch
                overview={overview}
                onSelectCity={onSelectCity}
                onSelectBarangay={onSelectBarangay}
            />

            <div className="atlas-top-actions">
                <span
                    className="atlas-status-badge"
                    title={
                        city
                            ? `LGU snapshot period: ${periodLabel}`
                            : `${overview.cities.length} LGU snapshots covering ${periodLabel}`
                    }
                >
                    <span aria-hidden="true"></span>
                    {city ? `${city} snapshot` : `${overview.cities.length} LGUs`} · {periodLabel}
                </span>
                <button
                    type="button"
                    className="atlas-icon-btn atlas-glass bento-card bento-card--border-glow atlas-fullscreen-btn"
                    title={
                        railHidden
                            ? 'Show sidebar'
                            : 'Hide sidebar — fullscreen map'
                    }
                    aria-label={
                        railHidden
                            ? 'Show sidebar'
                            : 'Hide sidebar — fullscreen map'
                    }
                    aria-pressed={railHidden}
                    onClick={onToggleRail}
                >
                    <i
                        className={`fa-solid ${
                            railHidden ? 'fa-compress' : 'fa-expand'
                        }`}
                        aria-hidden="true"
                    ></i>
                </button>
                <button
                    type="button"
                    className="atlas-icon-btn atlas-glass bento-card bento-card--border-glow"
                    title="Copy view link"
                    aria-label="Copy view link"
                    onClick={onCopyLink}
                >
                    <i className="fa-solid fa-copy" aria-hidden="true"></i>
                </button>
            </div>
        </header>
    );
}
