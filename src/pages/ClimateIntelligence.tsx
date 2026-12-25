import {
    Fragment,
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useCity } from '../contexts/CityContext';
import Page from '../components/layout/Page';
import Card from '../components/common/Card';
import InfoPopover from '../components/common/InfoPopover';
import FormattedAnswer from '../components/climate/FormattedAnswer';
import ClimateHistoryMenu from '../components/climate/ClimateHistoryMenu';
import { ApiError, api } from '../services/api';
import { buildClimatePrompts } from '../utils/climatePrompts';
import {
    activeMentionsFromDraft,
    filterMentionOptions,
    findMentionTrigger,
    insertMentionToken,
    mentionOptionId,
    type MentionOption,
    type MentionTrigger,
    type SelectedClimateMention,
} from '../utils/climateMentions';
import { formatAtlasPeriod } from '../utils/atlas';
import type { HotspotSnapshot } from '../types';
import type {
    ClimateAnswer,
    ClimateCitation,
    ClimateHistoryTurn,
    ClimateMention,
    ClimateMentionOptions,
    ClimateStatus,
    ClimateThreadSummary,
} from '../types/climate';

interface Exchange {
    id: string;
    question: string;
    answer: ClimateAnswer | null;
    error: string | null;
    loading: boolean;
    mentions: ClimateMention[];
}

interface MentionPosition {
    left: number;
    bottom: number;
    width: number;
    maxHeight: number;
}

const VISIBLE_PROMPTS = 4;
const MAX_PROMPT_LENGTH = 1000;
const MAX_TEXTAREA_HEIGHT = 160;

const PROMPT_CARD_CLASSES =
    'climate-prompt-card group flex min-h-[84px] cursor-pointer flex-col justify-between gap-3 rounded-[16px] border border-white/8 bg-white/[.03] p-3.5 text-left transition duration-200 hover:border-white/14 hover:bg-white/[.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50';

const CITATION_ICONS: Record<ClimateCitation['kind'], string> = {
    snapshot: 'fa-satellite',
    barangay: 'fa-location-dot',
    mitigation: 'fa-seedling',
    report: 'fa-file-lines',
};

const CITATION_CHIP_CLASSES =
    'inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/10 bg-white/[.04] px-2.5 py-1 text-[12px] text-[#ccc]';

const FALLBACK_LABELS: Record<string, string> = {
    gemini_not_configured: 'Gemini not configured',
    gemini_daily_limit_reached: 'Daily Gemini limit reached',
    gemini_unavailable: 'Gemini unavailable',
    gemini_output_rejected: 'Model answer rejected by validation',
};

function firstNameOf(name: string | undefined): string | null {
    const first = name?.trim().split(/\s+/)[0];
    return first ? first : null;
}

function snapshotPeriodLabel(
    start: string | null | undefined,
    end: string | null | undefined,
): string | null {
    if (!start || !end) return null;
    const formatted = formatAtlasPeriod(start, end);
    return formatted === 'Period unavailable' ? null : formatted;
}

function sourceLabel(answer: ClimateAnswer): string {
    if (answer.refused) return 'Not available in this pilot';
    if (answer.source === 'gemini') return 'Gemini · grounded';
    return 'Rules engine · grounded';
}

function sourceClasses(answer: ClimateAnswer): string {
    if (answer.refused) return 'border-[#ffb03a]/30 bg-[#ffb03a]/10 text-[#ffb03a]';
    if (answer.source === 'gemini') return 'border-mint/30 bg-mint/10 text-mint';
    return 'border-accent/30 bg-accent/10 text-accent';
}

