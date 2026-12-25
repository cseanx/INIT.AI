import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../services/api';
import { useApiResource } from '../hooks/useApiResource';
import { useCity } from '../contexts/CityContext';
import { useAuth } from '../auth/AuthContext';
import Page from '../components/layout/Page';
import PanelHead from '../components/common/PanelHead';
import Card from '../components/common/Card';
import Toast, { type ToastMessage } from '../components/common/Toast';
import { LedgerList, LedgerRow } from '../components/common/LayoutPrimitives';
import MitigationProjectForm, {
    type MitigationProjectFormValues,
    type ReportOption,
} from '../components/mitigation/MitigationProjectForm';
import { canManageTrackedProject } from '../utils/permissions';
import { reportPeriod } from '../utils/reportScope';
import {
    CATEGORY_ICON,
    CATEGORY_LABEL,
    TRACKED_STATUS_BADGE,
    TRACKED_STATUS_LABEL,
    formatPhp,
    formatPopulation,
} from '../utils/decisionData';
import type {
    MitigationRecommendation,
    Report,
    TrackedMitigationProject,
    TrackedMitigationProjectInput,
} from '../types';

const ADD_BTN_CLASSES =
    'inline-flex min-h-[40px] w-auto cursor-pointer items-center gap-2 rounded-[12px] border-none bg-gradient-to-r from-primary to-accent p-[9px_16px] text-[12.5px] font-semibold text-white shadow-[0_8px_24px_rgba(var(--accent-glow),.3)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(var(--accent-glow),.4)] disabled:cursor-not-allowed disabled:opacity-45';
const TRACK_ROW_BTN_CLASSES =
    'inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-[9px] border border-white/[.14] bg-white/5 px-3 text-[12px] font-semibold text-white transition duration-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45';
const ROW_ACTION_CLASSES =
    'inline-flex min-h-[34px] cursor-pointer items-center rounded-[9px] px-2.5 text-[12px] font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-45';

function emptyFormValues(): MitigationProjectFormValues {
    return {
        title: '',
        barangay: '',
        psgc: null,
        category: 'tree-canopy',
        status: 'planned',
        budgetPhp: '',
        reportId: '',
        notes: '',
    };
}

function valuesFromProject(
    project: TrackedMitigationProject,
): MitigationProjectFormValues {
    return {
        title: project.title,
        barangay: project.barangay,
        psgc: project.psgc,
        category: project.category,
        status: project.status,
        budgetPhp: String(project.budgetPhp),
        reportId: project.reportId != null ? String(project.reportId) : '',
        notes: project.notes ?? '',
    };
}

function ProjectsSkeleton() {
    return (
        <div
            className="flex flex-col"
            role="status"
            aria-busy="true"
            aria-label="Loading tracked interventions"
        >
            <div className="mb-4 grid grid-cols-2 gap-4 border-b border-white/6 pb-4 sm:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="flex flex-col gap-2">
                        <div className="h-[10px] w-[60%] animate-pulse rounded-full bg-white/[.05]" />
                        <div className="h-[22px] w-[45%] animate-pulse rounded-full bg-white/[.07]" />
                    </div>
                ))}
            </div>
            {[0, 1, 2].map((i) => (
                <div
                    key={i}
                    className="flex animate-pulse items-center gap-3 border-b border-white/5 py-4 last:border-b-0"
                >
                    <div className="h-9 w-9 shrink-0 rounded-[11px] bg-white/[.06]" />
                    <div className="min-w-0 flex-1">
                        <div className="h-[13px] w-[46%] rounded-full bg-white/[.07]" />
                        <div className="mt-2 h-[10px] w-[68%] rounded-full bg-white/[.04]" />
                    </div>
                    <div className="h-[16px] w-[84px] rounded-full bg-white/[.06]" />
                </div>
            ))}
        </div>
    );
}

