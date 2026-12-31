/* ==========================
   REPORT SERVICE — local data abstraction.
   Stores drafts in localStorage and derives report content from the real
   hotspot snapshot. The backend persists generated reports
   (POST/PUT /api/reports); localStorage `initai_reports_store` only holds
   reports created while the API was unreachable, and they are re-pushed
   the next time they are saved from the editor.
   Recommendation text is rule-based from the snapshot, never claimed
   to be AI-generated.
========================== */

import type {
    HotspotSnapshot,
    Report,
    ReportDatasetKey,
    ReportDraft,
    ReportPayload,
    ReportSectionKey,
    ReportSummaryData,
    ReportType,
} from '../types';

const DRAFTS_KEY = 'initai_report_drafts';
const GENERATED_KEY = 'initai_reports_store';

/* ---------- option lists (labels shared by every report UI) ---------- */

export const REPORT_TYPES: { value: ReportType; label: string; icon: string }[] = [
    { value: 'Heat Assessment', label: 'Heat Assessment', icon: 'fa-temperature-high' },
    { value: 'Hotspot Report', label: 'Hotspot Report', icon: 'fa-location-dot' },
    { value: 'Canopy Assessment', label: 'Canopy Assessment', icon: 'fa-tree' },
    { value: 'Mitigation Report', label: 'Mitigation Report', icon: 'fa-seedling' },
    { value: 'Monthly Summary', label: 'Monthly Summary', icon: 'fa-calendar-day' },
    { value: 'Quarterly Summary', label: 'Quarterly Summary', icon: 'fa-calendar-week' },
    { value: 'Custom', label: 'Custom', icon: 'fa-pen-ruler' },
];

/** Evidence sections stay in every report so its claims remain verifiable. */
export const REQUIRED_SECTIONS: ReportSectionKey[] = ['methodology', 'sources'];

export function withRequiredSections(
    sections: ReportSectionKey[],
): ReportSectionKey[] {
    return Array.from(new Set([...sections, ...REQUIRED_SECTIONS]));
}

export const COVERAGE_OPTIONS = ['Entire city', 'District', 'Barangay'] as const;

export const DATASET_OPTIONS: { key: ReportDatasetKey; label: string; icon: string }[] = [
    { key: 'lst', label: 'Land Surface Temperature', icon: 'fa-temperature-high' },
    { key: 'hotspots', label: 'Heat Hotspots', icon: 'fa-fire-flame-curved' },
    { key: 'canopy', label: 'Canopy Coverage', icon: 'fa-tree' },
    { key: 'landcover', label: 'Land Cover', icon: 'fa-map' },
    { key: 'trends', label: 'Historical Trends', icon: 'fa-chart-line' },
    { key: 'mitigation', label: 'Mitigation Analysis', icon: 'fa-seedling' },
];

export const SECTION_OPTIONS: { key: ReportSectionKey; label: string; icon: string }[] = [
    { key: 'summary', label: 'Executive Summary', icon: 'fa-file-lines' },
    { key: 'heat', label: 'Heat Analysis', icon: 'fa-temperature-high' },
    { key: 'hotspots', label: 'Hotspot Analysis', icon: 'fa-location-dot' },
    { key: 'canopy', label: 'Canopy Analysis', icon: 'fa-tree' },
    { key: 'mitigation', label: 'Mitigation Recommendations', icon: 'fa-seedling' },
    { key: 'maps', label: 'Maps', icon: 'fa-map-location-dot' },
    { key: 'charts', label: 'Charts', icon: 'fa-chart-column' },
    { key: 'methodology', label: 'Methodology', icon: 'fa-flask' },
    { key: 'sources', label: 'Data Sources', icon: 'fa-database' },
];

const ALL_SECTIONS: ReportSectionKey[] = SECTION_OPTIONS.map((o) => o.key);

/* ---------- draft defaults ---------- */

export function newDraft(partial: Partial<ReportDraft> = {}): ReportDraft {
    const now = new Date().toISOString();
    return {
        id: crypto.randomUUID(),
        title: '',
        type: 'Heat Assessment',
        city: 'Quezon City',
        coverage: 'Entire city',
        periodStart: '',
        periodEnd: '',
        preparedBy: '',
        datasets: ['lst', 'hotspots'],
        areas: [],
        autoPriorityAreas: false,
        sections: [...ALL_SECTIONS],
        recommendations: '',
        createdAt: now,
        updatedAt: now,
        ...partial,
    };
}

/* ---------- persistence ---------- */

function read<T>(key: string): T[] {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw) as unknown;
        return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
        return [];
    }
}

function write<T>(key: string, value: T[]) {
    localStorage.setItem(key, JSON.stringify(value));
}

export function loadDrafts(): ReportDraft[] {
    return read<ReportDraft>(DRAFTS_KEY);
}

export function saveDraft(draft: ReportDraft): void {
    const drafts = loadDrafts().filter((d) => d.id !== draft.id);
    drafts.push({ ...draft, updatedAt: new Date().toISOString() });
    write(DRAFTS_KEY, drafts);
}

