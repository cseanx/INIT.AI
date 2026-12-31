export const FULL_NAME_MIN_LENGTH = 2;
export const FULL_NAME_MAX_LENGTH = 40;
export const FULL_NAME_RULE =
    "Use 2-40 characters: letters, spaces, and . ' - only.";

// Unicode letters and combining marks, ASCII spaces, period, apostrophe and hyphen.
const ALLOWED_FULL_NAME = /^[\p{L}\p{M} .'-]*$/u;
const HAS_LETTER = /\p{L}/u;

export function normalizeFullName(value: string): string {
    return value.replace(/^ +| +$/g, '').replace(/ {2,}/g, ' ');
}

export interface FullNameValidation {
    value: string;
    error: string | null;
}

export function validateFullName(input: string): FullNameValidation {
    const value = normalizeFullName(input);
    if (!ALLOWED_FULL_NAME.test(input)) {
        return { value, error: FULL_NAME_RULE };
    }
    const length = Array.from(value).length;
    if (length < FULL_NAME_MIN_LENGTH) {
        return {
            value,
            error: `Full name must be at least ${FULL_NAME_MIN_LENGTH} characters.`,
        };
    }
    if (length > FULL_NAME_MAX_LENGTH) {
        return {
            value,
            error: `Full name must be ${FULL_NAME_MAX_LENGTH} characters or fewer.`,
        };
    }
    if (!HAS_LETTER.test(value)) {
        return { value, error: 'Full name must include at least one letter.' };
    }
    return { value, error: null };
}
