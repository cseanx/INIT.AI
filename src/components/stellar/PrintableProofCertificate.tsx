import type { ProofIntegrityReport } from '../../services/stellar/proof';
import type { ProofReceipt } from '../../services/stellar/receipt';
import {
    proofCertificateStatus,
    type ContractReadbackState,
} from '../../services/stellar/certificate';

function formatWhen(value: string | null): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZoneName: 'short',
    });
}

function CertificateField({
    label,
    value,
    mono = false,
}: {
    label: string;
    value: string;
    mono?: boolean;
}) {
    return (
        <div className="min-w-0 break-inside-avoid">
            <dt className="text-[9.5px] font-semibold uppercase tracking-[.08em] text-neutral-500">
                {label}
            </dt>
            <dd
                className={`mt-[2px] break-all text-[10.5px] leading-relaxed text-black ${
                    mono ? 'font-mono' : ''
                }`}
            >
                {value}
            </dd>
        </div>
    );
}

/**
 * Print-only certificate rendered behind `@media print`. The interactive
 * `/verify` page is hidden when printing; this sheet gives reviewers a clean
 * archival PDF with the proof fields, links, and trust-boundary disclosure.
 */
export default function PrintableProofCertificate({
    receipt,
    networkLabel,
    mirrorFound,
    contractReadback,
    integrity,
}: {
    receipt: ProofReceipt;
    networkLabel: string;
    mirrorFound: boolean;
    contractReadback: ContractReadbackState;
    integrity: ProofIntegrityReport;
}) {
    const status = proofCertificateStatus({
        networkLabel,
        mirrorFound,
        contractReadback,
        integrityChecked: integrity.checked,
        integrityOk: integrity.ok,
        issueCount: integrity.issues.length,
    });
    const origin =
        typeof window !== 'undefined' ? window.location.origin : 'https://www.initai.site';
    const verifyUrl = `${origin}${receipt.publicVerifyPath}`;
    const toneClasses =
        status.tone === 'verified'
            ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
            : status.tone === 'warning'
              ? 'border-amber-600 bg-amber-50 text-amber-900'
              : 'border-red-700 bg-red-50 text-red-900';

    return (
        <section
            aria-label="Printable Stellar proof certificate"
            className="print-certificate hidden bg-white p-8 text-black print:block"
        >
            <div className="mx-auto max-w-[760px]">
                <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-black pb-4">
                    <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-neutral-500">
                            INIT.AI · Stellar proof certificate
                        </p>
                        <h1 className="mt-1 text-[24px] font-bold leading-tight text-black">
                            {receipt.reportTitle || 'Untitled report'}
                        </h1>
                        <p className="mt-1 text-[11.5px] text-neutral-600">
                            Report reference {receipt.reportReference ?? '—'} · Stellar{' '}
                            {networkLabel}
                        </p>
                    </div>
                    <div
                        className={`max-w-[230px] rounded-[8px] border px-3 py-2 text-[10.5px] ${toneClasses}`}
                    >
                        <p className="font-semibold">{status.headline}</p>
                        <p className="mt-1 leading-snug">{status.detail}</p>
                    </div>
                </header>

                <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3">
                    <div className="col-span-2">
                        <CertificateField
                            label="Report digest · SHA-256"
                            value={receipt.reportDigest}
                            mono
                        />
                    </div>
                    <CertificateField
                        label="Previous digest · revision link"
                        value={receipt.previousDigest ?? 'None — first recorded version'}
                        mono={Boolean(receipt.previousDigest)}
                    />
                    <CertificateField
                        label="Submitting wallet"
                        value={receipt.submittingWallet}
                        mono
                    />
                    <CertificateField
                        label="Transaction hash"
                        value={receipt.transactionHash ?? '— (chain-only record)'}
                        mono={Boolean(receipt.transactionHash)}
                    />
                    <CertificateField label="Contract" value={receipt.contractId} mono />
                    <CertificateField
                        label="On-chain ledger"
                        value={
                            receipt.ledgerSequence !== null
                                ? String(receipt.ledgerSequence)
                                : 'Unavailable'
                        }
                    />
                    <CertificateField
                        label="Recorded at"
                        value={formatWhen(receipt.recordedAt)}
                    />
                    <CertificateField
                        label="Current report content"
                        value={
                            receipt.matchesCurrentContent === true
                                ? 'Matches this digest — not edited since attestation'
                                : receipt.matchesCurrentContent === false
                                  ? 'Edited after this attestation — proof applies to the earlier digest'
                                  : 'No public mirror record to compare'
                        }
                    />
                    <CertificateField
                        label="Mirror / contract verification"
                        value={`Mirror: ${receipt.verification.mirrorLookup} · contract: ${receipt.verification.contractReadback}`}
                    />
                    <div className="col-span-2">
                        <CertificateField
                            label="Certificate generated"
                            value={formatWhen(receipt.generatedAt)}
                        />
                    </div>
                </dl>

                <div className="mt-5 rounded-[8px] border border-neutral-300 bg-neutral-50 p-3">
                    <p className="text-[9.5px] font-semibold uppercase tracking-[.08em] text-neutral-500">
                        Verify independently
                    </p>
                    <dl className="mt-2 grid grid-cols-1 gap-2">
                        <CertificateField label="Public verifier" value={verifyUrl} mono />
                        {receipt.explorer.transaction ? (
                            <CertificateField
                                label="Stellar Expert transaction"
                                value={receipt.explorer.transaction}
                                mono
                            />
                        ) : null}
                        <CertificateField
                            label="Stellar Expert contract"
                            value={receipt.explorer.contract}
                            mono
                        />
                        <CertificateField
                            label="Stellar Expert wallet"
                            value={receipt.explorer.wallet}
                            mono
                        />
                    </dl>
                </div>

                {integrity.checked && !integrity.ok ? (
                    <div className="mt-4 rounded-[8px] border border-red-700 bg-red-50 p-3 text-[10.5px] text-red-900">
                        <p className="font-semibold">Stored-vs-chain differences</p>
                        <ul className="mt-1 list-disc space-y-1 pl-4">
                            {integrity.issues.map((issue) => (
                                <li key={issue.field}>{issue.message}</li>
                            ))}
                        </ul>
                    </div>
                ) : null}

                <div className="mt-5 border-t border-neutral-300 pt-3">
                    <p className="text-[9.5px] font-semibold uppercase tracking-[.08em] text-neutral-500">
                        Trust boundary
                    </p>
                    <p className="mt-1 text-[10.5px] leading-relaxed text-neutral-800">
                        {receipt.trustBoundary}
                    </p>
                </div>

                <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-2 text-[9px] text-neutral-500">
                    <span>INIT.AI · Public Stellar proof verification</span>
                    <span>{verifyUrl}</span>
                </footer>
            </div>
        </section>
    );
}
