import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { loadDefaultPlace, rememberPlace } from '../utils/places';

export type PilotRegionId = 'ncr' | 'oriental-mindoro';

export interface PilotRegionInfo {
    id: PilotRegionId;
    label: string;
    shortLabel: string;
}

export const PILOT_REGIONS: Record<PilotRegionId, PilotRegionInfo> = {
    ncr: {
        id: 'ncr',
        label: 'Metro Manila (NCR)',
        shortLabel: 'NCR',
    },
    'oriental-mindoro': {
        id: 'oriental-mindoro',
        label: 'Oriental Mindoro (MIMAROPA)',
        shortLabel: 'Oriental Mindoro',
    },
};

export const PILOT_REGION_ORDER: PilotRegionId[] = ['ncr', 'oriental-mindoro'];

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
    | 'Valenzuela'
    | 'Baco'
    | 'Bansud'
    | 'Bongabong'
    | 'Bulalacao'
    | 'Calapan City'
    | 'Gloria'
    | 'Mansalay'
    | 'Naujan'
    | 'Pinamalayan'
    | 'Pola'
    | 'Puerto Galera'
    | 'Roxas'
    | 'San Teodoro'
    | 'Socorro'
    | 'Victoria';

export interface CityConfig {
    name: CityName;
    region: PilotRegionId;
    center: [number, number]; // [lng, lat]
    bounds: [[number, number], [number, number]]; // [[minLng, minLat],[maxLng, maxLat]]
    zoom: number;
}

