import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Page from '../components/layout/Page';
import MapView from '../components/map/MapView';
import LstLegend from '../components/map/LstLegend';
import LstDatePicker from '../components/map/LstDatePicker';
import InspectorPanel from '../components/inspector/InspectorPanel';
import { useBentoFx } from '../components/common/BentoCard';
import { useCity } from '../contexts/CityContext';
import { useApiResource } from '../hooks/useApiResource';
import { api } from '../services/api';
import { loadBarangayBoundaries } from '../components/map/barangayBorders';
import {
    LST_DAILY_MAX_DATE,
    LST_DAILY_MIN_DATE,
    LST_CADENCE_LABEL,
    LST_SOURCE_IDS,
    LST_SOURCES,
    LST_WEEKLY_MAX_DATE,
    LST_WEEKLY_MIN_DATE,
    getLstSource,
    weeklyStartFor,
    type LstCadence,
    type LstMode,
    type LstSourceId,
} from '../components/map/gibsLst';
import { findLatestLstDate } from '../components/map/gibsLstSample';

/**
 * Map workspace. Desktop: map + fixed-height inspector side by side.
 * Below 1100px the two stack vertically and the page scrolls, so a field
 * coordinator can read the map and the inspector on a phone.
 */
export default function HeatMap() {
    const [lstVisible, setLstVisible] = useState(true);
    const [lstSourceId, setLstSourceId] = useState<LstSourceId>('modis-aqua');
    const [lstCadence, setLstCadence] = useState<LstCadence>('daily');
    const [lstMode, setLstMode] = useState<LstMode>('day');
    const [lstDate, setLstDate] = useState(LST_DAILY_MAX_DATE);
    const [bordersVisible, setBordersVisible] = useState(true);
    const [selectedBarangay, setSelectedBarangay] = useState<string | null>(null);
    const [searchParams, setSearchParams] = useSearchParams();
    const dateTouchedRef = useRef(false);
    const mapCardFx = useBentoFx({ particleCount: 0 });
    const { selected, config: cityConfig } = useCity();
    const snapshotResource = useApiResource(api.getHotspotSnapshot);
    const boundariesResource = useApiResource(loadBarangayBoundaries);

    const lstSource = getLstSource(lstSourceId);
    const isPilotCity = selected === 'Quezon City';
    const snapshot = isPilotCity ? snapshotResource.data : null;
    const hotspots = snapshot?.items ?? null;
    const criticalCount = isPilotCity
        ? (hotspots ?? []).filter((b) => b.severity === 'critical').length
        : 0;

    function selectBarangay(name: string) {
        setSelectedBarangay(name);
        const next = new URLSearchParams(searchParams);
        next.set('barangay', name);
        setSearchParams(next, { replace: true });
    }

    // Keep the map selection valid as the snapshot loads, the URL changes,
    // or the user switches cities.
    useEffect(() => {
        if (!snapshot) return;
        const requested = searchParams.get('barangay');
        setSelectedBarangay((current) => {
            if (requested && snapshot.barangays.some((b) => b.name === requested)) {
                return requested;
            }
            if (current && snapshot.barangays.some((b) => b.name === current)) {
                return current;
            }
            return snapshot.items[0]?.name ?? snapshot.barangays[0]?.name ?? null;
        });
    }, [snapshot, searchParams]);

    useEffect(() => {
        if (lstCadence !== 'daily') return;

        let cancelled = false;
        const [[west, south], [east, north]] = cityConfig.bounds;
        const center: [number, number] = [(west + east) / 2, (south + north) / 2];

        void findLatestLstDate(
            center,
            lstSourceId,
            lstMode,
            LST_DAILY_MAX_DATE,
        ).then((date) => {
            if (cancelled) return;
            if (!dateTouchedRef.current) setLstDate(date);
        });

        return () => {
            cancelled = true;
        };
    }, [cityConfig, lstSourceId, lstCadence, lstMode]);

    const dateMin = lstCadence === 'weekly' ? LST_WEEKLY_MIN_DATE : LST_DAILY_MIN_DATE;
    const dateMax = lstCadence === 'weekly' ? LST_WEEKLY_MAX_DATE : LST_DAILY_MAX_DATE;

    function handleDateChange(date: string) {
        dateTouchedRef.current = true;
        setLstDate(date);
    }

    function changeCadence(next: LstCadence) {
        setLstCadence(next);

        if (next === 'weekly') {
            const periodStart = weeklyStartFor(lstDate);
            setLstDate(
                periodStart < LST_WEEKLY_MIN_DATE
                    ? LST_WEEKLY_MIN_DATE
                    : periodStart > LST_WEEKLY_MAX_DATE
                      ? LST_WEEKLY_MAX_DATE
                      : periodStart,
            );
            return;
        }

        setLstDate(
            lstDate < LST_DAILY_MIN_DATE
                ? LST_DAILY_MIN_DATE
                : lstDate > LST_DAILY_MAX_DATE
                  ? LST_DAILY_MAX_DATE
                  : lstDate,
        );
    }

    function changeSource(next: LstSourceId) {
        if (next === lstSourceId) return;
        setLstSourceId(next);
        dateTouchedRef.current = false;

        // The latest clear-date probe for the new platform replaces this.
        if (lstCadence === 'daily') setLstDate(LST_DAILY_MAX_DATE);
    }

    return (
        <Page className="min-h-0">
            <div
                ref={mapCardFx.ref}
                style={mapCardFx.style}
                className={`${mapCardFx.className} flex min-h-0 w-full flex-col overflow-hidden rounded-[24px] border border-white/8 bg-white/5 backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,.35)] min-[1100px]:h-full min-[1100px]:flex-row sm:rounded-[28px]`}
            >
                {/* Map column */}
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/8 px-[16px] py-[11px] min-[1100px]:min-h-[60px] sm:px-[20px] sm:py-[13px]">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <h3 className="text-[14px] font-semibold sm:text-[15px]">
                                {selected} · Heat Map
                            </h3>
                            <span
                                className="inline-flex items-center gap-1 rounded-full border border-mint/30 bg-mint/10 px-2 py-[2px] text-[10.5px] font-bold uppercase tracking-[.06em] text-mint"
                                title="NASA GIBS land-surface temperature from MODIS Aqua, MODIS Terra, or VIIRS NOAA-20. Daily or 8-day composite, day and night passes at 1 km, a few days behind real time. Colors use the INIT.AI 10–40°C scale."
                            >
                                <i className="fa-solid fa-satellite text-[10px]"></i> Real LST
                            </span>
                            <span
                                className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[.04] px-2 py-[2px] text-[10.5px] font-semibold uppercase tracking-[.06em] text-[#999]"
                                title="Real 8-day satellite hotspot snapshot for Quezon City. Hotspots are not mapped for other cities in this pilot."
                            >
                                {isPilotCity ? 'Satellite hotspots' : 'Hotspots · QC pilot'}
                            </span>
                            <Link
                                to="/hotspots"
                                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-full border border-white/10 bg-white/[.04] px-[10px] text-[11px] font-semibold text-[#ddd] transition hover:bg-white/10 hover:text-white"
                                title="Real 8-day satellite hotspots (QC pilot)."
                            >
                                <span className="h-1.5 w-1.5 rounded-full bg-[#ff2d55] shadow-[0_0_6px_#ff2d55]"></span>
                                {isPilotCity
                                    ? `${criticalCount} critical hotspots`
                                    : 'Quezon City only'}
                                <i className="fa-solid fa-arrow-right text-[11px]"></i>
                            </Link>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative inline-flex items-center">
                                <i
                                    className="fa-solid fa-satellite pointer-events-none absolute left-3 text-[10px] text-[#777]"
                                    aria-hidden="true"
                                ></i>
                                <select
                                    aria-label="LST satellite source"
                                    title={`${lstSource.label}: ${lstSource.algorithm} LST, ${lstSource.resolution}. Day pass ${lstSource.overpass.day}, night pass ${lstSource.overpass.night}. ${lstSource.description} The map opens on the latest date with a clear city retrieval.`}
                                    value={lstSourceId}
                                    onChange={(event) =>
                                        changeSource(event.target.value as LstSourceId)
                                    }
                                    className="h-[34px] min-w-[132px] cursor-pointer appearance-none rounded-full border border-white/10 bg-white/[.04] pl-7 pr-7 text-[11px] font-semibold text-[#ddd] outline-none transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/35"
                                >
                                    {LST_SOURCE_IDS.map((id) => (
                                        <option key={id} value={id}>
                                            {LST_SOURCES[id].label}
                                        </option>
                                    ))}
                                </select>
                                <i
                                    className="fa-solid fa-chevron-down pointer-events-none absolute right-2.5 text-[8px] text-[#777]"
                                    aria-hidden="true"
                                ></i>
                            </div>

                            <LstDatePicker
                                value={lstDate}
                                minDate={dateMin}
                                maxDate={dateMax}
                                cadence={lstCadence}
                                onChange={handleDateChange}
                            />

                            <div className="relative inline-flex items-center">
                                <select
                                    aria-label="LST cadence"
                                    title="Switch between daily passes and the 8-day composite"
                                    value={lstCadence}
                                    onChange={(event) =>
                                        changeCadence(event.target.value as LstCadence)
                                    }
                                    className="h-[34px] cursor-pointer appearance-none rounded-full border border-white/10 bg-white/[.04] pl-3 pr-7 text-[11px] font-semibold text-[#ddd] outline-none transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/35"
                                >
                                    <option value="daily">{LST_CADENCE_LABEL.daily}</option>
                                    <option value="weekly">{LST_CADENCE_LABEL.weekly}</option>
                                </select>
                                <i
                                    className="fa-solid fa-chevron-down pointer-events-none absolute right-2.5 text-[8px] text-[#777]"
                                    aria-hidden="true"
                                ></i>
                            </div>

                            <div
                                role="group"
                                aria-label="LST pass"
                                className="inline-flex items-center rounded-full border border-white/10 bg-white/[.04] p-[2px]"
                            >
                                <button
                                    type="button"
                                    aria-pressed={lstMode === 'day'}
                                    title={`Day pass · nominal ${lstSource.shortLabel} overpass ${lstSource.overpass.day}. Exact per-pixel time is not included in this layer.`}
                                    onClick={() => setLstMode('day')}
                                    style={{ outline: 'none' }}
                                    className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-full border-none px-[9px] text-[11px] font-semibold transition focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/35 ${
                                        lstMode === 'day'
                                            ? 'bg-white/14 text-white shadow-[0_1px_0_rgba(255,255,255,.08)_inset]'
                                            : 'bg-transparent text-[#999] hover:text-white'
                                    }`}
                                >
                                    <i className="fa-solid fa-sun text-[10px]" aria-hidden="true"></i>
                                    Day
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={lstMode === 'night'}
                                    title={`Night pass · nominal ${lstSource.shortLabel} overpass ${lstSource.overpass.night}. Exact per-pixel time is not included in this layer.`}
                                    onClick={() => setLstMode('night')}
                                    style={{ outline: 'none' }}
                                    className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-full border-none px-[9px] text-[11px] font-semibold transition focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/35 ${
                                        lstMode === 'night'
                                            ? 'bg-white/14 text-white shadow-[0_1px_0_rgba(255,255,255,.08)_inset]'
                                            : 'bg-transparent text-[#999] hover:text-white'
                                    }`}
                                >
                                    <i className="fa-solid fa-moon text-[10px]" aria-hidden="true"></i>
                                    Night
                                </button>
                            </div>

                            <button
                                type="button"
                                aria-pressed={lstVisible}
                                onClick={() => setLstVisible((visible) => !visible)}
                                title={lstVisible ? 'Hide the LST layer' : 'Show the LST layer'}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/10 bg-white/[.04] px-[10px] text-[12px] font-semibold text-[#ddd] transition hover:bg-white/10 hover:text-white"
                            >
                                <i
                                    className={`fa-solid ${lstVisible ? 'fa-eye' : 'fa-eye-slash'} text-[11px]`}
                                    aria-hidden="true"
                                ></i>
                                {lstVisible ? 'LST on' : 'LST off'}
                            </button>

                            {isPilotCity ? (
                                <button
                                    type="button"
                                    aria-pressed={bordersVisible}
                                    onClick={() => setBordersVisible((visible) => !visible)}
                                    disabled={!boundariesResource.data}
                                    title={
                                        boundariesResource.data
                                            ? bordersVisible
                                                ? 'Barangay borders on — zoom in to reveal them; click a barangay to inspect'
                                                : 'Show barangay borders and make them clickable'
                                            : 'Loading barangay boundaries…'
                                    }
                                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-[10px] text-[12px] font-semibold transition disabled:cursor-wait disabled:opacity-50 ${
                                        bordersVisible
                                            ? 'border-mint/30 bg-mint/10 text-mint hover:bg-mint/15'
                                            : 'border-white/10 bg-white/[.04] text-[#ddd] hover:bg-white/10 hover:text-white'
                                    }`}
                                >
                                    <i
                                        className={`fa-solid ${
                                            bordersVisible ? 'fa-draw-polygon' : 'fa-border-none'
                                        } text-[11px]`}
                                        aria-hidden="true"
                                    ></i>
                                    {bordersVisible ? 'Borders on' : 'Borders off'}
                                </button>
                            ) : null}
                        </div>
                    </div>
                    <div className="relative h-[58vh] min-h-[380px] p-[10px] min-[1100px]:h-auto min-[1100px]:min-h-0 min-[1100px]:flex-1 sm:p-[14px]">
                        <MapView
                            className="h-full w-full rounded-[16px] sm:rounded-[18px]"
                            lstSourceId={lstSourceId}
                            lstDate={lstDate}
                            lstCadence={lstCadence}
                            lstMode={lstMode}
                            lstVisible={lstVisible}
                            barangayBoundaries={
                                isPilotCity ? boundariesResource.data : null
                            }
                            barangayReadings={snapshot?.barangays ?? []}
                            bordersVisible={isPilotCity && bordersVisible}
                            selectedBarangay={selectedBarangay}
                            onSelectBarangay={selectBarangay}
                        >
                            {lstVisible ? (
                                <LstLegend
                                    source={lstSource}
                                    date={lstDate}
                                    cadence={lstCadence}
                                    mode={lstMode}
                                />
                            ) : null}
                        </MapView>
                    </div>
                </div>

                {/* Inspector column — part of the same card, like the reports rail */}
                <div className="flex w-full shrink-0 flex-col border-t border-white/8 min-[1100px]:h-full min-[1100px]:w-[372px] min-[1100px]:shrink-0 min-[1100px]:border-l min-[1100px]:border-t-0 min-[1360px]:w-[400px]">
                    <InspectorPanel
                        selectedName={selectedBarangay}
                        onSelect={selectBarangay}
                    />
                </div>
            </div>
        </Page>
    );
}
