import React, { useEffect, useMemo, useRef, useState } from 'react';
import { feature } from 'topojson-client';
import { geoMercator, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import {
  MapPin,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Navigation,
  AlertCircle,
  Users,
  ArrowRight,
  Compass,
  Move,
} from 'lucide-react';
import {
  buildFeatureKey,
  DistrictGeoProperties,
  DistrictMetricEntry,
  matchDistrictMetricsToFeatures,
  normalizeStateName,
} from '../lib/indiaDistrictNormalize.ts';

interface StateGeoProperties {
  st_nm: string;
  st_code?: string;
}

interface ParsedIndiaTopology {
  districts: Feature<Geometry, DistrictGeoProperties>[];
  states: Feature<Geometry, StateGeoProperties>[];
  stateNames: string[];
}

interface IndiaDistrictMapProps {
  districtBreakdown: DistrictMetricEntry[];
  unmappedGeographyCount: number;
  selectedStateFilter: string;
  onFocusState?: (state: string) => void;
  onInspectDistrictBeneficiaries?: (district: string) => void;
}

let cachedTopologyPromise: Promise<ParsedIndiaTopology> | null = null;

function loadIndiaTopology(): Promise<ParsedIndiaTopology> {
  if (cachedTopologyPromise) return cachedTopologyPromise;

  cachedTopologyPromise = fetch('/geo/india-districts.json')
    .then((res) => {
      if (!res.ok) {
        throw new Error(`Failed to load map boundaries (HTTP ${res.status})`);
      }
      return res.json();
    })
    .then((topo) => {
      const districtCollection = feature(
        topo,
        topo.objects.districts
      ) as unknown as FeatureCollection<Geometry, DistrictGeoProperties>;
      const stateCollection = feature(
        topo,
        topo.objects.states
      ) as unknown as FeatureCollection<Geometry, StateGeoProperties>;

      const districts = districtCollection.features || [];
      const states = stateCollection.features || [];
      const stateNames = Array.from(
        new Set(states.map((s) => s.properties?.st_nm).filter(Boolean))
      ).sort();

      return { districts, states, stateNames };
    })
    .catch((err) => {
      cachedTopologyPromise = null;
      throw err;
    });

  return cachedTopologyPromise;
}

const HEATMAP_STOPS = [
  { label: '0', color: '#EDF3FA', textClass: 'text-[#52657F]' },
  { label: 'Low', color: '#BAE6FD', textClass: 'text-[#0C4A6E]' },
  { label: 'Moderate', color: '#38BDF8', textClass: 'text-[#0C4A6E]' },
  { label: 'High', color: '#10B0E0', textClass: 'text-white' },
  { label: 'Peak', color: '#184078', textClass: 'text-white' },
];

function getDistrictFillColor(count: number, maxCount: number): string {
  if (!count || count <= 0 || maxCount <= 0) return '#EDF3FA';
  const ratio = count / maxCount;
  if (ratio <= 0.25) return '#BAE6FD';
  if (ratio <= 0.5) return '#38BDF8';
  if (ratio <= 0.78) return '#10B0E0';
  return '#184078';
}

const SVG_WIDTH = 680;
const SVG_HEIGHT = 720;

export default function IndiaDistrictMap({
  districtBreakdown,
  unmappedGeographyCount,
  selectedStateFilter,
  onFocusState,
  onInspectDistrictBeneficiaries,
}: IndiaDistrictMapProps) {
  const [geoData, setGeoData] = useState<ParsedIndiaTopology | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [focusState, setFocusState] = useState<string>('All');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragOriginRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(
    null
  );
  const didDragRef = useRef(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoveredDistrict, setHoveredDistrict] = useState<{
    key: string;
    state: string;
    district: string;
    metrics: DistrictMetricEntry;
    clientX: number;
    clientY: number;
  } | null>(null);

  const [selectedDistrictKey, setSelectedDistrictKey] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    loadIndiaTopology()
      .then((parsed) => {
        if (!mounted) return;
        setGeoData(parsed);
        setLoadError(null);
      })
      .catch((err) => {
        if (!mounted) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load map dataset.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Keep local map focus synchronized when user applies the top State filter
  useEffect(() => {
    if (!geoData) return;
    if (selectedStateFilter === 'All') {
      setFocusState('All');
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const normFilter = normalizeStateName(selectedStateFilter);
    const matchingState = geoData.stateNames.find(
      (s) => normalizeStateName(s) === normFilter
    );
    if (matchingState) {
      setFocusState(matchingState);
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  }, [selectedStateFilter, geoData]);

  const matchedMetrics = useMemo(() => {
    if (!geoData) {
      return {
        byFeatureKey: new Map<string, DistrictMetricEntry>(),
        unmatchedRows: districtBreakdown,
      };
    }
    return matchDistrictMetricsToFeatures(geoData.districts, districtBreakdown);
  }, [geoData, districtBreakdown]);

  const maxDistrictTotal = useMemo(() => {
    let max = 0;
    for (const entry of matchedMetrics.byFeatureKey.values()) {
      if (entry.total > max) max = entry.total;
    }
    return max;
  }, [matchedMetrics]);

  // Compute projection fitted to All India or the focused State
  const renderedPaths = useMemo(() => {
    if (!geoData) return { districtPaths: [], statePaths: [] };

    const targetFeatures =
      focusState !== 'All'
        ? geoData.districts.filter((f) => f.properties.st_nm === focusState)
        : geoData.districts;

    const fitCollection: FeatureCollection<Geometry> = {
      type: 'FeatureCollection',
      features: targetFeatures.length > 0 ? targetFeatures : geoData.districts,
    };

    const projection = geoMercator().fitExtent(
      [
        [24, 24],
        [SVG_WIDTH - 24, SVG_HEIGHT - 24],
      ],
      fitCollection
    );

    const pathGenerator = geoPath().projection(projection);

    const districtPaths = geoData.districts.map((feat) => {
      const stateName = feat.properties.st_nm || '';
      const districtName = feat.properties.district || '';
      const key = buildFeatureKey(stateName, districtName);
      const isInFocus = focusState === 'All' || stateName === focusState;
      return {
        key,
        stateName,
        districtName,
        isInFocus,
        d: pathGenerator(feat) || '',
      };
    });

    const statePaths = geoData.states.map((feat) => {
      const stateName = feat.properties.st_nm || '';
      return {
        stateName,
        isInFocus: focusState === 'All' || stateName === focusState,
        d: pathGenerator(feat) || '',
      };
    });

    return { districtPaths, statePaths };
  }, [geoData, focusState]);

  const activeDistrictEntries = useMemo(() => {
    return Array.from(matchedMetrics.byFeatureKey.entries())
      .map(([key, entry]) => ({ key, ...entry }))
      .sort((a, b) => b.total - a.total);
  }, [matchedMetrics]);

  const selectedDistrictData = useMemo(() => {
    if (!selectedDistrictKey) return null;
    const [stateName, districtName] = selectedDistrictKey.split('::');
    const metrics = matchedMetrics.byFeatureKey.get(selectedDistrictKey) || {
      district: districtName,
      state: stateName,
      total: 0,
      active: 0,
      transitionReady: 0,
      placed: 0,
      needsFollowUp: 0,
    };
    return { key: selectedDistrictKey, ...metrics };
  }, [selectedDistrictKey, matchedMetrics]);

  const handleResetView = () => {
    setFocusState('All');
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSelectedDistrictKey(null);
    if (onFocusState && selectedStateFilter !== 'All') {
      onFocusState('All');
    }
  };

  const handleStateSelect = (nextState: string) => {
    setFocusState(nextState);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSelectedDistrictKey(null);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    didDragRef.current = false;
    setIsDragging(true);
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging || !dragOriginRef.current) return;
    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      didDragRef.current = true;
    }
    setPan({
      x: dragOriginRef.current.panX + dx,
      y: dragOriginRef.current.panY + dy,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragOriginRef.current = null;
  };

  const tooltipPosition = useMemo(() => {
    if (!hoveredDistrict || !containerRef.current) return { left: 16, top: 16 };
    const rect = containerRef.current.getBoundingClientRect();
    const rawX = hoveredDistrict.clientX - rect.left + 16;
    const rawY = hoveredDistrict.clientY - rect.top - 12;
    const clampedX = Math.min(Math.max(12, rawX), Math.max(12, rect.width - 252));
    const clampedY = Math.min(Math.max(12, rawY), Math.max(12, rect.height - 170));
    return { left: clampedX, top: clampedY };
  }, [hoveredDistrict]);

  const unmappedTotal = useMemo(() => {
    const unmatchedMetricSum = matchedMetrics.unmatchedRows.reduce(
      (sum, row) => sum + row.total,
      0
    );
    return Math.max(unmappedGeographyCount, unmatchedMetricSum);
  }, [matchedMetrics.unmatchedRows, unmappedGeographyCount]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
      {/* Header & Controls */}
      <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-gradient-to-r from-white via-[#FAFBFD] to-[#EEF4FA]/60">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#184078] text-white">
              <Compass className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#0D2448]">
                India District-Wise Beneficiary Heatmap
              </h2>
              <p className="text-xs text-slate-500">
                726 administrative districts • Hover any district for lifecycle metrics or click to inspect
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 shadow-2xs">
            <Navigation className="w-3.5 h-3.5 text-[#184078]" />
            <select
              aria-label="Focus State on Map"
              value={focusState}
              onChange={(e) => handleStateSelect(e.target.value)}
              className="text-xs font-medium text-[#0D2448] bg-transparent focus:outline-none max-w-[180px]"
            >
              <option value="All">All India (36 States / UTs)</option>
              {(geoData?.stateNames || []).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(6, Number((z * 1.35).toFixed(2))))}
              title="Zoom In"
              className="px-2.5 py-1.5 text-slate-700 hover:bg-slate-50 border-r border-slate-200 transition-colors cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="px-2.5 py-1.5 text-[11px] font-mono font-semibold text-[#184078] bg-slate-50/70 min-w-[48px] text-center">
              {zoom.toFixed(1)}x
            </span>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => {
                  const next = Math.max(1, Number((z / 1.35).toFixed(2)));
                  if (next === 1) setPan({ x: 0, y: 0 });
                  return next;
                })
              }
              title="Zoom Out"
              className="px-2.5 py-1.5 text-slate-700 hover:bg-slate-50 border-l border-slate-200 transition-colors cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetView}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Map
          </button>
        </div>
      </div>

      {/* Main Map + Inspector Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12">
        {/* Interactive Map Viewport */}
        <div
          ref={containerRef}
          className="xl:col-span-8 relative bg-[#F8FBFE] border-b xl:border-b-0 xl:border-r border-slate-200 min-h-[420px] sm:min-h-[540px] flex flex-col justify-between overflow-hidden select-none"
        >
          {loading ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-slate-500 gap-2">
              <div className="w-8 h-8 border-2 border-[#184078] border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-medium">Loading India district boundaries...</p>
            </div>
          ) : loadError ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center gap-2">
              <AlertCircle className="w-7 h-7 text-[#E02028]" />
              <p className="text-sm font-semibold text-[#0D2448]">Map Dataset Unavailable</p>
              <p className="text-xs text-slate-500 max-w-md">{loadError}</p>
            </div>
          ) : (
            <div className="relative flex-1 flex items-center justify-center overflow-hidden">
              <svg
                viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={() => {
                  handlePointerUp();
                  setHoveredDistrict(null);
                }}
                className={`w-full h-[430px] sm:h-[540px] ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
              >
                <g
                  transform={`translate(${SVG_WIDTH / 2 + pan.x}, ${
                    SVG_HEIGHT / 2 + pan.y
                  }) scale(${zoom}) translate(${-SVG_WIDTH / 2}, ${-SVG_HEIGHT / 2})`}
                >
                  {/* District polygons */}
                  {renderedPaths.districtPaths.map((item) => {
                    const metrics = matchedMetrics.byFeatureKey.get(item.key);
                    const total = metrics?.total || 0;
                    const isSelected = selectedDistrictKey === item.key;
                    const isHovered = hoveredDistrict?.key === item.key;
                    const fill = item.isInFocus
                      ? getDistrictFillColor(total, maxDistrictTotal)
                      : '#F4F7FA';

                    return (
                      <path
                        key={item.key}
                        d={item.d}
                        fill={fill}
                        fillOpacity={item.isInFocus ? 1 : 0.4}
                        stroke={
                          isSelected
                            ? '#F8B810'
                            : isHovered
                            ? '#0D2448'
                            : item.isInFocus
                            ? '#B8CAE0'
                            : '#E2E8F0'
                        }
                        strokeWidth={
                          isSelected
                            ? 2 / Math.sqrt(zoom)
                            : isHovered
                            ? 1.5 / Math.sqrt(zoom)
                            : 0.45 / Math.sqrt(zoom)
                        }
                        className="transition-colors duration-150 cursor-pointer"
                        onMouseEnter={(e) => {
                          setHoveredDistrict({
                            key: item.key,
                            state: item.stateName,
                            district: item.districtName,
                            metrics: metrics || {
                              district: item.districtName,
                              state: item.stateName,
                              total: 0,
                              active: 0,
                              transitionReady: 0,
                              placed: 0,
                              needsFollowUp: 0,
                            },
                            clientX: e.clientX,
                            clientY: e.clientY,
                          });
                        }}
                        onMouseMove={(e) => {
                          setHoveredDistrict((prev) =>
                            prev && prev.key === item.key
                              ? { ...prev, clientX: e.clientX, clientY: e.clientY }
                              : prev
                          );
                        }}
                        onClick={() => {
                          if (didDragRef.current) return;
                          setSelectedDistrictKey(item.key);
                        }}
                      />
                    );
                  })}

                  {/* Crisp state border overlay */}
                  {renderedPaths.statePaths.map((st) => (
                    <path
                      key={`st-${st.stateName}`}
                      d={st.d}
                      fill="none"
                      stroke={st.isInFocus ? '#184078' : '#CBD5E1'}
                      strokeOpacity={st.isInFocus ? 0.52 : 0.35}
                      strokeWidth={(st.isInFocus ? 1.15 : 0.6) / Math.sqrt(zoom)}
                      className="pointer-events-none"
                    />
                  ))}
                </g>
              </svg>

              {/* Floating Hover Tooltip */}
              {hoveredDistrict && (
                <div
                  style={{ left: tooltipPosition.left, top: tooltipPosition.top }}
                  className="pointer-events-none absolute z-20 w-[238px] rounded-xl bg-white/95 backdrop-blur-sm border border-slate-200 shadow-lg p-3"
                >
                  <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
                    <div>
                      <p className="text-xs font-bold text-[#0D2448] leading-tight">
                        {hoveredDistrict.district}
                      </p>
                      <p className="text-[11px] text-slate-500">{hoveredDistrict.state}</p>
                    </div>
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#EEF4FA] text-[#184078] font-mono text-[11px] font-bold">
                      {hoveredDistrict.metrics.total}
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-5 gap-1 text-center">
                    <div className="rounded bg-slate-50 py-1 px-0.5">
                      <p className="text-[9px] uppercase text-slate-500 font-semibold">Tot</p>
                      <p className="text-xs font-mono font-bold text-[#0D2448]">
                        {hoveredDistrict.metrics.total}
                      </p>
                    </div>
                    <div className="rounded bg-sky-50 py-1 px-0.5">
                      <p className="text-[9px] uppercase text-[#0284C7] font-semibold">Act</p>
                      <p className="text-xs font-mono font-bold text-[#0284C7]">
                        {hoveredDistrict.metrics.active}
                      </p>
                    </div>
                    <div className="rounded bg-amber-50 py-1 px-0.5">
                      <p className="text-[9px] uppercase text-[#B45309] font-semibold">Rdy</p>
                      <p className="text-xs font-mono font-bold text-[#B45309]">
                        {hoveredDistrict.metrics.transitionReady}
                      </p>
                    </div>
                    <div className="rounded bg-emerald-50 py-1 px-0.5">
                      <p className="text-[9px] uppercase text-[#48A048] font-semibold">Plc</p>
                      <p className="text-xs font-mono font-bold text-[#48A048]">
                        {hoveredDistrict.metrics.placed}
                      </p>
                    </div>
                    <div className="rounded bg-rose-50 py-1 px-0.5">
                      <p className="text-[9px] uppercase text-[#E02028] font-semibold">Flw</p>
                      <p className="text-xs font-mono font-bold text-[#E02028]">
                        {hoveredDistrict.metrics.needsFollowUp}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Drag Hint */}
              <div className="hidden sm:flex items-center gap-1.5 absolute top-3 left-3 px-2.5 py-1 rounded-md bg-white/85 backdrop-blur-xs border border-slate-200/80 text-[11px] text-slate-500 pointer-events-none">
                <Move className="w-3 h-3 text-[#184078]" />
                Drag to pan • Click a district to inspect
              </div>
            </div>
          )}

          {/* Legend Footer */}
          <div className="px-4 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-slate-600">Beneficiary Density:</span>
              <div className="flex items-center gap-1.5">
                {HEATMAP_STOPS.map((stop) => (
                  <span key={stop.label} className="inline-flex items-center gap-1">
                    <span
                      className="inline-block w-3.5 h-3.5 rounded-xs border border-slate-300"
                      style={{ backgroundColor: stop.color }}
                    />
                    <span className="text-slate-600">{stop.label}</span>
                  </span>
                ))}
              </div>
              {maxDistrictTotal > 0 && (
                <span className="text-slate-400 font-mono">(Max: {maxDistrictTotal})</span>
              )}
            </div>
            <span className="text-slate-500">
              {activeDistrictEntries.length} active{' '}
              {activeDistrictEntries.length === 1 ? 'district' : 'districts'} mapped
            </span>
          </div>
        </div>

        {/* Right Side: Selected District Analytics or Active Districts Summary */}
        <div className="xl:col-span-4 flex flex-col justify-between bg-white">
          <div className="p-4 sm:p-5 space-y-4">
            {selectedDistrictData ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#10B0E0]">
                      <MapPin className="w-3 h-3" /> Selected District
                    </span>
                    <h3 className="text-lg font-bold text-[#0D2448] mt-0.5">
                      {selectedDistrictData.district}
                    </h3>
                    <p className="text-xs text-slate-500">{selectedDistrictData.state}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDistrictKey(null)}
                    className="text-xs font-medium text-slate-500 hover:text-[#184078] px-2 py-1 rounded border border-slate-200 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="col-span-2 rounded-lg bg-[#EEF4FA] border border-[#10B0E0]/25 p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#184078]" />
                      <span className="text-xs font-semibold text-[#184078]">
                        Total Registered
                      </span>
                    </div>
                    <span className="text-xl font-bold font-mono text-[#0D2448]">
                      {selectedDistrictData.total}
                    </span>
                  </div>
                  <div className="rounded-lg bg-sky-50/70 border border-sky-200/70 p-2.5">
                    <p className="text-[11px] font-medium text-sky-700">Active</p>
                    <p className="text-lg font-bold font-mono text-sky-900">
                      {selectedDistrictData.active}
                    </p>
                  </div>
                  <div className="rounded-lg bg-amber-50/70 border border-amber-200/70 p-2.5">
                    <p className="text-[11px] font-medium text-amber-700">Transition Ready</p>
                    <p className="text-lg font-bold font-mono text-amber-900">
                      {selectedDistrictData.transitionReady}
                    </p>
                  </div>
                  <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/70 p-2.5">
                    <p className="text-[11px] font-medium text-emerald-700">Placed</p>
                    <p className="text-lg font-bold font-mono text-emerald-900">
                      {selectedDistrictData.placed}
                    </p>
                  </div>
                  <div className="rounded-lg bg-rose-50/70 border border-rose-200/70 p-2.5">
                    <p className="text-[11px] font-medium text-rose-700">Needs Follow-up</p>
                    <p className="text-lg font-bold font-mono text-rose-900">
                      {selectedDistrictData.needsFollowUp}
                    </p>
                  </div>
                </div>

                {selectedDistrictData.total > 0 && onInspectDistrictBeneficiaries && (
                  <button
                    type="button"
                    onClick={() =>
                      onInspectDistrictBeneficiaries(selectedDistrictData.district)
                    }
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#184078] text-white text-xs font-semibold hover:bg-[#12305A] transition-colors cursor-pointer"
                  >
                    View {selectedDistrictData.district} Beneficiaries
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="pb-2 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-[#0D2448]">
                    Active District Footprint
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Select a district on the map or below to inspect full lifecycle counts.
                  </p>
                </div>

                {activeDistrictEntries.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                    No beneficiaries match the selected report filters in mapped districts.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                    {activeDistrictEntries.map((entry) => {
                      const pct =
                        maxDistrictTotal > 0
                          ? Math.round((entry.total / maxDistrictTotal) * 100)
                          : 0;
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          onClick={() => setSelectedDistrictKey(entry.key)}
                          className="w-full text-left p-2.5 rounded-lg border border-slate-200 hover:border-[#10B0E0] hover:bg-[#F8FBFE] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-[#0D2448]">
                                {entry.district}
                              </p>
                              <p className="text-[11px] text-slate-500">{entry.state}</p>
                            </div>
                            <span className="text-xs font-mono font-bold text-[#184078] bg-[#EEF4FA] px-2 py-0.5 rounded">
                              {entry.total}
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#10B0E0] rounded-full"
                              style={{ width: `${Math.max(8, pct)}%` }}
                            />
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                            <span>Act: {entry.active}</span>
                            <span>Rdy: {entry.transitionReady}</span>
                            <span>Plc: {entry.placed}</span>
                            <span>Flw: {entry.needsFollowUp}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Unmapped / Alias Notice */}
          {unmappedTotal > 0 && (
            <div className="mx-4 sm:mx-5 mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                {unmappedTotal} {unmappedTotal === 1 ? 'beneficiary has' : 'beneficiaries have'} unmapped or custom district names
              </p>
              {matchedMetrics.unmatchedRows.length > 0 && (
                <p className="text-[11px] text-amber-800 mt-1">
                  Unmatched:{' '}
                  {matchedMetrics.unmatchedRows
                    .map((r) => `${r.district || 'Unknown'} (${r.total})`)
                    .join(', ')}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
