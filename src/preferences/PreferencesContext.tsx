import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import type { ResolvedTheme, ThemePreference, UserPreferences } from '../types';
import { useAuth } from '../auth/AuthContext';
import { api } from '../services/api';
import { applyVisualEffectsPreference } from '../utils/perfTier';
import { applyReduceMotionPreference } from '../utils/motion';

export const DEFAULT_REPORT_DATASETS: UserPreferences['report_datasets'] = [
    'lst',
    'hotspots',
];
export const DEFAULT_REPORT_SECTIONS: UserPreferences['report_sections'] = [
    'summary',
    'heat',
    'hotspots',
    'canopy',
    'mitigation',
    'maps',
    'charts',
    'methodology',
    'sources',
];

export const DEFAULT_PREFERENCES: UserPreferences = {
    theme: 'system',
    sidebar_collapsed: false,
    default_landing: 'dashboard',
    visual_effects: 'auto',
    reduce_motion: false,
    heatmap_layer: 'surface',
    heatmap_pass: 'day',
    heatmap_cadence: 'daily',
    heatmap_borders: true,
    report_type: 'Heat Assessment',
    report_datasets: [...DEFAULT_REPORT_DATASETS],
    report_sections: [...DEFAULT_REPORT_SECTIONS],
    report_auto_priority_areas: false,
};

const STORAGE_KEY = 'initai_preferences';

const DEFAULT_LANDING_VALUES = new Set([
    'dashboard',
    'heatmap',
    'hotspots',
    'canopy',
    'mitigation',
    'reports',
]);
const THEMES = new Set(['system', 'dark', 'light']);
const VISUAL_EFFECTS = new Set(['auto', 'full', 'lite']);
const HEATMAP_LAYERS = new Set(['surface', 'lst-pass', 'hotspots', 'canopy']);
const HEATMAP_PASSES = new Set(['day', 'night']);
const HEATMAP_CADENCES = new Set(['daily', 'weekly']);
const REPORT_TYPES = new Set([
    'Heat Assessment',
    'Hotspot Report',
    'Canopy Assessment',
    'Mitigation Report',
    'Monthly Summary',
    'Quarterly Summary',
    'Custom',
]);
const REPORT_DATASETS = new Set([
    'lst',
    'hotspots',
    'canopy',
    'landcover',
    'trends',
    'mitigation',
]);
const REPORT_SECTIONS = new Set([
    'summary',
    'heat',
    'hotspots',
    'canopy',
    'mitigation',
    'maps',
    'charts',
    'methodology',
    'sources',
]);

function pickValue<T extends string>(value: unknown, allowed: Set<string>, fallback: T): T {
    return typeof value === 'string' && allowed.has(value) ? (value as T) : fallback;
}

function pickKeys<T extends string>(
    value: unknown,
    allowed: Set<string>,
    fallback: T[],
): T[] {
    if (!Array.isArray(value)) return [...fallback];
    const keys = value.filter(
        (item, index): item is T =>
            typeof item === 'string' &&
            allowed.has(item) &&
            value.indexOf(item) === index,
    );
    return keys.length > 0 ? keys : [...fallback];
}

/** Merge stored/API preferences with defaults so older payloads stay usable. */
export function normalizePreferences(
    raw: Partial<UserPreferences> | null | undefined,
): UserPreferences {
    const value = raw ?? {};
    return {
        theme: pickValue<ThemePreference>(value.theme, THEMES, DEFAULT_PREFERENCES.theme),
        sidebar_collapsed:
            typeof value.sidebar_collapsed === 'boolean'
                ? value.sidebar_collapsed
                : DEFAULT_PREFERENCES.sidebar_collapsed,
        default_landing: pickValue(
            value.default_landing,
            DEFAULT_LANDING_VALUES,
            DEFAULT_PREFERENCES.default_landing,
        ),
        visual_effects: pickValue(
            value.visual_effects,
            VISUAL_EFFECTS,
            DEFAULT_PREFERENCES.visual_effects,
        ),
        reduce_motion:
            typeof value.reduce_motion === 'boolean'
                ? value.reduce_motion
                : DEFAULT_PREFERENCES.reduce_motion,
        heatmap_layer: pickValue(
            value.heatmap_layer,
            HEATMAP_LAYERS,
            DEFAULT_PREFERENCES.heatmap_layer,
        ),
        heatmap_pass: pickValue(
            value.heatmap_pass,
            HEATMAP_PASSES,
            DEFAULT_PREFERENCES.heatmap_pass,
        ),
        heatmap_cadence: pickValue(
            value.heatmap_cadence,
            HEATMAP_CADENCES,
            DEFAULT_PREFERENCES.heatmap_cadence,
        ),
        heatmap_borders:
            typeof value.heatmap_borders === 'boolean'
                ? value.heatmap_borders
                : DEFAULT_PREFERENCES.heatmap_borders,
        report_type: pickValue(
            value.report_type,
            REPORT_TYPES,
            DEFAULT_PREFERENCES.report_type,
        ),
        report_datasets: pickKeys(
            value.report_datasets,
            REPORT_DATASETS,
            DEFAULT_PREFERENCES.report_datasets,
        ),
        report_sections: pickKeys(
            value.report_sections,
            REPORT_SECTIONS,
            DEFAULT_PREFERENCES.report_sections,
        ),
        report_auto_priority_areas:
            typeof value.report_auto_priority_areas === 'boolean'
                ? value.report_auto_priority_areas
                : DEFAULT_PREFERENCES.report_auto_priority_areas,
    };
}

