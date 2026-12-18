import { useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import Page from '../components/layout/Page';
import Card from '../components/common/Card';

/**
 * Climate Intelligence — standalone AI mitigation assistant (prototype).
 *
 * Frontend preview only: the greeting, suggestion prompts, and ask bar are
 * the console shell. Nothing is sent or generated — the send action stays
 * disabled and every entry point says so. When the assistant ships, this
 * console wires into the same snapshot-backed data the rest of INIT.AI
 * reads (hotspots, canopy, mitigation) rather than inventing its own.
 */

interface PromptSuggestion {
    text: string;
    icon: string;
}

const PROMPT_POOL: PromptSuggestion[] = [
    { text: 'Draft a cool-roof plan for the hottest barangay this week', icon: 'fa-city' },
    { text: 'Which intervention cools most per peso spent?', icon: 'fa-coins' },
    { text: 'Summarize the top three heat drivers in the latest snapshot', icon: 'fa-list-check' },
    { text: 'Plan a tree-planting schedule for the lowest-canopy barangays', icon: 'fa-seedling' },
    { text: 'Compare shade corridors against the impervious-surface map', icon: 'fa-map' },
    { text: 'Turn the latest hotspot ranking into a field advisory', icon: 'fa-bullhorn' },
    { text: 'Sketch a briefing on the current 8-day heat window', icon: 'fa-file-lines' },
    { text: 'List barangays where canopy loss and heat overlap', icon: 'fa-temperature-arrow-up' },
];

const VISIBLE_PROMPTS = 4;
const MAX_PROMPT_LENGTH = 1000;

function firstNameOf(name: string | undefined): string | null {
    const first = name?.trim().split(/\s+/)[0];
    return first ? first : null;
}

const PROMPT_CARD_CLASSES =
    'group flex min-h-[112px] cursor-pointer flex-col justify-between rounded-[16px] border border-white/8 bg-white/[.03] p-[14px] text-left transition duration-200 hover:border-white/14 hover:bg-white/[.06] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40';

export default function ClimateIntelligence() {
    const { user } = useAuth();
    const firstName = firstNameOf(user?.name);
    const [promptOffset, setPromptOffset] = useState(0);
    const [draft, setDraft] = useState('');

    const visiblePrompts = useMemo(
        () =>
            Array.from(
                { length: VISIBLE_PROMPTS },
                (_, index) => PROMPT_POOL[(promptOffset + index) % PROMPT_POOL.length],
            ),
        [promptOffset],
    );

    return (
        <Page>
            <Card>
                <div className="mx-auto flex w-full max-w-[840px] flex-col px-1 py-4 sm:px-2 sm:py-10">
                    {/* Greeting + prototype state */}
                    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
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
                        <span
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/8 bg-white/[.04] px-[10px] py-[5px] text-[10.5px] font-semibold uppercase tracking-[.07em] text-[#999]"
                            title="Climate Intelligence is a frontend preview — the assistant is not connected yet."
                        >
                            <i className="fa-solid fa-wand-magic-sparkles text-[9px]"></i>
                            Prototype module
                        </span>
                    </div>

                    <p className="mt-4 max-w-[62ch] text-[13px] leading-[1.65] text-[#999]">
                        Start from a suggested prompt or ask your own. Answers will draw on
                        the city&rsquo;s measured heat, canopy, and mitigation data.
                    </p>

                    {/* Suggested prompts */}
                    <div className="mt-7 grid gap-3 sm:grid-cols-2 min-[1200px]:grid-cols-4">
                        {visiblePrompts.map((prompt) => (
                            <button
                                key={prompt.text}
                                type="button"
                                onClick={() => setDraft(prompt.text)}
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
                            setPromptOffset((offset) => (offset + VISIBLE_PROMPTS) % PROMPT_POOL.length)
                        }
                        className="mt-4 inline-flex w-fit cursor-pointer items-center gap-2 border-none bg-transparent p-0 text-[12.5px] font-semibold text-[#999] transition duration-200 hover:text-white"
                    >
                        <i className="fa-solid fa-arrows-rotate text-[11px]" aria-hidden="true"></i>
                        Refresh prompts
                    </button>

                    {/* Ask bar */}
                    <div className="mt-8 rounded-[18px] border border-white/10 bg-white/[.04] p-[14px] transition duration-200 focus-within:border-primary focus-within:shadow-[0_0_0_3px_rgba(var(--accent-glow),.14)]">
                        <textarea
                            value={draft}
                            maxLength={MAX_PROMPT_LENGTH}
                            onChange={(event) => setDraft(event.target.value)}
                            placeholder="Ask about heat, canopy, or mitigation…"
                            aria-label="Ask Climate Intelligence"
                            rows={2}
                            className="block w-full resize-none border-none bg-transparent text-[14.5px] leading-relaxed text-white outline-none placeholder:text-[#888]"
                        />
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-5">
                                <span
                                    title="Prototype — attachments are not available yet"
                                    className="inline-flex cursor-default items-center gap-[7px] text-[12px] text-[#888]"
                                >
                                    <i className="fa-solid fa-paperclip text-[11px]" aria-hidden="true"></i>
                                    Add Attachment
                                </span>
                                <span
                                    title="Prototype — image input is not available yet"
                                    className="inline-flex cursor-default items-center gap-[7px] text-[12px] text-[#888]"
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
                                    disabled
                                    title="Prototype — the assistant is not connected yet"
                                    aria-label="Send prompt (disabled in prototype)"
                                    className="flex h-[36px] w-[36px] cursor-not-allowed items-center justify-center rounded-[12px] bg-gradient-to-r from-primary to-accent text-[13px] text-white opacity-45 shadow-[0_4px_14px_rgba(var(--accent-glow),.25)]"
                                >
                                    <i className="fa-solid fa-arrow-up" aria-hidden="true"></i>
                                </button>
                            </div>
                        </div>
                    </div>

                    <p className="mt-4 flex items-center gap-2 text-[11.5px] text-[#888]">
                        <i className="fa-solid fa-circle-info text-[11px]" aria-hidden="true"></i>
                        Frontend preview — Climate Intelligence is not connected yet. Nothing
                        you type is sent or stored.
                    </p>
                </div>
            </Card>
        </Page>
    );
}
