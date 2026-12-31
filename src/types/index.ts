/* ==========================
   INIT.AI — Shared domain types
========================== */

export type Severity = 'critical' | 'high' | 'moderate';
/** Sentiment of a trend, independent of arrow direction: canopy loss and
 *  rising heat are negative even though one points down and one points up. */
export type TrendTone = 'positive' | 'negative' | 'neutral';
export type IconTone = 'red' | 'orange' | 'green' | 'blue';

export type ThemePreference = 'system' | 'dark' | 'light';
export type ResolvedTheme = 'dark' | 'light';
export type DefaultLanding =
    | 'dashboard'
    | 'heatmap'
    | 'hotspots'
    | 'canopy'
    | 'mitigation'
    | 'reports';
export type VisualEffectsPreference = 'auto' | 'full' | 'lite';
export type HeatmapLayerPreference = 'surface' | 'lst-pass' | 'hotspots' | 'canopy';
export type HeatmapPassPreference = 'day' | 'night';
export type HeatmapCadencePreference = 'daily' | 'weekly';

export interface UserPreferences {
    theme: ThemePreference;
    sidebar_collapsed: boolean;
    default_landing: DefaultLanding;
    visual_effects: VisualEffectsPreference;
    reduce_motion: boolean;
    heatmap_layer: HeatmapLayerPreference;
    heatmap_pass: HeatmapPassPreference;
    heatmap_cadence: HeatmapCadencePreference;
    heatmap_borders: boolean;
    report_type: ReportType;
    report_datasets: ReportDatasetKey[];
    report_sections: ReportSectionKey[];
    report_auto_priority_areas: boolean;
}

export interface HealthResponse {
    status: string;
}

export type UserRole = 'LGU Administrator' | 'Climate Analyst' | 'Field Coordinator' | string;

export interface AuthUser {
    id: number;
    name: string;
    email: string;
    role: UserRole;
    organization: string | null;
    email_verified: boolean;
    created_at: string;
    updated_at?: string | null;
}

export interface Barangay {
    name: string;
    temp: number;
    canopy: number;
    severity: Severity;
    driver: string;
    trend?: number | null;
    area: number;
    canopyChange?: number | null;
    priority: boolean;
    psgc?: string;
    mean_lst?: number;
    p90_lst?: number;
    valid_pixel_pct?: number;
    valid_pixels?: number;
    built_pct?: number;
    tree_cover_pct?: number;
    tree_cover_2020_pct?: number | null;
    canopy_years?: Record<string, number | null>;
    canopy_proxy_latest_pct?: number | null;
    canopy_proxy_change_pp?: number | null;
    population?: number | null;
    sample_confidence?: 'low' | 'medium' | 'high';
}

/** Every barangay in the snapshot, including below-threshold and no-data
 *  areas. `severity` is null when the area is below the hotspot threshold. */
export interface SnapshotBarangay {
    name: string;
    psgc: string;
    temp: number | null;
    mean_lst: number | null;
    p90_lst: number | null;
    canopy: number;
    tree_cover_pct: number;
    tree_cover_2020_pct?: number | null;
    canopy_years?: Record<string, number | null>;
    canopy_proxy_latest_pct?: number | null;
    canopy_proxy_change_pp?: number | null;
    built_pct: number;
    population?: number | null;
    canopyChange?: number | null;
    trend: number | null;
    area: number;
    valid_pixel_pct: number;
    valid_pixels: number;
    sample_confidence: 'low' | 'medium' | 'high';
    driver: string;
    priority: boolean;
    severity: Severity | null;
}

/** WorldPop 2020 population grouped by each barangay's p90 LST severity. */
export interface ExposureSummary {
    source: string;
    source_url?: string;
    year: number;
    resolution_m: number;
    population_total: number;
    exposed_population: number;
    exposed_share_pct: number;
    critical_population: number;
    high_population: number;
    moderate_population: number;
    below_threshold_population: number;
    no_data_population: number;
    priority_population: number;
    note: string;
}

export interface CanopySeriesYearDetail {
    year: number;
    source: string;
    kind: 'proxy';
    label: string;
    season: string;
    scenes: number;
    tiles: Record<string, number>;
    valid_barangays: number;
}

export interface CanopySeriesValidation {
    valid_barangays?: number;
    correlation?: number | null;
    mae_pp?: number;
    bias_pp?: number;
    reference_year?: number;
    reference_source?: string;
    note?: string;
    f1?: number;
    precision?: number;
    recall?: number;
    threshold?: number;
}