function CitationChip({ citation }: { citation: ClimateCitation }) {
    const detail = citation.detail ?? undefined;
    const reportHref =
        citation.kind === 'report' && citation.reportId != null
            ? `/report/edit?id=${citation.reportId}&mode=view`
            : null;
    const proofHref =
        citation.attested && citation.explorerUrl ? citation.explorerUrl : null;
    const networkLabel = citation.network === 'mainnet' ? 'Mainnet' : 'Testnet';

    if (reportHref) {
        return (
            <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
                <Link
                    to={reportHref}
                    title={detail ? `${citation.label} · ${detail}` : citation.label}
                    className={`${CITATION_CHIP_CLASSES} min-h-11 min-w-0 cursor-pointer transition hover:border-white/20 hover:bg-white/[.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:min-h-[26px]`}
                >
                    <i
                        className={`fa-solid ${CITATION_ICONS.report} text-[11px] text-accent`}
                        aria-hidden="true"
                    ></i>
                    <span className="max-w-[260px] truncate">{citation.label}</span>
                    <span className="sr-only"> — open report</span>
                    <i
                        className="fa-solid fa-chevron-right text-[10px] text-[#888]"
                        aria-hidden="true"
                    ></i>
                </Link>
                {proofHref ? (
                    <a
                        href={proofHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Stellar ${networkLabel} transaction ${citation.txHash ?? ''}`}
                        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-mint/30 bg-mint/10 px-2.5 py-1 text-[12px] font-semibold text-mint transition hover:bg-mint/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:min-h-[26px]"
                    >
                        <i
                            className="fa-solid fa-shield-halved text-[11px]"
                            aria-hidden="true"
                        ></i>
                        <span>Stellar proof</span>
                        <span className="sr-only">
                            {' '}
                            for {citation.label} (Stellar {networkLabel}, opens in a new tab)
                        </span>
                        <i
                            className="fa-solid fa-arrow-up-right-from-square text-[10px]"
                            aria-hidden="true"
                        ></i>
                    </a>
                ) : null}
            </span>
        );
    }

    return (
        <span title={detail} className={CITATION_CHIP_CLASSES}>
            <i
                className={`fa-solid ${CITATION_ICONS[citation.kind]} text-[11px] text-accent`}
                aria-hidden="true"
            ></i>
            <span className="truncate">{citation.label}</span>
        </span>
    );
}

function AnswerCard({ answer }: { answer: ClimateAnswer }) {
    const nonSnapshotCitations = answer.citations.filter(
        (c) => c.kind !== 'snapshot',
    );
    const snapshotPeriod = snapshotPeriodLabel(
        answer.snapshotPeriodStart,
        answer.snapshotPeriodEnd,
    );
    return (
        <div
            className={`rounded-[16px] border p-4 ${
                answer.refused
                    ? 'border-[#ffb03a]/25 bg-[#ffb03a]/[.06]'
                    : 'border-white/8 bg-white/[.03]'
            }`}
        >
            <div className="mb-2 flex flex-wrap items-center gap-2">
                <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold ${sourceClasses(answer)}`}
                >
                    <i
                        className={`fa-solid ${
                            answer.refused
                                ? 'fa-circle-minus'
                                : answer.source === 'gemini'
                                  ? 'fa-wand-magic-sparkles'
                                  : 'fa-shield-halved'
                        } text-[10px]`}
                        aria-hidden="true"
                    ></i>
                    {sourceLabel(answer)}
                </span>
                {answer.source === 'rules' &&
                answer.fallbackReason &&
                !answer.refused ? (
                    <span className="text-[12px] text-[#888]">
                        Fallback:{' '}
                        {FALLBACK_LABELS[answer.fallbackReason] ?? 'rules engine'}
                    </span>
                ) : null}
                {answer.source === 'gemini' && answer.model ? (
                    <span
                        className="text-[12px] text-[#777]"
                        title="Model used for phrasing; citations and numbers were validated before display"
                    >
                        {answer.model}
                    </span>
                ) : null}
            </div>

            <FormattedAnswer text={answer.answer} />

            {nonSnapshotCitations.length > 0 ? (
                <div className="mt-3 border-t border-white/6 pt-3">
                    <span className="mb-1.5 block text-[12px] font-medium text-[#999]">
                        Sources
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                        {nonSnapshotCitations.map((citation, index) => (
                            <CitationChip
                                key={`${citation.kind}-${citation.reportId ?? citation.label}-${index}`}
                                citation={citation}
                            />
                        ))}
                    </div>
                </div>
            ) : null}

            {snapshotPeriod || answer.snapshotHash ? (
                <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-white/6 pt-2 text-[12px] text-[#888]">
                    <i
                        className="fa-solid fa-satellite text-[10px] text-accent"
                        aria-hidden="true"
                    ></i>
                    {snapshotPeriod ? <span>Snapshot {snapshotPeriod}</span> : null}
                    {answer.snapshotHash ? (
                        <span className="font-mono" title={answer.snapshotHash}>
                            hash {answer.snapshotHash.slice(0, 12)}…
                        </span>
                    ) : null}
                    {answer.isStale ? (
                        <span className="font-medium text-[#ffb03a]">
                            stale snapshot
                        </span>
                    ) : null}
                </p>
            ) : null}
        </div>
    );
}

export default function ClimateIntelligence() {
    const { user } = useAuth();
    const { selected: activeCity } = useCity();
    const firstName = firstNameOf(user?.name);
    const mentionListboxId = useId();
    const [promptOffset, setPromptOffset] = useState(0);
    const [draft, setDraft] = useState('');
    const [turns, setTurns] = useState<Exchange[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [status, setStatus] = useState<ClimateStatus | null>(null);
    const [snapshot, setSnapshot] = useState<HotspotSnapshot | null>(null);
    const [mentionOptionsData, setMentionOptionsData] =
        useState<ClimateMentionOptions | null>(null);
    const [selectedMentions, setSelectedMentions] = useState<
        SelectedClimateMention[]
    >([]);
    const [mentionTrigger, setMentionTrigger] =
        useState<MentionTrigger | null>(null);
    const [mentionPosition, setMentionPosition] =
        useState<MentionPosition | null>(null);
    const [activeMentionIndex, setActiveMentionIndex] = useState(0);
    const [threads, setThreads] = useState<ClimateThreadSummary[]>([]);
    const [threadsLoading, setThreadsLoading] = useState(false);
    const [threadsError, setThreadsError] = useState<string | null>(null);
    const [activeThreadId, setActiveThreadId] = useState<number | null>(null);
    const [activeThreadTitle, setActiveThreadTitle] = useState<string | null>(
        null,
    );
    const [threadBusy, setThreadBusy] = useState(false);
    const [threadLoadError, setThreadLoadError] = useState<{
        message: string;
        threadId: number;
    } | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const endRef = useRef<HTMLDivElement>(null);
    const composerRef = useRef<HTMLDivElement>(null);
    const mentionPanelRef = useRef<HTMLDivElement>(null);
    const pendingCaretRef = useRef<number | null>(null);
    const threadsRequestRef = useRef(0);
    const threadLoadRef = useRef(0);

    const refreshThreads = useCallback(async (city: string) => {
        const request = ++threadsRequestRef.current;
        setThreadsLoading(true);
        setThreadsError(null);
        try {
            const data = await api.climate.threads(city);
            if (request === threadsRequestRef.current) setThreads(data);
        } catch (err) {
            if (request === threadsRequestRef.current) {
                setThreadsError(
                    err instanceof ApiError
                        ? err.message
                        : 'Could not load saved conversations.',
                );
            }
        } finally {
            if (request === threadsRequestRef.current) {
                setThreadsLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        let active = true;
        // A conversation is scoped to one city; switching cities starts a new one.
        threadLoadRef.current += 1;
        setThreadBusy(false);
        setTurns([]);
        setDraft('');
        setSelectedMentions([]);
        setMentionTrigger(null);
        setMentionPosition(null);
        setStatus(null);
        setSnapshot(null);
        setMentionOptionsData(null);
        setPromptOffset(0);
        setActiveThreadId(null);
        setActiveThreadTitle(null);
        setThreadLoadError(null);
        setThreads([]);
        void refreshThreads(activeCity);
        api.climate
            .status(activeCity)
            .then((data) => {
                if (active) setStatus(data);
            })
            .catch(() => {
                /* status is optional; the page still works without scope metadata */
            });
        api.getHotspotSnapshot(activeCity)
            .then((data) => {
                if (active && data.meta.city === activeCity) setSnapshot(data);
            })
            .catch(() => {
                /* fallback prompts still cover the rules-engine capabilities */
            });
        api.climate
            .mentions(activeCity)
            .then((data) => {
                if (active) setMentionOptionsData(data);
            })
            .catch(() => {
                /* snapshot barangays still work as a fallback mention source */
            });
        return () => {
            active = false;
        };
    }, [activeCity, refreshThreads]);

    useEffect(() => {
        if (turns.length === 0) return;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        endRef.current?.scrollIntoView({
            behavior: reduced ? 'auto' : 'smooth',
            block: 'nearest',
        });
    }, [turns]);

    function resizeTextarea() {
        const el = textareaRef.current;
        if (!el) return;
        el.style.height = 'auto';
        const nextHeight = Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT);
        el.style.height = `${nextHeight}px`;
        el.style.overflowY =
            el.scrollHeight > MAX_TEXTAREA_HEIGHT ? 'auto' : 'hidden';
    }

    useLayoutEffect(() => {
        resizeTextarea();
    }, [draft]);

    useLayoutEffect(() => {
        if (pendingCaretRef.current == null) return;
        const el = textareaRef.current;
        if (el) {
            const caret = Math.min(pendingCaretRef.current, el.value.length);
            el.focus();
            el.setSelectionRange(caret, caret);
        }
        pendingCaretRef.current = null;
    }, [draft]);

    useEffect(() => {
        function onResizeOrVisible() {
            resizeTextarea();
        }
        window.addEventListener('resize', onResizeOrVisible);
        document.addEventListener('page-visible', onResizeOrVisible);
        return () => {
            window.removeEventListener('resize', onResizeOrVisible);
            document.removeEventListener('page-visible', onResizeOrVisible);
        };
    }, []);

    const mentionOpen = mentionTrigger !== null;

    useLayoutEffect(() => {
        if (!mentionTrigger) return;
        const update = () => {
            const el = composerRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            const width = Math.min(560, rect.width, window.innerWidth - 16);
            const left = Math.max(
                8,
                Math.min(rect.left, window.innerWidth - width - 8),
            );
            const maxHeight = Math.max(
                96,
                Math.min(380, rect.top - 16),
            );
            setMentionPosition({
                left,
                bottom: window.innerHeight - rect.top + 8,
                width,
                maxHeight,
            });
        };
        update();
        window.addEventListener('resize', update);
        window.addEventListener('scroll', update, true);
        return () => {
            window.removeEventListener('resize', update);
            window.removeEventListener('scroll', update, true);
        };
    }, [mentionTrigger]);

    useEffect(() => {
        if (!mentionOpen) return;
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (!target) return;
            if (
                composerRef.current?.contains(target) ||
                mentionPanelRef.current?.contains(target)
            ) {
                return;
            }
            setMentionTrigger(null);
        };
        document.addEventListener('pointerdown', onPointerDown);
        return () => document.removeEventListener('pointerdown', onPointerDown);
    }, [mentionOpen]);

    useEffect(() => {
        setActiveMentionIndex(0);
    }, [mentionTrigger?.start, mentionTrigger?.query]);

    const availableSnapshot =
        status && !status.snapshotAvailable ? null : snapshot;
    const prompts = useMemo(
        () =>
            buildClimatePrompts(availableSnapshot, {
                hasStoredReports: (status?.storedReportCount ?? 0) > 0,
            }),
        [availableSnapshot, status?.storedReportCount],
    );
    const visiblePrompts = useMemo(
        () =>
            Array.from(
                { length: Math.min(VISIBLE_PROMPTS, prompts.length) },
                (_, index) =>
                    prompts[(promptOffset + index) % prompts.length],
            ),
        [promptOffset, prompts],
    );
    const mentionSource = useMemo<ClimateMentionOptions | null>(() => {
        if (status && !status.snapshotAvailable) return null;
        if (mentionOptionsData) return mentionOptionsData;
        if (!availableSnapshot) return null;
        return {
            city: activeCity,
            barangays: availableSnapshot.barangays
                .filter((row) => row.psgc)
                .map((row) => ({ psgc: row.psgc, name: row.name })),
            reports: [],
        };
    }, [activeCity, availableSnapshot, mentionOptionsData, status]);
    const mentionOptions = useMemo(
        () =>
            filterMentionOptions(
                mentionSource,
                mentionTrigger?.query ?? '',
            ),
        [mentionSource, mentionTrigger?.query],
    );
    const activeMention: MentionOption | null =
        mentionOptions.length > 0
            ? mentionOptions[
                  Math.min(activeMentionIndex, mentionOptions.length - 1)
              ]
            : null;

    useEffect(() => {
        if (!mentionOpen || !activeMention) return;
        const el = document.getElementById(mentionOptionId(activeMention));
        el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, [mentionOpen, activeMention]);

    function closeMention() {
        setMentionTrigger(null);
    }

    function selectMentionOption(option: MentionOption) {
        const trigger =
            mentionTrigger ??
            findMentionTrigger(
                draft,
                textareaRef.current?.selectionStart ?? draft.length,
            );
        if (!trigger) return;
        const { text, caret, token } = insertMentionToken(
            draft,
            trigger,
            option.label,
        );
        setDraft(text);
        setSelectedMentions((prev) => [
            ...prev.filter(
                (item) =>
                    !(item.kind === option.kind && item.id === option.id),
            ),
            {
                kind: option.kind,
                id: option.id,
                label: option.label,
                token,
            },
        ]);
        pendingCaretRef.current = caret;
        closeMention();
    }

    function openMentionPicker() {
        if (threadBusy) return;
        const el = textareaRef.current;
        const start = el?.selectionStart ?? draft.length;
        const end = el?.selectionEnd ?? start;
        const before = draft.slice(0, start);
        const insertion = /\S$/.test(before) ? ' @' : '@';
        const next = before + insertion + draft.slice(end);
        const caret = start + insertion.length;
        pendingCaretRef.current = caret;
        setDraft(next);
        setMentionTrigger({ start: caret - 1, end: caret, query: '' });
        window.requestAnimationFrame(() => textareaRef.current?.focus());
    }

    async function runQuestion(
        question: string,
        exchangeId?: string,
        explicitMentions?: ClimateMention[],
    ) {
        const trimmed = question.trim().slice(0, MAX_PROMPT_LENGTH);
        if (!trimmed || submitting) return;
        const id = exchangeId ?? crypto.randomUUID();
        const requestMentions = explicitMentions ?? [];
        // Send the last few completed exchanges so follow-ups like
        // "what about the second one?" have conversational context.
        const historyTurns = turns
            .filter((turn) => turn.id !== id && !turn.loading)
            .slice(-4);
        const history: ClimateHistoryTurn[] = historyTurns.flatMap((turn) => {
            const items: ClimateHistoryTurn[] = [
                { role: 'user', content: turn.question.slice(0, 2000) },
            ];
            if (turn.answer) {
                items.push({
                    role: 'assistant',
                    content: turn.answer.answer.slice(0, 2000),
                });
            }
            return items;
        });
        setSubmitting(true);
        setDraft('');
        setSelectedMentions([]);
        setMentionTrigger(null);
        setTurns((prev) =>
            exchangeId
                ? prev.map((turn) =>
                      turn.id === exchangeId
                          ? {
                                ...turn,
                                loading: true,
                                error: null,
                                mentions: requestMentions,
                            }
                          : turn,
                  )
                : [
                      ...prev,
                      {
                          id,
                          question: trimmed,
                          answer: null,
                          error: null,
                          loading: true,
                          mentions: requestMentions,
                      },
                  ],
        );
        try {
            const answer = await api.climate.ask(trimmed, {
                city: activeCity,
                history,
                mentions: requestMentions,
                threadId: activeThreadId,
            });
            setTurns((prev) =>
                prev.map((turn) =>
                    turn.id === id
                        ? { ...turn, answer, loading: false, error: null }
                        : turn,
                ),
            );
            setStatus((prev) =>
                prev && prev.city === activeCity
                    ? {
                          ...prev,
                          queriesRemaining:
                              answer.queriesRemaining ?? prev.queriesRemaining,
                          geminiRemaining:
                              answer.geminiRemaining ?? prev.geminiRemaining,
                      }
                    : prev,
            );
            if (answer.threadId != null) {
                setActiveThreadId(answer.threadId);
                setActiveThreadTitle(
                    answer.threadTitle ??
                        activeThreadTitle ??
                        trimmed.slice(0, 80),
                );
            }
            void refreshThreads(activeCity);
        } catch (err) {
            if (err instanceof ApiError && err.status === 404 && activeThreadId != null) {
                setActiveThreadId(null);
                setActiveThreadTitle(null);
            }
            const message =
                err instanceof ApiError
                    ? err.status === 404 && activeThreadId != null
                        ? 'This saved conversation is no longer available. Retry to start a new one.'
                        : err.message
                    : 'Could not reach the Climate Intelligence service. Check that the backend is running.';
            setTurns((prev) =>
                prev.map((turn) =>
                    turn.id === id
                        ? { ...turn, loading: false, error: message }
                        : turn,
                ),
            );
        } finally {
            setSubmitting(false);
        }
    }

    function handleSubmit() {
        void runQuestion(
            draft,
            undefined,
            activeMentionsFromDraft(selectedMentions, draft),
        );
    }

    function pickPrompt(text: string) {
        pendingCaretRef.current = text.length;
        setDraft(text);
        setSelectedMentions([]);
        closeMention();
        requestAnimationFrame(() => textareaRef.current?.focus());
    }

    function startNewChat(focus = true) {
        threadLoadRef.current += 1;
        setThreadBusy(false);
        setTurns([]);
        setDraft('');
        setSelectedMentions([]);
        setMentionTrigger(null);
        setMentionPosition(null);
        setActiveThreadId(null);
        setActiveThreadTitle(null);
        setThreadLoadError(null);
        if (focus) {
            pendingCaretRef.current = 0;
            window.requestAnimationFrame(() => textareaRef.current?.focus());
        }
    }

    async function openThread(threadId: number) {
        if (threadBusy || submitting) return;
        const request = ++threadLoadRef.current;
        setThreadBusy(true);
        setThreadLoadError(null);
        try {
            const detail = await api.climate.thread(threadId);
            if (request !== threadLoadRef.current) return;
            if (detail.city !== activeCity) {
                setThreadLoadError({
                    message: `This conversation belongs to ${detail.city}. Switch the city selector to open it.`,
                    threadId,
                });
                return;
            }
            setActiveThreadId(detail.id);
            setActiveThreadTitle(detail.title);
            setTurns(
                detail.turns.map((turn) => ({
                    id: `saved-${turn.id}`,
                    question: turn.question,
                    answer: turn.answer,
                    error: null,
                    loading: false,
                    mentions: [],
                })),
            );
            setDraft('');
            setSelectedMentions([]);
            setMentionTrigger(null);
            setMentionPosition(null);
            setThreadLoadError(null);
        } catch (err) {
            if (request !== threadLoadRef.current) return;
            setThreadLoadError({
                message:
                    err instanceof ApiError
                        ? err.message
                        : 'Could not load the saved conversation.',
                threadId,
            });
        } finally {
            if (request === threadLoadRef.current) setThreadBusy(false);
        }
    }

    async function deleteThread(threadId: number) {
        await api.climate.deleteThread(threadId);
        setThreads((prev) => prev.filter((thread) => thread.id !== threadId));
        if (activeThreadId === threadId) {
            startNewChat(false);
        }
    }

    const aiEnabled = Boolean(status?.aiEnabled);
    const snapshotRange = snapshotPeriodLabel(
        status?.periodStart,
        status?.periodEnd,
    );
    const snapshotAvailable = Boolean(status?.snapshotAvailable);
    const snapshotTriggerText = snapshotAvailable
        ? `${status?.isStale ? 'Stale snapshot' : 'Snapshot'}${
              snapshotRange ? ` · ${snapshotRange}` : ''
          }`
        : 'Snapshot unavailable';
    const quotaTitle = status
        ? `${status.queriesUsedToday} of ${status.dailyQueryLimit} questions used today. ${
              aiEnabled
                  ? `Gemini ${status.geminiRemaining} of ${status.dailyGeminiLimit} left today.`
                  : 'Gemini is not configured; answers use the rules engine.'
          } Resets at 00:00 UTC.`
        : undefined;

    const snapshotChip = status ? (
        snapshotAvailable ? (
            <InfoPopover
                label={`${snapshotTriggerText} — snapshot scope details`}
                title={`Snapshot scope · ${status.city ?? activeCity}`}
                triggerText={snapshotTriggerText}
                tone={status.isStale ? 'warning' : 'default'}
                align="end"
            >
                <p>
                    {status.city ?? activeCity} 8-day MODIS Aqua land-surface
                    temperature snapshot.
                </p>
                <p className="mt-1.5">
                    {status.periodStart && status.periodEnd
                        ? `Period: ${status.periodStart} to ${status.periodEnd}.`
                        : 'Period unavailable.'}
                    {status.isStale === true
                        ? ' Flagged stale; values may not reflect current conditions.'
                        : status.isStale === false
                          ? ' Not flagged stale.'
                          : ''}
                </p>
                {status.snapshotHash ? (
                    <p className="mt-1.5 break-all">
                        Snapshot hash:{' '}
                        <code className="font-mono text-[12px] text-[#ddd]">
                            {status.snapshotHash}
                        </code>
                    </p>
                ) : null}
                <p className="mt-1.5">
                    Questions use only this snapshot and stored reports. Switch
                    city in the top bar to change scope.
                </p>
            </InfoPopover>
        ) : (
            <InfoPopover
                label="Snapshot unavailable — details"
                title={`Snapshot unavailable · ${activeCity}`}
                triggerText="Snapshot unavailable"
                tone="warning"
                align="end"
            >
                <p>
                    No real 8-day snapshot is available for {activeCity} yet.
                    Questions are refused rather than estimated.
                </p>
            </InfoPopover>
        )
    ) : null;

    const modeChip = status ? (
        <InfoPopover
            label={
                aiEnabled
                    ? 'Gemini · grounded — validation details'
                    : 'Rules fallback — details'
            }
            title={
                aiEnabled
                    ? 'Gemini grounding and validation'
                    : 'Rules engine fallback'
            }
            triggerText={aiEnabled ? 'Gemini · grounded' : 'Rules fallback'}
            tone={aiEnabled ? 'success' : 'default'}
            align="end"
        >
            {aiEnabled ? (
                <>
                    <p>
                        Gemini only phrases answers from the {activeCity}{' '}
                        snapshot and stored-report data supplied by the server.
                        It does not browse the web or add outside claims.
                    </p>
                    <p className="mt-1.5">
                        Before display, the server rejects answers that cite
                        unknown sources or contain unsupported numbers or units,
                        then falls back to the deterministic rules engine. If
                        Gemini is unavailable, over quota, or its answer is
                        rejected, the rules engine answers instead.
                    </p>
                    <p className="mt-1.5">
                        Validation checks grounding, not real-world accuracy or
                        LGU endorsement.
                        {status.model ? ` Model: ${status.model}.` : ''}
                    </p>
                </>
            ) : (
                <>
                    <p>
                        Answers come from the deterministic rules engine over
                        the {activeCity} snapshot and stored reports.
                    </p>
                    <p className="mt-1.5">
                        Gemini is not configured on this server. Unsupported
                        questions are refused instead of estimated.
                    </p>
                </>
            )}
        </InfoPopover>
    ) : null;

    const mentionMenu = mentionOpen
        ? createPortal(
              <div
                  ref={mentionPanelRef}
                  style={
                      mentionPosition
                          ? {
                                left: mentionPosition.left,
                                bottom: mentionPosition.bottom,
                                width: mentionPosition.width,
                                maxHeight: mentionPosition.maxHeight,
                            }
                          : {
                                left: 0,
                                bottom: 0,
                                width: 0,
                                visibility: 'hidden',
                            }
                  }
                  className="info-popover fixed z-[130] flex flex-col overflow-hidden rounded-[14px] border border-white/10 bg-[#101010]/98 shadow-[0_16px_40px_rgba(0,0,0,.55)] outline-none backdrop-blur-2xl"
              >
                  <div className="flex items-center justify-between gap-3 border-b border-white/6 px-3 py-2">
                      <span className="text-[12px] font-medium text-[#aaa]">
                          Mention a barangay or report
                      </span>
                      <span className="hidden text-[12px] text-[#777] sm:inline">
                          ↑↓ move · Enter select · Esc close
                      </span>
                  </div>
                  <ul
                      id={mentionListboxId}
                      role="listbox"
                      aria-label="Mention suggestions"
                      className="inspector-scroll min-h-0 flex-1 overflow-y-auto p-1.5"
                  >
                      {mentionOptions.length === 0 ? (
                          <li
                              role="option"
                              aria-disabled="true"
                              aria-selected="false"
                              className="cursor-default px-2.5 py-3 text-[12.5px] leading-relaxed text-[#999]"
                          >
                              {mentionSource
                                  ? `No barangays or stored reports match “${
                                        mentionTrigger?.query ?? ''
                                    }”.`
                                  : 'No barangays or stored reports are available to mention yet.'}
                          </li>
                      ) : (
                          mentionOptions.map((option, index) => {
                              const previous = mentionOptions[index - 1];
                              const showGroup =
                                  !previous || previous.group !== option.group;
                              const activeIndex = mentionOptions.length
                                  ? Math.min(
                                        activeMentionIndex,
                                        mentionOptions.length - 1,
                                    )
                                  : 0;
                              const isActive = index === activeIndex;
                              return (
                                  <Fragment key={option.key}>
                                      {showGroup ? (
                                          <li
                                              role="presentation"
                                              className="px-2 pb-1 pt-2 text-[12px] font-medium text-[#888]"
                                          >
                                              {option.group}
                                          </li>
                                      ) : null}
                                      <li
                                          id={mentionOptionId(option)}
                                          role="option"
                                          aria-selected={isActive}
                                          onPointerDown={(event) => {
                                              event.preventDefault();
                                              selectMentionOption(option);
                                          }}
                                          onPointerEnter={() =>
                                              setActiveMentionIndex(index)
                                          }
                                          className={`flex min-h-11 cursor-pointer items-start gap-2.5 rounded-[10px] px-2.5 py-2 transition ${
                                              isActive
                                                  ? 'bg-white/[.08]'
                                                  : 'hover:bg-white/[.05]'
                                          }`}
                                      >
                                          <i
                                              className={`fa-solid ${option.icon} mt-0.5 text-[12px] text-accent`}
                                              aria-hidden="true"
                                          ></i>
                                          <span className="min-w-0 flex-1">
                                              <span className="block truncate text-[12.5px] font-medium text-white">
                                                  {option.label}
                                              </span>
                                              <span className="mt-0.5 block truncate text-[12px] text-[#888]">
                                                  {option.detail}
                                              </span>
                                          </span>
                                      </li>
                                  </Fragment>
                              );
                          })
                      )}
                  </ul>
              </div>,
              document.body,
          )
        : null;

    return (
        <Page>
            <Card particleCount={0} className="climate-page-card">
                <div className="climate-shell mx-auto flex w-full max-w-[1000px] flex-col px-1 py-3 sm:px-2 sm:py-5">
                    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                        <h1 className="min-w-0 w-full text-[26px] font-bold leading-[1.15] tracking-[-.015em] sm:w-auto sm:text-[32px]">
                            Hi there{firstName ? ', ' : ''}
                            {firstName ? (
                                <span className="text-accent">{firstName}</span>
                            ) : null}
                            <br />
                            What should we{' '}
                            <span className="text-accent">
                                cool down first?
                            </span>
                        </h1>
                        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:ml-auto sm:w-auto sm:shrink-0">
                            {snapshotChip}
                            {modeChip}
                            <ClimateHistoryMenu
                                threads={threads}
                                activeThreadId={activeThreadId}
                                loading={threadsLoading}
                                error={threadsError}
                                busy={threadBusy}
                                disabled={submitting || threadBusy}
                                onRetry={() => void refreshThreads(activeCity)}
                                onSelect={(id) => void openThread(id)}
                                onDelete={deleteThread}
                            />
                            {turns.length > 0 ? (
                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => startNewChat(true)}
                                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[.04] px-2.5 py-1 text-[12px] font-semibold text-[#aaa] transition hover:bg-white/8 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50 min-[900px]:min-h-[28px]"
                                >
                                    <i
                                        className="fa-solid fa-plus text-[10px]"
                                        aria-hidden="true"
                                    ></i>
                                    New chat
                                </button>
                            ) : null}
                        </div>
                    </div>

                    <p className="mt-3 max-w-[900px] text-[13px] leading-[1.65] text-[#999]">
                        Ask about measured heat, canopy, mitigation
                        recommendations, or stored reports. Answers cite the
                        snapshot period and sources; follow-up questions use
                        this thread.
                    </p>

                    {threadLoadError ? (
                        <div
                            role="alert"
                            className="mt-4 flex flex-wrap items-center gap-3 rounded-[12px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#ff7a94]"
                        >
                            <i
                                className="fa-solid fa-triangle-exclamation text-[12px]"
                                aria-hidden="true"
                            ></i>
                            <span className="min-w-0 flex-1">
                                {threadLoadError.message}
                            </span>
                            <button
                                type="button"
                                onClick={() =>
                                    void openThread(threadLoadError.threadId)
                                }
                                className="inline-flex min-h-11 cursor-pointer items-center rounded-[8px] border border-current bg-transparent px-2.5 text-[12px] font-semibold transition hover:bg-white/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:min-h-[32px]"
                            >
                                Try again
                            </button>
                            <button
                                type="button"
                                onClick={() => setThreadLoadError(null)}
                                className="inline-flex min-h-11 cursor-pointer items-center rounded-[8px] px-2.5 text-[12px] font-medium text-[#ddd] transition hover:bg-white/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:min-h-[32px]"
                            >
                                Dismiss
                            </button>
                        </div>
                    ) : null}

                    {threadBusy ? (
                        <div
                            role="status"
                            className="mt-4 flex items-center gap-2 rounded-[12px] border border-white/8 bg-white/[.03] px-3 py-2 text-[12.5px] text-[#aaa]"
                        >
                            <i
                                className="fa-solid fa-spinner fa-spin text-accent"
                                aria-hidden="true"
                            ></i>
                            Loading saved conversation…
                        </div>
                    ) : null}

                    {turns.length === 0 ? (
                        <>
                            <div className="mt-5 flex items-center justify-between gap-3">
                                <h2 className="text-[12px] font-medium text-[#999]">
                                    Suggested questions
                                </h2>
                                <button
                                    type="button"
                                    aria-label="Refresh suggested questions"
                                    disabled={threadBusy}
                                    onClick={() =>
                                        setPromptOffset(
                                            (offset) =>
                                                (offset + VISIBLE_PROMPTS) %
                                                prompts.length,
                                        )
                                    }
                                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 border-none bg-transparent px-1 text-[12px] font-medium text-[#aaa] transition duration-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50 min-[900px]:min-h-[28px]"
                                >
                                    <i
                                        className="fa-solid fa-arrows-rotate text-[11px]"
                                        aria-hidden="true"
                                    ></i>
                                    Refresh
                                </button>
                            </div>
                            <div className="mt-1.5 grid gap-2.5 sm:grid-cols-2">
                                {visiblePrompts.map((prompt) => (
                                    <button
                                        key={prompt.id}
                                        type="button"
                                        disabled={threadBusy}
                                        onClick={() => pickPrompt(prompt.text)}
                                        className={PROMPT_CARD_CLASSES}
                                    >
                                        <span className="text-[13px] font-medium leading-snug text-[#ddd] transition duration-200 group-hover:text-white">
                                            {prompt.text}
                                        </span>
                                        <span className="flex items-center gap-2 text-[12px] font-medium text-[#999] transition duration-200 group-hover:text-[#ccc]">
                                            <i
                                                className={`fa-solid ${prompt.icon} text-[12px] text-[#888] transition duration-200 group-hover:text-accent`}
                                                aria-hidden="true"
                                            ></i>
                                            {prompt.category}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </>
                    ) : (
                        <>
                            {activeThreadId && activeThreadTitle ? (
                                <p className="mb-1 mt-5 flex items-center gap-2 text-[12px] text-[#888]">
                                    <i
                                        className="fa-solid fa-clock-rotate-left text-[11px] text-accent"
                                        aria-hidden="true"
                                    ></i>
                                    <span className="min-w-0 truncate">
                                        Saved conversation · {activeThreadTitle}
                                    </span>
                                </p>
                            ) : null}
                            <div
                                className={`${
                                    activeThreadId && activeThreadTitle
                                        ? 'mt-2'
                                        : 'mt-5'
                                } flex flex-col gap-4`}
                                aria-live="polite"
                                aria-label="Conversation"
                            >
                                {turns.map((turn) => (
                                    <div
                                        key={turn.id}
                                        className="flex flex-col gap-2.5"
                                    >
                                        <div className="flex justify-end">
                                            <div className="max-w-[88%] whitespace-pre-wrap rounded-[16px] rounded-br-[6px] border border-white/10 bg-gradient-to-r from-primary/25 to-accent/20 px-[15px] py-[10px] text-[13.5px] leading-relaxed text-white">
                                                {turn.question}
                                            </div>
                                        </div>
                                        <div className="max-w-[94%]">
                                            {turn.loading ? (
                                                <div
                                                    role="status"
                                                    className="flex items-center gap-2 rounded-[16px] border border-white/8 bg-white/[.03] p-[14px_16px] text-[13px] text-[#aaa]"
                                                >
                                                    <i
                                                        className="fa-solid fa-spinner fa-spin text-accent"
                                                        aria-hidden="true"
                                                    ></i>
                                                    Reading the {activeCity}{' '}
                                                    snapshot…
                                                </div>
                                            ) : turn.answer ? (
                                                <AnswerCard answer={turn.answer} />
                                            ) : turn.error ? (
                                                <div
                                                    role="alert"
                                                    className="flex flex-wrap items-center gap-3 rounded-[16px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] p-[12px_14px] text-[12.5px] leading-relaxed text-[#ff7a94]"
                                                >
                                                    <i
                                                        className="fa-solid fa-triangle-exclamation text-[12px]"
                                                        aria-hidden="true"
                                                    ></i>
                                                    <span className="min-w-0 flex-1">
                                                        {turn.error}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            void runQuestion(
                                                                turn.question,
                                                                turn.id,
                                                                turn.mentions,
                                                            )
                                                        }
                                                        disabled={submitting}
                                                        className="inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border border-white/12 bg-white/[.05] px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50 min-[900px]:min-h-[36px]"
                                                    >
                                                        Try again
                                                    </button>
                                                </div>
                                            ) : null}
                                        </div>
                                    </div>
                                ))}
                                <div ref={endRef} />
                            </div>
                        </>
                    )}

                    {/* Ask bar */}
                    <div
                        ref={composerRef}
                        className="mt-5 rounded-[18px] border border-white/10 bg-white/[.04] p-3 transition duration-200 focus-within:border-primary focus-within:shadow-[0_0_0_3px_rgba(var(--accent-glow),.14)]"
                    >
                        <textarea
                            ref={textareaRef}
                            value={draft}
                            maxLength={MAX_PROMPT_LENGTH}
                            disabled={threadBusy}
                            role="combobox"
                            aria-multiline="true"
                            aria-autocomplete="list"
                            aria-expanded={mentionOpen}
                            aria-controls={
                                mentionOpen ? mentionListboxId : undefined
                            }
                            aria-activedescendant={
                                mentionOpen && activeMention
                                    ? mentionOptionId(activeMention)
                                    : undefined
                            }
                            onChange={(event) => {
                                const value = event.target.value;
                                setDraft(value);
                                setSelectedMentions((prev) =>
                                    prev.filter((mention) =>
                                        value.includes(mention.token),
                                    ),
                                );
                                setMentionTrigger(
                                    findMentionTrigger(
                                        value,
                                        event.target.selectionStart ??
                                            value.length,
                                    ),
                                );
                            }}
                            onClick={(event) => {
                                const el = event.currentTarget;
                                setMentionTrigger(
                                    findMentionTrigger(
                                        el.value,
                                        el.selectionStart ?? el.value.length,
                                    ),
                                );
                            }}
                            onKeyDown={(event) => {
                                if (
                                    mentionOpen &&
                                    !event.nativeEvent.isComposing
                                ) {
                                    if (event.key === 'Escape') {
                                        event.preventDefault();
                                        closeMention();
                                        return;
                                    }
                                    if (
                                        event.key === 'ArrowDown' &&
                                        mentionOptions.length > 0
                                    ) {
                                        event.preventDefault();
                                        setActiveMentionIndex((index) =>
                                            (Math.min(
                                                index,
                                                mentionOptions.length - 1,
                                            ) +
                                                1) %
                                            mentionOptions.length,
                                        );
                                        return;
                                    }
                                    if (
                                        event.key === 'ArrowUp' &&
                                        mentionOptions.length > 0
                                    ) {
                                        event.preventDefault();
                                        setActiveMentionIndex((index) =>
                                            (Math.min(
                                                index,
                                                mentionOptions.length - 1,
                                            ) -
                                                1 +
                                                mentionOptions.length) %
                                            mentionOptions.length,
                                        );
                                        return;
                                    }
                                    if (
                                        (event.key === 'Enter' ||
                                            event.key === 'Tab') &&
                                        mentionOptions.length > 0
                                    ) {
                                        event.preventDefault();
                                        if (activeMention) {
                                            selectMentionOption(activeMention);
                                        }
                                        return;
                                    }
                                    if (event.key === 'Tab') {
                                        closeMention();
                                    }
                                }
                                if (
                                    event.key === 'Enter' &&
                                    !event.shiftKey &&
                                    !event.nativeEvent.isComposing
                                ) {
                                    event.preventDefault();
                                    handleSubmit();
                                }
                            }}
                            placeholder="Ask about heat, canopy, mitigation, or stored reports…"
                            aria-label="Ask Climate Intelligence"
                            rows={1}
                            className="block min-h-[26px] w-full resize-none overflow-y-hidden border-none bg-transparent px-1 py-1 text-[16px] leading-relaxed text-white outline-none placeholder:text-[#888] disabled:cursor-not-allowed disabled:opacity-60 sm:text-[14.5px]"
                        />
                        <div className="mt-1.5 flex items-center justify-between gap-3">
                            <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] tabular-nums text-[#888]">
                                <span>
                                    {draft.length}/{MAX_PROMPT_LENGTH}
                                </span>
                                {status ? (
                                    <span
                                        title={quotaTitle}
                                        className="whitespace-nowrap"
                                    >
                                        {status.queriesRemaining} questions left
                                        today
                                    </span>
                                ) : null}
                                <button
                                    type="button"
                                    onClick={openMentionPicker}
                                    disabled={threadBusy}
                                    aria-label="Mention a barangay or report"
                                    title="Mention a barangay or stored report"
                                    className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full border border-white/10 bg-white/[.03] px-2.5 text-[12px] font-medium text-[#aaa] transition hover:bg-white/8 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50 min-[900px]:min-h-[28px]"
                                >
                                    <span aria-hidden="true">@</span>
                                    Mention
                                </button>
                            </div>
                            <button
                                type="button"
                                onClick={handleSubmit}
                                disabled={
                                    submitting || threadBusy || !draft.trim()
                                }
                                title={
                                    !draft.trim()
                                        ? 'Type a question first'
                                        : 'Send question (Enter)'
                                }
                                aria-label="Send question"
                                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] bg-gradient-to-r from-primary to-accent text-[13px] text-white shadow-[0_4px_14px_rgba(var(--accent-glow),.25)] transition duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 min-[900px]:h-9 min-[900px]:w-9"
                            >
                                <i
                                    className={`fa-solid ${
                                        submitting
                                            ? 'fa-spinner fa-spin'
                                            : 'fa-arrow-up'
                                    }`}
                                    aria-hidden="true"
                                ></i>
                            </button>
                        </div>
                    </div>

                    <p className="mt-3 flex items-start gap-2 text-[12px] leading-relaxed text-[#999]">
                        <i
                            className="fa-solid fa-circle-info mt-[3px] text-[11px] text-accent"
                            aria-hidden="true"
                        ></i>
                        <span>
                            Grounded in the{' '}
                            {snapshotRange
                                ? `${snapshotRange} snapshot`
                                : `${activeCity} snapshot`}{' '}
                            and stored reports. Out of scope: live/air/weather
                            readings, cooling/cost estimates, verified tree
                            loss, and health/legal advice.
                        </span>
                    </p>
                </div>
            </Card>
            {mentionMenu}
        </Page>
    );
}
