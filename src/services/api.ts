import type {
    AuthUser,
    Barangay,
    HealthResponse,
    HotspotSnapshot,
    Report,
    ReportPayload,
    TrackedMitigationProject,
    TrackedMitigationProjectInput,
    TrackedMitigationProjectPatch,
    UserPreferences,
} from '../types';
import type {
    AttestationLookup,
    AttestationMessage,
    GeoJsonHashResult,
    PublicAttestationDirectory,
    RecordAttestationBody,
    ReportAttestationRecord,
    SimulateResult,
    TxAttestationLookup,
    XdrPrepareParams,
} from '../types/stellar';
import type {
    ClimateAnswer,
    ClimateHistoryTurn,
    ClimateMention,
    ClimateMentionOptions,
    ClimateStatus,
    ClimateThreadDetail,
    ClimateThreadSummary,
} from '../types/climate';
import type {
    AttestationAttempt,
    LinkedWallet,
    TransactionsOverview,
    WalletLinkChallenge,
    WalletSyncResult,
} from '../types/wallets';
import { loadStoredReports } from '../reports/reportService';
import { regionForCity } from '../contexts/CityContext';

/* ==========================
   API SERVICE LAYER
   The Python/FastAPI backend (see backend/) serves these endpoints:
     GET  /api/health
     POST /api/auth/login
     POST /api/auth/logout
     GET  /api/auth/me
     GET  /api/preferences
     PUT  /api/preferences
     GET  /api/hotspots/latest
     GET  /api/hotspots/overview
     GET  /api/reports
   Base URL comes from VITE_API_URL (frontend .env). Authentication uses
   an HTTP-only session cookie — fetch calls must send credentials.

   Hotspot reads fall back to the bundled real snapshot JSON for the selected
   pilot LGU when the backend is unreachable or returns an unexpected shape;
   reports and other user data surface explicit failure states instead of
   inventing values.
========================== */

const API_BASE: string = import.meta.env.VITE_API_URL ?? '';

/* ---------- response shape guards ---------- */

function isBarangayArray(data: unknown): data is Barangay[] {
    return (
        Array.isArray(data) &&
        data.every(
            (b) =>
                typeof b?.name === 'string' &&
                typeof b?.temp === 'number' &&
                typeof b?.canopy === 'number' &&
                typeof b?.severity === 'string',
        )
    );
}

function isHotspotSnapshot(data: unknown): data is HotspotSnapshot {
    const snapshot = data as HotspotSnapshot | null;
    return (
        !!snapshot &&
        typeof snapshot.meta?.city === 'string' &&
        typeof snapshot.meta?.period_start === 'string' &&
        typeof snapshot.meta?.period_end === 'string' &&
        typeof snapshot.meta?.source === 'string' &&
        typeof snapshot.summary?.mean_lst_c === 'number' &&
        Array.isArray(snapshot.summary?.land_cover) &&
        Array.isArray(snapshot.barangays) &&
        Array.isArray(snapshot.recommendations) &&
        isBarangayArray(snapshot.items)
    );
}

/** Normalize a backend report row into the frontend Report shape. The API
 *  serializes camelCase (periodStart, preparedBy, …) but older deployments
 *  emitted snake_case (period_start, …) — accept both so the UI never shows
 *  blanks for periods/prepared-by/summary numbers. */
