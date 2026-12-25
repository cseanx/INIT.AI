import type { HotspotSnapshot } from '../types';
import { sortHotspotsByHeat } from './hotspotRanking';

/**
 * Suggested questions for Climate Intelligence.
 *
 * Every prompt is phrased to match a deterministic rules-engine route so it
 * still works when Gemini is not configured or falls back. Prompts generated
 * from the active snapshot use real hotspot names, tied temperatures, and the
 * live hotspot count — never hardcoded example values.
 */

export type ClimatePromptCategory =
    | 'Hotspots'
    | 'Canopy'
    | 'Exposure'
    | 'Mitigation'
    | 'Reports'
    | 'Overview';

export interface ClimatePrompt {
    id: string;
    text: string;
    category: ClimatePromptCategory;
    icon: string;
}

function joinNames(names: string[]): string {
    if (names.length <= 1) return names[0] ?? '';
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

function genericCorePrompts(): ClimatePrompt[] {
    return [
        {
            id: 'hottest',
            category: 'Hotspots',
            icon: 'fa-fire',
            text: 'What are the hottest barangays?',
        },
        {
            id: 'low-canopy',
            category: 'Canopy',
            icon: 'fa-tree',
            text: 'Which hotspots have the lowest tree cover?',
        },
        {
            id: 'exposure',
            category: 'Exposure',
            icon: 'fa-people-group',
            text: 'How many residents live in hotspot barangays?',
        },
        {
            id: 'mitigation',
            category: 'Mitigation',
            icon: 'fa-seedling',
            text: 'What mitigation actions are recommended?',
        },
    ];
}

export function buildClimatePrompts(
    snapshot: HotspotSnapshot | null,
    options: { hasStoredReports?: boolean } = {},
): ClimatePrompt[] {
    const prompts: ClimatePrompt[] = [];
    const sorted = snapshot ? sortHotspotsByHeat(snapshot.items) : [];
    const top = sorted[0];

    if (snapshot && top) {
        const tied = sorted.filter(
            (row) => Math.abs(row.temp - top.temp) < 0.05,
        );
        const tiedNames = tied.slice(0, 3).map((row) => row.name);
        if (tied.length >= 2) {
            prompts.push({
                id: 'top-tie',
                category: 'Hotspots',
                icon: 'fa-fire',
                text: `Why are ${joinNames(tiedNames)} tied at ${top.temp.toFixed(1)}°C?`,
            });
        } else if (sorted[1]) {
            prompts.push({
                id: 'compare-top',
                category: 'Hotspots',
                icon: 'fa-fire',
                text: `Compare ${top.name} and ${sorted[1].name}.`,
            });
        } else {
            prompts.push({
                id: 'top-detail',
                category: 'Hotspots',
                icon: 'fa-location-dot',
                text: `Tell me about ${top.name}.`,
            });
        }

        const hotspotCount = snapshot.summary.hotspot_count;
        prompts.push({
            id: 'low-canopy',
            category: 'Canopy',
            icon: 'fa-tree',
            text:
                hotspotCount > 0
                    ? `Which of the ${hotspotCount} active hotspots have the lowest tree cover?`
                    : 'Which hotspots have the lowest tree cover?',
        });
        prompts.push({
            id: 'exposure',
            category: 'Exposure',
            icon: 'fa-people-group',
            text: 'How many residents live in hotspot barangays?',
        });
        prompts.push({
            id: 'mitigation-top',
            category: 'Mitigation',
            icon: 'fa-seedling',
            text: `What mitigation actions are recommended for ${top.name}?`,
        });
    } else {
        prompts.push(...genericCorePrompts());
    }

    prompts.push({
        id: 'canopy-change',
        category: 'Canopy',
        icon: 'fa-arrow-trend-down',
        text: 'How has canopy changed since 2021?',
    });
    if (snapshot && top) {
        prompts.push({
            id: 'hottest',
            category: 'Hotspots',
            icon: 'fa-ranking-star',
            text: 'What are the hottest barangays?',
        });
    }
    if (options.hasStoredReports) {
        prompts.push({
            id: 'reports',
            category: 'Reports',
            icon: 'fa-file-lines',
            text: 'What do the latest stored reports conclude?',
        });
    }
    prompts.push({
        id: 'help',
        category: 'Overview',
        icon: 'fa-circle-question',
        text: 'What can you do?',
    });

    return prompts;
}