export const CITY_CONFIG: Record<CityName, CityConfig> = {
    Caloocan: {
        name: 'Caloocan',
        region: 'ncr',
        center: [121.0308, 14.7101],
        bounds: [
            [120.9618, 14.6352],
            [121.0998, 14.785],
        ],
        zoom: 11.6,
    },
    'Las Piñas': {
        name: 'Las Piñas',
        region: 'ncr',
        center: [120.9958, 14.4394],
        bounds: [
            [120.9674, 14.3914],
            [121.0243, 14.4875],
        ],
        zoom: 12.0,
    },
    Makati: {
        name: 'Makati',
        region: 'ncr',
        center: [121.0245, 14.5547],
        bounds: [
            [120.9991, 14.5302],
            [121.05, 14.5792],
        ],
        zoom: 12.2,
    },
    Malabon: {
        name: 'Malabon',
        region: 'ncr',
        center: [120.962, 14.6754],
        bounds: [
            [120.9235, 14.6482],
            [121.0004, 14.7026],
        ],
        zoom: 12.2,
    },
    Mandaluyong: {
        name: 'Mandaluyong',
        region: 'ncr',
        center: [121.0385, 14.5845],
        bounds: [
            [121.017, 14.5674],
            [121.0599, 14.6016],
        ],
        zoom: 12.3,
    },
    Manila: {
        name: 'Manila',
        region: 'ncr',
        center: [120.9838, 14.5988],
        bounds: [
            [120.9414, 14.5586],
            [121.0262, 14.639],
        ],
        zoom: 12.0,
    },
    Marikina: {
        name: 'Marikina',
        region: 'ncr',
        center: [121.1046, 14.6476],
        bounds: [
            [121.0744, 14.6197],
            [121.1349, 14.6755],
        ],
        zoom: 12.0,
    },
    Muntinlupa: {
        name: 'Muntinlupa',
        region: 'ncr',
        center: [121.0325, 14.41],
        bounds: [
            [121.0069, 14.3531],
            [121.058, 14.4669],
        ],
        zoom: 11.4,
    },
    Navotas: {
        name: 'Navotas',
        region: 'ncr',
        center: [120.9378, 14.6735],
        bounds: [
            [120.9066, 14.6339],
            [120.9691, 14.713],
        ],
        zoom: 12.2,
    },
    Parañaque: {
        name: 'Parañaque',
        region: 'ncr',
        center: [121.0112, 14.484],
        bounds: [
            [120.9742, 14.4354],
            [121.0481, 14.5327],
        ],
        zoom: 11.7,
    },
    Pasay: {
        name: 'Pasay',
        region: 'ncr',
        center: [121.0069, 14.532],
        bounds: [
            [120.9785, 14.5024],
            [121.0353, 14.5616],
        ],
        zoom: 12.1,
    },
    Pasig: {
        name: 'Pasig',
        region: 'ncr',
        center: [121.0809, 14.5795],
        bounds: [
            [121.0514, 14.5349],
            [121.1104, 14.624],
        ],
        zoom: 11.8,
    },
    Pateros: {
        name: 'Pateros',
        region: 'ncr',
        center: [121.0698, 14.5446],
        bounds: [
            [121.0623, 14.5378],
            [121.0773, 14.5514],
        ],
        zoom: 12.6,
    },
    'Quezon City': {
        name: 'Quezon City',
        region: 'ncr',
        center: [121.0613, 14.6836],
        bounds: [
            [120.9905, 14.5896],
            [121.1321, 14.7776],
        ],
        zoom: 11.2,
    },
    'San Juan': {
        name: 'San Juan',
        region: 'ncr',
        center: [121.0398, 14.6021],
        bounds: [
            [121.0203, 14.5907],
            [121.0592, 14.6135],
        ],
        zoom: 12.5,
    },
    Taguig: {
        name: 'Taguig',
        region: 'ncr',
        center: [121.063, 14.5163],
        bounds: [
            [121.0222, 14.4668],
            [121.1038, 14.5658],
        ],
        zoom: 11.6,
    },
    Valenzuela: {
        name: 'Valenzuela',
        region: 'ncr',
        center: [120.9753, 14.7129],
        bounds: [
            [120.926, 14.6688],
            [121.0246, 14.7571],
        ],
        zoom: 11.5,
    },
    Baco: {
        name: 'Baco',
        region: 'oriental-mindoro',
        center: [120.9705, 13.3075],
        bounds: [
            [120.786, 13.182],
            [121.155, 13.433],
        ],
        zoom: 11.2,
    },
    Bansud: {
        name: 'Bansud',
        region: 'oriental-mindoro',
        center: [121.3695, 12.8285],
        bounds: [
            [121.229, 12.742],
            [121.51, 12.915],
        ],
        zoom: 11.3,
    },
    Bongabong: {
        name: 'Bongabong',
        region: 'oriental-mindoro',
        center: [121.4055, 12.7075],
        bounds: [
            [121.241, 12.605],
            [121.57, 12.81],
        ],
        zoom: 11.1,
    },
    Bulalacao: {
        name: 'Bulalacao',
        region: 'oriental-mindoro',
        center: [121.3445, 12.35],
        bounds: [
            [121.214, 12.193],
            [121.475, 12.507],
        ],
        zoom: 10.9,
    },
    'Calapan City': {
        name: 'Calapan City',
        region: 'oriental-mindoro',
        center: [121.1945, 13.3715],
        bounds: [
            [121.085, 13.281],
            [121.304, 13.462],
        ],
        zoom: 11.6,
    },
    Gloria: {
        name: 'Gloria',
        region: 'oriental-mindoro',
        center: [121.3705, 12.933],
        bounds: [
            [121.228, 12.863],
            [121.513, 13.003],
        ],
        zoom: 11.3,
    },
    Mansalay: {
        name: 'Mansalay',
        region: 'oriental-mindoro',
        center: [121.372, 12.529],
        bounds: [
            [121.217, 12.392],
            [121.527, 12.666],
        ],
        zoom: 11.0,
    },
    Naujan: {
        name: 'Naujan',
        region: 'oriental-mindoro',
        center: [121.203, 13.218],
        bounds: [
            [120.958, 13.067],
            [121.448, 13.369],
        ],
        zoom: 10.5,
    },
    Pinamalayan: {
        name: 'Pinamalayan',
        region: 'oriental-mindoro',
        center: [121.399, 13.0415],
        bounds: [
            [121.225, 12.951],
            [121.573, 13.132],
        ],
        zoom: 11.1,
    },
    Pola: {
        name: 'Pola',
        region: 'oriental-mindoro',
        center: [121.461, 13.146],
        bounds: [
            [121.35, 13.048],
            [121.572, 13.244],
        ],
        zoom: 11.3,
    },
    'Puerto Galera': {
        name: 'Puerto Galera',
        region: 'oriental-mindoro',
        center: [120.9445, 13.47],
        bounds: [
            [120.867, 13.393],
            [121.022, 13.547],
        ],
        zoom: 11.8,
    },
    Roxas: {
        name: 'Roxas',
        region: 'oriental-mindoro',
        center: [121.456, 12.618],
        bounds: [
            [121.34, 12.551],
            [121.572, 12.685],
        ],
        zoom: 11.4,
    },
    'San Teodoro': {
        name: 'San Teodoro',
        region: 'oriental-mindoro',
        center: [120.9475, 13.381],
        bounds: [
            [120.805, 13.297],
            [121.09, 13.465],
        ],
        zoom: 11.3,
    },
    Socorro: {
        name: 'Socorro',
        region: 'oriental-mindoro',
        center: [121.337, 13.0635],
        bounds: [
            [121.225, 12.981],
            [121.449, 13.146],
        ],
        zoom: 11.4,
    },
    Victoria: {
        name: 'Victoria',
        region: 'oriental-mindoro',
        center: [121.2495, 13.141],
        bounds: [
            [121.149, 13.05],
            [121.35, 13.232],
        ],
        zoom: 11.4,
    },
};

