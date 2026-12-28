import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Particles from '../components/common/Particles';
import CopyButton from '../components/common/CopyButton';
import PublicProofDirectory from '../components/stellar/PublicProofDirectory';
import PrintableProofCertificate from '../components/stellar/PrintableProofCertificate';
import { ApiError, api } from '../services/api';
import {
    STELLAR_ENABLED,
    explorerAccountUrl,
    explorerContractUrl,
    explorerTxUrl,
    type StellarNetwork,
} from '../services/stellar/client';
import { fetchChainAttestation } from '../services/stellar/attestation';
import { crossCheckProof } from '../services/stellar/proof';
import { parseProofInput } from '../services/stellar/verifyInput';
import { INDEX_ROBOTS, usePageSeo } from '../hooks/usePageSeo';
import {
    buildProofReceipt,
    buildReceiptComparisonRows,
    compareProofReceiptToLive,
    downloadJsonFile,
    parseProofReceiptJson,
    receiptFilename,
    type ProofReceipt,
} from '../services/stellar/receipt';
import { useStellarNetwork } from '../services/stellar/NetworkContext';
import type {
    AttestationLookup,
    ChainAttestation,
    ReportAttestationRecord,
} from '../types/stellar';

const HASH_RE = /^[a-f0-9]{64}$/;
const INPUT_CLASSES =
    'w-full rounded-[14px] border border-white/8 bg-white/[.04] p-[14px] font-mono text-[13px] text-white outline-none transition duration-300 placeholder:font-sans placeholder:text-[#777] focus:border-primary focus:shadow-[0_0_25px_rgba(var(--accent-glow),.25)]';
const PRIMARY_BTN_CLASSES =
    'flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[14px] border-none bg-gradient-to-r from-primary to-accent px-5 text-[13px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition duration-300 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50';
const ACTION_BTN_CLASSES =
    'flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[11px] border border-white/12 bg-white/[.04] px-3 text-[12.5px] font-semibold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const LABEL_CLASSES =
    'block text-[11.5px] font-medium uppercase tracking-[.06em] text-[#999]';
const MONO_VALUE_CLASSES =
    'mt-1 block break-all font-mono text-[12.5px] leading-relaxed text-white';
const RECEIPT_ROW_STATUS_CLASSES: Record<string, string> = {
    mismatch: 'border-[rgba(255,45,85,.35)] bg-[rgba(255,45,85,.12)] text-[#ff7a94]',
    unavailable: 'border-[#ffb03a]/30 bg-[#ffb03a]/10 text-[#ffb03a]',
    'not-compared': 'border-white/12 bg-white/[.04] text-[#aaa]',
    match: 'border-mint/30 bg-mint/10 text-mint',
};
const RECEIPT_ROW_STATUS_LABELS: Record<string, string> = {
    mismatch: 'Mismatch',
    unavailable: 'Live unavailable',
    'not-compared': 'Not compared',
    match: 'Match',
};

type Status = 'idle' | 'loading' | 'found' | 'not-found' | 'error';

interface LookupResultState {
    lookup: AttestationLookup | null;
    lookupNotFound: boolean;
    lookupError: string | null;
    chain: ChainAttestation | null;
    chainError: string | null;
}

function normalizeHash(raw: string): string {
    return raw.trim().replace(/^0x/i, '').toLowerCase();
}

function formatWhen(value: string | number | null | undefined): string {
    if (value === null || value === undefined) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
}

function ProofRow({
    label,
    value,
    copyLabel,
    href,
    children,
}: {
    label: string;
    value?: string | null;
    copyLabel?: string;
    href?: string;
    children?: ReactNode;
}) {
    return (
        <div className="min-w-0">
            <span className={LABEL_CLASSES}>{label}</span>
            <div className="mt-1 flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    {children ?? <span className={MONO_VALUE_CLASSES}>{value ?? '—'}</span>}
                    {href && value ? (
                        <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-accent hover:text-white hover:underline"
                        >
                            Open in Stellar Expert
                            <i
                                className="fa-solid fa-arrow-up-right-from-square text-[11px]"
                                aria-hidden="true"
                            ></i>
                        </a>
                    ) : null}
                </div>
                {value && copyLabel ? (
                    <CopyButton value={value} label={copyLabel} className="mt-0.5" />
                ) : null}
            </div>
        </div>
    );
}

function TrustBoundary() {
    return (
        <div className="mt-5 rounded-[14px] border border-white/8 bg-white/[.03] p-[12px_14px] text-[12px] leading-relaxed text-[#aaa]">
            <p className="flex items-start gap-[8px]">
                <i className="fa-solid fa-shield-halved mt-[2px] text-accent" aria-hidden="true"></i>
                <span>
                    <strong className="font-semibold text-[#ddd]">
                        What this proof does and does not show.
                    </strong>{' '}
                    It shows that a wallet submitted this SHA-256 digest to the INIT.AI Soroban
                    contract at the recorded ledger time. It does not certify the scientific
                    accuracy of the heat data, the identity or LGU authorization of the signer, or
                    government endorsement. Report content, place names, and coordinates remain
                    off-chain with INIT.AI.
                </span>
            </p>
        </div>
    );
}

/**
 * Public proof verification page (/verify?hash=...|?tx=...&network=...).
 * Works without an account: combines INIT.AI's public mirror lookup with an
 * independent Soroban contract readback of verify(hash). Accepts either a
 * 64-hex digest or a Stellar transaction hash.
 */