export default function Mitigation() {
    const { selected: activeCity } = useCity();
    const { user } = useAuth();
    const snapshotFetcher = useCallback(
        () => api.getHotspotSnapshot(activeCity),
        [activeCity],
    );
    const resource = useApiResource(snapshotFetcher);
    const snapshot = resource.data;
    const recommendations = snapshot?.recommendations ?? [];
    const critical = recommendations.filter((rec) => rec.priority === 'critical').length;
    const barangays = new Set(recommendations.map((rec) => rec.barangay)).size;

    const [projects, setProjects] = useState<TrackedMitigationProject[] | null>(null);
    const [projectsError, setProjectsError] = useState<string | null>(null);
    const [projectsReloadKey, setProjectsReloadKey] = useState(0);
    const [reports, setReports] = useState<Report[]>([]);
    const [reportsReloadKey, setReportsReloadKey] = useState(0);
    const [toast, setToast] = useState<ToastMessage | null>(null);

    const [formOpen, setFormOpen] = useState(false);
    const [formKey, setFormKey] = useState(0);
    const [editing, setEditing] = useState<TrackedMitigationProject | null>(null);
    const [prefill, setPrefill] = useState<Partial<MitigationProjectFormValues> | null>(
        null,
    );
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [confirmingDelete, setConfirmingDelete] = useState<number | null>(null);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const formRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let active = true;
        setProjects(null);
        setProjectsError(null);
        api.mitigation.projects
            .list({ city: activeCity })
            .then((rows) => {
                if (active) setProjects(rows);
            })
            .catch((error: unknown) => {
                if (!active) return;
                setProjectsError(
                    error instanceof Error
                        ? error.message
                        : 'Could not load tracked interventions.',
                );
            });
        return () => {
            active = false;
        };
    }, [activeCity, projectsReloadKey]);

    useEffect(() => {
        let active = true;
        api.getReports()
            .then((rows) => {
                if (active) setReports(rows);
            })
            .catch(() => {
                /* linking stays unavailable; project tracking still works */
            });
        return () => {
            active = false;
        };
    }, [reportsReloadKey]);

    useEffect(() => {
        function onVisible() {
            setProjectsReloadKey((key) => key + 1);
            setReportsReloadKey((key) => key + 1);
        }
        window.addEventListener('page-visible', onVisible);
        return () => window.removeEventListener('page-visible', onVisible);
    }, []);

    useEffect(() => {
        if (!toast) return;
        const timer = window.setTimeout(() => setToast(null), 3200);
        return () => window.clearTimeout(timer);
    }, [toast]);

    useEffect(() => {
        if (confirmingDelete == null) return;
        const timer = window.setTimeout(() => setConfirmingDelete(null), 4000);
        return () => window.clearTimeout(timer);
    }, [confirmingDelete]);

    // Switching city closes any open form and delete confirmation.
    useEffect(() => {
        setFormOpen(false);
        setEditing(null);
        setPrefill(null);
        setFormError(null);
        setConfirmingDelete(null);
    }, [activeCity]);

    const reportOptions = useMemo<ReportOption[]>(
        () =>
            reports
                .filter(
                    (report): report is Report & { id: number } =>
                        typeof report.id === 'number' &&
                        report.city === activeCity,
                )
                .map((report) => ({
                    id: report.id,
                    label: `${report.title} · ${reportPeriod(
                        report.snapshotPeriodStart ?? report.periodStart,
                        report.snapshotPeriodEnd ?? report.periodEnd,
                    )}`,
                })),
        [reports, activeCity],
    );

    const formReports = useMemo<ReportOption[]>(() => {
        const options = [...reportOptions];
        if (
            editing?.reportId != null &&
            !options.some((option) => option.id === editing.reportId)
        ) {
            options.push({
                id: editing.reportId,
                label: editing.reportTitle ?? `Report #${editing.reportId}`,
            });
        }
        return options;
    }, [reportOptions, editing]);

    const formInitial = useMemo<MitigationProjectFormValues>(() => {
        if (editing) return valuesFromProject(editing);
        return { ...emptyFormValues(), ...(prefill ?? {}) };
    }, [editing, prefill]);

    const projectsList = projects ?? [];
    const plannedCount = projectsList.filter((p) => p.status === 'planned').length;
    const inProgressCount = projectsList.filter((p) => p.status === 'in_progress').length;
    const completedCount = projectsList.filter((p) => p.status === 'completed').length;
    const totalBudget = projectsList.reduce(
        (sum, project) =>
            sum + (Number.isFinite(project.budgetPhp) ? project.budgetPhp : 0),
        0,
    );
    const priorityResidents = snapshot?.summary.exposure?.priority_population ?? null;

    function openForm(
        nextEditing: TrackedMitigationProject | null,
        nextPrefill: Partial<MitigationProjectFormValues> | null = null,
    ) {
        setEditing(nextEditing);
        setPrefill(nextPrefill);
        setFormError(null);
        setFormOpen(true);
        setFormKey((key) => key + 1);
        window.requestAnimationFrame(() => {
            formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
    }

    function closeForm() {
        setFormOpen(false);
        setEditing(null);
        setPrefill(null);
        setFormError(null);
    }

    function openFromRecommendation(rec: MitigationRecommendation) {
        openForm(null, {
            title: rec.action,
            barangay: rec.barangay,
            psgc: rec.psgc,
            category: rec.category,
            status: 'planned',
            notes: rec.rationale,
        });
    }

    async function handleSave(input: TrackedMitigationProjectInput) {
        setSaving(true);
        setFormError(null);
        try {
            if (editing) {
                const updated = await api.mitigation.projects.update(editing.id, {
                    title: input.title,
                    barangay: input.barangay,
                    psgc: input.psgc ?? null,
                    category: input.category,
                    status: input.status,
                    budgetPhp: input.budgetPhp,
                    notes: input.notes ?? '',
                    reportId: input.reportId ?? null,
                });
                setProjects((current) =>
                    current
                        ? current.map((project) =>
                              project.id === updated.id ? updated : project,
                          )
                        : [updated],
                );
                setToast({
                    id: Date.now(),
                    text: 'Tracked intervention updated.',
                    tone: 'success',
                });
            } else {
                const created = await api.mitigation.projects.create(input);
                setProjects((current) =>
                    current ? [created, ...current] : [created],
                );
                setToast({
                    id: Date.now(),
                    text: 'Intervention added to the tracker.',
                    tone: 'success',
                });
            }
            closeForm();
        } catch (error) {
            setFormError(
                error instanceof ApiError
                    ? error.message
                    : 'Could not save the intervention. Check the fields and try again.',
            );
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(project: TrackedMitigationProject) {
        if (confirmingDelete !== project.id) {
            setConfirmingDelete(project.id);
            return;
        }
        setDeletingId(project.id);
        try {
            await api.mitigation.projects.remove(project.id);
            setProjects((current) =>
                current ? current.filter((row) => row.id !== project.id) : [],
            );
            setConfirmingDelete(null);
            setToast({
                id: Date.now(),
                text: 'Tracked intervention deleted.',
                tone: 'success',
            });
        } catch (error) {
            setToast({
                id: Date.now(),
                text:
                    error instanceof ApiError
                        ? error.message
                        : 'Could not delete the intervention.',
                tone: 'error',
            });
        } finally {
            setDeletingId(null);
        }
    }

    return (
        <Page>
            <Card>
                <PanelHead
                    title="Tracked Interventions"
                    actions={
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full border border-white/8 bg-white/5 p-[6px_14px] text-[12px] text-[#999]">
                                {projects
                                    ? `${projectsList.length} for ${activeCity}`
                                    : activeCity}
                            </span>
                            {!formOpen &&
                            user &&
                            projects !== null &&
                            projectsList.length > 0 ? (
                                <button
                                    type="button"
                                    onClick={() => openForm(null)}
                                    className={ADD_BTN_CLASSES}
                                >
                                    <i
                                        className="fa-solid fa-plus text-[11px]"
                                        aria-hidden="true"
                                    ></i>
                                    Add intervention
                                </button>
                            ) : null}
                        </div>
                    }
                />

                {formOpen ? (
                    <div
                        ref={formRef}
                        className="mb-5 scroll-mt-6 border-b border-white/8 pb-5"
                    >
                        <div className="mb-4">
                            <h4 className="text-[13.5px] font-semibold text-white">
                                {editing
                                    ? 'Edit tracked intervention'
                                    : 'Track an intervention'}
                            </h4>
                            <p className="mt-1 text-[12px] leading-relaxed text-[#888]">
                                {editing
                                    ? 'Update status, budget, location, or the linked report.'
                                    : `Record a budgeted project in ${activeCity} and optionally link the saved report that documents its evidence.`}
                            </p>
                        </div>
                        <MitigationProjectForm
                            key={formKey}
                            city={activeCity}
                            barangays={snapshot?.barangays ?? []}
                            reports={formReports}
                            initial={formInitial}
                            isEditing={editing !== null}
                            saving={saving}
                            error={formError}
                            onSubmit={handleSave}
                            onCancel={closeForm}
                        />
                    </div>
                ) : null}

                {projectsError ? (
                    <div
                        role="status"
                        className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 px-4 py-3 text-[12.5px] leading-relaxed text-[#ffcf8a]"
                    >
                        <i
                            className="fa-solid fa-triangle-exclamation text-[12px]"
                            aria-hidden="true"
                        ></i>
                        <span className="min-w-0 flex-1">
                            Could not load tracked interventions. {projectsError}
                        </span>
                        <button
                            type="button"
                            onClick={() => setProjectsReloadKey((key) => key + 1)}
                            className="inline-flex min-h-[36px] cursor-pointer items-center rounded-[10px] border border-[#ffb03a]/30 bg-white/[.04] px-3 text-[12px] font-semibold text-white transition hover:bg-white/10"
                        >
                            Retry
                        </button>
                    </div>
                ) : projects === null ? (
                    <ProjectsSkeleton />
                ) : projectsList.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-white/10 bg-white/[.02] px-6 py-10 text-center">
                        <i
                            className="fa-solid fa-clipboard-list text-[20px] text-[#777]"
                            aria-hidden="true"
                        ></i>
                        <p className="text-[13px] font-semibold text-[#ddd]">
                            No tracked interventions yet
                        </p>
                        <p className="max-w-[52ch] text-[12px] leading-relaxed text-[#888]">
                            Turn a recommendation into a budgeted project with a status
                            and optional link to a saved report. Cooling impact is not
                            modeled.
                        </p>
                        {user ? (
                            <button
                                type="button"
                                onClick={() => openForm(null)}
                                className={`${ADD_BTN_CLASSES} mt-1`}
                            >
                                <i
                                    className="fa-solid fa-plus text-[11px]"
                                    aria-hidden="true"
                                ></i>
                                Add intervention
                            </button>
                        ) : null}
                        <p className="mt-1 text-[11px] leading-relaxed text-[#777]">
                            Or choose <strong className="font-semibold text-[#999]">Track</strong>{' '}
                            beside a recommendation below.
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="mb-4 grid grid-cols-2 gap-x-6 gap-y-3 border-b border-white/6 pb-4 sm:grid-cols-4">
                            <div>
                                <span className="block text-[11.5px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Planned
                                </span>
                                <strong className="mt-1 block text-[22px] font-bold leading-none tabular-nums">
                                    {plannedCount}
                                </strong>
                            </div>
                            <div>
                                <span className="block text-[11.5px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    In progress
                                </span>
                                <strong className="mt-1 block text-[22px] font-bold leading-none tabular-nums text-gold">
                                    {inProgressCount}
                                </strong>
                            </div>
                            <div>
                                <span className="block text-[11.5px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Completed
                                </span>
                                <strong className="mt-1 block text-[22px] font-bold leading-none tabular-nums text-mint">
                                    {completedCount}
                                </strong>
                            </div>
                            <div>
                                <span className="block text-[11.5px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Total budget
                                </span>
                                <strong className="mt-1 block text-[16px] font-semibold leading-tight tabular-nums">
                                    {formatPhp(totalBudget)}
                                </strong>
                                <span className="mt-1 block text-[11px] text-[#888]">
                                    team-entered PHP
                                </span>
                            </div>
                        </div>

                        <LedgerList>
                            {projectsList.map((project) => {
                                const canManage = canManageTrackedProject(user, project);
                                const isConfirming = confirmingDelete === project.id;
                                const isDeleting = deletingId === project.id;
                                const linked = project.reportId != null;
                                return (
                                    <LedgerRow
                                        key={project.id}
                                        media={
                                            <span
                                                className={`flex h-9 w-9 items-center justify-center rounded-[11px] text-[13px] ${
                                                    project.status === 'completed'
                                                        ? 'bg-mint/15 text-mint'
                                                        : project.status === 'in_progress'
                                                          ? 'bg-[#ffd23f]/15 text-gold'
                                                          : 'bg-white/[.06] text-[#bbb]'
                                                }`}
                                            >
                                                <i
                                                    className={`fa-solid ${CATEGORY_ICON[project.category]}`}
                                                    aria-hidden="true"
                                                ></i>
                                            </span>
                                        }
                                        title={
                                            <span className="flex flex-wrap items-center gap-2">
                                                <span>{project.title}</span>
                                                <span
                                                    className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${TRACKED_STATUS_BADGE[project.status]}`}
                                                >
                                                    {TRACKED_STATUS_LABEL[project.status]}
                                                </span>
                                            </span>
                                        }
                                        tags={[
                                            CATEGORY_LABEL[project.category],
                                            project.barangay,
                                        ]}
                                        subtitle={
                                            <span className="flex flex-col gap-0.5">
                                                {project.notes ? (
                                                    <span className="line-clamp-2">
                                                        {project.notes}
                                                    </span>
                                                ) : null}
                                                {linked ? (
                                                    <Link
                                                        to={`/report/edit?id=${project.reportId}&mode=view`}
                                                        className="inline-flex w-fit items-center gap-1.5 font-medium text-accent hover:underline"
                                                    >
                                                        <i
                                                            className="fa-solid fa-file-lines text-[10.5px]"
                                                            aria-hidden="true"
                                                        ></i>
                                                        {project.reportTitle ??
                                                            `Report #${project.reportId}`}
                                                    </Link>
                                                ) : (
                                                    <span className="text-[11.5px] text-[#777]">
                                                        No linked report
                                                    </span>
                                                )}
                                            </span>
                                        }
                                        meta={
                                            <div>
                                                <span className="block text-[14px] font-bold tabular-nums text-white">
                                                    {formatPhp(project.budgetPhp)}
                                                </span>
                                                <span className="block text-[10.5px] text-[#888]">
                                                    budget
                                                    {project.ownerName
                                                        ? ` · ${project.ownerName}`
                                                        : ''}
                                                </span>
                                            </div>
                                        }
                                        actions={
                                            canManage ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => openForm(project)}
                                                        disabled={isDeleting}
                                                        className={`${ROW_ACTION_CLASSES} cursor-pointer text-accent hover:bg-white/[.06]`}
                                                    >
                                                        Edit
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(project)}
                                                        disabled={isDeleting}
                                                        className={`${ROW_ACTION_CLASSES} cursor-pointer ${
                                                            isConfirming
                                                                ? 'bg-[#ff2d55] text-white hover:bg-[#ff2d55]/90'
                                                                : 'text-[#ff7a94] hover:bg-[rgba(255,45,85,.12)]'
                                                        }`}
                                                    >
                                                        {isDeleting ? (
                                                            <i
                                                                className="fa-solid fa-spinner fa-spin text-[11px]"
                                                                aria-hidden="true"
                                                            ></i>
                                                        ) : isConfirming ? (
                                                            'Confirm delete?'
                                                        ) : (
                                                            'Delete'
                                                        )}
                                                    </button>
                                                </>
                                            ) : undefined
                                        }
                                    />
                                );
                            })}
                        </LedgerList>

                        <p className="mt-4 flex items-start gap-2 border-t border-white/6 pt-3 text-[11.5px] leading-relaxed text-[#888]">
                            <i
                                className="fa-solid fa-circle-info mt-[2px] text-[11px] text-accent"
                                aria-hidden="true"
                            ></i>
                            <span>
                                Budgets and statuses are team-entered records. No verified
                                cooling estimate or cooling-per-peso model is attached;
                                barangays are validated against the current {activeCity}{' '}
                                snapshot.
                            </span>
                        </p>
                    </>
                )}
            </Card>

            <Card>
                <PanelHead
                    title="Recommended Interventions"
                    actions={
                        <span className="rounded-full border border-white/8 bg-white/5 p-[6px_14px] text-[12px] text-[#999]">
                            {snapshot
                                ? `${snapshot.meta.period_start} to ${snapshot.meta.period_end}`
                                : 'No snapshot'}
                        </span>
                    }
                />

                {resource.error ? (
                    <div className="flex items-center gap-2 rounded-[14px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 px-4 py-3 text-[12.5px] text-[#ffcf8a]">
                        <i className="fa-solid fa-triangle-exclamation text-[12px]"></i>
                        No real snapshot could be loaded. Recommendations are unavailable,
                        not estimated.
                    </div>
                ) : resource.loading ? (
                    <div className="py-10 text-center text-[13px] text-[#888]">
                        Loading real {activeCity} recommendations…
                    </div>
                ) : !snapshot ? (
                    <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-white/10 bg-white/[.02] px-6 py-12 text-center">
                        <i className="fa-solid fa-satellite-dish text-[20px] text-[#777]"></i>
                        <p className="text-[13px] font-semibold text-[#ddd]">
                            No recommendations available for {activeCity}
                        </p>
                        <p className="max-w-[48ch] text-[12px] leading-[1.6] text-[#888]">
                            Recommendations are derived from the city&rsquo;s real hotspot
                            and canopy snapshot.
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="mb-5 grid grid-cols-2 gap-x-6 gap-y-4 border-b border-white/6 pb-5 sm:grid-cols-4">
                            <div>
                                <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Interventions
                                </span>
                                <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums">
                                    {recommendations.length}
                                </strong>
                                <span className="mt-1 block text-[12px] text-[#888]">
                                    severity → residents → heat
                                </span>
                            </div>
                            <div>
                                <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Critical priority
                                </span>
                                <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums text-[#ff5577]">
                                    {critical}
                                </strong>
                                <span className="mt-1 block text-[12px] text-[#888]">
                                    from the current snapshot
                                </span>
                            </div>
                            <div>
                                <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Residents in priority areas
                                </span>
                                <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums text-sky">
                                    {priorityResidents != null
                                        ? formatPopulation(priorityResidents, {
                                              compact: true,
                                          })
                                        : '—'}
                                </strong>
                                <span className="mt-1 block text-[12px] text-[#888]">
                                    WorldPop 2020 estimate
                                </span>
                            </div>
                            <div>
                                <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Barangays covered
                                </span>
                                <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums text-mint">
                                    {barangays}
                                </strong>
                                <span className="mt-1 block text-[12px] text-[#888]">
                                    with at least one action
                                </span>
                            </div>
                        </div>

                        <p className="mb-4 flex items-start gap-2 text-[12px] leading-[1.6] text-[#888]">
                            <i className="fa-solid fa-circle-info mt-[2px] text-[11.5px] text-accent"></i>
                            <span>
                                These are rule-based recommendations, not tracked projects.
                                Ranking uses severity, then residents exposed (WorldPop 2020),
                                then p90 heat. Use{' '}
                                <strong className="font-semibold text-[#bbb]">Track</strong>{' '}
                                to add one to the intervention tracker. No verified cooling
                                estimate is attached to a site yet.
                            </span>
                        </p>

                        <LedgerList>
                            {recommendations.map((rec) => (
                                <LedgerRow
                                    key={rec.id}
                                    media={
                                        <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-br from-orange to-primary text-[13px] text-white">
                                            <i
                                                className={`fa-solid ${
                                                    rec.category === 'tree-canopy'
                                                        ? 'fa-tree'
                                                        : 'fa-building'
                                                }`}
                                            ></i>
                                        </span>
                                    }
                                    title={`${rec.action} · ${rec.barangay}`}
                                    subtitle={
                                        <span className="line-clamp-2">{rec.rationale}</span>
                                    }
                                    tags={[
                                        rec.priority === 'critical'
                                            ? 'Critical priority'
                                            : 'High priority',
                                        `${Math.round(rec.tree_cover_pct)}% tree cover`,
                                        `${Math.round(rec.built_pct)}% built-up`,
                                    ]}
                                    meta={
                                        <div className="flex items-center gap-4">
                                            <div>
                                                <span className="block text-[15px] font-bold tabular-nums text-white">
                                                    {rec.p90_lst.toFixed(1)}°C
                                                </span>
                                                <span className="block text-[11px] text-[#888]">
                                                    p90 surface
                                                </span>
                                            </div>
                                            {rec.population_exposed != null ? (
                                                <div className="hidden sm:block">
                                                    <span
                                                        className="block text-[15px] font-bold tabular-nums text-white"
                                                        title={`${formatPopulation(rec.population_exposed)} residents (WorldPop 2020 estimate)`}
                                                    >
                                                        {formatPopulation(
                                                            rec.population_exposed,
                                                            { compact: true },
                                                        )}
                                                    </span>
                                                    <span className="block text-[11px] text-[#888]">
                                                        residents
                                                    </span>
                                                </div>
                                            ) : null}
                                            <div className="hidden md:block">
                                                <span className="block text-[15px] font-bold tabular-nums text-white">
                                                    {rec.area_ha}
                                                </span>
                                                <span className="block text-[11px] text-[#888]">
                                                    hectares
                                                </span>
                                            </div>
                                        </div>
                                    }
                                    actions={
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => openFromRecommendation(rec)}
                                                disabled={!user || formOpen}
                                                title={
                                                    formOpen
                                                        ? 'Finish or cancel the open form first'
                                                        : undefined
                                                }
                                                className={TRACK_ROW_BTN_CLASSES}
                                            >
                                                Track
                                            </button>
                                            <Link
                                                to={`/hotspots?q=${encodeURIComponent(rec.barangay)}`}
                                                className="inline-flex min-h-[34px] items-center whitespace-nowrap px-1.5 text-[12px] font-semibold text-accent hover:underline"
                                            >
                                                Inspect
                                            </Link>
                                        </>
                                    }
                                />
                            ))}
                        </LedgerList>

                        <p className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/6 pt-4 text-[11.5px] text-[#777]">
                            <i className="fa-solid fa-satellite text-[10.5px] text-mint"></i>
                            Derived from snapshot {snapshot.meta.period_start} to{' '}
                            {snapshot.meta.period_end}
                            {snapshot.meta.snapshot_hash ? (
                                <>
                                    {' '}
                                    ·{' '}
                                    <code className="font-mono">
                                        {snapshot.meta.snapshot_hash.slice(0, 12)}
                                    </code>
                                </>
                            ) : null}
                            {snapshot.summary.exposure ? (
                                <>
                                    {' '}
                                    · Population: {snapshot.summary.exposure.source}
                                </>
                            ) : null}
                        </p>
                    </>
                )}
            </Card>
            <Toast message={toast} />
        </Page>
    );
}
