import { useState } from 'react';
import type {
    ReportCounts,
    ReportStatusFilter,
    ReportVerificationFilter,
} from '../../utils/reportList';

export type {
    ReportCounts,
    ReportStatusFilter,
    ReportVerificationFilter,
} from '../../utils/reportList';

const SEARCH_INPUT_CLASSES =
    'min-h-11 w-full rounded-[14px] border border-white/10 bg-white/[.04] py-2 pl-10 pr-11 text-[16px] text-white outline-none transition duration-200 focus:border-primary focus:shadow-[0_0_0_3px_rgba(var(--accent-glow),.15)] sm:text-[13.5px] [&::-webkit-search-cancel-button]:hidden';

const SELECT_CLASSES =
    'min-h-11 cursor-pointer appearance-none rounded-[12px] border border-white/10 bg-white/[.04] py-2 pl-3 pr-9 text-[13px] font-medium text-white outline-none transition duration-200 hover:bg-white/[.06] focus:border-primary focus:shadow-[0_0_0_3px_rgba(var(--accent-glow),.15)] disabled:cursor-not-allowed disabled:opacity-50';

const RESET_BTN_CLASSES =
    'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[12px] border border-white/10 bg-white/[.04] px-3.5 text-[12.5px] font-semibold text-[#ddd] transition duration-200 hover:bg-white/9 hover:text-white';

const VERIFICATION_LABELS: Record<ReportVerificationFilter, string> = {
    all: 'All reports',
    verified: 'Verified',
    outdated: 'Outdated proof',
    unverified: 'Unverified',
    unknown: 'State unavailable',
};

const STATUS_LABELS: Record<ReportStatusFilter, string> = {
    all: 'All statuses',
    ready: 'Ready',
    processing: 'Processing',
};

interface SelectOption {
    value: string;
    label: string;
    count?: number;
}

function FilterSelect({
    label,
    value,
    options,
    disabled,
    onChange,
    stacked = false,
}: {
    label: string;
    value: string;
    options: SelectOption[];
    disabled: boolean;
    onChange: (value: string) => void;
    stacked?: boolean;
}) {
    return (
        <label
            className={`min-w-0 text-[12px] text-[#999] ${
                stacked ? 'flex flex-col gap-1.5' : 'flex items-center gap-2'
            }`}
        >
            <span className={stacked ? '' : 'shrink-0'}>{label}</span>
            <span className={`relative ${stacked ? 'block w-full' : 'inline-flex min-w-0'}`}>
                <select
                    value={value}
                    disabled={disabled}
                    onChange={(event) => onChange(event.target.value)}
                    aria-label={`Filter by ${label.toLowerCase()}`}
                    className={`${SELECT_CLASSES} ${
                        stacked ? 'w-full' : 'w-auto min-w-[176px]'
                    }`}
                >
                    {options.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label} ({option.count ?? '…'})
                        </option>
                    ))}
                </select>
                <i
                    className="fa-solid fa-chevron-down pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-[#888]"
                    aria-hidden="true"
                ></i>
            </span>
        </label>
    );
}

