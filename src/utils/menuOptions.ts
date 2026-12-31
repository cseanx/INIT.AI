export interface MenuSelectOption {
    value: string;
    label: string;
    /** Second line, for telling apart items with similar names. */
    description?: string;
    /** Stays listed whatever is typed, e.g. a "none" choice. */
    pinned?: boolean;
    disabled?: boolean;
}

/** Ignore case and accents, so "penafrancia" finds "Peñafrancia". */
function fold(text: string): string {
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Every typed word must appear somewhere in the label or description. */
export function filterOptions(options: MenuSelectOption[], query: string): MenuSelectOption[] {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (!words.length) return options;
    return options.filter((option) => {
        if (option.pinned) return true;
        const haystack = fold(`${option.label} ${option.description ?? ''}`);
        return words.every((word) => haystack.includes(word));
    });
}