function fromBackendReport(raw: unknown): Report {
    const r = (raw ?? {}) as Record<string, unknown>;
    const pick = (camel: string, snake: string): unknown => r[camel] ?? r[snake];
    const asStr = (v: unknown): string | null => (v == null ? null : String(v));
    const asNum = (v: unknown): number | null => (v == null ? null : Number(v));
    return {
        id: (r.id as Report['id']) ?? crypto.randomUUID(),
        title: asStr(pick('title', 'title')) ?? 'Untitled report',
        type: asStr(pick('type', 'type')) ?? 'Report',
        status: ((pick('status', 'status') as Report['status']) ?? 'ready'),
        date: asStr(pick('date', 'date')) ?? '',
        area: asStr(pick('area', 'area')),
        city: asStr(pick('city', 'city')),
        coverage: asStr(pick('coverage', 'coverage')),
        periodStart: asStr(pick('periodStart', 'period_start')),
        periodEnd: asStr(pick('periodEnd', 'period_end')),
        preparedBy: asStr(pick('preparedBy', 'prepared_by')),
        autoPriorityAreas: (pick('autoPriorityAreas', 'auto_priority_areas') as boolean | undefined) ?? false,
        datasets: Array.isArray(pick('datasets', 'datasets')) ? (pick('datasets', 'datasets') as Report['datasets']) : [],
        sections: Array.isArray(pick('sections', 'sections')) ? (pick('sections', 'sections') as Report['sections']) : [],
        areas: Array.isArray(pick('areas', 'areas')) ? (pick('areas', 'areas') as string[]) : [],
        recommendations: asStr(pick('recommendations', 'recommendations')) ?? '',
        avgSurfaceTemp: asNum(pick('avgSurfaceTemp', 'avg_surface_temp')),
        peakTemp: asNum(pick('peakTemp', 'peak_temp')),
        peakArea: asStr(pick('peakArea', 'peak_area')),
        criticalCount: asNum(pick('criticalCount', 'critical_count')),
        highCount: asNum(pick('highCount', 'high_count')),
        moderateCount: asNum(pick('moderateCount', 'moderate_count')),
        avgCanopy: asNum(pick('avgCanopy', 'avg_canopy')),
        mitigationProjects: asNum(pick('mitigationProjects', 'mitigation_projects')),
        snapshotHash: asStr(pick('snapshotHash', 'snapshot_hash')),
        snapshotPeriodStart: asStr(pick('snapshotPeriodStart', 'snapshot_period_start')),
        snapshotPeriodEnd: asStr(pick('snapshotPeriodEnd', 'snapshot_period_end')),
        snapshotMethodVersion: asStr(pick('snapshotMethodVersion', 'snapshot_method_version')),
        snapshotGeneratedAt: asStr(pick('snapshotGeneratedAt', 'snapshot_generated_at')),
        generatedAt: asStr(pick('generatedAt', 'generated_at')),
        ownerId: asNum(pick('ownerId', 'owner_id')),
        ownerName: asStr(pick('ownerName', 'owner_name')),
        // Attestation summary — absent on old deployments/local reports.
        attestationCount: asNum(pick('attestationCount', 'attestation_count')) ?? undefined,
        attestedCurrent:
            (pick('attestedCurrent', 'attested_current') as boolean | undefined) ?? undefined,
        attestedAt: asStr(pick('attestedAt', 'attested_at')),
    };
}

function isReportArray(data: unknown): data is Report[] {
    return (
        Array.isArray(data) &&
        data.every(
            (r) =>
                typeof r?.title === 'string' &&
                typeof r?.type === 'string' &&
                typeof r?.date === 'string' &&
                (r.id as unknown) != null &&
                (r.status === 'ready' || r.status === 'processing'),
        )
    );
}

/* ---------- fetch helpers ---------- */

export class ApiError extends Error {
    status: number;
    retryAfter?: number;

    constructor(message: string, status: number, retryAfter?: number) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.retryAfter = retryAfter;
    }
}

async function fromApi<T>(
    path: string,
    fallback: T,
    validate: (data: unknown) => data is T,
): Promise<T> {
    try {
        const res = await fetch(`${API_BASE}${path}`, { credentials: 'include' });
        if (!res.ok) {
            return fallback;
        }
        const data: unknown = await res.json();
        return validate(data) ? data : fallback;
    } catch {
        return fallback;
    }
}

async function authFetch<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        ...init,
    });
    if (!res.ok) {
        let detail = `Request failed (${res.status})`;
        try {
            const body = (await res.json()) as { detail?: unknown };
            if (typeof body.detail === 'string') {
                detail = body.detail;
            } else if (Array.isArray(body.detail) && body.detail.length > 0) {
                const first = body.detail[0] as { msg?: string };
                if (first?.msg) detail = first.msg;
            }
        } catch {
            /* non-JSON error body */
        }
        const retryRaw = res.headers.get('Retry-After');
        throw new ApiError(detail, res.status, retryRaw ? Number(retryRaw) : undefined);
    }
    if (res.status === 204) {
        return undefined as T;
    }
    return (await res.json()) as T;
}

