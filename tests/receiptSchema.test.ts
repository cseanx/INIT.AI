import { describe, expect, it } from 'vitest';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
// @ts-expect-error -- standalone Node CLI module (no TS declarations needed for runtime tests)
import { validateReceipt } from '../scripts/verify-proof.mjs';
import { parseProofReceipt } from '../src/services/stellar/receipt';
import schema from '../shared/proof-receipt-v1.schema.json';
import publicSchema from '../public/schemas/proof-receipt-v1.schema.json';
import fixtures from '../shared/proof-receipt-v1.fixtures.json';
import sampleReceipt from '../docs/week-4/sample-proof-receipt.json';

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
const validateSchema = ajv.compile(schema);

type FixtureRecord = Record<string, unknown>;

function withOverride(overrides: FixtureRecord): FixtureRecord {
    return { ...(fixtures.valid.revision as FixtureRecord), ...overrides };
}

describe('shared proof-receipt v1 schema and fixtures', () => {
    it('publishes the exact schema at the stable public URL', () => {
        expect(schema.$id).toBe(
            'https://www.initai.site/schemas/proof-receipt-v1.schema.json',
        );
        expect(publicSchema).toEqual(schema);
    });

    it('accepts both valid fixtures with the JSON Schema and both validators', () => {
        for (const valid of [fixtures.valid.revision, fixtures.valid.chainOnly]) {
            expect(validateSchema(valid), JSON.stringify(validateSchema.errors)).toBe(true);
            expect(parseProofReceipt(valid).ok).toBe(true);
            expect(validateReceipt(valid).ok).toBe(true);
        }
    });

    it('accepts the committed sample receipt in the schema and both validators', () => {
        expect(validateSchema(sampleReceipt), JSON.stringify(validateSchema.errors)).toBe(true);
        expect(parseProofReceipt(sampleReceipt).ok).toBe(true);
        expect(validateReceipt(sampleReceipt).ok).toBe(true);
    });

    it.each(Object.entries(fixtures.tampered.schemaInvalid))(
        'rejects schema-invalid fixture %s in the schema and both validators',
        (_name, overrides) => {
            const tampered = withOverride(overrides as FixtureRecord);
            expect(validateSchema(tampered)).toBe(false);
            expect(parseProofReceipt(tampered).ok).toBe(false);
            expect(validateReceipt(tampered).ok).toBe(false);
        },
    );

    it.each(Object.entries(fixtures.tampered.semanticInvalid))(
        'rejects semantically invalid fixture %s in both validators',
        (_name, overrides) => {
            const tampered = withOverride(overrides as FixtureRecord);
            expect(parseProofReceipt(tampered).ok).toBe(false);
            expect(validateReceipt(tampered).ok).toBe(false);
        },
    );
});
