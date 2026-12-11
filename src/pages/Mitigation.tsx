import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../services/api';
import { useApiResource } from '../hooks/useApiResource';
import { useCity } from '../contexts/CityContext';
import Page from '../components/layout/Page';
import PanelHead from '../components/common/PanelHead';
import Card from '../components/common/Card';
import { LedgerList, LedgerRow } from '../components/common/LayoutPrimitives';
import ProjectForm from '../components/mitigation/ProjectForm';
import { MITIGATION_STATUS_BADGES } from '../utils/toneClasses';
import type {
    MitigationProject,
    MitigationProjectPayload,
    MitigationRecommendation,
} from '../types';

const CATEGORY_LABEL: Record<string, string> = {
    'tree-canopy': 'Tree canopy',
    'cool-surfaces': 'Cool surfaces',
    'shade-corridors': 'Shade corridors',
    other: 'Other',
};

function formatPhp(value: number | null): string {
    if (value == null) return '—';
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
        maximumFractionDigits: 0,
    }).format(value);
}

type EditorState =
    | { mode: 'create'; recommendation?: MitigationRecommendation }
    | { mode: 'edit'; project: MitigationProject }
    | null;

export default function Mitigation() {
    const { selected: activeCity, setSelected: setActiveCity } = useCity();
    const isPilotCity = activeCity === 'Quezon City';
    const snapshotResource = useApiResource(api.getHotspotSnapshot);
    const snapshot = isPilotCity ? snapshotResource.data : null;
    const recommendations = snapshot?.recommendations ?? [];

    const [projects, setProjects] = useState<MitigationProject[] | null>(null);
    const [projectsError, setProjectsError] = useState<string | null>(null);
    const [editor, setEditor] = useState<EditorState>(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const loadProjects = useCallback(async () => {
        try {
            const rows = await api.getMitigationProjects('Quezon City');
            setProjects(rows);
            setProjectsError(null);
        } catch (error) {
            setProjects([]);
            setProjectsError(
                error instanceof ApiError && error.status === 404
                    ? 'Project tracking is not available on this deployment yet.'
                    : error instanceof Error
                      ? error.message
                      : 'Could not load mitigation projects.',
            );
        }
    }, []);

    useEffect(() => {
        if (isPilotCity) void loadProjects();
    }, [isPilotCity, loadProjects]);

    const summary = useMemo(() => {
        const list = projects ?? [];
        return {
            tracked: list.length,
            inProgress: list.filter((project) => project.status === 'In Progress').length,
            completed: list.filter((project) => project.status === 'Completed').length,
            budget: list.reduce((sum, project) => sum + (project.budgetPhp ?? 0), 0),
        };
    }, [projects]);

    function startCreate(recommendation?: MitigationRecommendation) {
        setFormError(null);
        setNotice(null);
        setEditor({ mode: 'create', recommendation });
    }

    function startEdit(project: MitigationProject) {
        setFormError(null);
        setNotice(null);
        setEditor({ mode: 'edit', project });
    }

    async function handleSave(payload: MitigationProjectPayload) {
        if (!editor) return;
        setSaving(true);
        setFormError(null);
        try {
            if (editor.mode === 'edit') {
                await api.updateMitigationProject(editor.project.id, payload);
            } else {
                await api.createMitigationProject(payload);
            }
            await loadProjects();
            setNotice(editor.mode === 'edit' ? 'Project updated.' : 'Project created.');
            setEditor(null);
        } catch (error) {
            setFormError(
                error instanceof Error ? error.message : 'Could not save the project.',
            );
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(project: MitigationProject) {
        if (!window.confirm(`Delete “${project.title}”? This cannot be undone.`)) {
            return;
        }
        try {
            await api.deleteMitigationProject(project.id);
            await loadProjects();
            setNotice('Project deleted.');
        } catch (error) {
            setNotice(
                error instanceof Error ? error.message : 'Could not delete the project.',
            );
        }
    }

    return (
        <Page>
            <Card>
                <PanelHead
                    title="Decision Workspace"
                    actions={
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full border border-white/8 bg-white/5 px-[10px] py-[6px] text-[12px] text-[#999]">
                                {snapshot
                                    ? `${snapshot.meta.period_start} to ${snapshot.meta.period_end}`
                                    : 'No snapshot'}
                            </span>
                            <button
                                type="button"
                                onClick={() => startCreate()}
                                disabled={!isPilotCity}
                                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-white/6 px-3 text-[12px] font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <i className="fa-solid fa-plus text-[10px]"></i>
                                New project
                            </button>
                        </div>
                    }
                />

                {!isPilotCity ? (
                    <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-white/10 bg-white/[.02] px-6 py-12 text-center">
                        <i className="fa-solid fa-satellite-dish text-[20px] text-[#777]"></i>
                        <p className="text-[13px] font-semibold text-[#ddd]">
                            Mitigation priorities cover Quezon City only
                        </p>
                        <p className="max-w-[48ch] text-[12px] leading-[1.6] text-[#888]">
                            Recommendations and tracked projects are derived from the real
                            hotspot and canopy snapshot. {activeCity} has no borrowed
                            recommendations.
                        </p>
                        <button
                            type="button"
                            onClick={() => setActiveCity('Quezon City')}
                            className="mt-1 inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-[10px] border border-white/12 bg-white/5 px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-white/10"
                        >
                            <i className="fa-solid fa-city text-[11px] text-accent"></i>
                            Switch to Quezon City
                        </button>
                    </div>
                ) : snapshotResource.error ? (
                    <div className="flex items-center gap-2 rounded-[14px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 px-4 py-3 text-[12.5px] text-[#ffcf8a]">
                        <i className="fa-solid fa-triangle-exclamation text-[12px]"></i>
                        No real snapshot could be loaded. Recommendations are unavailable,
                        not estimated.
                    </div>
                ) : (
                    <>
                        {editor ? (
                            <div className="mb-5 rounded-[16px] border border-white/8 bg-white/[.03] p-4">
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-[14px] font-semibold text-white">
                                        {editor.mode === 'edit'
                                            ? `Edit ${editor.project.title}`
                                            : editor.recommendation
                                              ? `Create project from ${editor.recommendation.barangay}`
                                              : 'New mitigation project'}
                                    </h3>
                                    <span className="text-[11.5px] text-[#888]">
                                        Project tracking · not an INIT.AI cooling model
                                    </span>
                                </div>
                                <ProjectForm
                                    key={
                                        editor.mode === 'edit'
                                            ? `edit-${editor.project.id}`
                                            : `create-${editor.recommendation?.id ?? 'new'}`
                                    }
                                    project={
                                        editor.mode === 'edit' ? editor.project : null
                                    }
                                    recommendation={
                                        editor.mode === 'create'
                                            ? editor.recommendation ?? null
                                            : null
                                    }
                                    saving={saving}
                                    error={formError}
                                    onCancel={() => {
                                        setEditor(null);
                                        setFormError(null);
                                    }}
                                    onSave={handleSave}
                                />
                            </div>
                        ) : null}

                        {notice ? (
                            <div className="mb-4 flex items-center gap-2 rounded-[12px] border border-mint/25 bg-mint/10 px-3 py-2 text-[12.5px] text-mint">
                                <i className="fa-solid fa-circle-check text-[11px]"></i>
                                {notice}
                            </div>
                        ) : null}

                        <div className="mb-5 grid grid-cols-2 gap-x-6 gap-y-4 border-b border-white/6 pb-5 sm:grid-cols-4">
                            <div>
                                <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Recommendations
                                </span>
                                <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums">
                                    {recommendations.length}
                                </strong>
                                <span className="mt-1 block text-[12px] text-[#888]">
                                    from the current snapshot
                                </span>
                            </div>
                            <div>
                                <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Tracked projects
                                </span>
                                <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums text-mint">
                                    {projects === null ? '—' : summary.tracked}
                                </strong>
                                <span className="mt-1 block text-[12px] text-[#888]">
                                    created by your team
                                </span>
                            </div>
                            <div>
                                <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    In progress
                                </span>
                                <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums text-gold">
                                    {projects === null ? '—' : summary.inProgress}
                                </strong>
                                <span className="mt-1 block text-[12px] text-[#888]">
                                    {summary.completed} completed
                                </span>
                            </div>
                            <div>
                                <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Tracked budget
                                </span>
                                <strong className="mt-1 block text-[18px] font-bold leading-tight tabular-nums">
                                    {projects === null ? '—' : formatPhp(summary.budget)}
                                </strong>
                                <span className="mt-1 block text-[12px] text-[#888]">
                                    entered by project owners
                                </span>
                            </div>
                        </div>

                        <div className="mb-3 flex items-center justify-between gap-3">
                            <h3 className="text-[14px] font-semibold text-white">
                                Tracked projects
                            </h3>
                            <span className="text-[11.5px] text-[#777]">
                                Status, owner, budget, and progress are team-entered.
                            </span>
                        </div>

                        {projects === null ? (
                            <div className="py-8 text-center text-[13px] text-[#888]">
                                Loading tracked projects…
                            </div>
                        ) : projectsError ? (
                            <div className="flex items-center gap-2 rounded-[12px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 px-3 py-2 text-[12.5px] text-[#ffcf8a]">
                                <i className="fa-solid fa-triangle-exclamation text-[11px]"></i>
                                {projectsError}
                            </div>
                        ) : projects.length === 0 ? (
                            <div className="flex flex-col items-center gap-1 rounded-[14px] border border-dashed border-white/10 bg-white/[.02] px-5 py-8 text-center">
                                <i className="fa-solid fa-seedling text-[18px] text-[#777]"></i>
                                <p className="text-[13px] font-semibold text-[#ddd]">
                                    No tracked projects yet
                                </p>
                                <p className="max-w-[46ch] text-[12px] leading-[1.6] text-[#888]">
                                    Create a project from a recommendation below, then track
                                    its status, owner, budget, and progress here.
                                </p>
                            </div>
                        ) : (
                            <LedgerList>
                                {projects.map((project) => (
                                    <LedgerRow
                                        key={project.id}
                                        media={
                                            <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-br from-orange to-primary text-[13px] text-white">
                                                <i
                                                    className={`fa-solid ${
                                                        project.category === 'tree-canopy'
                                                            ? 'fa-tree'
                                                            : project.category ===
                                                                'cool-surfaces'
                                                              ? 'fa-building'
                                                              : 'fa-route'
                                                    }`}
                                                ></i>
                                            </span>
                                        }
                                        title={project.title}
                                        subtitle={
                                            <span className="line-clamp-2">
                                                {project.barangayName}
                                                {project.description
                                                    ? ` · ${project.description}`
                                                    : ''}
                                            </span>
                                        }
                                        tags={[
                                            CATEGORY_LABEL[project.category] ??
                                                project.category,
                                            project.owner ?? 'No owner',
                                        ]}
                                        bar={{
                                            value: project.progressPct,
                                            label: `${project.progressPct}%`,
                                            tone:
                                                project.status === 'Completed'
                                                    ? 'mint'
                                                    : 'gold',
                                        }}
                                        meta={
                                            <div className="flex items-center gap-4">
                                                <div>
                                                    <span className="block text-[14px] font-bold tabular-nums text-white">
                                                        {formatPhp(project.budgetPhp)}
                                                    </span>
                                                    <span className="block text-[11px] text-[#888]">
                                                        budget
                                                    </span>
                                                </div>
                                                <div className="hidden sm:block">
                                                    <span className="block text-[14px] font-bold tabular-nums text-white">
                                                        {project.projectedCoolingC != null
                                                            ? `${project.projectedCoolingC.toFixed(1)}°C`
                                                            : '—'}
                                                    </span>
                                                    <span
                                                        className="block text-[11px] text-[#888]"
                                                        title={
                                                            project.coolingMethod ??
                                                            'No team-entered cooling estimate'
                                                        }
                                                    >
                                                        projected
                                                    </span>
                                                </div>
                                                <span
                                                    className={`whitespace-nowrap rounded-full p-[5px_12px] text-[11.5px] font-semibold ${
                                                        MITIGATION_STATUS_BADGES[
                                                            project.status
                                                        ] ?? 'bg-white/8 text-[#aaa]'
                                                    }`}
                                                >
                                                    {project.status}
                                                </span>
                                            </div>
                                        }
                                        actions={
                                            <div className="flex items-center gap-2">
                                                <Link
                                                    to={`/heatmap?barangay=${encodeURIComponent(project.barangayName)}`}
                                                    className="whitespace-nowrap text-[12px] font-semibold text-accent hover:underline"
                                                >
                                                    Map
                                                </Link>
                                                <button
                                                    type="button"
                                                    onClick={() => startEdit(project)}
                                                    className="cursor-pointer text-[12px] font-semibold text-[#ccc] hover:text-white"
                                                >
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => void handleDelete(project)}
                                                    className="cursor-pointer text-[12px] font-semibold text-[#ff8fa3] hover:text-[#ff5577]"
                                                >
                                                    Delete
                                                </button>
                                            </div>
                                        }
                                    />
                                ))}
                            </LedgerList>
                        )}

                        <div className="mb-3 mt-7 flex items-center justify-between gap-3 border-t border-white/8 pt-5">
                            <h3 className="text-[14px] font-semibold text-white">
                                Recommended interventions
                            </h3>
                            <span className="text-[11.5px] text-[#777]">
                                Rule-based from measured heat, tree cover, and built-up share
                            </span>
                        </div>

                        <p className="mb-4 flex items-start gap-2 text-[12px] leading-[1.6] text-[#888]">
                            <i className="fa-solid fa-circle-info mt-[2px] text-[11.5px] text-accent"></i>
                            No verified cooling estimate is attached to a recommendation
                            yet. Create a project to assign an owner, budget, and status.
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
                                            <div className="hidden sm:block">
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
                                        <div className="flex items-center gap-2">
                                            <Link
                                                to={`/heatmap?barangay=${encodeURIComponent(rec.barangay)}`}
                                                className="whitespace-nowrap text-[12px] font-semibold text-[#ccc] hover:text-white"
                                            >
                                                Map
                                            </Link>
                                            <button
                                                type="button"
                                                onClick={() => startCreate(rec)}
                                                className="whitespace-nowrap text-[12px] font-semibold text-accent hover:underline"
                                            >
                                                Create project
                                            </button>
                                        </div>
                                    }
                                />
                            ))}
                        </LedgerList>

                        {snapshot ? (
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
                            </p>
                        ) : null}
                    </>
                )}
            </Card>
        </Page>
    );
}
