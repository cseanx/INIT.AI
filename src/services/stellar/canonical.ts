/* Canonical report hashing for `initai-canonical-v1`.
 *
 * Kept dependency-free so the browser parity test can import this module
 * without loading the Stellar SDK or wallet code.
 */

/** Deterministic JSON: object keys sorted recursively, arrays in order,
 *  strings normalized to NFC. Stable across sessions and machines. */
export function canonicalize(value: unknown): string {
    if (typeof value === 'string') return JSON.stringify(value.normalize('NFC'));
    if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
    if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
    const record = value as Record<string, unknown>;
    return (
        '{' +
        Object.keys(record)
            .sort()
            .map((k) => `${JSON.stringify(k.normalize('NFC'))}:${canonicalize(record[k])}`)
            .join(',') +
        '}'
    );
}

/** SHA-256 of a string, hex-encoded (WebCrypto - needs https or localhost). */
export async function sha256Hex(text: string): Promise<string> {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

/** Convenience: canonical JSON + hash for a report payload object. */
export async function hashReportPayload(payload: Record<string, unknown>): Promise<string> {
    return sha256Hex(canonicalize(payload));
}