/* ---------- hotspot snapshot ---------- */

const HOTSPOT_CITY = 'Quezon City';
const HOTSPOT_SLUGS: Record<string, string> = {
    Caloocan: 'caloocan',
    'Las Piñas': 'las-pinas',
    Makati: 'makati',
    Malabon: 'malabon',
    Mandaluyong: 'mandaluyong',
    Manila: 'manila',
    Marikina: 'marikina',
    Muntinlupa: 'muntinlupa',
    Navotas: 'navotas',
    'Parañaque': 'paranaque',
    Pasay: 'pasay',
    Pasig: 'pasig',
    Pateros: 'pateros',
    'Quezon City': 'quezon-city',
    'San Juan': 'san-juan',
    Taguig: 'taguig',
    Valenzuela: 'valenzuela',
    Baco: 'baco',
    Bansud: 'bansud',
    Bongabong: 'bongabong',
    Bulalacao: 'bulalacao',
    'Calapan City': 'calapan-city',
    Gloria: 'gloria',
    Mansalay: 'mansalay',
    Naujan: 'naujan',
    Pinamalayan: 'pinamalayan',
    Pola: 'pola',
    'Puerto Galera': 'puerto-galera',
    Roxas: 'roxas',
    'San Teodoro': 'san-teodoro',
    Socorro: 'socorro',
    Victoria: 'victoria',
};

