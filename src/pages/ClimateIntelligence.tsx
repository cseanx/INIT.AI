import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useCity } from '../contexts/CityContext';
import Page from '../components/layout/Page';
import Card from '../components/common/Card';
import FormattedAnswer from '../components/climate/FormattedAnswer';
import { ApiError, api } from '../services/api';
import type {
    ClimateAnswer,
    ClimateCitation,
    ClimateHistoryTurn,
    ClimateStatus,
} from '../types/climate';

interface PromptSuggestion {
    text: string;
    icon: string;
}

interface Exchange {
    id: string;
    question: string;
    answer: ClimateAnswer | null;
    error: string | null;
    loading: boolean;
}

function promptPool(city: string): PromptSuggestion[] {
    return [
        {
            text: `What are the hottest barangays in ${city}?`,
            icon: 'fa-fire',
        },
        {
            text: `Which ${city} hotspots have the lowest tree cover?`,
            icon: 'fa-tree',
        },
        {
            text: `What mitigation actions are recommended for ${city}?`,
            icon: 'fa-seedling',
        },
        {
            text: `Tell me about the hottest barangay in ${city}`,
            icon: 'fa-location-dot',
        },
        {
            text: `Summarize the latest stored report for ${city}`,
            icon: 'fa-file-lines',
        },
        {
            text: `Draft a cool-roof plan for the hottest barangay in ${city}`,
            icon: 'fa-city',
        },
        {
            text: `What can you answer about ${city}?`,
            icon: 'fa-circle-question',
        },
        {
            text: `Compare the top two hotspots in ${city}`,
            icon: 'fa-scale-balanced',
        },
    ];
}

const VISIBLE_PROMPTS = 4;
const MAX_PROMPT_LENGTH = 1000;

const PROMPT_CARD_CLASSES =
    'group flex min-h-[112px] cursor-pointer flex-col justify-between rounded-[16px] border border-white/8 bg-white/[.03] p-[14px] text-left transition duration-200 hover:border-white/14 hover:bg-white/[.06] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40';

const CITATION_ICONS: Record<ClimateCitation['kind'], string> = {
    snapshot: 'fa-satellite',
    barangay: 'fa-location-dot',
    mitigation: 'fa-seedling',
    report: 'fa-file-lines',
};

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

