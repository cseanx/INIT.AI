import { useState, type FormEvent } from 'react';
import type {
    SnapshotBarangay,
    TrackedMitigationCategory,
    TrackedMitigationProjectInput,
    TrackedMitigationStatus,
} from '../../types';
import {
    CATEGORY_LABEL,
    TRACKED_STATUS_LABEL,
    TRACKED_STATUS_ORDER,
} from '../../utils/decisionData';

export interface MitigationProjectFormValues {
    title: string;
    barangay: string;
    psgc: string | null;
    category: TrackedMitigationCategory;
    status: TrackedMitigationStatus;
    budgetPhp: string;
    reportId: string;
    notes: string;
}

export interface ReportOption {
    id: number;
    label: string;
}

const FIELD_LABEL =
    'mb-1.5 block text-[12px] font-medium text-[#aaa]';
const INPUT_CLASSES =
    'w-full rounded-[12px] border border-white/10 bg-white/[.04] px-3 py-2.5 text-[13.5px] text-white outline-none transition duration-200 placeholder:text-[#777] focus:border-primary focus:shadow-[0_0_0_3px_rgba(var(--accent-glow),.15)] disabled:cursor-not-allowed disabled:opacity-50';

export default function MitigationProjectForm({
    city,
    barangays,
    reports,
    initial,
    isEditing,
    saving,
    error,
    onSubmit,
    onCancel,
}: {
    city: string;
    barangays: SnapshotBarangay[];
    reports: ReportOption[];
    initial: MitigationProjectFormValues;
    isEditing: boolean;
    saving: boolean;
    error: string | null;
    onSubmit: (input: TrackedMitigationProjectInput) => void;
    onCancel: () => void;
}) {
    const [title, setTitle] = useState(initial.title);
    const [barangay, setBarangay] = useState(initial.barangay);
    const [psgc, setPsgc] = useState<string | null>(initial.psgc);
    const [category, setCategory] = useState<TrackedMitigationCategory>(
        initial.category,
    );
    const [status, setStatus] = useState<TrackedMitigationStatus>(
        initial.status,
    );
    const [budget, setBudget] = useState(initial.budgetPhp);
    const [reportId, setReportId] = useState(initial.reportId);
    const [notes, setNotes] = useState(initial.notes);
    const [localError, setLocalError] = useState<string | null>(null);

    const sortedBarangays: Array<{ name: string; psgc: string }> = [...barangays]
        .sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { numeric: true }),
        )
        .map((row) => ({ name: row.name, psgc: row.psgc }));
    if (
        initial.barangay &&
        !sortedBarangays.some((b) => b.name === initial.barangay)
    ) {
        sortedBarangays.unshift({
            name: initial.barangay,
            psgc: initial.psgc ?? '',
        });
    }

    function handleBarangayChange(value: string) {
        setBarangay(value);
        const match = sortedBarangays.find((b) => b.name === value);
        setPsgc(match?.psgc ?? null);
    }

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const trimmedTitle = title.trim();
        if (trimmedTitle.length < 2) {
            setLocalError('Enter an intervention title of at least 2 characters.');
            return;
        }
        if (!barangay) {
            setLocalError('Select the barangay where this intervention is located.');
            return;
        }
        if (!budget.trim()) {
            setLocalError('Enter a budget in PHP. Enter 0 if it is not yet costed.');
            return;
        }
        const budgetPhp = Number(budget);
        if (!Number.isFinite(budgetPhp) || budgetPhp < 0) {
            setLocalError('Enter a budget of 0 or more in PHP.');
            return;
        }
        setLocalError(null);
        onSubmit({
            title: trimmedTitle,
            city,
            barangay,
            psgc,
            category,
            status,
            budgetPhp,
            notes: notes.trim(),
            reportId: reportId ? Number(reportId) : null,
        });
    }

    const shownError = localError ?? error;
    const hasReports = reports.length > 0;

    return (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                    <label htmlFor="mitigation-title" className={FIELD_LABEL}>
                        Intervention title
                    </label>
                    <input
                        id="mitigation-title"
                        type="text"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        maxLength={160}
                        required
                        autoFocus={!isEditing}
                        placeholder="e.g. Expand tree canopy along Lourdes streets"
                        className={INPUT_CLASSES}
                        aria-invalid={Boolean(shownError && title.trim().length < 2)}
                    />
                </div>

                <div>
                    <label htmlFor="mitigation-barangay" className={FIELD_LABEL}>
                        Barangay
                    </label>
                    <select
                        id="mitigation-barangay"
                        value={barangay}
                        onChange={(event) => handleBarangayChange(event.target.value)}
                        required
                        className={`${INPUT_CLASSES} cursor-pointer`}
                    >
                        <option value="" disabled>
                            Select a barangay…
                        </option>
                        {sortedBarangays.map((row) => (
                            <option key={`${row.psgc}-${row.name}`} value={row.name}>
                                {row.name}
                            </option>
                        ))}
                    </select>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#888]">
                        Validated against the current {city} snapshot.
                    </p>
                </div>

                <div>
                    <label htmlFor="mitigation-category" className={FIELD_LABEL}>
                        Intervention type
                    </label>
                    <select
                        id="mitigation-category"
                        value={category}
                        onChange={(event) =>
                            setCategory(
                                event.target.value as TrackedMitigationCategory,
                            )
                        }
                        className={`${INPUT_CLASSES} cursor-pointer`}
                    >
                        {(
                            Object.keys(CATEGORY_LABEL) as TrackedMitigationCategory[]
                        ).map((key) => (
                            <option key={key} value={key}>
                                {CATEGORY_LABEL[key]}
                            </option>
                        ))}
                    </select>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#888]">
                        Matches the rule-based recommendation categories.
                    </p>
                </div>

                <div>
                    <label htmlFor="mitigation-status" className={FIELD_LABEL}>
                        Status
                    </label>
                    <select
                        id="mitigation-status"
                        value={status}
                        onChange={(event) =>
                            setStatus(event.target.value as TrackedMitigationStatus)
                        }
                        className={`${INPUT_CLASSES} cursor-pointer`}
                    >
                        {TRACKED_STATUS_ORDER.map((key) => (
                            <option key={key} value={key}>
                                {TRACKED_STATUS_LABEL[key]}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label htmlFor="mitigation-budget" className={FIELD_LABEL}>
                        Budget (PHP)
                    </label>
                    <input
                        id="mitigation-budget"
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="0.01"
                        value={budget}
                        onChange={(event) => setBudget(event.target.value)}
                        required
                        placeholder="e.g. 1250000"
                        className={`${INPUT_CLASSES} tabular-nums`}
                        aria-invalid={Boolean(
                            shownError &&
                                (!budget.trim() ||
                                    !Number.isFinite(Number(budget)) ||
                                    Number(budget) < 0),
                        )}
                    />
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#888]">
                        Enter 0 if not yet costed. Team-entered budget, not a cooling
                        estimate.
                    </p>
                </div>

                <div className="sm:col-span-2">
                    <label htmlFor="mitigation-report" className={FIELD_LABEL}>
                        Linked report <span className="text-[#777]">(optional)</span>
                    </label>
                    <select
                        id="mitigation-report"
                        value={reportId}
                        onChange={(event) => setReportId(event.target.value)}
                        disabled={!hasReports}
                        className={`${INPUT_CLASSES} cursor-pointer`}
                    >
                        <option value="">
                            {hasReports
                                ? 'No linked report'
                                : `No saved reports for ${city} yet`}
                        </option>
                        {reports.map((report) => (
                            <option key={report.id} value={String(report.id)}>
                                {report.label}
                            </option>
                        ))}
                    </select>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#888]">
                        {hasReports
                            ? 'Links this intervention to the saved report that documents its evidence.'
                            : 'Save a report for this city first, or add the intervention without a report link.'}
                    </p>
                </div>

                <div className="sm:col-span-2">
                    <label htmlFor="mitigation-notes" className={FIELD_LABEL}>
                        Notes <span className="text-[#777]">(optional)</span>
                    </label>
                    <textarea
                        id="mitigation-notes"
                        rows={2}
                        value={notes}
                        onChange={(event) => setNotes(event.target.value)}
                        maxLength={2000}
                        placeholder="Location, scope, funding source, or next step"
                        className={`${INPUT_CLASSES} resize-y leading-relaxed`}
                    />
                </div>
            </div>

            {shownError ? (
                <p
                    role="alert"
                    className="flex items-start gap-2 rounded-[10px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] px-3 py-2.5 text-[12px] leading-relaxed text-[#ff7a94]"
                >
                    <i
                        className="fa-solid fa-circle-exclamation mt-[2px] text-[11px]"
                        aria-hidden="true"
                    ></i>
                    <span>{shownError}</span>
                </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                    type="button"
                    onClick={onCancel}
                    disabled={saving}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-[12px] border border-white/[.14] bg-white/5 px-4 text-[13px] font-semibold text-white transition duration-200 hover:bg-white/9 disabled:cursor-not-allowed disabled:opacity-45"
                >
                    Cancel
                </button>
                <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border-none bg-gradient-to-r from-primary to-accent px-4 text-[13px] font-semibold text-white shadow-[0_8px_24px_rgba(var(--accent-glow),.3)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(var(--accent-glow),.4)] disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0"
                >
                    <i
                        className={`fa-solid ${
                            saving ? 'fa-spinner fa-spin' : 'fa-floppy-disk'
                        } text-[12px]`}
                        aria-hidden="true"
                    ></i>
                    {saving
                        ? 'Saving…'
                        : isEditing
                          ? 'Save changes'
                          : 'Add intervention'}
                </button>
            </div>
        </form>
    );
}