export interface CanopySeriesSummary {
    source: string;
    method: string;
    method_version: string;
    threshold: number;
    resolution_m: number;
    season: string;
    years: number[];
    baseline_year: number;
    latest_year: number;
    latest_epoch_label: string;
    reference: {
        year: number;
        source: string;
        tree_class: string;
    };
    validation: CanopySeriesValidation;
    year_details: CanopySeriesYearDetail[];
    note: string;
    latest_mean_pct: number | null;
    baseline_mean_pct: number | null;
    change_mean_pp: number | null;
    latest_valid_barangays: number;
    baseline_valid_barangays: number;
    total_barangays: number;
    losing_count: number;
    gaining_count: number;
    stable_count: number;
}

export interface HotspotSummary {
    summary_version: string;
    barangay_count: number;
    with_data_count: number;
    no_data_count: number;
    hotspot_count: number;
    mean_lst_c: number;
    mean_p90_c: number;
    median_p90_c: number;
    canopy_mean_pct: number;
    /** @deprecated WorldCover 2020→2021 change fields remain only on older pinned snapshots. */
    canopy_baseline_mean_pct?: number | null;
    /** @deprecated */
    canopy_change_mean_pp?: number | null;
    /** @deprecated */
    canopy_loss_count?: number | null;
    /** @deprecated */
    canopy_gain_count?: number | null;
    /** @deprecated */
    canopy_stable_count?: number | null;
    /** @deprecated */
    canopy_change_note?: string | null;
    canopy_series?: CanopySeriesSummary | null;
    built_mean_pct: number;
    tree_area_ha: number;
    severity_counts: {
        critical: number;
        high: number;
        moderate: number;
        low: number;
    };
    land_cover: LandCoverDatum[];
    thresholds: Record<string, number>;
    previous: {
        period_start: string;
        period_end: string;
        with_data_count: number;
        hotspot_count: number;
        mean_lst_c: number;
        mean_p90_c: number;
        severity_counts: {
            critical: number;
            high: number;
            moderate: number;
            low: number;
        };
        thresholds_used: string;
    } | null;
    exposure: ExposureSummary | null;
    exposure_note: string;
}

export interface MitigationRecommendation {
    id: string;
    barangay: string;
    psgc: string;
    category: 'tree-canopy' | 'cool-surfaces';
    action: string;
    rationale: string;
    priority: Severity;
    tree_cover_pct: number;
    built_pct: number;
    p90_lst: number;
    area_ha: number;
    population_exposed?: number | null;
    estimated_effect: number | null;
    note: string;
}

export interface HotspotMeta {
    city: string;
    city_psgc?: string;
    region?: string;
    province?: string;
    period_start: string;
    period_end: string;
    generated_at: string;
    source: string;
    source_url?: string;
    canopy_source: string;
    canopy_reference_year?: number;
    canopy_proxy_source?: string;
    canopy_proxy_method_version?: string;
    canopy_proxy_years?: number[];
    canopy_proxy_baseline_year?: number;
    canopy_proxy_latest_year?: number;
    canopy_proxy_resolution_m?: number;
    canopy_baseline_source?: string;
    canopy_baseline_year?: number;
    population_source?: string;
    population_source_url?: string;
    population_year?: number;
    population_resolution_m?: number;
    boundary_source: string;
    method_version: string;
    summary_version?: string;
    valid_pixel_min_pct: number;
    total_barangays: number;
    hotspot_count: number;
    no_data_count: number;
    below_threshold_count: number;
    no_data_areas?: string[];
    thresholds?: Record<string, number>;
    snapshot_hash?: string;
    storage?: 'database' | 'bundled';
    data_age_days?: number | null;
    stale_after_days?: number;
    is_stale?: boolean;
}

export interface HotspotSnapshot {
    meta: HotspotMeta;
    summary: HotspotSummary;
    barangays: SnapshotBarangay[];
    items: Barangay[];
    recommendations: MitigationRecommendation[];
}

export interface HeatReading {
    barangay: string;
    temperature: number;
}

export interface HeatSnapshot {
    capturedAt: string;
    scale: [number, number];
    readings: HeatReading[];
}

export interface CanopyBarDatum {
    name: string;
    value: number;
}

export interface CanopyTrend {
    labels: string[];
    values: number[];
}

export interface LandCoverDatum {
    label: string;
    value: number;
    color: string;
}

export type ZonePriority = 'Critical' | 'High' | 'Medium' | 'Moderate';

export interface PriorityZone {
    name: string;
    cover: number;
    priority: ZonePriority;
    tags: string[];
}

export interface CanopySnapshot {
    barData: CanopyBarDatum[];
    trend: CanopyTrend;
    landCover: LandCoverDatum[];
    priorityZones: PriorityZone[];
}

export type ReportStatus = 'ready' | 'processing';

/** A report as stored by the backend (or, when offline, in localStorage).
 *  `date` is the formatted generated-on date; `area` is the display string
 *  produced by the report builder (legacy rows fall back to the barangay). */
export interface Report {
    id: number | string;
    title: string;
    type: string;
    status: ReportStatus;
    date: string;
    area: string | null;