export function discardDraft(id: string): void {
    write(DRAFTS_KEY, loadDrafts().filter((d) => d.id !== id));
}

/** Coerce any stored report into the current Report shape. Reports written
 *  by older builds (before backend persistence) stored their data under a
 *  `draft`/`summary` sub-object and had no top-level datasets/sections/areas
 *  — without this migration the reports table would crash on `.datasets`. */
function normalizeStored(raw: unknown): Report {
    const r = (raw ?? {}) as Record<string, unknown>;
    const d = (r.draft ?? {}) as Record<string, unknown>;
    const s = (r.summary ?? {}) as Record<string, unknown>;
    return {
        id: (r.id as Report['id']) ?? crypto.randomUUID(),
        title: (r.title as string) ?? (d.title as string) ?? 'Untitled report',
        type: (r.type as string) ?? (d.type as string) ?? 'Report',
        status: (r.status as Report['status']) ?? 'ready',
        date: (r.date as string) ?? '',
        area: (r.area as string | null) ?? null,
        city: (r.city as string | null) ?? (d.city as string | null) ?? null,
        coverage: (r.coverage as string | null) ?? (d.coverage as string | null) ?? null,
        periodStart: (r.periodStart as string | null) ?? (d.periodStart as string | null) ?? null,
        periodEnd: (r.periodEnd as string | null) ?? (d.periodEnd as string | null) ?? null,
        preparedBy: (r.preparedBy as string | null) ?? (d.preparedBy as string | null) ?? null,
        autoPriorityAreas:
            (r.autoPriorityAreas as boolean | undefined) ??
            (d.autoPriorityAreas as boolean | undefined) ??
            false,
        datasets: Array.isArray(r.datasets)
            ? (r.datasets as Report['datasets'])
            : Array.isArray(d.datasets)
              ? (d.datasets as Report['datasets'])
              : [],
        sections: Array.isArray(r.sections)
            ? (r.sections as Report['sections'])
            : Array.isArray(d.sections)
              ? (d.sections as Report['sections'])
              : [],
        areas: Array.isArray(r.areas)
            ? (r.areas as string[])
            : Array.isArray(d.areas)
              ? (d.areas as string[])
              : [],
        recommendations: (r.recommendations as string) ?? (d.recommendations as string) ?? '',
        avgSurfaceTemp: (s.avgSurfaceTemp as number | null) ?? (r.avgSurfaceTemp as number | null) ?? null,
        peakTemp: (s.peakTemp as number | null) ?? (r.peakTemp as number | null) ?? null,
        peakArea: (s.peakArea as string | null) ?? (r.peakArea as string | null) ?? null,
        criticalCount: (s.criticalCount as number | null) ?? (r.criticalCount as number | null) ?? null,
        highCount: (s.highCount as number | null) ?? (r.highCount as number | null) ?? null,
        moderateCount: (s.moderateCount as number | null) ?? (r.moderateCount as number | null) ?? null,
        avgCanopy: (s.avgCanopy as number | null) ?? (r.avgCanopy as number | null) ?? null,
        mitigationProjects: (s.mitigationProjects as number | null) ?? (r.mitigationProjects as number | null) ?? null,
        snapshotHash: (r.snapshotHash as string | null) ?? null,
        snapshotPeriodStart: (r.snapshotPeriodStart as string | null) ?? null,
        snapshotPeriodEnd: (r.snapshotPeriodEnd as string | null) ?? null,
        snapshotMethodVersion: (r.snapshotMethodVersion as string | null) ?? null,
        snapshotGeneratedAt: (r.snapshotGeneratedAt as string | null) ?? null,
        generatedAt: (r.generatedAt as string | null) ?? null,
    };
}

export function loadStoredReports(): Report[] {
    return read<unknown>(GENERATED_KEY).map(normalizeStored);
}

export function storeLocalReport(report: Report): void {
    write(GENERATED_KEY, [report, ...read<unknown>(GENERATED_KEY)]);
}

export function discardLocalReport(id: number | string): void {
    write(GENERATED_KEY, read<unknown>(GENERATED_KEY).filter((r) => (r as Report).id !== id));
}

/** Newest locally stored report — shown by the editor when no ?id is given. */
export function loadCurrentReport(): Report | null {
    return loadStoredReports()[0] ?? null;
}

/* ---------- dataset-derived summary (no invented measurements) ---------- */

export function buildSummary(snapshot: HotspotSnapshot): ReportSummaryData {
    const peak = snapshot.items[0] ?? null;
    return {
        avgSurfaceTemp: snapshot.summary.mean_lst_c,
        peakTemp: peak?.temp ?? snapshot.summary.mean_p90_c,
        peakArea: peak?.name ?? '',
        criticalCount: snapshot.summary.severity_counts.critical,
        highCount: snapshot.summary.severity_counts.high,
        moderateCount: snapshot.summary.severity_counts.moderate,
        avgCanopy: snapshot.summary.canopy_mean_pct,
        mitigationProjects: snapshot.recommendations.length,
    };
}

