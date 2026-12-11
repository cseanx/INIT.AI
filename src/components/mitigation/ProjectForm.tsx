import { useState, type FormEvent } from 'react';
import type {
    MitigationCategory,
    MitigationProject,
    MitigationProjectPayload,
    MitigationRecommendation,
    MitigationStatus,
} from '../../types';

const INPUT_CLASSES =
    'w-full rounded-[12px] border border-white/10 bg-white/[.04] px-3 py-2.5 text-[13px] text-white outline-none transition placeholder:text-[#777] focus:border-primary focus:shadow-[0_0_0_3px_rgba(var(--accent-glow),.15)]';
const LABEL_CLASSES =
    'mb-1.5 block text-[11.5px] font-semibold uppercase tracking-[.08em] text-[#999]';

const CATEGORY_OPTIONS: Array<{ value: MitigationCategory; label: string }> = [
    { value: 'tree-canopy', label: 'Tree canopy' },
    { value: 'cool-surfaces', label: 'Cool surfaces' },
    { value: 'shade-corridors', label: 'Shade corridors' },
    { value: 'other', label: 'Other' },
];

const STATUS_OPTIONS: MitigationStatus[] = [
    'Proposed',
    'Planned',
    'In Progress',
    'Completed',
    'On Hold',
];

interface FormState {
    title: string;
    description: string;
    barangayName: string;
    psgc: string;
    category: MitigationCategory;
    status: MitigationStatus;
    owner: string;
    budgetPhp: string;
    targetAreaHa: string;
    progressPct: string;
    startDate: string;
    targetDate: string;
    projectedCoolingC: string;
    coolingMethod: string;
}

function initialState(
    project?: MitigationProject | null,
    recommendation?: MitigationRecommendation | null,
): FormState {
    return {
        title: project?.title ?? recommendation?.action ?? '',
        description: project?.description ?? recommendation?.rationale ?? '',
        barangayName: project?.barangayName ?? recommendation?.barangay ?? '',
        psgc: project?.psgc ?? recommendation?.psgc ?? '',
        category: project?.category ?? recommendation?.category ?? 'tree-canopy',
        status: project?.status ?? 'Proposed',
        owner: project?.owner ?? '',
        budgetPhp: project?.budgetPhp != null ? String(project.budgetPhp) : '',
        targetAreaHa:
            project?.targetAreaHa != null
                ? String(project.targetAreaHa)
                : recommendation?.area_ha != null
                  ? String(recommendation.area_ha)
                  : '',
        progressPct: String(project?.progressPct ?? 0),
        startDate: project?.startDate ?? '',
        targetDate: project?.targetDate ?? '',
        projectedCoolingC:
            project?.projectedCoolingC != null
                ? String(project.projectedCoolingC)
                : '',
        coolingMethod: project?.coolingMethod ?? '',
    };
}