export default function ReportsFilterRail({
    search,
    onSearchChange,
    verification,
    onVerificationChange,
    status,
    onStatusChange,
    counts,
    networkLabel,
    city,
    allCities,
    onToggleCityScope,
    onReset,
}: {
    search: string;
    onSearchChange: (value: string) => void;
    verification: ReportVerificationFilter;
    onVerificationChange: (value: ReportVerificationFilter) => void;
    status: ReportStatusFilter;
    onStatusChange: (value: ReportStatusFilter) => void;
    /** Null while the list is loading — facets must not show real-looking 0s. */
    counts: ReportCounts | null;
    networkLabel: string;
    city: string;
    allCities: boolean;
    onToggleCityScope: () => void;
    /** Present only while a search or filter is active — renders the reset control. */
    onReset?: () => void;
}) {
    const [filtersOpen, setFiltersOpen] = useState(false);
    const loading = counts === null;

    const verificationOptions: SelectOption[] = [
        {
            value: 'all',
            label: VERIFICATION_LABELS.all,
            count: counts?.verification.all,
        },
        {
            value: 'verified',
            label: VERIFICATION_LABELS.verified,
            count: counts?.verification.verified,
        },
        {
            value: 'outdated',
            label: VERIFICATION_LABELS.outdated,
            count: counts?.verification.outdated,
        },
        {
            value: 'unverified',
            label: VERIFICATION_LABELS.unverified,
            count: counts?.verification.unverified,
        },
    ];
    if ((counts?.verification.unknown ?? 0) > 0 || verification === 'unknown') {
        verificationOptions.push({
            value: 'unknown',
            label: VERIFICATION_LABELS.unknown,
            count: counts?.verification.unknown,
        });
    }

    const statusOptions: SelectOption[] = [
        { value: 'all', label: STATUS_LABELS.all, count: counts?.status.all },
        { value: 'ready', label: STATUS_LABELS.ready, count: counts?.status.ready },
        {
            value: 'processing',
            label: STATUS_LABELS.processing,
            count: counts?.status.processing,
        },
    ];

    const activeFilters = [
        verification !== 'all'
            ? {
                  key: 'verification',
                  label: `Verification: ${VERIFICATION_LABELS[verification]}`,
                  remove: () => onVerificationChange('all'),
              }
            : null,
        status !== 'all'
            ? {
                  key: 'status',
                  label: `Status: ${STATUS_LABELS[status]}`,
                  remove: () => onStatusChange('all'),
              }
            : null,
    ].filter((item): item is NonNullable<typeof item> => item !== null);
    const activeFilterCount = activeFilters.length;

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-0 flex-1 basis-[220px]">
                    <i
                        className="fa-solid fa-magnifying-glass pointer-events-none absolute left-[14px] top-1/2 -translate-y-1/2 text-[12px] text-[#888]"
                        aria-hidden="true"
                    ></i>
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => onSearchChange(event.target.value)}
                        placeholder="Search title, author, scope…"
                        aria-label="Search reports"
                        className={SEARCH_INPUT_CLASSES}
                    />
                    {search ? (
                        <button
                            type="button"
                            onClick={() => onSearchChange('')}
                            aria-label="Clear search"
                            className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#bbb] transition duration-200 hover:bg-white/10 hover:text-white"
                        >
                            <i className="fa-solid fa-xmark text-[12px]" aria-hidden="true"></i>
                        </button>
                    ) : null}
                </div>

                <button
                    type="button"
                    aria-expanded={filtersOpen}
                    aria-controls="reportFiltersPanel"
                    onClick={() => setFiltersOpen((open) => !open)}
                    className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-[12px] border border-white/10 bg-white/[.04] px-3.5 text-[12.5px] font-semibold text-[#ddd] transition duration-200 hover:bg-white/9 hover:text-white lg:hidden"
                >
                    <i className="fa-solid fa-sliders text-[12px]" aria-hidden="true"></i>
                    Filters
                    {activeFilterCount > 0 ? (
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[rgba(var(--accent-glow),.2)] px-1.5 text-[12px] font-semibold tabular-nums text-accent">
                            {activeFilterCount}
                        </span>
                    ) : null}
                    <i
                        className={`fa-solid fa-chevron-down text-[10px] text-[#888] transition duration-200 ${
                            filtersOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                    ></i>
                </button>

                <div className="hidden items-center gap-2.5 lg:flex">
                    <FilterSelect
                        label="Verification"
                        value={verification}
                        options={verificationOptions}
                        disabled={loading}
                        onChange={(value) =>
                            onVerificationChange(value as ReportVerificationFilter)
                        }
                    />
                    <FilterSelect
                        label="Status"
                        value={status}
                        options={statusOptions}
                        disabled={loading}
                        onChange={(value) => onStatusChange(value as ReportStatusFilter)}
                    />
                    {onReset ? (
                        <button type="button" onClick={onReset} className={RESET_BTN_CLASSES}>
                            <i
                                className="fa-solid fa-rotate-left text-[12px]"
                                aria-hidden="true"
                            ></i>
                            Reset filters
                        </button>
                    ) : null}
                </div>
            </div>

            {activeFilters.length > 0 ? (
                <div className="flex flex-wrap gap-2 lg:hidden">
                    {activeFilters.map((filter) => (
                        <button
                            key={filter.key}
                            type="button"
                            onClick={filter.remove}
                            aria-label={`Remove ${filter.label}`}
                            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-[rgba(var(--accent-glow),.35)] bg-[rgba(var(--accent-glow),.12)] px-3 text-[12px] font-medium text-[#ddd] transition duration-200 hover:bg-[rgba(var(--accent-glow),.2)] hover:text-white"
                        >
                            {filter.label}
                            <i className="fa-solid fa-xmark text-[12px]" aria-hidden="true"></i>
                        </button>
                    ))}
                </div>
            ) : null}

            {filtersOpen ? (
                <div
                    id="reportFiltersPanel"
                    className="rounded-[14px] border border-white/8 bg-white/[.025] p-3 lg:hidden"
                >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <FilterSelect
                            stacked
                            label="Verification"
                            value={verification}
                            options={verificationOptions}
                            disabled={loading}
                            onChange={(value) =>
                                onVerificationChange(value as ReportVerificationFilter)
                            }
                        />
                        <FilterSelect
                            stacked
                            label="Status"
                            value={status}
                            options={statusOptions}
                            disabled={loading}
                            onChange={(value) =>
                                onStatusChange(value as ReportStatusFilter)
                            }
                        />
                    </div>
                    {onReset ? (
                        <button
                            type="button"
                            onClick={onReset}
                            className={`${RESET_BTN_CLASSES} mt-3 w-full`}
                        >
                            <i
                                className="fa-solid fa-rotate-left text-[12px]"
                                aria-hidden="true"
                            ></i>
                            Reset filters
                        </button>
                    ) : null}
                </div>
            ) : null}

            <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px] text-[#999]">
                    <span className="flex min-w-0 items-center gap-1.5">
                        <i
                            className="fa-solid fa-city text-[12px] text-accent"
                            aria-hidden="true"
                        ></i>
                        <span>
                            Scope:{' '}
                            <span className="font-medium text-[#bbb]">
                                {allCities ? 'All cities' : city}
                            </span>
                        </span>
                    </span>
                    <button
                        type="button"
                        onClick={onToggleCityScope}
                        className="inline-flex min-h-11 cursor-pointer items-center rounded-full px-2 text-[12px] font-semibold text-accent transition duration-200 hover:bg-white/[.06] hover:text-white lg:min-h-[28px]"
                    >
                        {allCities ? `Limit to ${city}` : 'View all cities'}
                    </button>
                </div>

                <div className="flex flex-col gap-1.5 text-[12px] leading-relaxed text-[#999] lg:flex-row lg:flex-wrap lg:gap-x-4">
                    <p className="flex items-start gap-1.5">
                        <i
                            className="fa-solid fa-shield-halved mt-[2px] shrink-0 text-[12px] text-accent"
                            aria-hidden="true"
                        ></i>
                        <span>
                            <span className="font-medium text-[#bbb]">Verified:</span> current hash
                            matches a confirmed Stellar {networkLabel} proof; editing makes it
                            stale.
                        </span>
                    </p>
                    <p className="flex items-start gap-1.5">
                        <i
                            className="fa-solid fa-satellite mt-[2px] shrink-0 text-[12px] text-accent"
                            aria-hidden="true"
                        ></i>
                        <span>
                            <span className="font-medium text-[#bbb]">Snapshot-pinned:</span>{' '}
                            metrics tied to a stored snapshot.{' '}
                            <span className="font-medium text-[#bbb]">Legacy metrics:</span>{' '}
                            predate pinning.
                        </span>
                    </p>
                </div>
            </div>
        </div>
    );
}