export default function PublicVerify() {
    const [params, setParams] = useSearchParams();
    const { network, config, available, setNetwork } = useStellarNetwork();

    usePageSeo({
        title: 'Verify an INIT.AI report proof on Stellar | INIT.AI',
        description:
            'Independently verify an INIT.AI report digest, transaction hash, proof link, or receipt file against Stellar Testnet with Soroban verify(hash) readback.',
        path: '/verify',
        robots: INDEX_ROBOTS,
    });

    const rawHash = params.get('hash') ?? params.get('digest') ?? '';
    const rawTx = params.get('tx') ?? '';
    const contractParam = (params.get('contract') ?? '').trim();
    const contractOverride = /^C[A-Z2-7]{55}$/.test(contractParam) ? contractParam : '';
    const urlHasTx = rawTx.trim().length > 0 && rawHash.trim().length === 0;
    const [mode, setMode] = useState<'hash' | 'tx'>(urlHasTx ? 'tx' : 'hash');
    const submittedHash = mode === 'hash' ? normalizeHash(rawHash) : '';
    const submittedTx = mode === 'tx' ? normalizeHash(rawTx) : '';
    const rawQuery = mode === 'tx' ? rawTx : rawHash;
    const queryNetworkRaw = (params.get('network') ?? '').toLowerCase();
    const requestedNetwork: StellarNetwork | null =
        queryNetworkRaw === 'testnet' || queryNetworkRaw === 'mainnet'
            ? (queryNetworkRaw as StellarNetwork)
            : null;

    const [input, setInput] = useState(urlHasTx ? normalizeHash(rawTx) : normalizeHash(rawHash));
    const [inputError, setInputError] = useState<string | null>(null);
    const [status, setStatus] = useState<Status>('idle');
    const [result, setResult] = useState<LookupResultState | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [reload, setReload] = useState(0);
    const [copiedLink, setCopiedLink] = useState(false);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [loadedReceipt, setLoadedReceipt] = useState<ProofReceipt | null>(null);
    const [loadedReceiptName, setLoadedReceiptName] = useState<string | null>(null);
    const [receiptError, setReceiptError] = useState<string | null>(null);

    useEffect(() => {
        if (rawTx.trim().length > 0 && rawHash.trim().length === 0) {
            setMode('tx');
            setInput(rawTx);
        } else if (rawHash.trim().length > 0) {
            setMode('hash');
            setInput(rawHash);
        }
        setInputError(null);
    }, [rawHash, rawTx]);

    // Honour ?network= on first load (when that network is enabled in this build).
    useEffect(() => {
        if (!requestedNetwork || requestedNetwork === network) return;
        if (available[requestedNetwork]) {
            setNetwork(requestedNetwork);
        }
        // Only on initial mount / URL network change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [requestedNetwork]);

    const networkReady =
        !requestedNetwork || network === requestedNetwork || !available[requestedNetwork];
    const hashInvalidInUrl =
        rawQuery.trim().length > 0 && !HASH_RE.test(normalizeHash(rawQuery));

    useEffect(() => {
        if (status === 'found' || status === 'not-found') setCopiedLink(false);
    }, [status, submittedHash, submittedTx, network]);

    // Drop a loaded receipt if the URL navigates to a different digest.
    useEffect(() => {
        if (!loadedReceipt) return;
        if (mode === 'hash' && submittedHash && submittedHash !== loadedReceipt.reportDigest.toLowerCase()) {
            setLoadedReceipt(null);
            setLoadedReceiptName(null);
            setReceiptError(null);
        }
    }, [loadedReceipt, mode, submittedHash]);

    // Resolve ?tx= to its digest, then hand off to the normal digest flow.
    useEffect(() => {
        if (mode !== 'tx' || !submittedTx || !HASH_RE.test(submittedTx)) {
            if (mode === 'tx' && !submittedTx) {
                setStatus('idle');
                setResult(null);
                setLoadError(null);
            }
            return;
        }
        if (!STELLAR_ENABLED) {
            setStatus('error');
            setLoadError('Stellar verification is not enabled in this deployment.');
            return;
        }
        if (!networkReady) return;

        let active = true;
        setStatus('loading');
        setResult(null);
        setLoadError(null);
        void (async () => {
            try {
                const resolved = await api.stellar.lookupAttestationByTx(submittedTx, network);
                if (!active) return;
                const next = new URLSearchParams(params);
                next.delete('digest');
                next.delete('tx');
                next.set('hash', resolved.stellarHash.toLowerCase());
                next.set('network', network);
                if (!resolved.mirror && resolved.contractId) {
                    next.set('contract', resolved.contractId);
                } else {
                    next.delete('contract');
                }
                setParams(next, { replace: true });
            } catch (err) {
                if (!active) return;
                if (err instanceof ApiError && err.status === 404) {
                    setResult(null);
                    setStatus('not-found');
                } else {
                    setLoadError(
                        err instanceof Error
                            ? err.message
                            : 'Could not resolve this transaction hash.',
                    );
                    setStatus('error');
                }
            }
        })();
        return () => {
            active = false;
        };
    }, [mode, submittedTx, network, networkReady, reload, params, setParams]);

    useEffect(() => {
        if (mode !== 'hash') return;
        if (!submittedHash || !HASH_RE.test(submittedHash)) {
            setStatus('idle');
            setResult(null);
            setLoadError(null);
            return;
        }
        if (!STELLAR_ENABLED) {
            setStatus('error');
            setLoadError('Stellar verification is not enabled in this deployment.');
            return;
        }
        if (!networkReady) return;

        let active = true;
        setStatus('loading');
        setResult(null);
        setLoadError(null);

        void (async () => {
            // Resolve the public mirror first so the contract read targets the
            // exact contract the proof was recorded on (older proofs may live on
            // a superseded deployment). Without a mirror record, use the contract
            // passed from a resolved transaction, then this build's configured one.
            let lookup: AttestationLookup | null = null;
            let lookupError: string | null = null;
            let lookupNotFound = false;
            try {
                lookup = await api.stellar.lookupAttestation(submittedHash, network);
            } catch (err) {
                lookupError = err instanceof Error ? err.message : 'The public lookup failed.';
                lookupNotFound = err instanceof ApiError && err.status === 404;
            }

            let chain: ChainAttestation | null = null;
            let chainError: string | null = null;
            try {
                chain = await fetchChainAttestation(
                    submittedHash,
                    undefined,
                    network,
                    lookup?.contractId ?? (contractOverride || config.contractId),
                );
            } catch (err) {
                chainError = err instanceof Error ? err.message : 'Could not read the contract.';
            }
            if (!active) return;

            if (!lookup && !chain) {
                if (lookupNotFound && !chainError) {
                    setResult({
                        lookup: null,
                        lookupNotFound: true,
                        lookupError: null,
                        chain: null,
                        chainError: null,
                    });
                    setStatus('not-found');
                } else {
                    setLoadError(lookupError ?? chainError ?? 'Could not verify this digest right now.');
                    setStatus('error');
                }
                return;
            }

            setResult({ lookup, lookupNotFound, lookupError, chain, chainError });
            setStatus('found');
        })();

        return () => {
            active = false;
        };
    }, [mode, submittedHash, network, networkReady, reload, config.contractId, contractOverride]);

    const mirrorRecord = useMemo<ReportAttestationRecord | null>(() => {
        const lookup = result?.lookup;
        if (!lookup) return null;
        return {
            id: 0,
            reportId: lookup.reportId,
            stellarHash: lookup.stellarHash,
            prevHash: lookup.prevHash,
            txHash: lookup.txHash,
            contractId: lookup.contractId,
            network: lookup.network,
            wallet: lookup.wallet,
            status: lookup.status,
            meta: null,
            lastVerifiedAt: null,
            createdAt: String(lookup.createdAt),
        };
    }, [result?.lookup]);

    const integrity = useMemo(
        () => crossCheckProof(mirrorRecord, result?.chain ?? null),
        [mirrorRecord, result?.chain],
    );

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        const parsed = parseProofInput(input, mode);
        if (!parsed.ok) {
            setInputError(parsed.error);
            return;
        }
        const targetNetwork = parsed.network ?? network;
        if (parsed.network && parsed.network !== network && !available[parsed.network]) {
            setInputError(
                `Stellar ${parsed.network === 'mainnet' ? 'Mainnet' : 'Testnet'} is not enabled in this deployment.`,
            );
            return;
        }
        setInputError(null);
        setLoadedReceipt(null);
        setLoadedReceiptName(null);
        setReceiptError(null);
        if (parsed.network && parsed.network !== network) {
            setNetwork(parsed.network);
        }
        setMode(parsed.mode);
        setInput(parsed.value);
        const next = new URLSearchParams(params);
        next.delete('digest');
        next.delete('contract');
        if (parsed.mode === 'tx') {
            next.delete('hash');
            next.set('tx', parsed.value);
        } else {
            next.delete('tx');
            next.set('hash', parsed.value);
        }
        next.set('network', targetNetwork);
        if (parsed.contractId) next.set('contract', parsed.contractId);
        setParams(next);
        setReload((value) => value + 1);
    }

    function handleReceiptFile(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setReceiptError(null);
        if (file.size > 256 * 1024) {
            setLoadedReceipt(null);
            setLoadedReceiptName(null);
            setReceiptError('Receipt file is too large (limit 256 KB).');
            return;
        }
        void file
            .text()
            .then((raw) => {
                const parsed = parseProofReceiptJson(raw);
                if (!parsed.ok) {
                    setLoadedReceipt(null);
                    setLoadedReceiptName(file.name);
                    setReceiptError(
                        parsed.issues
                            .slice(0, 4)
                            .map((issue) => `${issue.field}: ${issue.message}`)
                            .join(' · '),
                    );
                    return;
                }
                const receipt = parsed.receipt;
                if (!available[receipt.network]) {
                    setLoadedReceipt(null);
                    setLoadedReceiptName(file.name);
                    setReceiptError(
                        `Receipt targets Stellar ${receipt.network === 'mainnet' ? 'Mainnet' : 'Testnet'}, which is not enabled in this deployment.`,
                    );
                    return;
                }
                setLoadedReceipt(receipt);
                setLoadedReceiptName(file.name);
                setReceiptError(null);
                setMode('hash');
                setInput(receipt.reportDigest.toLowerCase());
                setInputError(null);
                setStatus('loading');
                setResult(null);
                setLoadError(null);
                const next = new URLSearchParams();
                next.set('hash', receipt.reportDigest.toLowerCase());
                next.set('network', receipt.network);
                next.set('contract', receipt.contractId);
                setParams(next);
                setReload((value) => value + 1);
            })
            .catch(() => {
                setLoadedReceipt(null);
                setLoadedReceiptName(file.name);
                setReceiptError('The selected receipt file could not be read.');
            });
    }

    function switchMode(nextMode: 'hash' | 'tx') {
        if (nextMode === mode) return;
        setMode(nextMode);
        setInput('');
        setInputError(null);
        setStatus('idle');
        setResult(null);
        setLoadError(null);
        setLoadedReceipt(null);
        setLoadedReceiptName(null);
        setReceiptError(null);
        const nextParams = new URLSearchParams(params);
        nextParams.delete('hash');
        nextParams.delete('digest');
        nextParams.delete('tx');
        nextParams.delete('contract');
        nextParams.set('network', network);
        setParams(nextParams, { replace: true });
    }

    function chooseNetwork(next: StellarNetwork) {
        if (next === network || !available[next]) return;
        if (!setNetwork(next)) return;
        setLoadedReceipt(null);
        setLoadedReceiptName(null);
        setReceiptError(null);
        const nextParams = new URLSearchParams(params);
        nextParams.set('network', next);
        setParams(nextParams, { replace: true });
    }

    const shareParams = new URLSearchParams();
    if (mode === 'hash' && HASH_RE.test(submittedHash)) {
        shareParams.set('hash', submittedHash);
        shareParams.set('network', network);
        if (contractOverride) shareParams.set('contract', contractOverride);
    }
    const shareQuery = shareParams.toString();
    const shareUrl =
        typeof window !== 'undefined' && shareQuery
            ? `${window.location.origin}/verify?${shareQuery}`
            : '';

    async function copyShareLink() {
        if (!shareUrl) return;
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopiedLink(true);
            window.setTimeout(() => setCopiedLink(false), 1800);
        } catch {
            /* clipboard unavailable */
        }
    }

    const displayHashError =
        inputError ??
        (hashInvalidInUrl
            ? mode === 'tx'
                ? 'That transaction hash is not a valid 64-character hex string.'
                : 'That digest is not a valid 64-character SHA-256 hex string.'
            : null);

    const lookup = result?.lookup ?? null;
    const chain = result?.chain ?? null;
    const digest = chain?.hash ?? lookup?.stellarHash ?? submittedHash;
    const wallet = chain?.submitter ?? lookup?.wallet ?? null;
    const txHash = lookup?.txHash ?? null;
    const contractId = lookup?.contractId ?? (contractOverride || config.contractId);
    const reportRef = chain?.reportId ?? (lookup ? String(lookup.reportId) : null);
    const prevHash = chain ? chain.prevHash : lookup?.prevHash ?? null;
    const chainFound = status === 'found' && !!chain;
    const chainMissing = status === 'found' && !chain && !result?.chainError;
    const chainUnavailable = status === 'found' && !chain && !!result?.chainError;
    const mismatched = chainFound && integrity.checked && !integrity.ok;
    const verifiedOnChain = chainFound && !mismatched;
    const notFoundValue = mode === 'tx' ? normalizeHash(rawTx) : submittedHash;
    const receiptLiveSnapshot =
        loadedReceipt && status === 'found' && result
            ? {
                  network,
                  contractId,
                  reportDigest: digest,
                  previousDigest: prevHash,
                  transactionHash: txHash,
                  submittingWallet: wallet ?? '',
                  reportReference: reportRef,
                  reportTitle: lookup?.reportTitle ?? null,
                  ledgerSequence: chain?.ledgerSequence ?? null,
                  recordedAt: chain
                      ? new Date(chain.recordedAt * 1000).toISOString()
                      : lookup?.createdAt
                        ? String(lookup.createdAt)
                        : null,
                  matchesCurrentContent: lookup ? lookup.matchesCurrentContent : null,
                  mirrorFound: !!lookup,
                  contractVerified: !!chain,
              }
            : null;
    const receiptComparison =
        loadedReceipt && receiptLiveSnapshot
            ? compareProofReceiptToLive(loadedReceipt, receiptLiveSnapshot)
            : null;
    const receiptComparisonRows =
        loadedReceipt && receiptLiveSnapshot
            ? buildReceiptComparisonRows(loadedReceipt, receiptLiveSnapshot)
            : [];
    const otherReceiptIssues = receiptComparison
        ? receiptComparison.issues.filter(
              (issue) => !receiptComparisonRows.some((row) => row.field === issue.field),
          )
        : [];

    function buildCurrentReceipt(): ProofReceipt {
        const recordedAt = chain
            ? new Date(chain.recordedAt * 1000).toISOString()
            : lookup?.createdAt
              ? String(lookup.createdAt)
              : null;
        return buildProofReceipt({
            network,
            contractId,
            reportDigest: digest,
            previousDigest: prevHash,
            transactionHash: txHash,
            submittingWallet: wallet ?? '',
            reportReference: reportRef,
            reportTitle: lookup?.reportTitle ?? null,
            ledgerSequence: chain?.ledgerSequence ?? null,
            recordedAt,
            matchesCurrentContent: lookup ? lookup.matchesCurrentContent : null,
            integrity: {
                checked: integrity.checked,
                ok: integrity.ok,
                issues: integrity.issues.map((issue) => issue.message),
            },
            mirrorLookup: lookup ? 'found' : result?.lookupNotFound ? 'missing' : 'unavailable',
            contractReadback: chain ? 'verified' : chainMissing ? 'missing' : 'unavailable',
        });
    }

    function handleDownloadReceipt() {
        const receipt = buildCurrentReceipt();
        downloadJsonFile(receiptFilename(receipt), receipt);
    }

    const printableReceipt = status === 'found' && result ? buildCurrentReceipt() : null;

    return (
        <div className="background fixed inset-0 overflow-y-auto">
            <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.03)_1px,transparent_1px)] bg-[size:50px_50px] print:hidden"></div>
            <div className="pointer-events-none absolute h-[700px] w-[700px] rounded-full bg-[rgba(var(--accent-glow),.22)] blur-[120px] animate-glow-one print:hidden"></div>
            <div className="pointer-events-none absolute -bottom-[150px] -right-[150px] h-[700px] w-[700px] rounded-full bg-[rgba(var(--accent-glow),.12)] blur-[120px] animate-glow-two print:hidden"></div>
            <div className="print:hidden">
                <Particles />
            </div>

            <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[920px] flex-col items-center justify-center p-4 sm:p-6 print:block print:min-h-0 print:w-full print:max-w-none print:p-0">
                <section className="w-full rounded-[24px] border border-white/8 bg-white/5 p-5 shadow-[0_0_60px_rgba(var(--accent-glow),.12),0_20px_80px_rgba(0,0,0,.45)] backdrop-blur-[25px] sm:rounded-[28px] sm:p-[34px] print:hidden">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-center gap-[13px]">
                            <div className="logo-circle flex h-[48px] w-[48px] shrink-0 items-center justify-center">
                                <img
                                    src="/assets/images/logo.svg"
                                    alt="INIT.AI logo"
                                    className="h-full w-full object-contain drop-shadow-[0_0_14px_rgba(var(--accent-glow),.35)]"
                                />
                            </div>
                            <div>
                                <h1 className="text-[21px] leading-none">Public Proof Verification</h1>
                                <p className="mt-1.5 text-[12px] text-[#9f9f9f]">
                                    Independently check an INIT.AI report attestation on Stellar
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                            <div
                                className="inline-flex rounded-[12px] border border-white/10 bg-white/[.03] p-[3px]"
                                role="group"
                                aria-label="Stellar network"
                            >
                                {(['testnet', 'mainnet'] as StellarNetwork[]).map((option) => (
                                    <button
                                        key={option}
                                        type="button"
                                        aria-pressed={network === option}
                                        disabled={!available[option]}
                                        onClick={() => chooseNetwork(option)}
                                        className={`min-h-[40px] cursor-pointer rounded-[9px] border-none px-3 py-[6px] text-[12px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40 ${
                                            network === option
                                                ? 'bg-white/12 text-white'
                                                : 'bg-transparent text-[#999] hover:text-white'
                                        }`}
                                    >
                                        {option === 'mainnet' ? 'Mainnet' : 'Testnet'}
                                    </button>
                                ))}
                            </div>
                            <div className="flex items-center gap-3 text-[12px] font-medium">
                                <Link
                                    to="/"
                                    className="text-accent hover:text-white hover:underline"
                                >
                                    Back to INIT.AI
                                </Link>
                                <Link
                                    to="/login"
                                    className="text-accent hover:text-white hover:underline"
                                >
                                    Sign in
                                </Link>
                            </div>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit} className="mt-6" noValidate>
                        <div
                            className="mb-3 inline-flex rounded-[12px] border border-white/10 bg-white/[.03] p-[3px]"
                            role="group"
                            aria-label="Lookup type"
                        >
                            {(['hash', 'tx'] as const).map((option) => (
                                <button
                                    key={option}
                                    type="button"
                                    aria-pressed={mode === option}
                                    onClick={() => switchMode(option)}
                                    className={`min-h-[40px] cursor-pointer rounded-[9px] border-none px-3 py-[6px] text-[12px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                                        mode === option
                                            ? 'bg-white/12 text-white'
                                            : 'bg-transparent text-[#999] hover:text-white'
                                    }`}
                                >
                                    {option === 'hash' ? 'By report digest' : 'By transaction hash'}
                                </button>
                            ))}
                        </div>
                        <label htmlFor="verify-hash" className={LABEL_CLASSES}>
                            Report digest, transaction hash, or proof link
                        </label>
                        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                            <input
                                id="verify-hash"
                                type="text"
                                value={input}
                                onChange={(event) => {
                                    setInput(event.target.value);
                                    if (inputError) setInputError(null);
                                }}
                                placeholder="Paste a digest, tx hash, /verify link, or Stellar Expert tx URL"
                                autoComplete="off"
                                spellCheck={false}
                                aria-invalid={displayHashError ? true : undefined}
                                aria-describedby={
                                    displayHashError ? 'verify-hash-error' : 'verify-hash-help'
                                }
                                className={INPUT_CLASSES}
                            />
                            <button type="submit" className={PRIMARY_BTN_CLASSES}>
                                <i className="fa-solid fa-magnifying-glass text-[12px]" aria-hidden="true"></i>
                                Verify proof
                            </button>
                        </div>
                        {displayHashError ? (
                            <p
                                id="verify-hash-error"
                                className="mt-2 text-[12.5px] text-[#ff7a94]"
                                role="alert"
                            >
                                {displayHashError}
                            </p>
                        ) : (
                            <p
                                id="verify-hash-help"
                                className="mt-2 text-[12px] leading-relaxed text-[#888]"
                            >
                                No account or wallet needed. Paste a report digest, transaction hash,
                                /verify link, Stellar Expert transaction URL, or public API lookup URL.
                                Raw hashes use the selected lookup type; links auto-detect network and
                                type.
                            </p>
                        )}
                    </form>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/6 pt-3">
                        <input
                            ref={fileInputRef}
                            id="verify-receipt-file"
                            type="file"
                            accept="application/json,.json"
                            className="hidden"
                            onChange={handleReceiptFile}
                        />
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className={ACTION_BTN_CLASSES}
                        >
                            <i
                                className="fa-solid fa-file-import text-[11.5px] text-accent"
                                aria-hidden="true"
                            ></i>
                            Verify a receipt file
                        </button>
                        <span className="text-[11.5px] leading-relaxed text-[#888]">
                            Load a downloaded INIT.AI proof receipt JSON to prefill the digest and
                            compare it against the live proof.
                        </span>
                    </div>

                    {receiptError ? (
                        <div
                            role="alert"
                            className="mt-3 rounded-[12px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] p-[10px_12px] text-[12px] leading-relaxed text-[#ff7a94]"
                        >
                            <p className="font-semibold">Receipt could not be loaded.</p>
                            <p className="mt-1 break-words">{receiptError}</p>
                        </div>
                    ) : null}

                    {loadedReceipt ? (
                        <div
                            className={`mt-3 rounded-[12px] border p-[10px_12px] text-[12px] leading-relaxed ${
                                receiptComparison && !receiptComparison.ok
                                    ? 'border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] text-[#ff7a94]'
                                    : receiptComparison?.ok
                                      ? 'border-mint/30 bg-mint/[.08] text-mint'
                                      : 'border-white/10 bg-white/[.03] text-[#bbb]'
                            }`}
                        >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <p className="flex items-start gap-[7px]">
                                    <i
                                        className={`fa-solid mt-[2px] ${
                                            receiptComparison && !receiptComparison.ok
                                                ? 'fa-triangle-exclamation'
                                                : receiptComparison?.ok
                                                  ? 'fa-circle-check'
                                                  : 'fa-file-shield'
                                        }`}
                                        aria-hidden="true"
                                    ></i>
                                    <span>
                                        <strong className="font-semibold">
                                            Receipt loaded
                                        </strong>
                                        {loadedReceiptName ? ` · ${loadedReceiptName}` : ''}
                                        <span className="block font-mono text-[11px] opacity-80">
                                            {loadedReceipt.reportDigest.slice(0, 12)}… ·{' '}
                                            {loadedReceipt.network} · report{' '}
                                            {loadedReceipt.reportReference ?? '—'}
                                        </span>
                                    </span>
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setLoadedReceipt(null);
                                        setLoadedReceiptName(null);
                                        setReceiptError(null);
                                    }}
                                    className="cursor-pointer border-none bg-transparent p-0 text-[11.5px] font-semibold underline decoration-current/40 underline-offset-2 hover:text-white"
                                >
                                    Clear receipt
                                </button>
                            </div>
                            {status === 'loading' ? (
                                <p className="mt-2 pl-[20px] text-[#bbb]">
                                    Comparing this receipt with the live proof…
                                </p>
                            ) : receiptComparison ? (
                                receiptComparison.ok ? (
                                    <p className="mt-2 pl-[20px]">
                                        The receipt matches the live public mirror and direct contract
                                        readback.
                                    </p>
                                ) : (
                                    <div className="mt-2 pl-[20px]">
                                        <p className="font-semibold">
                                            The receipt does not match the live proof:
                                        </p>
                                        <div className="mt-2 overflow-x-auto rounded-[10px] border border-white/10">
                                            <table className="w-full border-collapse text-left text-[11px]">
                                                <thead>
                                                    <tr className="border-b border-white/10 text-[10px] uppercase tracking-[.05em] text-[#999]">
                                                        <th className="p-2 font-semibold">Field</th>
                                                        <th className="p-2 font-semibold">Receipt</th>
                                                        <th className="p-2 font-semibold">Live proof</th>
                                                        <th className="p-2 font-semibold">Status</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {receiptComparisonRows.map((row) => (
                                                        <tr
                                                            key={row.field}
                                                            className={`border-t border-white/6 align-top ${
                                                                row.status === 'mismatch'
                                                                    ? 'bg-[rgba(255,45,85,.08)]'
                                                                    : ''
                                                            }`}
                                                        >
                                                            <td className="whitespace-nowrap p-2 font-medium text-[#ddd]">
                                                                {row.label}
                                                            </td>
                                                            <td
                                                                className={`break-all p-2 font-mono ${
                                                                    row.status === 'mismatch'
                                                                        ? 'text-[#ff9aae]'
                                                                        : 'text-[#bbb]'
                                                                }`}
                                                            >
                                                                {row.receiptValue}
                                                            </td>
                                                            <td
                                                                className={`break-all p-2 font-mono ${
                                                                    row.status === 'mismatch'
                                                                        ? 'text-white'
                                                                        : 'text-[#bbb]'
                                                                }`}
                                                            >
                                                                {row.liveValue}
                                                            </td>
                                                            <td className="whitespace-nowrap p-2">
                                                                <span
                                                                    className={`inline-flex rounded-full border px-[8px] py-[2px] text-[10.5px] font-semibold ${
                                                                        RECEIPT_ROW_STATUS_CLASSES[
                                                                            row.status
                                                                        ] ?? 'border-white/10 text-[#bbb]'
                                                                    }`}
                                                                >
                                                                    {RECEIPT_ROW_STATUS_LABELS[
                                                                        row.status
                                                                    ] ?? row.status}
                                                                </span>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                        {otherReceiptIssues.length > 0 ? (
                                            <ul className="mt-2 list-disc space-y-1 pl-[18px]">
                                                {otherReceiptIssues.map((issue) => (
                                                    <li key={`${issue.field}:${issue.message}`}>
                                                        {issue.message}
                                                    </li>
                                                ))}
                                            </ul>
                                        ) : null}
                                        <p className="mt-2 text-[11px] text-[#aaa]">
                                            Live proof values are authoritative; receipt values are
                                            shown only for comparison.
                                        </p>
                                    </div>
                                )
                            ) : status === 'not-found' ? (
                                <p className="mt-2 pl-[20px] text-[#ffb03a]">
                                    No live proof was found for this receipt&apos;s digest.
                                </p>
                            ) : status === 'error' ? (
                                <p className="mt-2 pl-[20px] text-[#ffb03a]">
                                    The live proof could not be checked, so the receipt is not yet
                                    confirmed.
                                </p>
                            ) : null}
                        </div>
                    ) : null}

                    <div className="mt-6" aria-live="polite" aria-busy={status === 'loading'}>
                        {status === 'idle' && !displayHashError ? (
                            <div className="rounded-[14px] border border-white/8 bg-white/[.02] p-[14px_16px] text-[13px] leading-relaxed text-[#aaa]">
                                Paste the digest shown on a verified INIT.AI report to check whether
                                it is recorded on Stellar {config.label}. You can also open a shared
                                proof link directly.
                            </div>
                        ) : null}

                        {status === 'loading' ? (
                            <div className="flex items-center gap-[10px] rounded-[14px] border border-white/8 bg-white/[.02] p-[16px] text-[13px] text-[#bbb]">
                                <i className="fa-solid fa-spinner fa-spin text-accent" aria-hidden="true"></i>
                                Reading the proof from INIT.AI and the Soroban contract…
                            </div>
                        ) : null}

                        {status === 'error' ? (
                            <div
                                role="alert"
                                className="rounded-[14px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] p-[14px_16px] text-[13px] leading-relaxed text-[#ff7a94]"
                            >
                                <p className="font-semibold">The proof could not be checked right now.</p>
                                <p className="mt-1 break-words">{loadError}</p>
                                <button
                                    type="button"
                                    onClick={() => setReload((value) => value + 1)}
                                    className="mt-3 min-h-[44px] cursor-pointer rounded-[10px] border border-white/15 bg-white/[.05] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                                >
                                    Try again
                                </button>
                            </div>
                        ) : null}

                        {status === 'not-found' ? (
                            <div className="rounded-[14px] border border-[#ffb03a]/30 bg-[#ffb03a]/10 p-[14px_16px] text-[13px] leading-relaxed text-[#ffb03a]">
                                <p className="flex items-start gap-[8px] font-semibold">
                                    <i className="fa-solid fa-circle-info mt-[2px]" aria-hidden="true"></i>
                                    No attestation was found for this{' '}
                                    {mode === 'tx' ? 'transaction hash' : 'digest'} on Stellar{' '}
                                    {config.label}.
                                </p>
                                <p className="mt-1 break-all pl-[22px] font-mono text-[12px]">
                                    {notFoundValue}
                                </p>
                                <p className="mt-1 pl-[22px]">
                                    {mode === 'tx'
                                        ? 'Confirm you pasted the complete Stellar transaction hash and that it is a successful INIT.AI attestation on this network.'
                                        : 'Confirm you pasted the complete SHA-256 digest and that you are checking the same network the report was attested on.'}
                                </p>
                            </div>
                        ) : null}

                        {status === 'found' && result ? (
                            <div>
                                <div
                                    className={`rounded-[16px] border p-[14px_16px] ${
                                        verifiedOnChain
                                            ? 'border-mint/30 bg-mint/[.08] text-mint'
                                            : mismatched || chainMissing
                                              ? 'border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] text-[#ff7a94]'
                                              : 'border-[#ffb03a]/30 bg-[#ffb03a]/10 text-[#ffb03a]'
                                    }`}
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <p className="flex items-start gap-[8px] text-[13.5px] font-semibold">
                                            <i
                                                className={`fa-solid mt-[2px] ${
                                                    verifiedOnChain
                                                        ? 'fa-circle-check'
                                                        : mismatched || chainMissing
                                                          ? 'fa-triangle-exclamation'
                                                          : 'fa-clock'
                                                }`}
                                                aria-hidden="true"
                                            ></i>
                                            {mismatched
                                                ? 'Contract proof found, but the stored record differs'
                                                : verifiedOnChain
                                                  ? `Proof verified on Stellar ${config.label}`
                                                  : chainMissing
                                                    ? 'The contract has no matching proof'
                                                    : chainUnavailable
                                                      ? 'Stored record found — on-chain readback unavailable'
                                                      : 'Proof status'}
                                        </p>
                                        {chain ? (
                                            <span className="inline-flex items-center gap-1.5 rounded-full border border-current/25 bg-black/10 px-[10px] py-[3px] text-[11.5px] font-semibold">
                                                Ledger {chain.ledgerSequence}
                                            </span>
                                        ) : null}
                                    </div>
                                    <p className="mt-1.5 pl-[22px] text-[12px] leading-relaxed">
                                        {verifiedOnChain && !mismatched
                                            ? `The Soroban contract returned this attestation at ledger time ${formatWhen(
                                                  chain!.recordedAt * 1000,
                                              )}.`
                                            : mismatched
                                              ? 'The contract has this digest, but one or more fields differ from INIT.AI’s stored record. Treat the contract values below as authoritative.'
                                              : chainMissing
                                                ? `INIT.AI has a stored record, but verify(hash) on Stellar ${config.label} returned no attestation. Do not treat the stored record as confirmed.`
                                                : `INIT.AI has a stored record, but the contract readback failed: ${
                                                      result.chainError ?? 'unknown error'
                                                  }`}
                                    </p>
                                </div>

                                {integrity.checked && !integrity.ok ? (
                                    <ul className="mt-3 list-disc space-y-1 rounded-[12px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] p-[10px_14px_10px_30px] text-[12px] leading-relaxed text-[#ff7a94]">
                                        {integrity.issues.map((issue) => (
                                            <li key={issue.field}>{issue.message}</li>
                                        ))}
                                    </ul>
                                ) : null}

                                {!lookup && chain ? (
                                    <p className="mt-3 rounded-[12px] border border-white/8 bg-white/[.03] p-[10px_12px] text-[12px] leading-relaxed text-[#bbb]">
                                        The contract has this digest, but INIT.AI&apos;s public
                                        lookup returned no mirror record{result.lookupError ? ` (${result.lookupError})` : ''}.
                                        Fields below come directly from the contract.
                                    </p>
                                ) : null}

                                {lookup?.status && lookup.status !== 'confirmed' ? (
                                    <p className="mt-3 rounded-[12px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 p-[10px_12px] text-[12px] leading-relaxed text-[#ffb03a]">
                                        INIT.AI&apos;s stored record is marked &ldquo;{lookup.status}&rdquo; rather than confirmed.
                                    </p>
                                ) : null}

                                <div className="mt-5 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                                    <div className="sm:col-span-2">
                                        <ProofRow
                                            label="Report digest · SHA-256"
                                            value={digest}
                                            copyLabel="Copy report digest"
                                        />
                                    </div>

                                    {lookup ? (
                                        <div className="sm:col-span-2">
                                            <ProofRow label="Report">
                                                <span className="mt-1 block text-[13px] text-white">
                                                    {lookup.reportTitle || 'Untitled report'}
                                                    <span className="text-[#888]"> · report #{lookup.reportId}</span>
                                                </span>
                                            </ProofRow>
                                        </div>
                                    ) : reportRef ? (
                                        <ProofRow label="Report reference">
                                            <span className="mt-1 block font-mono text-[13px] text-white">
                                                {reportRef}
                                            </span>
                                        </ProofRow>
                                    ) : null}

                                    {wallet ? (
                                        <ProofRow
                                            label="Submitting wallet"
                                            value={wallet}
                                            copyLabel="Copy wallet address"
                                            href={explorerAccountUrl(wallet, network)}
                                        />
                                    ) : null}

                                    {txHash ? (
                                        <ProofRow
                                            label="Transaction"
                                            value={txHash}
                                            copyLabel="Copy transaction hash"
                                            href={explorerTxUrl(txHash, network)}
                                        />
                                    ) : null}

                                    <ProofRow
                                        label="Contract"
                                        value={contractId}
                                        copyLabel="Copy contract ID"
                                        href={explorerContractUrl(contractId, network)}
                                    />

                                    <ProofRow label="Network">
                                        <span className="mt-1 block text-[13px] font-medium text-white">
                                            Stellar {config.label}
                                        </span>
                                    </ProofRow>

                                    <ProofRow label="On-chain ledger time">
                                        <span className="mt-1 block text-[13px] text-white">
                                            {chain
                                                ? `${formatWhen(chain.recordedAt * 1000)} · ledger ${chain.ledgerSequence}`
                                                : 'On-chain readback unavailable'}
                                        </span>
                                        {lookup?.createdAt ? (
                                            <span className="mt-1 block text-[11.5px] text-[#888]">
                                                Stored record date: {formatWhen(String(lookup.createdAt))}
                                            </span>
                                        ) : null}
                                    </ProofRow>

                                    <ProofRow
                                        label={prevHash ? 'Previous digest · revision link' : 'Revision chain'}
                                        value={prevHash ?? undefined}
                                        copyLabel={prevHash ? 'Copy previous digest' : undefined}
                                    >
                                        {prevHash ? (
                                            <a
                                                href={`/verify?hash=${prevHash}&network=${network}`}
                                                className="mt-1 block break-all font-mono text-[12.5px] leading-relaxed text-white underline decoration-white/25 underline-offset-2 hover:text-accent"
                                                title="Open the previous version in this verifier"
                                            >
                                                {prevHash}
                                            </a>
                                        ) : (
                                            <span className="mt-1 block text-[13px] text-[#bbb]">
                                                First recorded version — no previous hash.
                                            </span>
                                        )}
                                    </ProofRow>

                                    <div className="sm:col-span-2">
                                        <span className={LABEL_CLASSES}>Current report content</span>
                                        <div className="mt-1.5">
                                            {lookup ? (
                                                lookup.matchesCurrentContent ? (
                                                    <p className="flex items-start gap-[7px] text-[12.5px] leading-relaxed text-mint">
                                                        <i className="fa-solid fa-circle-check mt-[2px]" aria-hidden="true"></i>
                                                        The report&apos;s current content still matches this
                                                        digest. Nothing has changed since attestation.
                                                    </p>
                                                ) : (
                                                    <p className="flex items-start gap-[7px] text-[12.5px] leading-relaxed text-[#ffb03a]">
                                                        <i className="fa-solid fa-pen-to-square mt-[2px]" aria-hidden="true"></i>
                                                        The report was edited after this attestation. This proof
                                                        remains valid for the earlier digest, but it no longer
                                                        matches the report&apos;s current content.
                                                    </p>
                                                )
                                            ) : (
                                                <p className="text-[12.5px] leading-relaxed text-[#999]">
                                                    Current-content comparison is unavailable because no
                                                    stored mirror record was returned.
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {mismatched && chain ? (
                                    <div className="mt-4 rounded-[12px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] p-[10px_12px] text-[12px] leading-relaxed text-[#ff7a94]">
                                        <p className="font-semibold">On-chain values returned by verify(hash)</p>
                                        <p className="mt-1 break-all font-mono">
                                            submitter {chain.submitter}
                                        </p>
                                        <p className="break-all font-mono">
                                            report_id {chain.reportId} · prev_hash {chain.prevHash ?? 'none'}
                                        </p>
                                    </div>
                                ) : null}

                                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/6 pt-4">
                                    <button
                                        type="button"
                                        onClick={handleDownloadReceipt}
                                        className={ACTION_BTN_CLASSES}
                                    >
                                        <i
                                            className="fa-solid fa-file-arrow-down text-[11.5px] text-accent"
                                            aria-hidden="true"
                                        ></i>
                                        Download proof receipt
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => window.print()}
                                        className={ACTION_BTN_CLASSES}
                                    >
                                        <i
                                            className="fa-solid fa-print text-[11.5px] text-accent"
                                            aria-hidden="true"
                                        ></i>
                                        Print proof
                                    </button>
                                    {shareUrl ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => void copyShareLink()}
                                                className={ACTION_BTN_CLASSES}
                                            >
                                                <i
                                                    className={`fa-solid ${
                                                        copiedLink ? 'fa-check text-mint' : 'fa-link'
                                                    } text-[11.5px]`}
                                                    aria-hidden="true"
                                                ></i>
                                                {copiedLink ? 'Proof link copied' : 'Copy proof link'}
                                            </button>
                                            <span className="text-[11.5px] text-[#888]">
                                                Share this page; anyone can re-run the same contract check.
                                            </span>
                                        </>
                                    ) : null}
                                </div>
                            </div>
                        ) : null}
                    </div>

                    <PublicProofDirectory network={network} contractId={config.contractId} />

                    <TrustBoundary />
                </section>
                {printableReceipt ? (
                    <PrintableProofCertificate
                        receipt={printableReceipt}
                        networkLabel={config.label}
                        mirrorFound={!!lookup}
                        contractReadback={
                            chain ? 'verified' : chainMissing ? 'missing' : 'unavailable'
                        }
                        integrity={integrity}
                    />
                ) : null}
                <footer className="mt-4 text-center text-[12px] text-[#999] print:hidden">
                    INIT.AI prototype · Wallet-submitted attestations are not LGU certification ·
                    Stellar {config.label} only for this check
                </footer>
            </main>
        </div>
    );
}