export function hotspotSlug(city: string): string {
    return HOTSPOT_SLUGS[city] ?? city.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

const latestSnapshotRequests = new Map<string, Promise<HotspotSnapshot>>();

async function fetchHotspotSnapshotUncached(
    city: string = HOTSPOT_CITY,
    snapshotHash?: string | null,
): Promise<HotspotSnapshot> {
    const params = new URLSearchParams({ city });
    if (snapshotHash) params.set('snapshot_hash', snapshotHash);
    const apiUrl = `${API_BASE}/api/hotspots/latest?${params.toString()}`;

    try {
        const response = await fetch(apiUrl, { credentials: 'include' });
        if (response.ok) {
            const data: unknown = await response.json();
            if (isHotspotSnapshot(data)) {
                // Older deployments ignore snapshot_hash and return the latest
                // snapshot; never let that silently masquerade as a pinned one.
                if (!snapshotHash || data.meta.snapshot_hash === snapshotHash) {
                    return {
                        ...data,
                        meta: { ...data.meta, storage: data.meta.storage ?? 'database' },
                    };
                }
            }
        }
    } catch {
        // The bundled snapshot below keeps the pilot usable without a live API.
    }

    const snapshotDir =
        regionForCity(city) === 'oriental-mindoro'
            ? 'hotspots_oriental_mindoro'
            : 'hotspots_ncr';
    const bundledUrls = [
        `/data/${snapshotDir}/${hotspotSlug(city)}.json`,
        ...(city === HOTSPOT_CITY ? ['/data/hotspots_qc_latest.json'] : []),
    ];
    for (const url of bundledUrls) {
        try {
            const bundled = await fetch(url);
            if (bundled.ok) {
                const data: unknown = await bundled.json();
                if (isHotspotSnapshot(data)) {
                    if (!snapshotHash || data.meta.snapshot_hash === snapshotHash) {
                        return { ...data, meta: { ...data.meta, storage: 'bundled' } };
                    }
                }
            }
        } catch {
            /* try the next local fallback */
        }
    }

    if (snapshotHash) {
        throw new Error(
            `Pinned snapshot ${snapshotHash.slice(0, 12)} is not available for ${city}.`,
        );
    }
    throw new Error('No real hotspot snapshot is available.');
}

/**
 * Deduplicate latest-snapshot requests per city so mounted keep-alive pages,
 * React StrictMode remounts, and city switches share one in-flight/completed
 * snapshot payload. Pinned snapshot lookups stay uncached so provenance is
 * always checked against the requested hash.
 */
function fetchHotspotSnapshot(
    city: string = HOTSPOT_CITY,
    snapshotHash?: string | null,
): Promise<HotspotSnapshot> {
    if (snapshotHash) return fetchHotspotSnapshotUncached(city, snapshotHash);
    const existing = latestSnapshotRequests.get(city);
    if (existing) return existing;
    const request = fetchHotspotSnapshotUncached(city);
    latestSnapshotRequests.set(city, request);
    request.catch(() => {
        if (latestSnapshotRequests.get(city) === request) {
            latestSnapshotRequests.delete(city);
        }
    });
    return request;
}

/** Compact all-LGU payload, or null when this deployment cannot serve it. */
async function fetchHotspotOverview(): Promise<unknown> {
    try {
        const response = await fetch(`${API_BASE}/api/hotspots/overview`, {
            credentials: 'include',
        });
        return response.ok ? await response.json() : null;
    } catch {
        return null;
    }
}

/* ---------- api surface ---------- */

export interface ReportListResult {
    reports: Report[];
    /** Locally stored drafts included in `reports`. */
    localCount: number;
    /** True when `GET /api/reports` could not be trusted; callers must not
     *  present this as a confirmed empty report library. */
    remoteFailed: boolean;
    failureStatus?: number;
    failureKind?: 'auth' | 'server' | 'network' | 'unexpected';
}

async function fetchReportsWithStatus(network?: string): Promise<ReportListResult> {
    const local = loadStoredReports();
    const qs = network ? `?network=${encodeURIComponent(network)}` : '';
    try {
        const response = await fetch(`${API_BASE}/api/reports${qs}`, {
            credentials: 'include',
        });
        if (!response.ok) {
            return {
                reports: local,
                localCount: local.length,
                remoteFailed: true,
                failureStatus: response.status,
                failureKind:
                    response.status === 401 || response.status === 403
                        ? 'auth'
                        : 'server',
            };
        }
        const data: unknown = await response.json();
        if (!isReportArray(data)) {
            return {
                reports: local,
                localCount: local.length,
                remoteFailed: true,
                failureStatus: response.status,
                failureKind: 'unexpected',
            };
        }
        const remote = data.map(fromBackendReport);
        return {
            reports: [...local, ...remote],
            localCount: local.length,
            remoteFailed: false,
        };
    } catch {
        // Keep locally saved drafts available, but tell the caller the remote
        // list failed so it can show an offline/error state instead of "empty".
        return {
            reports: local,
            localCount: local.length,
            remoteFailed: true,
            failureKind: 'network',
        };
    }
}

export const api = {
    getHealth: (): Promise<HealthResponse> =>
        fromApi('/api/health', { status: 'ok' }, (d): d is HealthResponse =>
            typeof (d as HealthResponse | null)?.status === 'string',
        ),
    getHotspots: async (city: string = HOTSPOT_CITY): Promise<Barangay[]> =>
        (await fetchHotspotSnapshot(city)).items,
    getHotspotSnapshot: fetchHotspotSnapshot,
    getHotspotOverview: fetchHotspotOverview,
    getReportsWithStatus: fetchReportsWithStatus,
    getReports: async (network?: string): Promise<Report[]> =>
        (await fetchReportsWithStatus(network)).reports,
    getReport: async (id: number | string, network?: string): Promise<Report> =>
        fromBackendReport(
            await authFetch<unknown>(
                `/api/reports/${id}${network ? `?network=${encodeURIComponent(network)}` : ''}`,
            ),
        ),

    mitigation: {
        projects: {
            list: (
                opts?: { city?: string; reportId?: number },
            ): Promise<TrackedMitigationProject[]> => {
                const params = new URLSearchParams();
                if (opts?.city) params.set('city', opts.city);
                if (opts?.reportId) params.set('report_id', String(opts.reportId));
                const qs = params.toString();
                return authFetch<unknown>(
                    `/api/mitigation/projects${qs ? `?${qs}` : ''}`,
                ).then((data) =>
                    Array.isArray(data)
                        ? (data as TrackedMitigationProject[])
                        : [],
                );
            },
            create: (
                payload: TrackedMitigationProjectInput,
            ): Promise<TrackedMitigationProject> =>
                authFetch<TrackedMitigationProject>('/api/mitigation/projects', {
                    method: 'POST',
                    body: JSON.stringify(payload),
                }),
            update: (
                id: number,
                patch: TrackedMitigationProjectPatch,
            ): Promise<TrackedMitigationProject> =>
                authFetch<TrackedMitigationProject>(
                    `/api/mitigation/projects/${id}`,
                    {
                        method: 'PATCH',
                        body: JSON.stringify(patch),
                    },
                ),
            remove: (id: number): Promise<void> =>
                authFetch<void>(`/api/mitigation/projects/${id}`, {
                    method: 'DELETE',
                }),
        },
    },

    reports: {
        create: async (payload: ReportPayload): Promise<Report> =>
            fromBackendReport(
                await authFetch<unknown>('/api/reports', {
                    method: 'POST',
                    body: JSON.stringify(payload),
                }),
            ),
        update: async (
            id: number,
            patch: Partial<ReportPayload>,
            network?: string,
        ): Promise<Report> =>
            fromBackendReport(
                await authFetch<unknown>(
                    `/api/reports/${id}${network ? `?network=${encodeURIComponent(network)}` : ''}`,
                    {
                        method: 'PUT',
                        body: JSON.stringify(patch),
                    },
                ),
            ),
        remove: (id: number): Promise<void> =>
            authFetch<void>(`/api/reports/${id}`, { method: 'DELETE' }),

        /** Server-authoritative hash + canonical payload for attestation. */
        attestationMessage: (id: number | string): Promise<AttestationMessage> =>
            authFetch<AttestationMessage>(`/api/reports/${id}/attestation-message`),

        /** Week 2: unsigned XDR preparation params (hash + prevHash + contract + args). */
        xdrPrepare: (id: number | string, network?: string): Promise<XdrPrepareParams> =>
            authFetch<XdrPrepareParams>(
                `/api/reports/${id}/xdr-prepare${network ? `?network=${encodeURIComponent(network)}` : ''}`,
            ),

        /** Persisted proof history (needs a session). */
        listAttestations: (
            id: number | string,
            network?: string,
        ): Promise<ReportAttestationRecord[]> =>
            authFetch<unknown>(
                `/api/reports/${id}/attestation${network ? `?network=${encodeURIComponent(network)}` : ''}`,
            ).then((data) =>
                Array.isArray(data) &&
                data.every((r) => typeof r?.stellarHash === 'string' && typeof r?.txHash === 'string')
                    ? (data as ReportAttestationRecord[])
                    : [],
            ),

        /** Store a confirmed on-chain attestation (auth required; 409 on stale hash). */
        recordAttestation: async (
            id: number | string,
            body: RecordAttestationBody,
        ): Promise<ReportAttestationRecord> =>
            authFetch<ReportAttestationRecord>(`/api/reports/${id}/attestation`, {
                method: 'POST',
                body: JSON.stringify(body),
            }),

        /** Track the intent to attest (pending) before the wallet is asked to sign. */
        createAttestationAttempt: (
            id: number | string,
            body: { wallet: string; network: string },
        ): Promise<AttestationAttempt> =>
            authFetch<AttestationAttempt>(`/api/reports/${id}/attestation-attempts`, {
                method: 'POST',
                body: JSON.stringify(body),
            }),

        /** Close a pending attempt as failed (declined / rejected / timed out). */
        failAttestationAttempt: (
            id: number | string,
            attemptId: number,
            body: { errorCode?: string; errorMessage?: string },
        ): Promise<AttestationAttempt> =>
            authFetch<AttestationAttempt>(
                `/api/reports/${id}/attestation-attempts/${attemptId}`,
                {
                    method: 'PATCH',
                    body: JSON.stringify(body),
                },
            ),
    },

    climate: {
        /** Grounded assistant answer (Gemini when configured, rules fallback otherwise). */
        ask: (
            question: string,
            opts?: {
                city?: string;
                history?: ClimateHistoryTurn[];
                mentions?: ClimateMention[];
                threadId?: number | null;
            },
        ): Promise<ClimateAnswer> =>
            authFetch<ClimateAnswer>('/api/climate/ask', {
                method: 'POST',
                body: JSON.stringify({
                    question,
                    city: opts?.city ?? HOTSPOT_CITY,
                    history: opts?.history ?? [],
                    mentions: opts?.mentions ?? [],
                    ...(opts?.threadId != null
                        ? { threadId: opts.threadId }
                        : {}),
                }),
            }),

        /** Assistant mode, snapshot availability, and today's remaining quota. */
        status: (city: string = HOTSPOT_CITY): Promise<ClimateStatus> =>
            authFetch<ClimateStatus>(
                `/api/climate/status?city=${encodeURIComponent(city)}`,
            ),

        /** Canonical barangay PSGCs and stored reports available for @ mentions. */
        mentions: (
            city: string = HOTSPOT_CITY,
        ): Promise<ClimateMentionOptions> =>
            authFetch<ClimateMentionOptions>(
                `/api/climate/mentions?city=${encodeURIComponent(city)}`,
            ),

        /** Persisted conversations for the signed-in user and active city. */
        threads: (
            city: string = HOTSPOT_CITY,
        ): Promise<ClimateThreadSummary[]> =>
            authFetch<ClimateThreadSummary[]>(
                `/api/climate/threads?city=${encodeURIComponent(city)}`,
            ),

        thread: (id: number): Promise<ClimateThreadDetail> =>
            authFetch<ClimateThreadDetail>(`/api/climate/threads/${id}`),

        deleteThread: (id: number): Promise<void> =>
            authFetch<void>(`/api/climate/threads/${id}`, {
                method: 'DELETE',
            }),
    },

    wallets: {
        /** Wallets linked to the signed-in account. */
        list: (): Promise<LinkedWallet[]> => authFetch<LinkedWallet[]>('/api/wallets'),

        createChallenge: (
            publicKey: string,
            network: string,
        ): Promise<WalletLinkChallenge> =>
            authFetch<WalletLinkChallenge>('/api/wallets/link-challenge', {
                method: 'POST',
                body: JSON.stringify({ publicKey, network }),
            }),

        link: (challengeId: number, signedMessage: string): Promise<LinkedWallet> =>
            authFetch<LinkedWallet>('/api/wallets/link', {
                method: 'POST',
                body: JSON.stringify({ challengeId, signedMessage }),
            }),

        unlink: (walletId: number): Promise<{ message: string }> =>
            authFetch<{ message: string }>(`/api/wallets/${walletId}`, {
                method: 'DELETE',
            }),

        /** Backfill / incrementally sync this wallet's attest txs from Horizon. */
        sync: (walletId: number): Promise<WalletSyncResult> =>
            authFetch<WalletSyncResult>(`/api/wallets/${walletId}/sync`, {
                method: 'POST',
            }),
    },

    transactions: {
        overview: (opts?: {
            scope?: 'mine' | 'all';
            network?: string;
            status?: string;
        }): Promise<TransactionsOverview> => {
            const params = new URLSearchParams();
            if (opts?.scope) params.set('scope', opts.scope);
            if (opts?.network) params.set('network', opts.network);
            if (opts?.status) params.set('status', opts.status);
            const qs = params.toString();
            return authFetch<TransactionsOverview>(
                `/api/transactions/overview${qs ? `?${qs}` : ''}`,
            );
        },
    },

    auth: {
        login: (email: string, password: string): Promise<AuthUser> =>
            authFetch('/api/auth/login', {
                method: 'POST',
                body: JSON.stringify({ email, password }),
            }),
        logout: (): Promise<void> =>
            authFetch<void>('/api/auth/logout', { method: 'POST' }),
        me: (): Promise<AuthUser | null> =>
            authFetch<AuthUser | null>('/api/auth/me').catch(() => null),
        register: (payload: {
            name: string;
            email: string;
            password: string;
            confirm_password: string;
            organization: string;
            role?: string;
        }): Promise<AuthUser> =>
            authFetch('/api/auth/register', {
                method: 'POST',
                body: JSON.stringify(payload),
            }),
        verifyEmail: (token: string): Promise<{ message: string }> =>
            authFetch('/api/auth/verify-email', {
                method: 'POST',
                body: JSON.stringify({ token }),
            }),
        resendVerification: (email: string): Promise<{ message: string }> =>
            authFetch('/api/auth/resend-verification', {
                method: 'POST',
                body: JSON.stringify({ email }),
            }),
        forgotPassword: (email: string): Promise<{ message: string }> =>
            authFetch('/api/auth/forgot-password', {
                method: 'POST',
                body: JSON.stringify({ email }),
            }),
        resetPassword: (payload: {
            token: string;
            new_password: string;
            confirm_password: string;
        }): Promise<{ message: string }> =>
            authFetch('/api/auth/reset-password', {
                method: 'POST',
                body: JSON.stringify(payload),
            }),
    },

    account: {
        me: (): Promise<AuthUser> => authFetch('/api/account/me'),
        updateProfile: (name: string): Promise<AuthUser> =>
            authFetch('/api/account/profile', {
                method: 'PUT',
                body: JSON.stringify({ name }),
            }),
        requestEmailChange: (new_email: string, current_password: string): Promise<{ message: string }> =>
            authFetch('/api/account/email/request', {
                method: 'POST',
                body: JSON.stringify({ new_email, current_password }),
            }),
        pendingEmail: (): Promise<{ new_email: string | null; expires_at: string | null }> =>
            authFetch('/api/account/email/pending'),
        cancelPendingEmail: (): Promise<{ message: string }> =>
            authFetch('/api/account/email/pending', { method: 'DELETE' }),
        verifyEmailChange: (token: string): Promise<AuthUser> =>
            authFetch('/api/account/email/verify', {
                method: 'POST',
                body: JSON.stringify({ token }),
            }),
        changePassword: (payload: {
            current_password: string;
            new_password: string;
            confirm_password: string;
        }): Promise<{ message: string }> =>
            authFetch('/api/account/password', {
                method: 'PUT',
                body: JSON.stringify(payload),
            }),
    },

    preferences: {
        get: (): Promise<UserPreferences> =>
            authFetch<UserPreferences>('/api/preferences'),
        update: (patch: Partial<UserPreferences>): Promise<UserPreferences> =>
            authFetch<UserPreferences>('/api/preferences', {
                method: 'PUT',
                body: JSON.stringify(patch),
            }),
    },

    stellar: {
        /** Week 2: pre-flight simulation proxy (structured codes, see docs/rpc-errors.md). */
        simulate: (xdr: string, network?: string): Promise<SimulateResult> =>
            authFetch<SimulateResult>('/api/stellar/simulate', {
                method: 'POST',
                body: JSON.stringify(network ? { xdr, network } : { xdr }),
            }),

        /** Week 2: deterministic GeoJSON hashing pipeline. */
        geojsonHash: (geojson: Record<string, unknown>): Promise<GeoJsonHashResult> =>
            authFetch<GeoJsonHashResult>('/api/stellar/geojson-hash', {
                method: 'POST',
                body: JSON.stringify({ geojson }),
            }),

        /** Week 3: public proof lookup by digest (no authentication required). */
        lookupAttestation: (hash: string, network?: string): Promise<AttestationLookup> =>
            authFetch<AttestationLookup>(
                `/api/stellar/attestation/${encodeURIComponent(hash)}${
                    network ? `?network=${encodeURIComponent(network)}` : ''
                }`,
            ),

        /** Week 4: public confirmed-proof directory + adoption snapshot. */
        listPublicAttestations: (
            network?: string,
            opts?: {
                contractId?: string;
                limit?: number;
                offset?: number;
                q?: string;
                matchesCurrentContent?: boolean;
            },
        ): Promise<PublicAttestationDirectory> => {
            const params = new URLSearchParams();
            if (network) params.set('network', network);
            if (opts?.contractId) params.set('contractId', opts.contractId);
            if (opts?.limit) params.set('limit', String(opts.limit));
            if (opts?.offset) params.set('offset', String(opts.offset));
            if (opts?.q?.trim()) params.set('q', opts.q.trim());
            if (typeof opts?.matchesCurrentContent === 'boolean') {
                params.set('matchesCurrentContent', String(opts.matchesCurrentContent));
            }
            const qs = params.toString();
            return authFetch<PublicAttestationDirectory>(
                `/api/stellar/attestations${qs ? `?${qs}` : ''}`,
            );
        },

        /** Week 3: resolve a Stellar transaction hash to its attestation digest. */
        lookupAttestationByTx: (
            txHash: string,
            network?: string,
        ): Promise<TxAttestationLookup> =>
            authFetch<TxAttestationLookup>(
                `/api/stellar/attestation/tx/${encodeURIComponent(txHash)}${
                    network ? `?network=${encodeURIComponent(network)}` : ''
                }`,
            ),
    },
};
