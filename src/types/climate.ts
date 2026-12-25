export type ClimateSource = 'gemini' | 'rules';

export interface ClimateHistoryTurn {
    role: 'user' | 'assistant';
    content: string;
}

export type ClimateCitationKind = 'snapshot' | 'barangay' | 'mitigation' | 'report';

export interface ClimateCitation {
    kind: ClimateCitationKind;
    label: string;
    detail?: string | null;
    /** Present on stored-report citations; opens the read-only report view. */
    reportId?: number | null;
    /** True only when a confirmed proof matches the report's current content. */
    attested?: boolean;
    txHash?: string | null;
    network?: 'testnet' | 'mainnet' | null;
    explorerUrl?: string | null;
}

export interface ClimateAnswer {
    answer: string;
    citations: ClimateCitation[];
    refused: boolean;
    refusalReason?: string | null;
    source: ClimateSource;
    fallbackReason?: string | null;
    model?: string | null;
    snapshotPeriodStart?: string | null;
    snapshotPeriodEnd?: string | null;
    snapshotHash?: string | null;
    snapshotMethodVersion?: string | null;
    isStale?: boolean | null;
    queriesRemaining?: number | null;
    geminiRemaining?: number | null;
    threadId?: number | null;
    threadTitle?: string | null;
}

export interface ClimateMention {
    kind: 'barangay' | 'report';
    id: string;
}

export interface ClimateBarangayMentionOption {
    psgc: string;
    name: string;
}

export interface ClimateReportMentionOption {
    id: number;
    title: string;
    type: string;
    periodStart?: string | null;
    periodEnd?: string | null;
}

export interface ClimateMentionOptions {
    city: string;
    barangays: ClimateBarangayMentionOption[];
    reports: ClimateReportMentionOption[];
}

export interface ClimateThreadSummary {
    id: number;
    city: string;
    title: string;
    turnCount: number;
    createdAt: string;
    updatedAt: string;
}

export interface ClimateThreadTurn {
    id: number;
    question: string;
    answer: ClimateAnswer;
    createdAt: string;
}

export interface ClimateThreadDetail {
    id: number;
    city: string;
    title: string;
    createdAt: string;
    updatedAt: string;
    turns: ClimateThreadTurn[];
}

export interface ClimateStatus {
    aiEnabled: boolean;
    model?: string | null;
    rulesFallback: boolean;
    dailyQueryLimit: number;
    dailyGeminiLimit: number;
    queriesUsedToday: number;
    geminiUsedToday: number;
    queriesRemaining: number;
    geminiRemaining: number;
    snapshotAvailable: boolean;
    city?: string | null;
    periodStart?: string | null;
    periodEnd?: string | null;
    snapshotHash?: string | null;
    isStale?: boolean | null;
    storedReportCount?: number;
}
