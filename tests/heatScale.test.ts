import { describe, expect, it } from 'vitest';
import {
    SCALE_MAX_C,
    SCALE_MIN_C,
    thermalColorAt,
} from '../src/components/common/HeatScale';

describe('HeatScale fixed scale colors', () => {
    it('interpolates the fixed 28–42°C gradient and clamps outside it', () => {
        expect(thermalColorAt(SCALE_MIN_C)).toBe('#00e676');
        expect(thermalColorAt(35)).toBe('#ffd23f');
        expect(thermalColorAt(42)).toBe('#ff2d55');
        expect(thermalColorAt(10)).toBe('#00e676');
        expect(thermalColorAt(50)).toBe('#ff2d55');
    });

    it('moves from green toward yellow between fixed stops', () => {
        const at28 = thermalColorAt(28);
        const at30 = thermalColorAt(30);
        const at35 = thermalColorAt(35);
        expect(at30).not.toBe(at28);
        expect(at30).not.toBe(at35);
    });
});
