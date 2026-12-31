import type { KeyboardEvent } from 'react';
import type { ThemePreference } from '../../types';
import { usePreferences } from '../../preferences/PreferencesContext';

interface ThemeOption {
    name: ThemePreference;
    icon: string;
    label: string;
    tag?: string;
}

const THEMES: ThemeOption[] = [
    { name: 'system', icon: 'fa-display', label: 'System Default', tag: 'Auto' },
    { name: 'dark', icon: 'fa-moon', label: 'Dark Mode' },
    { name: 'light', icon: 'fa-sun', label: 'Light Mode' },
];

const CARD_CLASSES =
    'relative flex min-h-[86px] cursor-pointer flex-col items-start gap-[10px] rounded-[16px] border border-white/8 bg-white/[.03] p-[18px] text-left text-[13.5px] font-semibold text-[#ccc] transition duration-200 hover:bg-white/6 hover:text-white';

export default function ThemePicker() {
    const { preferences, setTheme } = usePreferences();
    const active = preferences.theme;

    function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
        const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        let nextIndex = index;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
            nextIndex = (index + 1) % THEMES.length;
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
            nextIndex = (index - 1 + THEMES.length) % THEMES.length;
        } else if (event.key === 'Home') {
            nextIndex = 0;
        } else if (event.key === 'End') {
            nextIndex = THEMES.length - 1;
        }
        const next = THEMES[nextIndex];
        setTheme(next.name);
        const nextButton = document.getElementById(`theme-option-${next.name}`);
        nextButton?.focus();
    }

    return (
        <div
            role="radiogroup"
            aria-label="Theme"
            className="grid grid-cols-3 gap-[14px] max-[700px]:grid-cols-1"
        >
            {THEMES.map((theme, index) => {
                const selected = active === theme.name;
                return (
                    <button
                        key={theme.name}
                        id={`theme-option-${theme.name}`}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={theme.label}
                        tabIndex={selected ? 0 : -1}
                        className={`${CARD_CLASSES} theme-card ${selected ? 'active' : ''}`}
                        onClick={() => setTheme(theme.name)}
                        onKeyDown={(event) => handleKeyDown(event, index)}
                    >
                        <span className="flex w-full items-center justify-between gap-2">
                            <i
                                className={`fa-solid ${theme.icon} text-lg text-[#999]`}
                                aria-hidden="true"
                            ></i>
                            {selected ? (
                                <span
                                    aria-hidden="true"
                                    className="inline-flex items-center gap-1.5 text-[12px] font-semibold"
                                >
                                    <i
                                        className="fa-solid fa-circle-check text-[12px]"
                                        aria-hidden="true"
                                    ></i>
                                    Selected
                                </span>
                            ) : theme.tag ? (
                                <span
                                    aria-hidden="true"
                                    className="rounded-full border border-white/10 bg-white/[.04] px-2 py-0.5 text-[12px] font-semibold uppercase tracking-[.04em] text-[#999]"
                                >
                                    {theme.tag}
                                </span>
                            ) : null}
                        </span>
                        {theme.label}
                    </button>
                );
            })}
        </div>
    );
}