export const CITY_NAMES = Object.keys(CITY_CONFIG) as CityName[];

/** Official PSGC code of every covered city. Names repeat across the country; codes do not. */
export const CITY_PSGC: Record<CityName, string> = {
    Caloocan: '1380100000',
    'Las Piñas': '1380200000',
    Makati: '1380300000',
    Malabon: '1380400000',
    Mandaluyong: '1380500000',
    Manila: '1380600000',
    Marikina: '1380700000',
    Muntinlupa: '1380800000',
    Navotas: '1380900000',
    Parañaque: '1381000000',
    Pasay: '1381100000',
    Pasig: '1381200000',
    Pateros: '1381701000',
    'Quezon City': '1381300000',
    'San Juan': '1381400000',
    Taguig: '1381500000',
    Valenzuela: '1381600000',
    Baco: '1705201000',
    Bansud: '1705202000',
    Bongabong: '1705203000',
    Bulalacao: '1705204000',
    'Calapan City': '1705205000',
    Gloria: '1705206000',
    Mansalay: '1705207000',
    Naujan: '1705208000',
    Pinamalayan: '1705209000',
    Pola: '1705210000',
    'Puerto Galera': '1705211000',
    Roxas: '1705212000',
    'San Teodoro': '1705213000',
    Socorro: '1705214000',
    Victoria: '1705215000',
};

const CITY_BY_PSGC = new Map(CITY_NAMES.map((city) => [CITY_PSGC[city], city]));

export function cityForPsgc(psgc: string | null | undefined): CityName | null {
    return (psgc && CITY_BY_PSGC.get(psgc)) || null;
}

export function isPilotCity(name: string | null | undefined): name is CityName {
    return !!name && name in CITY_CONFIG;
}

export function regionForCity(city: string | null | undefined): PilotRegionId | null {
    if (!city || !(city in CITY_CONFIG)) return null;
    return CITY_CONFIG[city as CityName].region;
}

export function citiesForRegion(region: PilotRegionId): CityName[] {
    return CITY_NAMES.filter((city) => CITY_CONFIG[city].region === region);
}

interface CityContextValue {
    selected: CityName;
    config: CityConfig;
    setSelected: (city: CityName) => void;
}

const CityContext = createContext<CityContextValue | null>(null);

export function CityProvider({ children }: { children: ReactNode }) {
    const [selected, setCity] = useState<CityName>(
        () => cityForPsgc(loadDefaultPlace()) ?? 'Quezon City',
    );
    const setSelected = useCallback((city: CityName) => {
        setCity(city);
        rememberPlace(CITY_PSGC[city]);
    }, []);
    const value = useMemo(
        () => ({ selected, config: CITY_CONFIG[selected], setSelected }),
        [selected, setSelected],
    );
    return <CityContext.Provider value={value}>{children}</CityContext.Provider>;
}

export function useCity(): CityContextValue {
    const ctx = useContext(CityContext);
    if (!ctx) throw new Error('useCity must be used within CityProvider');
    return ctx;
}
