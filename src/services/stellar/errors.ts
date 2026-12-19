/* ==========================
   STELLAR ATTESTATION ERRORS
   Maps wallet, simulation, RPC and on-chain failures to stable codes,
   plain-language messages and recovery guidance. The UI uses the guidance
   and the `submittedMayConfirm` flag to avoid claiming "nothing was
   written" after a transaction that may still land.
========================== */

export type AttestationErrorKind =
    | 'declined'
    | 'no-wallet'
    | 'wrong-network'
    | 'insufficient-balance'
    | 'timeout'
    | 'expired'
    | 'network'
    | 'duplicate'
    | 'unknown-previous'
    | 'report-mismatch'
    | 'simulation'
    | 'tx-failed'
    | 'invalid-input'
    | 'unknown';

export type AttestationErrorCode =
    | 'USER_DECLINED'
    | 'WALLET_UNAVAILABLE'
    | 'WRONG_NETWORK'
    | 'INSUFFICIENT_BALANCE'
    | 'CONFIRMATION_TIMEOUT'
    | 'TX_EXPIRED'
    | 'RPC_UNREACHABLE'
    | 'DUPLICATE_HASH'
    | 'UNKNOWN_PREV'
    | 'REPORT_MISMATCH'
    | 'SIMULATION_FAILED'
    | 'TX_REJECTED'
    | 'INVALID_INPUT'
    | 'UNKNOWN';

export interface AttestationFailure {
    kind: AttestationErrorKind;
    code: AttestationErrorCode;
    /** What happened, in one sentence (always safe to show to the user). */
    message: string;
    /** What the user can do next. */
    guidance: string;
    /** True only when a submitted transaction may still confirm. */
    submittedMayConfirm: boolean;
    /** Transaction hash when a transaction reached the network. */
    txHash: string | null;
}

export interface ErrorContext {
    networkLabel: string;
    isMainnet: boolean;
    /** Known transaction hash for failures after submission. */
    txHash?: string | null;
}

function messageOf(input: unknown): string {
    if (input instanceof Error) return input.message;
    if (typeof input === 'string') return input;
    if (input && typeof input === 'object') {
        const candidate = input as { message?: unknown };
        if (typeof candidate.message === 'string') return candidate.message;
        try {
            return JSON.stringify(input);
        } catch {
            return String(input);
        }
    }
    return String(input);
}

/**
 * True when an RPC/SDK error says the signed transaction's time bounds had
 * already elapsed (for example `txTooLate` / `tx_too_late` / expired timebounds).
 * Those transactions were never accepted into a ledger, so they must never be
 * shown with the "may still confirm" confirmation-timeout guidance.
 */
export function isExpiredTimeBoundsError(input: unknown): boolean {
    const msg = messageOf(input).toLowerCase();
    return (
        msg.includes('tx_too_late') ||
        msg.includes('txtoolate') ||
        msg.includes('tx too late') ||
        msg.includes('too late') ||
        msg.includes('tx_bad_time') ||
        msg.includes('time bounds') ||
        msg.includes('timebounds') ||
        msg.includes('time bound') ||
        (msg.includes('expired') &&
            (msg.includes('transaction') || msg.includes('time') || msg.includes('tx')))
    );
}

/**
 * Classify an error from the wallet, Soroban simulation, submission or
 * confirmation polling. Pure function so it can be unit-tested without a
 * live network or wallet.
 */