/* ---------- rule-based recommendations (local logic, not AI) ---------- */

export function generateRecommendations(
    draft: ReportDraft,
    snapshot: HotspotSnapshot,
): string {
    const lines: string[] = [];
    const recommendations = snapshot.recommendations.slice(0, 3);
    const top = snapshot.items.slice(0, 3);

    if (recommendations.length > 0) {
        lines.push(
            `Prioritize these actions: ${recommendations
                .map((rec) => `${rec.action} in ${rec.barangay}`)
                .join('; ')}. These are the highest-ranked interventions from the ${snapshot.meta.period_start} to ${snapshot.meta.period_end} snapshot.`,
        );
        lines.push(
            'No verified cooling estimate is attached to these recommendations yet.',
        );
    } else if (top.length > 0) {
        lines.push(
            `Prioritize ${top.map((b) => b.name).join(', ')} — the hottest priority zones in ${draft.city} (peak ${top[0]?.temp.toFixed(1)}°C p90).`,
        );
    }

    if (draft.datasets.includes('canopy') || snapshot.summary.canopy_mean_pct < 25) {
        const lowest = [...snapshot.barangays]
            .filter((b) => b.tree_cover_pct != null)
            .sort((a, b) => a.tree_cover_pct - b.tree_cover_pct)[0];
        if (lowest) {
            lines.push(
                `Address canopy deficits in ${lowest.name} (${lowest.tree_cover_pct}% tree cover) and other low-cover barangays. No verified cooling estimate is attached to this recommendation yet.`,
            );
        }
    }

    const series = snapshot.summary.canopy_series;
    const proxyChange = series?.change_mean_pp;
    lines.push(
        series?.latest_mean_pct != null
            ? `A separate Sentinel-2 dry-season canopy proxy screen reads ${series.latest_mean_pct.toFixed(1)}% tree canopy for ${snapshot.meta.city} in ${series.latest_year}${proxyChange != null ? ` (${proxyChange >= 0 ? '+' : ''}${proxyChange.toFixed(1)} pp vs the ${series.baseline_year} proxy baseline)` : ''}. Treat year-to-year proxy shifts as screening signals, not verified tree loss or gain, and keep ESA WorldCover 2021 as the reference map. Re-run the assessment next reporting period to measure temperature change against the ${snapshot.meta.period_start} to ${snapshot.meta.period_end} baseline.`
            : `Re-run the assessment next reporting period to measure temperature change against the ${snapshot.meta.period_start} to ${snapshot.meta.period_end} baseline. Annual canopy proxy series is unavailable for this snapshot.`,
    );
    return lines.join('\n');
}

/* ---------- generation ---------- */

function formatDate(date: Date): string {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Build the POST /api/reports payload from a builder draft. All numbers
 *  come from the real hotspot snapshot passed by the report builder. */
export function buildReportPayload(
    draft: ReportDraft,
    snapshot: HotspotSnapshot,
): ReportPayload {
    const summary = buildSummary(snapshot);
    const area =
        draft.coverage === 'Entire city'
            ? `${draft.city} (All Areas)`
            : draft.autoPriorityAreas || draft.areas.length === 0
              ? `${draft.city} (Priority Areas)`
              : draft.areas.join(', ');
    return {
        title: draft.title.trim() || `${draft.type} — ${draft.city}`,
        type: draft.type,
        status: 'ready',
        area,
        city: draft.city,
        coverage: draft.coverage,
        periodStart: snapshot.meta.period_start,
        periodEnd: snapshot.meta.period_end,
        preparedBy: draft.preparedBy,
        autoPriorityAreas: draft.autoPriorityAreas,
        datasets: [...draft.datasets],
        areas: draft.autoPriorityAreas ? [] : [...draft.areas],
        sections: [...draft.sections],
        recommendations: draft.recommendations,
        avgSurfaceTemp: summary.avgSurfaceTemp,
        peakTemp: summary.peakTemp,
        peakArea: summary.peakArea,
        criticalCount: summary.criticalCount,
        highCount: summary.highCount,
        moderateCount: summary.moderateCount,
        avgCanopy: summary.avgCanopy,
        mitigationProjects: summary.mitigationProjects,
        snapshotHash: snapshot.meta.snapshot_hash ?? null,
        snapshotPeriodStart: snapshot.meta.period_start,
        snapshotPeriodEnd: snapshot.meta.period_end,
        snapshotMethodVersion: snapshot.meta.method_version,
        snapshotGeneratedAt: snapshot.meta.generated_at,
        generatedAt: new Date().toISOString(),
    };
}

/** Local-only fallback when the API is unreachable: give the report a UUID
 *  and persist it so the user still reaches the editor. The next Save from
 *  the editor pushes it to the backend and removes the local copy. */
export function buildLocalReport(payload: ReportPayload): Report {
    return {
        ...payload,
        id: crypto.randomUUID(),
        date: formatDate(new Date()),
    };
}