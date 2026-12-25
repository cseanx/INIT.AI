import type { ClimateMention, ClimateMentionOptions } from '../types/climate';
import { formatAtlasPeriod } from './atlas';

/**
 * Pure helpers for the @ mention composer. Keeps trigger detection, token
 * insertion, filtering, and draft reconciliation testable outside React.
 */

export interface MentionTrigger {
    start: number;
    end: number;
    query: string;
}

export type MentionKind = 'barangay' | 'report';

export interface MentionOption {
    key: string;
    kind: MentionKind;
    id: string;
    label: string;
    detail: string;
    group: 'Barangays' | 'Stored reports';
    icon: string;
}

export interface SelectedClimateMention {
    kind: MentionKind;
    id: string;
    label: string;
    token: string;
}

function normalizeSearch(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

/** Find an `@` mention token that ends at the caret. */
export function findMentionTrigger(
    text: string,
    caret: number,
): MentionTrigger | null {
    const safeCaret = Math.max(0, Math.min(caret, text.length));
    const before = text.slice(0, safeCaret);
    const match = /(?:^|[\s(])@([^\s@]*)$/.exec(before);
    if (!match) return null;
    const start = before.lastIndexOf('@');
    if (start < 0) return null;
    return { start, end: safeCaret, query: match[1] ?? '' };
}

/** Replace the active @ trigger with a canonical mention token. */
export function insertMentionToken(
    text: string,
    trigger: MentionTrigger,
    label: string,
): { text: string; caret: number; token: string } {
    const token = `@${label}`;
    const after = text.slice(trigger.end);
    const spacing = after.startsWith(' ') ? '' : ' ';
    const next = `${text.slice(0, trigger.start)}${token}${spacing}${after}`;
    return {
        text: next,
        caret: trigger.start + token.length + 1,
        token,
    };
}

export function mentionOptionId(option: Pick<MentionOption, 'kind' | 'id'>): string {
    return `climate-mention-${option.kind}-${option.id}`;
}

/** Only mentions still present in the draft are sent to the backend. */
export function activeMentionsFromDraft(
    selected: SelectedClimateMention[],
    draft: string,
): ClimateMention[] {
    const seen = new Set<string>();
    const out: ClimateMention[] = [];
    for (const mention of selected) {
        if (!draft.includes(mention.token)) continue;
        const key = `${mention.kind}:${mention.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ kind: mention.kind, id: mention.id });
    }
    return out;
}

/** Filter and group mention choices for the active query. */
export function filterMentionOptions(
    options: ClimateMentionOptions | null,
    query: string,
): MentionOption[] {
    if (!options) return [];
    const normalized = normalizeSearch(query.trim());
    const reportIdQuery = normalized.replace(/^#/, '');
    const barangayOrder = new Map(
        options.barangays.map((barangay, index) => [barangay.psgc, index]),
    );

    const barangays = options.barangays.filter(
        (barangay) =>
            !normalized ||
            normalizeSearch(barangay.name).includes(normalized) ||
            barangay.psgc.includes(normalized),
    );
    if (normalized) {
        barangays.sort((a, b) => {
            const aName = normalizeSearch(a.name);
            const bName = normalizeSearch(b.name);
            const aStarts = aName.startsWith(normalized) ? 0 : 1;
            const bStarts = bName.startsWith(normalized) ? 0 : 1;
            return (
                aStarts - bStarts ||
                (barangayOrder.get(a.psgc) ?? 0) -
                    (barangayOrder.get(b.psgc) ?? 0) ||
                a.name.localeCompare(b.name)
            );
        });
    }

    const reports = options.reports.filter(
        (report) =>
            !normalized ||
            normalizeSearch(report.title).includes(normalized) ||
            normalizeSearch(report.type).includes(normalized) ||
            String(report.id).includes(reportIdQuery),
    );

    const barangayOptions: MentionOption[] = barangays
        .slice(0, normalized ? 6 : 5)
        .map((barangay) => ({
            key: `barangay:${barangay.psgc}`,
            kind: 'barangay',
            id: barangay.psgc,
            label: barangay.name,
            detail: `PSGC ${barangay.psgc}`,
            group: 'Barangays',
            icon: 'fa-location-dot',
        }));

    const reportOptions: MentionOption[] = reports
        .slice(0, normalized ? 4 : 3)
        .map((report) => {
            const period =
                report.periodStart && report.periodEnd
                    ? formatAtlasPeriod(report.periodStart, report.periodEnd)
                    : null;
            const periodText =
                period && period !== 'Period unavailable' ? ` · ${period}` : '';
            return {
                key: `report:${report.id}`,
                kind: 'report' as const,
                id: String(report.id),
                label: report.title,
                detail: `${report.type} · Report #${report.id}${periodText}`,
                group: 'Stored reports' as const,
                icon: 'fa-file-lines',
            };
        });

    return [...barangayOptions, ...reportOptions];
}
