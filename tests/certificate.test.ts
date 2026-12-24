import { describe, expect, it } from 'vitest';
import { proofCertificateStatus } from '../src/services/stellar/certificate';

describe('printable proof certificate status', () => {
    it('marks a verified contract readback with a matching mirror as verified', () => {
        const status = proofCertificateStatus({
            networkLabel: 'Testnet',
            mirrorFound: true,
            contractReadback: 'verified',
            integrityChecked: true,
            integrityOk: true,
            issueCount: 0,
        });
        expect(status).toMatchObject({
            verified: true,
            tone: 'verified',
            headline: 'Proof verified on Stellar Testnet',
        });
        expect(status.detail).toMatch(/matches the public mirror record/i);
    });

    it('marks a verified chain-only proof as verified but notes the missing mirror', () => {
        const status = proofCertificateStatus({
            networkLabel: 'Testnet',
            mirrorFound: false,
            contractReadback: 'verified',
            integrityChecked: false,
            integrityOk: true,
            issueCount: 0,
        });
        expect(status.verified).toBe(true);
        expect(status.tone).toBe('verified');
        expect(status.detail).toMatch(/no public mirror record/i);
    });

    it('uses a danger state when the on-chain record disagrees with the mirror', () => {
        const status = proofCertificateStatus({
            networkLabel: 'Testnet',
            mirrorFound: true,
            contractReadback: 'verified',
            integrityChecked: true,
            integrityOk: false,
            issueCount: 2,
        });
        expect(status).toMatchObject({
            verified: false,
            tone: 'danger',
            headline: 'Contract proof found, but the stored record differs',
        });
        expect(status.detail).toMatch(/2 field/);
    });

    it('uses a danger state when the contract has no matching proof', () => {
        const status = proofCertificateStatus({
            networkLabel: 'Testnet',
            mirrorFound: true,
            contractReadback: 'missing',
            integrityChecked: false,
            integrityOk: true,
            issueCount: 0,
        });
        expect(status.verified).toBe(false);
        expect(status.tone).toBe('danger');
        expect(status.headline).toBe('The contract has no matching proof');
    });

    it('uses a warning state for mirror-only records when contract readback is unavailable', () => {
        const status = proofCertificateStatus({
            networkLabel: 'Testnet',
            mirrorFound: true,
            contractReadback: 'unavailable',
            integrityChecked: false,
            integrityOk: true,
            issueCount: 0,
        });
        expect(status).toMatchObject({
            verified: false,
            tone: 'warning',
            headline: 'Stored record found — on-chain readback unavailable',
        });
    });

    it('uses a danger state when neither mirror nor contract returns a record', () => {
        const status = proofCertificateStatus({
            networkLabel: 'Testnet',
            mirrorFound: false,
            contractReadback: 'unavailable',
            integrityChecked: false,
            integrityOk: true,
            issueCount: 0,
        });
        expect(status).toMatchObject({
            verified: false,
            tone: 'danger',
            headline: 'Proof status unavailable',
        });
    });
});