export function loadStoredPreferences(): UserPreferences {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return normalizePreferences(null);
        return normalizePreferences(JSON.parse(raw) as Partial<UserPreferences>);
    } catch {
        return normalizePreferences(null);
    }
}

interface PreferencesContextValue {
    preferences: UserPreferences;
    ready: boolean;
    resolvedTheme: ResolvedTheme;
    setTheme: (theme: ThemePreference) => void;
    setSidebarCollapsed: (collapsed: boolean) => void;
    updatePreferences: (patch: Partial<UserPreferences>) => void;
    saveError: string | null;
    loadError: string | null;
    savingPreference: boolean;
    retryPreferenceSave: () => void;
    retryPreferenceLoad: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function resolveTheme(theme: ThemePreference): ResolvedTheme {
    if (theme === 'system') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return theme;
}

function applyTheme(theme: ResolvedTheme) {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
}

/**
 * Per-user workspace preferences persisted to the backend so they survive
 * across sessions and devices. Optimistic local updates are pushed to the API.
 */
export function PreferencesProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth();
    const userId = user?.id;
    const [preferences, setPreferences] = useState<UserPreferences>(loadStoredPreferences);
    const [ready, setReady] = useState(false);
    const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
        resolveTheme(preferences.theme),
    );
    const [saveError, setSaveError] = useState<string | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [savingPreference, setSavingPreference] = useState(false);
    const preferencesRef = useRef(preferences);

    useEffect(() => {
        preferencesRef.current = preferences;
    }, [preferences]);

    const fetchPreferences = useCallback(async () => {
        setLoadError(null);
        try {
            const saved = await api.preferences.get();
            setPreferences(normalizePreferences(saved));
            setReady(true);
        } catch {
            setLoadError(
                "Your saved preferences could not be loaded. Showing this device's last settings.",
            );
            setReady(true);
        }
    }, []);

    useEffect(() => {
        let active = true;
        if (!userId) {
            setReady(false);
            setLoadError(null);
            return;
        }
        setReady(false);
        setLoadError(null);
        api.preferences
            .get()
            .then((saved) => {
                if (active) {
                    setPreferences(normalizePreferences(saved));
                    setReady(true);
                }
            })
            .catch(() => {
                if (active) {
                    setLoadError(
                        "Your saved preferences could not be loaded. Showing this device's last settings.",
                    );
                    setReady(true);
                }
            });
        return () => {
            active = false;
        };
    }, [userId]);

    // Cache locally so a refresh (login page included) applies saved settings
    // instantly instead of flashing defaults.
    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
        } catch {
            /* storage unavailable - settings still apply in-memory */
        }
    }, [preferences]);

    // Follow the OS theme when the preference is "system".
    useEffect(() => {
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const update = () => setResolvedTheme(resolveTheme(preferences.theme));
        update();
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, [preferences.theme]);

    // Push the resolved theme onto the document root.
    useEffect(() => {
        applyTheme(resolvedTheme);
    }, [resolvedTheme]);

    useEffect(() => {
        applyVisualEffectsPreference(preferences.visual_effects);
    }, [preferences.visual_effects]);

    useEffect(() => {
        applyReduceMotionPreference(preferences.reduce_motion);
    }, [preferences.reduce_motion]);

    const persistPreferences = useCallback(
        async (patch: Partial<UserPreferences>) => {
            setSavingPreference(true);
            try {
                await api.preferences.update(patch);
                setSaveError(null);
            } catch {
                setSaveError(
                    'Preference changes were not saved. They still apply for this session.',
                );
            } finally {
                setSavingPreference(false);
            }
        },
        [],
    );

    const updatePreferences = useCallback(
        (patch: Partial<UserPreferences>) => {
            setPreferences((prev) => {
                const next = { ...prev, ...patch };
                preferencesRef.current = next;
                return next;
            });
            void persistPreferences(patch);
        },
        [persistPreferences],
    );

    const setTheme = useCallback(
        (theme: ThemePreference) => updatePreferences({ theme }),
        [updatePreferences],
    );

    const setSidebarCollapsed = useCallback(
        (sidebar_collapsed: boolean) => updatePreferences({ sidebar_collapsed }),
        [updatePreferences],
    );

    const retryPreferenceSave = useCallback(() => {
        void persistPreferences({ ...preferencesRef.current });
    }, [persistPreferences]);

    const retryPreferenceLoad = useCallback(() => {
        void fetchPreferences();
    }, [fetchPreferences]);

    const value = useMemo(
        () => ({
            preferences,
            ready,
            resolvedTheme,
            setTheme,
            setSidebarCollapsed,
            updatePreferences,
            saveError,
            loadError,
            savingPreference,
            retryPreferenceSave,
            retryPreferenceLoad,
        }),
        [
            preferences,
            ready,
            resolvedTheme,
            setTheme,
            setSidebarCollapsed,
            updatePreferences,
            saveError,
            loadError,
            savingPreference,
            retryPreferenceSave,
            retryPreferenceLoad,
        ],
    );

    return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
    const context = useContext(PreferencesContext);
    if (!context) {
        throw new Error('usePreferences must be used within a PreferencesProvider');
    }
    return context;
}