function numberOrNull(value: string): number | null {
    if (value.trim() === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

export default function ProjectForm({
    project,
    recommendation,
    saving,
    error,
    onCancel,
    onSave,
}: {
    project?: MitigationProject | null;
    recommendation?: MitigationRecommendation | null;
    saving: boolean;
    error: string | null;
    onCancel: () => void;
    onSave: (payload: MitigationProjectPayload) => void;
}) {
    const [form, setForm] = useState<FormState>(() =>
        initialState(project, recommendation),
    );

    function update<K extends keyof FormState>(key: K, value: FormState[K]) {
        setForm((current) => ({ ...current, [key]: value }));
    }

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        onSave({
            city: project?.city ?? 'Quezon City',
            psgc: form.psgc || null,
            barangayName: form.barangayName.trim(),
            category: form.category,
            title: form.title.trim(),
            description: form.description.trim(),
            status: form.status,
            owner: form.owner.trim() || null,
            budgetPhp: numberOrNull(form.budgetPhp),
            targetAreaHa: numberOrNull(form.targetAreaHa),
            progressPct: Math.min(100, Math.max(0, Number(form.progressPct) || 0)),
            startDate: form.startDate || null,
            targetDate: form.targetDate || null,
            projectedCoolingC: numberOrNull(form.projectedCoolingC),
            coolingMethod: form.coolingMethod.trim() || null,
        });
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {error ? (
                <div className="flex items-start gap-2 rounded-[12px] border border-[#ff5577]/30 bg-[#ff5577]/10 px-3 py-2 text-[12.5px] text-[#ffb3c0]">
                    <i className="fa-solid fa-triangle-exclamation mt-[2px] text-[11px]"></i>
                    {error}
                </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                    <label className={LABEL_CLASSES} htmlFor="mp-title">
                        Project title
                    </label>
                    <input
                        id="mp-title"
                        required
                        value={form.title}
                        onChange={(event) => update('title', event.target.value)}
                        className={INPUT_CLASSES}
                        placeholder="e.g. Expand tree canopy along Aurora corridor"
                    />
                </div>

                <div>
                    <label className={LABEL_CLASSES} htmlFor="mp-barangay">
                        Barangay
                    </label>
                    <input
                        id="mp-barangay"
                        required
                        value={form.barangayName}
                        onChange={(event) => update('barangayName', event.target.value)}
                        className={INPUT_CLASSES}
                        placeholder="Barangay name"
                    />
                </div>

                <div>
                    <label className={LABEL_CLASSES} htmlFor="mp-category">
                        Intervention type
                    </label>
                    <select
                        id="mp-category"
                        value={form.category}
                        onChange={(event) =>
                            update('category', event.target.value as MitigationCategory)
                        }
                        className={INPUT_CLASSES}
                    >
                        {CATEGORY_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className={LABEL_CLASSES} htmlFor="mp-status">
                        Status
                    </label>
                    <select
                        id="mp-status"
                        value={form.status}
                        onChange={(event) =>
                            update('status', event.target.value as MitigationStatus)
                        }
                        className={INPUT_CLASSES}
                    >
                        {STATUS_OPTIONS.map((status) => (
                            <option key={status} value={status}>
                                {status}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className={LABEL_CLASSES} htmlFor="mp-owner">
                        Owner / team
                    </label>
                    <input
                        id="mp-owner"
                        value={form.owner}
                        onChange={(event) => update('owner', event.target.value)}
                        className={INPUT_CLASSES}
                        placeholder="e.g. QC Parks Development Office"
                    />
                </div>

                <div>
                    <label className={LABEL_CLASSES} htmlFor="mp-budget">
                        Budget (PHP)
                    </label>
                    <input
                        id="mp-budget"
                        type="number"
                        min="0"
                        step="1"
                        value={form.budgetPhp}
                        onChange={(event) => update('budgetPhp', event.target.value)}
                        className={INPUT_CLASSES}
                        placeholder="Optional"
                    />
                </div>

                <div>
                    <label className={LABEL_CLASSES} htmlFor="mp-area">
                        Target area (ha)
                    </label>
                    <input
                        id="mp-area"
                        type="number"
                        min="0"
                        step="0.1"
                        value={form.targetAreaHa}
                        onChange={(event) => update('targetAreaHa', event.target.value)}
                        className={INPUT_CLASSES}
                        placeholder="Optional"
                    />
                </div>

                <div>
                    <label className={LABEL_CLASSES} htmlFor="mp-progress">
                        Progress ({form.progressPct}%)
                    </label>
                    <input
                        id="mp-progress"
                        type="range"
                        min="0"
                        max="100"
                        step="5"
                        value={form.progressPct}
                        onChange={(event) => update('progressPct', event.target.value)}
                        className="mt-2 w-full accent-[var(--primary)]"
                    />
                </div>

                <div>
                    <label className={LABEL_CLASSES} htmlFor="mp-start">
                        Start date
                    </label>
                    <input
                        id="mp-start"
                        type="date"
                        value={form.startDate}
                        onChange={(event) => update('startDate', event.target.value)}
                        className={INPUT_CLASSES}
                    />
                </div>

                <div>
                    <label className={LABEL_CLASSES} htmlFor="mp-target">
                        Target date
                    </label>
                    <input
                        id="mp-target"
                        type="date"
                        value={form.targetDate}
                        onChange={(event) => update('targetDate', event.target.value)}
                        className={INPUT_CLASSES}
                    />
                </div>

                <div className="sm:col-span-2">
                    <label className={LABEL_CLASSES} htmlFor="mp-description">
                        Description / rationale
                    </label>
                    <textarea
                        id="mp-description"
                        rows={3}
                        value={form.description}
                        onChange={(event) => update('description', event.target.value)}
                        className={`${INPUT_CLASSES} resize-y`}
                        placeholder="What will be delivered, where, and why?"
                    />
                </div>

                <div className="sm:col-span-2 rounded-[12px] border border-white/8 bg-white/[.02] p-3">
                    <p className="text-[11.5px] leading-[1.6] text-[#888]">
                        Cooling estimates are optional and team-entered. INIT.AI does not
                        model project cooling yet, so this is not a satellite-derived
                        result.
                    </p>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={LABEL_CLASSES} htmlFor="mp-cooling">
                                Projected cooling (°C)
                            </label>
                            <input
                                id="mp-cooling"
                                type="number"
                                step="0.1"
                                value={form.projectedCoolingC}
                                onChange={(event) =>
                                    update('projectedCoolingC', event.target.value)
                                }
                                className={INPUT_CLASSES}
                                placeholder="Optional"
                            />
                        </div>
                        <div>
                            <label className={LABEL_CLASSES} htmlFor="mp-method">
                                Method / source
                            </label>
                            <input
                                id="mp-method"
                                value={form.coolingMethod}
                                onChange={(event) =>
                                    update('coolingMethod', event.target.value)
                                }
                                className={INPUT_CLASSES}
                                placeholder="e.g. LGU design study"
                            />
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-white/8 pt-4">
                <button
                    type="button"
                    onClick={onCancel}
                    className="min-h-[40px] cursor-pointer rounded-[11px] border border-white/12 bg-white/5 px-4 text-[12.5px] font-semibold text-white transition hover:bg-white/10"
                >
                    Cancel
                </button>
                <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[40px] cursor-pointer rounded-[11px] border-none bg-gradient-to-r from-primary to-accent px-4 text-[12.5px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {saving ? (
                        <i className="fa-solid fa-spinner fa-spin mr-2 text-[11px]"></i>
                    ) : (
                        <i className="fa-solid fa-floppy-disk mr-2 text-[11px]"></i>
                    )}
                    {project ? 'Save project' : 'Create project'}
                </button>
            </div>
        </form>
    );
}
