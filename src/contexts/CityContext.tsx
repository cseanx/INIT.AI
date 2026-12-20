import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

export type CityName =
    | 'Caloocan'
    | 'Las Piñas'
    | 'Makati'
    | 'Malabon'
    | 'Mandaluyong'
    | 'Manila'
    | 'Marikina'
    | 'Muntinlupa'
    | 'Navotas'
    | 'Parañaque'
    | 'Pasay'
    | 'Pasig'
    | 'Pateros'
    | 'Quezon City'
    | 'San Juan'
    | 'Taguig'
    | 'Valenzuela';

export interface CityConfig {
    name: CityName;
    center: [number, number]; // [lng, lat]
    bounds: [[number, number], [number, number]]; // [[minLng, minLat],[maxLng, maxLat]]
    zoom: number;
}

export const CITY_CONFIG: Record<CityName, CityConfig> = {
    Caloocan: {
        name: 'Caloocan',
        center: [121.0308, 14.7101],
        bounds: [
            [120.9618, 14.6352],
            [121.0998, 14.785],
        ],
        zoom: 11.6,
    },
    'Las Piñas': {
        name: 'Las Piñas',
        center: [120.9958, 14.4394],
        bounds: [
            [120.9674, 14.3914],
            [121.0243, 14.4875],
        ],
        zoom: 12.0,
    },
    Makati: {
        name: 'Makati',
        center: [121.0245, 14.5547],
        bounds: [
            [120.9991, 14.5302],
            [121.05, 14.5792],
        ],
        zoom: 12.2,
    },
    Malabon: {
        name: 'Malabon',
        center: [120.962, 14.6754],
        bounds: [
            [120.9235, 14.6482],
            [121.0004, 14.7026],
        ],
        zoom: 12.2,
    },
    Mandaluyong: {
        name: 'Mandaluyong',
        center: [121.0385, 14.5845],
        bounds: [
            [121.017, 14.5674],
            [121.0599, 14.6016],
        ],
        zoom: 12.3,
    },
    Manila: {
        name: 'Manila',
        center: [120.9838, 14.5988],
        bounds: [
            [120.9414, 14.5586],
            [121.0262, 14.639],
        ],
        zoom: 12.0,
    },
    Marikina: {
        name: 'Marikina',
        center: [121.1046, 14.6476],
        bounds: [
            [121.0744, 14.6197],
            [121.1349, 14.6755],
        ],
        zoom: 12.0,
    },
    Muntinlupa: {
        name: 'Muntinlupa',
        center: [121.0325, 14.41],
        bounds: [
            [121.0069, 14.3531],
            [121.058, 14.4669],
        ],
        zoom: 11.4,
    },
    Navotas: {
        name: 'Navotas',
        center: [120.9378, 14.6735],
        bounds: [
            [120.9066, 14.6339],
            [120.9691, 14.713],
        ],
        zoom: 12.2,
    },
    Parañaque: {
        name: 'Parañaque',
        center: [121.0112, 14.484],
        bounds: [
            [120.9742, 14.4354],
            [121.0481, 14.5327],
        ],
        zoom: 11.7,
    },
    Pasay: {
        name: 'Pasay',
        center: [121.0069, 14.532],
        bounds: [
            [120.9785, 14.5024],
            [121.0353, 14.5616],
        ],
        zoom: 12.1,
    },
    Pasig: {
        name: 'Pasig',
        center: [121.0809, 14.5795],
        bounds: [
            [121.0514, 14.5349],
            [121.1104, 14.624],
        ],
        zoom: 11.8,
    },
    Pateros: {
        name: 'Pateros',
        center: [121.0698, 14.5446],
        bounds: [
            [121.0623, 14.5378],
            [121.0773, 14.5514],
        ],
        zoom: 12.6,
    },
    'Quezon City': {
        name: 'Quezon City',
        center: [121.0613, 14.6836],
        bounds: [
            [120.9905, 14.5896],
            [121.1321, 14.7776],
        ],
        zoom: 11.2,
    },
    'San Juan': {
        name: 'San Juan',
        center: [121.0398, 14.6021],
        bounds: [
            [121.0203, 14.5907],
            [121.0592, 14.6135],
        ],
        zoom: 12.5,
    },
    Taguig: {
        name: 'Taguig',
        center: [121.063, 14.5163],
        bounds: [
            [121.0222, 14.4668],
            [121.1038, 14.5658],
        ],
        zoom: 11.6,
    },
    Valenzuela: {
        name: 'Valenzuela',
        center: [120.9753, 14.7129],
        bounds: [
            [120.926, 14.6688],
            [121.0246, 14.7571],
        ],
        zoom: 11.5,
    },
};

export const CITY_NAMES = Object.keys(CITY_CONFIG) as CityName[];

export function isNcrCity(name: string | null | undefined): name is CityName {
    return !!name && name in CITY_CONFIG;
}

interface CityContextValue {
    selected: CityName;
    config: CityConfig;
    setSelected: (city: CityName) => void;
}

const CityContext = createContext<CityContextValue | null>(null);

export function CityProvider({ children }: { children: ReactNode }) {
    const [selected, setSelected] = useState<CityName>('Quezon City');
    const value = useMemo(() => ({ selected, config: CITY_CONFIG[selected], setSelected }), [selected]);
    return <CityContext.Provider value={value}>{children}</CityContext.Provider>;
}

export function useCity(): CityContextValue {
    const ctx = useContext(CityContext);
    if (!ctx) throw new Error('useCity must be used within CityProvider');
    return ctx;
}