export function classifyAttestationError(input: unknown, ctx: ErrorContext): AttestationFailure {
    const message = messageOf(input);
    const msg = message.toLowerCase();
    const txHash = ctx.txHash ?? null;
    const networkLabel = ctx.networkLabel;

    const make = (
        kind: AttestationErrorKind,
        code: AttestationErrorCode,
        guidance: string,
        opts?: { submittedMayConfirm?: boolean; messageOverride?: string },
    ): AttestationFailure => ({
        kind,
        code,
        message: opts?.messageOverride ?? message,
        guidance,
        submittedMayConfirm: opts?.submittedMayConfirm ?? false,
        txHash,
    });

    // Duplicate report version (contract panic / backend lookup).
    if (
        msg.includes('already been verified') ||
        msg.includes('already exists for this report') ||
        msg.includes('already attested') ||
        msg.includes('duplicate')
    ) {
        return make(
            'duplicate',
            'DUPLICATE_HASH',
            'This exact report version is already recorded on-chain. Edit the report to create a new version, then attest the revision.',
        );
    }

    // Revision linkage errors from the contract.
    if (
        msg.includes('previous version has not been attested') ||
        msg.includes('prev_hash references unknown') ||
        (msg.includes('prev_hash') && msg.includes('unknown')) ||
        msg.includes('unknown attestation')
    ) {
        return make(
            'unknown-previous',
            'UNKNOWN_PREV',
            'The previous version is not recorded on-chain yet. Attest the previous version first, then retry this revision.',
        );
    }
    if (
        msg.includes('different report') ||
        msg.includes('same report_id') ||
        msg.includes('same report reference') ||
        (msg.includes('prev_hash') && msg.includes('same report'))
    ) {
        return make(
            'report-mismatch',
            'REPORT_MISMATCH',
            'The previous hash belongs to a different report. Revisions must link only to an earlier proof for this same report.',
        );
    }

    // Signed transaction's time bounds elapsed before acceptance. Nothing
    // entered a ledger, so this is distinct from a confirmation timeout.
    if (isExpiredTimeBoundsError(msg)) {
        return make(
            'expired',
            'TX_EXPIRED',
            `The signed transaction's time bounds expired before Stellar ${networkLabel} accepted it. Nothing was recorded — try again to build and sign a fresh transaction.`,
        );
    }

    // Transaction rejected by the network before it entered a ledger.
    if (msg.includes('network rejected the transaction')) {
        return make(
            'tx-failed',
            'TX_REJECTED',
            'The network rejected the transaction before it entered a ledger. Nothing was recorded — you can adjust the report or try again.',
        );
    }

    // Signature declined or rejected by the user in the wallet.
    if (
        msg.includes('declined in your wallet') ||
        msg.includes('signature request was declined') ||
        msg.includes('user rejected') ||
        msg.includes('declined') ||
        msg.includes('denied') ||
        msg.includes('cancelled') ||
        msg.includes('canceled')
    ) {
        return make(
            'declined',
            'USER_DECLINED',
            'You declined the signature in your wallet. Nothing was submitted — try again when ready to sign.',
        );
    }

    // Account missing or not funded (friendbot / Mainnet balance).
    if (
        msg.includes('insufficient') ||
        msg.includes('underfunded') ||
        msg.includes('friendbot') ||
        msg.includes('not funded') ||
        msg.includes('account is not reachable') ||
        (msg.includes('balance') && !msg.includes('balance check passed'))
    ) {
        return make(
            'insufficient-balance',
            'INSUFFICIENT_BALANCE',
            ctx.isMainnet
                ? `${networkLabel} requires a small real XLM balance for the network fee and storage reserve. Top up the wallet and try again.`
                : 'Fund the wallet with free Testnet XLM (friendbot), then try again.',
        );
    }

    // Wallet network mismatch.
    if (
        msg.includes('wrong network') ||
        msg.includes('network mismatch') ||
        msg.includes('network passphrase') ||
        msg.includes('set to the wrong')
    ) {
        return make(
            'wrong-network',
            'WRONG_NETWORK',
            `Switch your wallet's network to Stellar ${networkLabel}, then try again.`,
        );
    }

    // Missing, locked or unreachable wallet.
    if (
        msg.includes('not installed') ||
        msg.includes('locked') ||
        msg.includes('unavailable in this browser') ||
        msg.includes('no wallet') ||
        msg.includes('wallet not found') ||
        msg.includes('no address') ||
        msg.includes('could not connect to your stellar wallet') ||
        msg.includes('extension') ||
        msg.includes('not available')
    ) {
        return make(
            'no-wallet',
            'WALLET_UNAVAILABLE',
            'Open or unlock your Stellar wallet in this browser, connect it from the header, and try again.',
        );
    }

    // Confirmation timeout — the transaction was submitted and may still land.
    if (
        msg.includes('timed out') ||
        msg.includes('timeout') ||
        msg.includes('not confirmed within') ||
        msg.includes('deadline')
    ) {
        return make(
            'timeout',
            'CONFIRMATION_TIMEOUT',
            `${networkLabel} did not report final confirmation in time. The transaction was already submitted and may still confirm — check the transaction status before retrying.`,
            { submittedMayConfirm: true },
        );
    }

    // Transaction included in a ledger but failed on-chain.
    if (msg.includes('failed on-chain') || msg.includes('failed on chain')) {
        return make(
            'tx-failed',
            'TX_REJECTED',
            'The transaction was included in a ledger but failed on-chain. You can retry; a replacement transaction is a new attempt.',
        );
    }

    // RPC / connectivity problem.
    if (
        msg.includes('rpc error') ||
        msg.includes('could not reach') ||
        msg.includes('unreachable') ||
        msg.includes('connection')
    ) {
        return make(
            'network',
            'RPC_UNREACHABLE',
            `Stellar ${networkLabel} RPC could not be reached. Check your connection and try again shortly.`,
        );
    }

    // Simulation / contract pre-flight failure.
    if (msg.includes('simulat') || msg.includes('contract may be unavailable')) {
        return make(
            'simulation',
            'SIMULATION_FAILED',
            `The contract call could not be simulated on Stellar ${networkLabel}. Nothing was signed — check the report digest and try again shortly.`,
        );
    }

    // Malformed input caught before any network call.
    if (
        msg.includes('64-character') ||
        msg.includes('must be 64') ||
        msg.includes('invalid') ||
        msg.includes('missing report') ||
        msg.includes('could not prepare')
    ) {
        return make(
            'invalid-input',
            'INVALID_INPUT',
            'The report is missing a valid digest or revision link. Reload the report and try again.',
        );
    }

    return make(
        'unknown',
        'UNKNOWN',
        'Nothing was written to the blockchain by this attempt. Check the details above and try again.',
    );
}