    city: string | null;
    coverage: string | null;
    periodStart: string | null;
    periodEnd: string | null;
    preparedBy: string | null;
    autoPriorityAreas: boolean;
    datasets: ReportDatasetKey[];
    areas: string[];
    sections: ReportSectionKey[];
    recommendations: string;

    avgSurfaceTemp: number | null;
    peakTemp: number | null;
    peakArea: string | null;
    criticalCount: number | null;
    highCount: number | null;
    moderateCount: number | null;
    avgCanopy: number | null;
    mitigationProjects: number | null;

    /** Snapshot provenance for the computed metrics. */
    snapshotHash?: string | null;
    snapshotPeriodStart?: string | null;
    snapshotPeriodEnd?: string | null;
    snapshotMethodVersion?: string | null;
    snapshotGeneratedAt?: string | null;

    generatedAt?: string | null;

    /** Server-assigned owner. Only the owner or an LGU Administrator may
     *  edit, delete, or attest a saved report (enforced by the API). */
    ownerId?: number | null;
    ownerName?: string | null;

    /** Stellar attestation summary — server-computed for saved reports;
     *  absent/undefined for local-only reports and older deployments. */
    /** Total confirmed on-chain proofs across all versions of this report. */
    attestationCount?: number;
    /** True when this report's CURRENT content hash is attested on-chain. */
    attestedCurrent?: boolean;
    /** When the current-content proof was recorded (ISO string). */
    attestedAt?: string | null;
    /** Client-only: the attestation lookup failed, so verification state is
     *  unknown rather than a confirmed "Unverified". */
    attestationLookupFailed?: boolean;
}

/** Payload sent to POST /api/reports — everything except server-owned
 *  identity, display date, and ownership fields. */
export type ReportPayload = Omit<Report, 'id' | 'date' | 'ownerId' | 'ownerName'>;

/* ---------- Report builder / drafts ---------- */

export type ReportType =
    | 'Heat Assessment'
    | 'Hotspot Report'
    | 'Canopy Assessment'
    | 'Mitigation Report'
    | 'Monthly Summary'
    | 'Quarterly Summary'
    | 'Custom';

export type ReportCoverage = 'Entire city' | 'District' | 'Barangay';

export type ReportDatasetKey =
    | 'lst'
    | 'hotspots'
    | 'canopy'
    | 'landcover'
    | 'trends'
    | 'mitigation';

export type ReportSectionKey =
    | 'summary'
    | 'heat'
    | 'hotspots'
    | 'canopy'
    | 'mitigation'
    | 'maps'
    | 'charts'
    | 'methodology'
    | 'sources';

export interface ReportDraft {
    id: string;
    title: string;
    type: ReportType;
    city: string;
    coverage: ReportCoverage;
    periodStart: string;
    periodEnd: string;
    preparedBy: string;
    datasets: ReportDatasetKey[];
    areas: string[];
    autoPriorityAreas: boolean;
    sections: ReportSectionKey[];
    recommendations: string;
    createdAt: string;
    updatedAt: string;
}

/** Computed numbers derived exclusively from existing INIT.AI datasets. */
export interface ReportSummaryData {
    avgSurfaceTemp: number;
    peakTemp: number;
    peakArea: string;
    criticalCount: number;
    highCount: number;
    moderateCount: number;
    avgCanopy: number;
    mitigationProjects: number;
}

export type TrackedMitigationStatus = 'planned' | 'in_progress' | 'completed';
export type TrackedMitigationCategory = 'tree-canopy' | 'cool-surfaces';

/** A budgeted, tracked intervention linked to a city and optional report. */
export interface TrackedMitigationProject {
    id: number;
    title: string;
    city: string;
    barangay: string;
    psgc: string | null;
    category: TrackedMitigationCategory;
    status: TrackedMitigationStatus;
    budgetPhp: number;
    notes: string;
    reportId: number | null;
    reportTitle: string | null;
    reportStatus: ReportStatus | null;
    reportPeriodStart: string | null;
    reportPeriodEnd: string | null;
    ownerId: number | null;
    ownerName: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface TrackedMitigationProjectInput {
    title: string;
    city: string;
    barangay: string;
    psgc?: string | null;
    category: TrackedMitigationCategory;
    status: TrackedMitigationStatus;
    budgetPhp: number;
    notes?: string;
    reportId?: number | null;
}

export type TrackedMitigationProjectPatch =
    Partial<Omit<TrackedMitigationProjectInput, 'city'>> & {
        reportId?: number | null;
    };

export interface StatCardData {
    icon: string;
    tone: IconTone;
    value: string;
    valueSuffix?: string;
    label: string;
    /** Extra definition/caveat shown in an accessible info popover. */
    info?: string;
    trendIcon: string;
    /** The delta or status itself — the part that carries meaning. */
    trend: string;
    /** Muted context after the delta ("vs last month"). */
    trendNote?: string;
    trendTone: TrendTone;
}
