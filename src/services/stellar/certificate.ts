/* ==========================
   PRINTABLE PROOF CERTIFICATE STATUS
   Pure status wording shared by the print-only certificate. Keeps the
   certificate honest about whether the Soroban contract actually answered
   and whether the stored mirror record matches it.
========================== */

export type ContractReadbackState = 'verified' | 'missing' | 'unavailable';

export interface ProofCertificateStatusInput {
    networkLabel: string;
    mirrorFound: boolean;
    contractReadback: ContractReadbackState;
    integrityChecked: boolean;
    integrityOk: boolean;
    issueCount: number;
}

export interface ProofCertificateStatus {
    verified: boolean;
    tone: 'verified' | 'warning' | 'danger';
    headline: string;
    detail: string;
}

export function proofCertificateStatus({
    networkLabel,
    mirrorFound,
    contractReadback,
    integrityChecked,
    integrityOk,
    issueCount,
}: ProofCertificateStatusInput): ProofCertificateStatus {
    if (contractReadback === 'verified') {
        if (integrityChecked && !integrityOk) {
            return {
                verified: false,
                tone: 'danger',
                headline: 'Contract proof found, but the stored record differs',
                detail: `The on-chain record is authoritative; ${issueCount} field${
                    issueCount === 1 ? '' : 's'
                } differ from INIT.AI's public mirror.`,
            };
        }
        return {
            verified: true,
            tone: 'verified',
            headline: `Proof verified on Stellar ${networkLabel}`,
            detail: mirrorFound
                ? 'Direct Soroban verify(hash) readback succeeded and matches the public mirror record.'
                : 'Direct Soroban verify(hash) readback succeeded; no public mirror record was returned.',
        };
    }

    if (contractReadback === 'missing') {
        return {
            verified: false,
            tone: 'danger',
            headline: 'The contract has no matching proof',
            detail: `INIT.AI has a stored record, but verify(hash) on Stellar ${networkLabel} returned no attestation.`,
        };
    }

    if (!mirrorFound) {
        return {
            verified: false,
            tone: 'danger',
            headline: 'Proof status unavailable',
            detail: `Neither the public mirror nor the Stellar ${networkLabel} contract readback returned a verified record.`,
        };
    }

    return {
        verified: false,
        tone: 'warning',
        headline: 'Stored record found — on-chain readback unavailable',
        detail: `INIT.AI returned a stored record, but the Stellar ${networkLabel} contract readback did not complete.`,
    };
}