function AnswerCard({ answer }: { answer: ClimateAnswer }) {
    const nonSnapshotCitations = answer.citations.filter((c) => c.kind !== 'snapshot');
    const snapshotPeriod =
        answer.snapshotPeriodStart && answer.snapshotPeriodEnd
            ? `${answer.snapshotPeriodStart} → ${answer.snapshotPeriodEnd}`
            : null;
    return (
        <div
            className={`rounded-[16px] border p-[16px_18px] ${
                answer.refused
                    ? 'border-[#ffb03a]/25 bg-[#ffb03a]/[.06]'
                    : 'border-white/8 bg-white/[.03]'
            }`}
        >
            <div className="mb-2 flex flex-wrap items-center gap-2">
                <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-[9px] py-[3px] text-[10.5px] font-semibold uppercase tracking-[.06em] ${sourceClasses(answer)}`}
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
                {answer.source === 'rules' && answer.fallbackReason && !answer.refused ? (
                    <span
                        className="text-[11px] text-[#888]"
                        title={FALLBACK_LABELS[answer.fallbackReason] ?? answer.fallbackReason}
                    >
                        Fallback: {FALLBACK_LABELS[answer.fallbackReason] ?? 'rules engine'}
                    </span>
                ) : null}
                {answer.source === 'gemini' && answer.model ? (
                    <span className="text-[11px] text-[#777]" title="Model used for phrasing; numbers validated against the snapshot">
                        {answer.model}
                    </span>
                ) : null}
            </div>

            <FormattedAnswer text={answer.answer} />

            {nonSnapshotCitations.length > 0 ? (
                <div className="mt-3 border-t border-white/6 pt-3">
                    <span className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-[.08em] text-[#888]">
                        Sources
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                        {nonSnapshotCitations.map((citation, index) => (
                            <span
                                key={`${citation.kind}-${citation.label}-${index}`}
                                title={citation.detail ?? undefined}
                                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/10 bg-white/[.04] px-[9px] py-[3px] text-[11.5px] text-[#ccc]"
                            >
                                <i
                                    className={`fa-solid ${CITATION_ICONS[citation.kind]} text-[10px] text-accent`}
                                    aria-hidden="true"
                                ></i>
                                <span className="truncate">{citation.label}</span>
                            </span>
                        ))}
                    </div>
                </div>
            ) : null}

            {snapshotPeriod || answer.snapshotHash ? (
                <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-white/6 pt-2 text-[11px] text-[#888]">
                    <i className="fa-solid fa-satellite text-[10px] text-accent" aria-hidden="true"></i>
                    {snapshotPeriod ? <span>Snapshot {snapshotPeriod}</span> : null}
                    {answer.snapshotHash ? (
                        <span className="font-mono" title={answer.snapshotHash}>
                            hash {answer.snapshotHash.slice(0, 12)}…
                        </span>
                    ) : null}
                    {answer.isStale ? (
                        <span className="text-[#ffb03a]">stale snapshot</span>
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
    const [promptOffset, setPromptOffset] = useState(0);
    const [draft, setDraft] = useState('');
    const [turns, setTurns] = useState<Exchange[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [status, setStatus] = useState<ClimateStatus | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const endRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let active = true;
        // A conversation is scoped to one city; switching cities starts a new one.
        setTurns([]);
        setDraft('');
        setStatus(null);
        api.climate
            .status(activeCity)
            .then((data) => {
                if (active) setStatus(data);
            })
            .catch(() => {
                /* status is optional; the page still works without the badge */
            });
        return () => {
            active = false;
        };
    }, [activeCity]);

    useEffect(() => {
        if (turns.length > 0) {
            endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }, [turns]);

    const prompts = useMemo(() => promptPool(activeCity), [activeCity]);
    const visiblePrompts = useMemo(
        () =>
            Array.from(
                { length: VISIBLE_PROMPTS },
                (_, index) => prompts[(promptOffset + index) % prompts.length],
            ),
        [promptOffset, prompts],
    );

    async function runQuestion(question: string, exchangeId?: string) {
        const trimmed = question.trim().slice(0, MAX_PROMPT_LENGTH);
        if (!trimmed || submitting) return;
        const id = exchangeId ?? crypto.randomUUID();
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
        setTurns((prev) =>
            exchangeId
                ? prev.map((turn) =>
                      turn.id === exchangeId
                          ? { ...turn, loading: true, error: null }
                          : turn,
                  )
                : [...prev, { id, question: trimmed, answer: null, error: null, loading: true }],
        );
        try {
            const answer = await api.climate.ask(trimmed, {
                city: activeCity,
                history,
            });
            setTurns((prev) =>
                prev.map((turn) =>
                    turn.id === id ? { ...turn, answer, loading: false, error: null } : turn,
                ),
            );
            setStatus((prev) =>
                prev && prev.city === activeCity
                    ? {
                          ...prev,
                          queriesRemaining: answer.queriesRemaining ?? prev.queriesRemaining,
                          geminiRemaining: answer.geminiRemaining ?? prev.geminiRemaining,
                      }
                    : prev,
            );
        } catch (err) {
            const message =
                err instanceof ApiError
                    ? err.message
                    : 'Could not reach the Climate Intelligence service. Check that the backend is running.';
            setTurns((prev) =>
                prev.map((turn) =>
                    turn.id === id ? { ...turn, loading: false, error: message } : turn,
                ),
            );
        } finally {
            setSubmitting(false);
        }
    }

    function handleSubmit() {
        void runQuestion(draft);
    }

    function pickPrompt(text: string) {
        setDraft(text);
        textareaRef.current?.focus();
    }

    const aiEnabled = Boolean(status?.aiEnabled);
    const statusText = status
        ? aiEnabled
            ? 'Gemini · grounded'
            : 'Rules fallback'
        : 'Grounded assistant';

    return (
        <Page>
            <Card>
                <div className="mx-auto flex w-full max-w-[920px] flex-col px-1 py-4 sm:px-2 sm:py-8">
                    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
                        <h1 className="text-[28px] font-bold leading-[1.18] tracking-[-.015em] sm:text-[36px]">
                            Hi there{firstName ? ', ' : ''}
                            {firstName ? (
                                <span className="bg-gradient-to-r from-orange to-accent bg-clip-text text-transparent">
                                    {firstName}
                                </span>
                            ) : null}
                            <br />
                            What should we{' '}
                            <span className="bg-gradient-to-r from-orange to-accent bg-clip-text text-transparent">
                                cool down first?
                            </span>
                        </h1>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-[10px] py-[5px] text-[10.5px] font-semibold uppercase tracking-[.07em] ${
                                    aiEnabled
                                        ? 'border-mint/30 bg-mint/10 text-mint'
                                        : 'border-white/10 bg-white/[.04] text-[#aaa]'
                                }`}
                                title={
                                    aiEnabled
                                        ? `Answers use ${status?.model ?? 'Gemini'} when available, with deterministic rules fallback and snapshot validation.`
                                        : 'Gemini is not configured on this deployment; answers use the grounded rules engine.'
                                }
                            >
                                <i
                                    className={`fa-solid ${
                                        aiEnabled ? 'fa-wand-magic-sparkles' : 'fa-shield-halved'
                                    } text-[9px]`}
                                    aria-hidden="true"
                                ></i>
                                {statusText}
                            </span>
                            {turns.length > 0 ? (
                                <button
                                    type="button"
                                    onClick={() => setTurns([])}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[.04] px-[10px] py-[5px] text-[11.5px] font-semibold text-[#bbb] transition hover:bg-white/8 hover:text-white"
                                >
                                    <i className="fa-solid fa-plus text-[10px]" aria-hidden="true"></i>
                                    New chat
                                </button>
                            ) : null}
                        </div>
                    </div>

                    <p className="mt-4 max-w-[68ch] text-[13px] leading-[1.65] text-[#999]">
                        Ask about measured heat, canopy, mitigation recommendations, or stored
                        reports. Every answer is grounded in the current {activeCity} snapshot and
                        shows its sources. Follow-up questions use the recent conversation.
                    </p>

                    {turns.length === 0 ? (
                        <>
                            <div className="mt-7 grid gap-3 sm:grid-cols-2 min-[1200px]:grid-cols-4">
                                {visiblePrompts.map((prompt) => (
                                    <button
                                        key={prompt.text}
                                        type="button"
                                        onClick={() => pickPrompt(prompt.text)}
                                        className={PROMPT_CARD_CLASSES}
                                    >
                                        <span className="text-[13px] font-medium leading-snug text-[#ccc] transition duration-200 group-hover:text-white">
                                            {prompt.text}
                                        </span>
                                        <i
                                            className={`fa-solid ${prompt.icon} mt-3 text-[12px] text-[#777] transition duration-200 group-hover:text-accent`}
                                            aria-hidden="true"
                                        ></i>
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={() =>
                                    setPromptOffset(
                                        (offset) => (offset + VISIBLE_PROMPTS) % prompts.length,
                                    )
                                }
                                className="mt-4 inline-flex w-fit cursor-pointer items-center gap-2 border-none bg-transparent p-0 text-[12.5px] font-semibold text-[#999] transition duration-200 hover:text-white"
                            >
                                <i className="fa-solid fa-arrows-rotate text-[11px]" aria-hidden="true"></i>
                                Refresh prompts
                            </button>
                        </>
                    ) : (
                        <div
                            className="mt-6 flex flex-col gap-4"
                            aria-live="polite"
                            aria-label="Conversation"
                        >
                            {turns.map((turn) => (
                                <div key={turn.id} className="flex flex-col gap-2.5">
                                    <div className="flex justify-end">
                                        <div className="max-w-[88%] whitespace-pre-wrap rounded-[16px] rounded-br-[6px] border border-white/10 bg-gradient-to-r from-primary/25 to-accent/20 px-[15px] py-[10px] text-[13.5px] leading-relaxed text-white">
                                            {turn.question}
                                        </div>
                                    </div>
                                    <div className="max-w-[94%]">
                                        {turn.loading ? (
                                            <div className="flex items-center gap-2 rounded-[16px] border border-white/8 bg-white/[.03] p-[14px_16px] text-[13px] text-[#aaa]">
                                                <i
                                                    className="fa-solid fa-spinner fa-spin text-accent"
                                                    aria-hidden="true"
                                                ></i>
                                                Reading the {activeCity} snapshot…
                                            </div>
                                        ) : turn.answer ? (
                                            <AnswerCard answer={turn.answer} />
                                        ) : turn.error ? (
                                            <div className="flex flex-wrap items-center gap-3 rounded-[16px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] p-[12px_14px] text-[12.5px] leading-relaxed text-[#ff9aad]">
                                                <i
                                                    className="fa-solid fa-triangle-exclamation text-[12px]"
                                                    aria-hidden="true"
                                                ></i>
                                                <span className="min-w-0 flex-1">{turn.error}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => void runQuestion(turn.question, turn.id)}
                                                    disabled={submitting}
                                                    className="cursor-pointer rounded-[10px] border border-white/12 bg-white/[.05] px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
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
                    )}

                    {/* Ask bar */}
                    <div className="mt-7 rounded-[18px] border border-white/10 bg-white/[.04] p-[14px] transition duration-200 focus-within:border-primary focus-within:shadow-[0_0_0_3px_rgba(var(--accent-glow),.14)]">
                        <textarea
                            ref={textareaRef}
                            value={draft}
                            maxLength={MAX_PROMPT_LENGTH}
                            onChange={(event) => setDraft(event.target.value)}
                            onKeyDown={(event) => {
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
                            rows={2}
                            className="block w-full resize-none border-none bg-transparent text-[14.5px] leading-relaxed text-white outline-none placeholder:text-[#888]"
                        />
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-5">
                                <span
                                    title="Attachments are not available yet"
                                    className="inline-flex cursor-default items-center gap-[7px] text-[12px] text-[#777]"
                                >
                                    <i className="fa-solid fa-paperclip text-[11px]" aria-hidden="true"></i>
                                    Add Attachment
                                </span>
                                <span
                                    title="Image input is not available yet"
                                    className="inline-flex cursor-default items-center gap-[7px] text-[12px] text-[#777]"
                                >
                                    <i className="fa-solid fa-image text-[11px]" aria-hidden="true"></i>
                                    Use Image
                                </span>
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="text-[11.5px] tabular-nums text-[#777]">
                                    {draft.length}/{MAX_PROMPT_LENGTH}
                                </span>
                                <button
                                    type="button"
                                    onClick={handleSubmit}
                                    disabled={submitting || !draft.trim()}
                                    title={
                                        !draft.trim()
                                            ? 'Type a question first'
                                            : 'Send question (Enter)'
                                    }
                                    aria-label="Send question"
                                    className="flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-[12px] bg-gradient-to-r from-primary to-accent text-[13px] text-white shadow-[0_4px_14px_rgba(var(--accent-glow),.25)] transition duration-200 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
                                >
                                    <i
                                        className={`fa-solid ${
                                            submitting ? 'fa-spinner fa-spin' : 'fa-arrow-up'
                                        }`}
                                        aria-hidden="true"
                                    ></i>
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] text-[#888]">
                        <p className="flex items-start gap-2">
                            <i
                                className="fa-solid fa-circle-info mt-[2px] text-[11px]"
                                aria-hidden="true"
                            ></i>
                            <span>
                                Grounded in the latest {activeCity} snapshot and stored reports.
                                {aiEnabled
                                    ? ' Gemini may phrase answers; numbers and citations are validated against the snapshot.'
                                    : ' Gemini is not configured on this server; answers use the grounded rules engine.'}
                            </span>
                        </p>
                        {status ? (
                            <span className="whitespace-nowrap tabular-nums text-[#777]">
                                {status.queriesRemaining} questions left today
                            </span>
                        ) : null}
                    </div>
                </div>
            </Card>
        </Page>
    );
}
