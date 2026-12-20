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
}
