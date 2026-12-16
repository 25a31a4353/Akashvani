import { IndiaOverviewProvenance } from "@/components/diva/IndiaOverviewProvenance";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AssessmentArea } from "@shared/diva";
import type { IndiaLocationContext } from "@shared/india";
import * as maplibregl from "maplibre-gl";
import type { Map as MapLibreMap } from "maplibre-gl";
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronDown, ChevronRight, Compass, Crosshair, Expand, Layers, LocateFixed, Map as MapIcon, Minus, Navigation, Pause, Play, Plus, Radio, RotateCcw, Send, ShieldCheck, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { generateZoneNavigationRoute, fetchLiveOsrmRoadRoute, type ZoneNavigationRoute } from "./zoneNavigationEngine";

type FeatureCollection = { type: "FeatureCollection"; features: ReadonlyArray<{ type: "Feature"; properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } }> };
export type MapData = {
  center: [number, number];
  areas: AssessmentArea[];
  hazards: Array<{ id: string; label: string; type: string; level: string; coordinates: number[][] }>;
  roads: number[][][];
  infrastructure: Array<{ id: string; type: string; name: string; longitude: number; latitude: number }>;
  relocationOrigin?: {
    latitude: number;
    longitude: number;
    name: string;
    exposureLevel?: string;
    population?: number | null;
    hazardType?: string;
  };
  relocationRoute?: {
    coordinates: number[][];
    destinationLabel: string;
    originLabel?: string;
    distanceKm: number | null;
    travelTimeMinutes?: number | null;
    isRoadRoute?: boolean;
    isPlanningCorridor?: boolean;
    sourceNote: string;
  };
  relocationDestination?: {
    latitude: number;
    longitude: number;
    name: string;
    role?: string;
    suitability?: string;
    capacityNote?: string;
  };
  nearbyInfrastructure?: IndiaLocationContext["infrastructure"]["items"];
  boundary: number[][];
  districtBoundaries?: FeatureCollection;
  environment?: { latitude: number; longitude: number; temperatureC: number | null; precipitationMm: number | null; usAqi: number | null; status: string };
  activeLocation?: IndiaLocationContext;
  nationwide?: {
    states: FeatureCollection;
    weather: FeatureCollection;
    geology: FeatureCollection;
    sensitivity: FeatureCollection;
    imageCoordinates: [[number, number], [number, number], [number, number], [number, number]];
    populationImage: string;
    terrainImage: string;
    geologyImage?: string;
    tectonicsImage?: string;
    sources: Record<string, string>;
    statuses: Record<string, string>;
    hazardLayers?: {
      seismicZones: FeatureCollection;
      cwcGauges: FeatureCollection;
      landslideEvents: FeatureCollection;
      cycloneTracks: FeatureCollection;
      floodZones: FeatureCollection;
      erosionCorridors: FeatureCollection;
      habitations: FeatureCollection;
      facilities?: FeatureCollection;
    };
    classificationLayer?: FeatureCollection;
    updatedAt: string;
  };
};
type MapLayerState = Record<string, boolean>;
const emptyCollection: FeatureCollection = { type: "FeatureCollection", features: [] };
const satelliteTileUrl = import.meta.env.VITE_MAP_TILE_URL ?? "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const osmTileUrl = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const MAP_MAX_ZOOM = 18;
export const clampMapZoom = (zoom: number) => Math.min(Math.max(zoom, 0), MAP_MAX_ZOOM);
if (typeof window !== "undefined" && typeof (maplibregl as any).setWorkerUrl === "function") {
  try {
    (maplibregl as any).setWorkerUrl("/assets/maplibre-gl-worker.mjs");
  } catch {
    // ignore if already set
  }
}
const labelTileUrl = import.meta.env.VITE_MAP_LABEL_URL ?? "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
const mapStyle: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: { type: "raster", tiles: [osmTileUrl], tileSize: 256, maxzoom: MAP_MAX_ZOOM, attribution: "© OpenStreetMap contributors" },
    satellite: { type: "raster", tiles: [satelliteTileUrl], tileSize: 256, maxzoom: MAP_MAX_ZOOM, attribution: "Tiles © Esri" },
    placeLabels: {
      type: "raster",
      tiles: [labelTileUrl],
      tileSize: 256,
      maxzoom: MAP_MAX_ZOOM,
      attribution: "Tiles © Esri, HERE, Garmin, © OpenStreetMap contributors"
    }
  },
  layers: [
    { id: "background", type: "background", paint: { "background-color": "#0a1926" } },
    { id: "osm", type: "raster", source: "osm", layout: { "visibility": "none" }, paint: { "raster-opacity": 0.8 } },
    { id: "satellite", type: "raster", source: "satellite", paint: { "raster-saturation": 0.08, "raster-contrast": 0.05, "raster-brightness-min": 0.0, "raster-brightness-max": 1.0, "raster-opacity": 1.0 } },
    { id: "place-labels", type: "raster", source: "placeLabels", layout: { "visibility": "visible" }, paint: { "raster-opacity": 0.95 } }
  ]
};
const riskColor = (score: number) => score >= 85 ? "#bd3034" : score >= 70 ? "#e66e2d" : score >= 50 ? "#d3a52d" : "#31825d";
const activeZoom = (location?: IndiaLocationContext["location"]) =>
  location?.category === "Locality" ? 12 :
  location?.category === "City" ? 10.5 :
  location?.category === "District" ? 8.8 :
  location?.category === "State" ? 6.8 :
  location ? 7.1 : 6.65;

// Safely update a GeoJSON source without crashing if it doesn't exist yet
function safeSetData(map: MapLibreMap, sourceId: string, data: unknown) {
  try {
    const src = map.getSource(sourceId);
    if (src && src.type === "geojson") {
      const geojson = (data && typeof data === "object") ? data : emptyCollection;
      (src as maplibregl.GeoJSONSource).setData(geojson as any);
    }
  } catch {
    // source not yet added or map is being removed — ignore
  }
}

function setVisibility(map: MapLibreMap, id: string, enabled: boolean) { if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", enabled ? "visible" : "none"); }
function applyLayers(map: MapLibreMap, layers: MapLayerState, opacity: number, baseStyle: "muted" | "terrain") {
  const layerMap: Array<[string, string]> = [
    ["place-labels", "placeLabels"],
    ["population-points", "population"], ["boundary-line", "boundaries"], ["district-fill", "boundaries"],
    ["district-line", "boundaries"], ["selected-location-fill", "boundaries"], ["selected-location-line", "boundaries"],
    ["national-terrain", "terrain"], ["national-population", "population"],
    ["national-geology", "gsiGeology"], ["national-tectonics", "gsiTectonics"],
    ["national-state-fill", "nationalStates"],
    ["national-state-line", "nationalStates"], ["national-state-label", "nationalStates"], ["national-weather-fill", "liveWeather"],
    ["national-weather-line", "liveWeather"], ["national-wind-symbol", "wind"], ["live-radar", "liveRadar"],
    ["hazard-redzone-fill", "redZones"], ["hazard-redzone-line", "redZones"], ["hazard-redzone-label", "redZones"],
    ["hazard-seismic-fill", "seismicOfficial"], ["hazard-seismic-line", "seismicOfficial"], ["hazard-seismic-label", "seismicOfficial"],
    ["hazard-cwc-circle", "cwcGauges"], ["hazard-cwc-label", "cwcGauges"],
    ["hazard-floodplain-fill", "floodPlains"], ["hazard-floodplain-line", "floodPlains"], ["hazard-floodplain-label", "floodPlains"],
    ["hazard-erosion-line", "erosionCorridors"],
    ["hazard-landslide-circle", "landslideEvents"], ["hazard-landslide-label", "landslideEvents"],
    ["hazard-cyclone-line", "cycloneTracks"], ["hazard-cyclone-label", "cycloneTracks"],
    ["hazard-habitation-circle", "exposedHabitations"], ["hazard-habitation-label", "exposedHabitations"],
    ["hazard-facility-circle", "facilities"], ["hazard-facility-label", "facilities"],
    ["hazard-hospital-circle", "hospitals"], ["hazard-hospital-label", "hospitals"],
    ["national-sensitivity-earthquake-fill", "earthquakeSensitivity"], ["national-sensitivity-earthquake-line", "earthquakeSensitivity"],
    ["national-sensitivity-landslide-fill", "landslideSensitivity"], ["national-sensitivity-landslide-line", "landslideSensitivity"],
    ["national-sensitivity-flood-fill", "floodSensitivity"], ["national-sensitivity-flood-line", "floodSensitivity"],
    ["infrastructure-points", "infrastructure"],
    ["active-marker", "redZones"], ["active-marker-label", "redZones"],
    ["relocation-corridor-base", "routes"], ["relocation-corridor-line", "routes"],
    ["relocation-route-glow", "routes"], ["relocation-route-casing", "routes"], ["relocation-route-line", "routes"],
    ["relocation-route-pulse", "routes"], ["relocation-midpoint-label", "routes"],
    ["relocation-origin-halo", "routes"], ["relocation-origin-marker", "routes"], ["relocation-origin-label", "routes"],
    ["relocation-destination-halo", "routes"], ["relocation-route-destination", "routes"], ["relocation-destination-label", "routes"],
    ["relocation-sim-halo", "routes"], ["relocation-sim-vehicle", "routes"], ["relocation-sim-label", "routes"]
  ];
  layerMap.forEach(([id, key]) => {
    const isVisible = key === "placeLabels" ? (layers[key] !== false) : key === "routes" ? (layers[key] !== false) : Boolean(layers[key]);
    setVisibility(map, id, isVisible);
  });
  ["hazard-fill", "landslide-fill", "hazard-redzone-fill", "hazard-floodplain-fill", "population-points"].forEach(id => {
    if (!map.getLayer(id)) return;
    map.setPaintProperty(id, id.endsWith("fill") ? "fill-opacity" : "circle-opacity", (id === "hazard-redzone-fill" ? 0.12 : id === "hazard-floodplain-fill" ? 0.14 : id.includes("hazard") || id.includes("landslide") ? 0.2 : 0.56) * opacity);
  });
  if (map.getLayer("satellite")) {
    map.setLayoutProperty("satellite", "visibility", "visible");
    if (baseStyle === "terrain") {
      map.setPaintProperty("satellite", "raster-saturation", 0.15);
      map.setPaintProperty("satellite", "raster-contrast", 0.12);
      map.setPaintProperty("satellite", "raster-opacity", 0.92);
    } else {
      map.setPaintProperty("satellite", "raster-saturation", -0.18);
      map.setPaintProperty("satellite", "raster-contrast", 0.02);
      map.setPaintProperty("satellite", "raster-opacity", 0.88);
    }
    map.setPaintProperty("satellite", "raster-brightness-max", 1.0);
    map.setPaintProperty("satellite", "raster-brightness-min", 0.0);
  }
  if (map.getLayer("national-terrain")) {
    map.setLayoutProperty("national-terrain", "visibility", Boolean(layers.terrain) || baseStyle === "terrain" ? "visible" : "none");
  }
  if (map.getLayer("osm")) {
    map.setLayoutProperty("osm", "visibility", "none");
  }
}

export function DivaMap({
  data,
  selectedId,
  onSelect,
  layers,
  opacity,
  baseStyle,
  className,
  zoomOverride,
  is3DMode,
  onToggle3D,
}: {
  data?: MapData;
  selectedId?: string;
  onSelect: (id: string) => void;
  layers: MapLayerState;
  opacity: number;
  baseStyle: "muted" | "terrain";
  className?: string;
  zoomOverride?: number;
  is3DMode?: boolean;
  onToggle3D?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapReadyRef = useRef(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const [isSimulating, setIsSimulating] = useState(false);
  const [simIndex, setSimIndex] = useState(0);
  const [activeNavigation, setActiveNavigation] = useState<ZoneNavigationRoute | null>(null);
  const [isNavDropdownOpen, setIsNavDropdownOpen] = useState(false);
  const [internal3D, setInternal3D] = useState(false);
  const [terrain3dError, setTerrain3dError] = useState<string | null>(null);
  const [isLegendOpen, setIsLegendOpen] = useState(true);

  // Reset navigation and dropdown state when location selection changes (Zero Stale State Leakage)
  useEffect(() => {
    setActiveNavigation(null);
    setIsNavDropdownOpen(false);
    setIsSimulating(false);
    setSimIndex(0);
  }, [data?.activeLocation?.location.id, selectedId, data?.center?.[0], data?.center?.[1]]);

  const is3D = is3DMode !== undefined ? is3DMode : internal3D;

  const zoom = zoomOverride ?? activeZoom(data?.activeLocation?.location);

  const toggle3D = useCallback(() => {
    if (onToggle3D) {
      onToggle3D();
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    setTerrain3dError(null);

    if (!internal3D) {
      try {
        if (!map.getSource("terrain-rgb")) {
          map.addSource("terrain-rgb", {
            type: "raster-dem",
            tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
            encoding: "terrarium",
            tileSize: 256,
            maxzoom: 14,
          });
        }
        map.setTerrain({ source: "terrain-rgb", exaggeration: 1.4 });
        map.easeTo({ pitch: 58, bearing: -15, duration: 800 });
        setInternal3D(true);
      } catch (err) {
        console.warn("Could not activate 3D terrain:", err);
        setInternal3D(false);
        setTerrain3dError("3D elevation data unavailable (reverted to 2D)");
        try {
          map.setTerrain(null);
          map.easeTo({ pitch: 0, bearing: 0 });
        } catch {}
      }
    } else {
      try {
        map.setTerrain(null);
        map.easeTo({ pitch: 0, bearing: 0, duration: 600 });
      } catch {}
      setInternal3D(false);
    }
  }, [internal3D, onToggle3D]);

  useEffect(() => {
    if (is3DMode === undefined) return;
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    if (is3DMode) {
      try {
        if (!map.getSource("terrain-rgb")) {
          map.addSource("terrain-rgb", {
            type: "raster-dem",
            tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
            encoding: "terrarium",
            tileSize: 256,
            maxzoom: 14,
          });
        }
        map.setTerrain({ source: "terrain-rgb", exaggeration: 1.4 });
        map.easeTo({ pitch: 58, bearing: -15, duration: 800 });
      } catch (err) {
        setTerrain3dError("3D elevation data unavailable");
      }
    } else {
      try {
        map.setTerrain(null);
        map.easeTo({ pitch: 0, bearing: 0, duration: 600 });
      } catch {}
    }
  }, [is3DMode]);

  const activateRouteForZone = useCallback((origin: {
    name: string;
    latitude: number;
    longitude: number;
    classification: "RED" | "ORANGE" | "CRITICAL" | "HIGH";
    hazardType?: string;
  }) => {
    const rawFacilities = (data?.nationwide?.hazardLayers?.facilities as any)?.features ?? [];
    const facilities = rawFacilities.map((f: any) => ({
      name: f.properties?.name,
      latitude: f.geometry?.coordinates?.[1],
      longitude: f.geometry?.coordinates?.[0],
      role: f.properties?.role,
      suitability: f.properties?.suitability,
    }));

    const navRoute = generateZoneNavigationRoute(origin, facilities);
    setActiveNavigation(navRoute);
    setIsSimulating(false);
    setSimIndex(0);

    // Asynchronously fetch live turn-by-turn road geometry from OSRM to ensure exact street/highway precision
    fetchLiveOsrmRoadRoute(
      navRoute.originCoords[0],
      navRoute.originCoords[1],
      navRoute.destinationCoords[0],
      navRoute.destinationCoords[1]
    ).then(liveRoad => {
      if (liveRoad && liveRoad.coordinates.length > 0) {
        setActiveNavigation(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            coordinates: liveRoad.coordinates,
            distanceKm: liveRoad.distanceKm,
            travelTimeMinutes: liveRoad.travelTimeMinutes,
            isRoadRoute: true,
            routingSource: liveRoad.routingSource,
            routingStatus: liveRoad.routingStatus,
            timestamp: new Date().toISOString(),
          };
        });
      }
    }).catch(() => {});

    setTimeout(() => {
      const map = mapRef.current;
      if (!map || !navRoute.coordinates || navRoute.coordinates.length < 2) return;
      let minLon = navRoute.coordinates[0][0], maxLon = navRoute.coordinates[0][0];
      let minLat = navRoute.coordinates[0][1], maxLat = navRoute.coordinates[0][1];
      for (const [lon, lat] of navRoute.coordinates) {
        minLon = Math.min(minLon, lon);
        maxLon = Math.max(maxLon, lon);
        minLat = Math.min(minLat, lat);
        maxLat = Math.max(maxLat, lat);
      }
      map.fitBounds([[minLon, minLat], [maxLon, maxLat]], {
        padding: { top: 140, bottom: 90, left: 80, right: 80 },
        duration: 850,
      });
    }, 60);
  }, [data?.nationwide?.hazardLayers?.facilities]);

  const activateRouteRef = useRef(activateRouteForZone);
  activateRouteRef.current = activateRouteForZone;

  const simPoint = useMemo(() => {
    const coords = activeNavigation?.coordinates;
    if (!coords || coords.length === 0) return null;
    const idx = Math.min(Math.max(0, simIndex), coords.length - 1);
    const curr = coords[idx];
    return {
      type: "Feature" as const,
      properties: { progress: `${Math.round(((idx + 1) / coords.length) * 100)}%` },
      geometry: { type: "Point" as const, coordinates: curr },
    };
  }, [activeNavigation?.coordinates, simIndex]);

  const currentNav: ZoneNavigationRoute | null = useMemo(() => {
    if (activeNavigation) return activeNavigation;
    const active = data?.activeLocation;
    const canonicalDecision = active?.decision;
    const canonicalMapState = canonicalDecision?.mapState;
    if (canonicalMapState?.riskTier === "GREEN") {
      return null;
    }
    if (canonicalDecision?.hazardAssessment) {
      const routeState = canonicalMapState?.route;
      const hasAnyDestination = Boolean(canonicalMapState?.destinationMarker || routeState);
      if (!hasAnyDestination) {
        return null;
      }
      const routeCoords = routeState?.isRoadRoute && routeState.coordinates && routeState.coordinates.length > 0
        ? routeState.coordinates
        : [];
      return {
        originLabel: canonicalMapState?.originMarker?.label ?? active?.location.name ?? "Vulnerable Habitation",
        destinationLabel: canonicalMapState?.destinationMarker?.label ?? "Safe Relocation Haven",
        originCoords: (canonicalMapState?.originMarker?.coordinates ?? [
          active?.location.longitude ?? data?.center?.[0] ?? 0,
          active?.location.latitude ?? data?.center?.[1] ?? 0,
        ]) as [number, number],
        destinationCoords: (canonicalMapState?.destinationMarker?.coordinates ?? (
          routeCoords.length > 0
            ? routeCoords[routeCoords.length - 1]
            : [active?.location.longitude ?? 0, active?.location.latitude ?? 0]
        )) as [number, number],
        coordinates: routeCoords,
        distanceKm: routeState?.distanceKm ?? canonicalDecision.routingAssessment.distanceKm ?? 0,
        travelTimeMinutes: routeState?.durationMinutes ?? canonicalDecision.routingAssessment.durationMinutes ?? 0,
        isRoadRoute: Boolean(routeState?.isRoadRoute),
        routingSource: "OSRM_LIVE_NETWORK" as const,
        routingStatus: routeState?.isRoadRoute ? ("AVAILABLE" as const) : ("ROAD_ROUTING_UNAVAILABLE" as const),
        timestamp: canonicalDecision.decisionTimestamp ?? new Date().toISOString(),
        classification: (canonicalMapState?.riskTier === "UNKNOWN" ? "ORANGE" : canonicalMapState?.riskTier ?? "ORANGE") as any,
        hazardType: canonicalMapState?.primaryHazard ?? canonicalDecision.hazardAssessment.primaryHazard,
        safeRole: canonicalMapState?.destinationMarker?.role ?? "Safe Relocation Facility",
        capacity: canonicalMapState?.destinationMarker?.capacity ?? null,
        capacityStatus: canonicalMapState?.destinationMarker?.capacity ? ("VERIFIED" as const) : ("UNAVAILABLE" as const),
        safetyStatus: (canonicalMapState?.destinationMarker?.safetyStatus as any) ?? (canonicalDecision.relocationAssessment?.destinationSafety?.destinationSafetyStatus ?? "UNKNOWN"),
      };
    }
    if (data?.relocationRoute && data.relocationRoute.coordinates && data.relocationRoute.coordinates.length > 0) {
      const origLng = data.relocationOrigin?.longitude ?? data.relocationRoute.coordinates[0][0];
      const origLat = data.relocationOrigin?.latitude ?? data.relocationRoute.coordinates[0][1];
      // Proximity guard: Discard route if origin is > 200 km from center to prevent cross-state stale route rendering
      if (data?.center) {
        const [centerLng, centerLat] = data.center;
        const distKm = Math.hypot((origLat - centerLat) * 111, (origLng - centerLng) * 111 * Math.cos((centerLat * Math.PI) / 180));
        if (distKm > 200) {
          return null;
        }
      }
      return {
        originLabel: data.relocationRoute.originLabel ?? active?.location.name ?? "Vulnerable Habitation",
        destinationLabel: data.relocationRoute.destinationLabel ?? "Safe Relocation Haven",
        originCoords: [
          data.relocationOrigin?.longitude ?? data.relocationRoute.coordinates[0][0],
          data.relocationOrigin?.latitude ?? data.relocationRoute.coordinates[0][1]
        ] as [number, number],
        destinationCoords: [
          data.relocationDestination?.longitude ?? data.relocationRoute.coordinates[data.relocationRoute.coordinates.length - 1][0],
          data.relocationDestination?.latitude ?? data.relocationRoute.coordinates[data.relocationRoute.coordinates.length - 1][1]
        ] as [number, number],
        coordinates: data.relocationRoute.coordinates,
        distanceKm: data.relocationRoute.distanceKm ?? 0,
        travelTimeMinutes: data.relocationRoute.travelTimeMinutes ?? 0,
        isRoadRoute: data.relocationRoute.isRoadRoute !== false,
        routingSource: "VERIFIED_ROAD_CORRIDOR" as const,
        routingStatus: "AVAILABLE" as const,
        timestamp: new Date().toISOString(),
        classification: "RED" as const,
        hazardType: data.relocationOrigin?.hazardType ?? "Critical Vulnerable Habitation",
        safeRole: data.relocationDestination?.role ?? "Safe Relocation Shelter",
        capacity: (data.relocationDestination as any)?.capacity ?? null,
        capacityStatus: (data.relocationDestination as any)?.capacity ? ("VERIFIED" as const) : ("UNAVAILABLE" as const),
        safetyStatus: ((data.relocationDestination as any)?.safetyStatus as any) ?? "CONDITIONAL",
      };
    }
    return null;
  }, [activeNavigation, data?.activeLocation, data?.relocationRoute, data?.relocationOrigin, data?.relocationDestination, data?.center]);

  const sources = useMemo(() => {
    if (!data) return null;
    const active = data.activeLocation;
    const canonicalDecision = active?.decision;
    const canonicalMapState = canonicalDecision?.mapState;

    const effectiveRoute = currentNav;
    const isRoadRouteVerified = Boolean(effectiveRoute?.isRoadRoute && effectiveRoute.coordinates && effectiveRoute.coordinates.length > 1);
    const routeCoords = isRoadRouteVerified ? (effectiveRoute?.coordinates ?? []) : [];
    const midCoord = isRoadRouteVerified && routeCoords.length > 1 ? routeCoords[Math.floor(routeCoords.length / 2)] : null;
    
    // Canonical Destination Safety and Capacity Note
    const canonicalDestMarker = canonicalMapState?.destinationMarker;
    const isCanonicalGreen = canonicalDecision?.hazardAssessment?.tier === "GREEN";
    const destSafetyStatus = (canonicalDestMarker?.safetyStatus ?? (canonicalDecision?.relocationAssessment?.destinationSafety?.destinationSafetyStatus) ?? (data?.relocationDestination?.suitability === "PREFERRED" ? "SAFE" : data?.relocationDestination?.suitability === "CONDITIONAL" ? "CONDITIONAL" : "UNKNOWN")).toUpperCase();
    const destCapacity = canonicalDestMarker?.capacity ?? effectiveRoute?.capacity ?? null;
    const capacityText = destCapacity !== null && destCapacity !== undefined && Number(destCapacity) > 0
      ? `Capacity: ~${Number(destCapacity).toLocaleString()} persons`
      : "Capacity: UNAVAILABLE (Field Verification Required)";

    const hasCanonicalDestination = !isCanonicalGreen && Boolean(canonicalDestMarker);
    const hasDestinationFeature = Boolean(canonicalDecision?.hazardAssessment ? hasCanonicalDestination : effectiveRoute);
    const destCoords = canonicalDestMarker?.coordinates ?? effectiveRoute?.destinationCoords;
    const destName = canonicalDestMarker?.label ?? effectiveRoute?.destinationLabel ?? "Candidate Destination";
    const destRole = canonicalDestMarker?.role ?? effectiveRoute?.safeRole ?? "Safe Relocation Facility";

    const hasOriginFeature = Boolean(
      canonicalDecision?.hazardAssessment
        ? (!isCanonicalGreen && canonicalMapState?.originMarker)
        : effectiveRoute
    );
    const originCoords = canonicalMapState?.originMarker?.coordinates ?? effectiveRoute?.originCoords;
    const originName = canonicalMapState?.originMarker?.label ?? effectiveRoute?.originLabel ?? "Vulnerable Habitation";
    const originExposure = canonicalMapState?.originMarker?.exposureLevel ?? effectiveRoute?.classification ?? "UNKNOWN";
    const originPopulation = canonicalMapState?.originMarker?.population ?? data.relocationOrigin?.population ?? null;
    const originHazard = canonicalMapState?.primaryHazard ?? effectiveRoute?.hazardType ?? "Multi-Hazard Screening";

    const activePriorityLevel = canonicalDecision?.responsePriority?.priorityLevel;
    const activePriorityScore = canonicalDecision?.responsePriority?.priorityScore;
    const activeHazardTier = canonicalDecision?.hazardAssessment?.tier;
    const activeHazardScore = canonicalDecision?.hazardAssessment?.compositeHazardScore;

    return {
      areas: { type: "FeatureCollection" as const, features: (active ? [] : data.areas).map(area => ({ type: "Feature" as const, properties: { ...area, markerColor: riskColor(area.hazardSeverity) }, geometry: { type: "Point" as const, coordinates: [area.longitude, area.latitude] } })) },
      selectedArea: { type: "FeatureCollection" as const, features: (!active ? data.areas.filter(area => area.id === selectedId) : []).map(area => ({ type: "Feature" as const, properties: { ...area }, geometry: { type: "Point" as const, coordinates: [area.longitude, area.latitude] } })) },
      relocationRoute: isRoadRouteVerified ? {
        type: "FeatureCollection" as const,
        features: [{
          type: "Feature" as const,
          properties: {
            destinationLabel: destName,
            originLabel: originName,
            distanceKm: effectiveRoute?.distanceKm ?? null,
            travelTimeMinutes: effectiveRoute?.travelTimeMinutes ?? null,
            isRoadRoute: true,
            classification: effectiveRoute?.classification ?? "ORANGE",
          },
          geometry: { type: "LineString" as const, coordinates: routeCoords }
        }]
      } : emptyCollection,
      relocationMidpoint: isRoadRouteVerified && midCoord && (effectiveRoute?.travelTimeMinutes ?? 0) > 0 ? {
        type: "FeatureCollection" as const,
        features: [{
          type: "Feature" as const,
          properties: {
            label: `~${effectiveRoute?.travelTimeMinutes} min (${effectiveRoute?.distanceKm} km)`,
          },
          geometry: { type: "Point" as const, coordinates: midCoord }
        }]
      } : emptyCollection,
      relocationDestination: hasDestinationFeature && destCoords ? {
        type: "FeatureCollection" as const,
        features: [{
          type: "Feature" as const,
          properties: {
            name: destName,
            role: destRole,
            safetyStatus: destSafetyStatus,
            suitability: destSafetyStatus === "SAFE" ? "PREFERRED" : destSafetyStatus === "CONDITIONAL" ? "CONDITIONAL" : destSafetyStatus === "UNSAFE" ? "UNSUITABLE" : "UNKNOWN",
            capacityNote: capacityText,
            markerColor: destSafetyStatus === "SAFE" ? "#16a34a" : destSafetyStatus === "CONDITIONAL" ? "#ea580c" : destSafetyStatus === "UNSAFE" ? "#dc2626" : "#f59e0b",
          },
          geometry: { type: "Point" as const, coordinates: destCoords }
        }]
      } : emptyCollection,
      relocationOrigin: hasOriginFeature && originCoords ? {
        type: "FeatureCollection" as const,
        features: [{
          type: "Feature" as const,
          properties: {
            name: originName,
            exposureLevel: originExposure,
            population: originPopulation,
            hazardType: originHazard,
          },
          geometry: { type: "Point" as const, coordinates: originCoords }
        }]
      } : emptyCollection,
      relocationSim: simPoint && isRoadRouteVerified ? {
        type: "FeatureCollection" as const,
        features: [simPoint],
      } : emptyCollection,
      activeMarker: active ? {
        type: "FeatureCollection" as const,
        features: [{
          type: "Feature" as const,
          properties: {
            id: active.location.id,
            name: active.location.name,
            category: active.location.category,
            categoryLabel: active.location.category === "State"
              ? "STATE REFERENCE CENTROID"
              : active.location.category === "District"
              ? "DISTRICT REFERENCE CENTROID"
              : active.location.category === "City"
              ? "CITY LOCATION"
              : "VILLAGE / HABITATION",
            coordinatesFormatted: `${active.location.latitude.toFixed(4)}°N, ${active.location.longitude.toFixed(4)}°E`,
            hazardTier: activeHazardTier ?? (active.redZone?.status === "LOW" ? "GREEN" : active.redZone?.status) ?? "UNAVAILABLE",
            hazardScore: activeHazardScore ?? active.redZone?.score ?? null,
            priority: activePriorityLevel === "UNKNOWN"
              ? `UNKNOWN (Prelim. ${activePriorityScore}/100)`
              : activePriorityLevel
              ? `${activePriorityLevel} (${activePriorityScore}/100)`
              : active.screening.priority,
            priorityLevel: activePriorityLevel ?? active.screening.priority,
            riskScore: activePriorityScore ?? active.screening.riskScore,
            markerColor: canonicalMapState?.tierColor ?? riskColor(active.screening.riskScore ?? 50),
            primaryHazard: (canonicalDecision?.hazardAssessment?.primaryHazard ?? "Hazard Screening").replace(/_/g, " "),
            decisionId: canonicalDecision?.decisionId,
            snapshotHash: canonicalDecision?.decisionSnapshotHash,
          },
          geometry: { type: "Point" as const, coordinates: [active.location.longitude, active.location.latitude] }
        }]
      } : emptyCollection,
      hazards: { type: "FeatureCollection" as const, features: (active ? [] : data.hazards).map(hazard => ({ type: "Feature" as const, properties: hazard, geometry: { type: "Polygon" as const, coordinates: [hazard.coordinates] } })) },
      roads: { type: "FeatureCollection" as const, features: (active ? [] : data.roads).map((coordinates, index) => ({ type: "Feature" as const, properties: { id: `RD-${index}` }, geometry: { type: "LineString" as const, coordinates } })) },
      infrastructure: { type: "FeatureCollection" as const, features: (active ? (data.nearbyInfrastructure ?? []) : data.infrastructure).map(item => ({ type: "Feature" as const, properties: item, geometry: { type: "Point" as const, coordinates: [item.longitude, item.latitude] } })) },
      boundary: active?.location.boundary ?? { type: "Feature" as const, properties: { source: "DIVA DEMO DATA" }, geometry: { type: "Polygon" as const, coordinates: [data.boundary] } },
      districts: data.districtBoundaries ?? emptyCollection,
      environmental: data.environment ? { type: "FeatureCollection" as const, features: [{ type: "Feature" as const, properties: data.environment, geometry: { type: "Point" as const, coordinates: [data.environment.longitude, data.environment.latitude] } }] } : emptyCollection,
      selectedLocation: active?.location.boundary ? { type: "FeatureCollection" as const, features: [active.location.boundary] } : emptyCollection,
      states: data.nationwide?.states ?? emptyCollection,
      weather: data.nationwide?.weather ?? emptyCollection,
      geology: data.nationwide?.geology ?? emptyCollection,
      sensitivity: data.nationwide?.sensitivity ?? emptyCollection,
      hazardSeismic: data.nationwide?.hazardLayers?.seismicZones ?? emptyCollection,
      hazardCwc: data.nationwide?.hazardLayers?.cwcGauges ?? emptyCollection,
      hazardLandslides: data.nationwide?.hazardLayers?.landslideEvents ?? emptyCollection,
      hazardCyclones: data.nationwide?.hazardLayers?.cycloneTracks ?? emptyCollection,
      hazardFloodplains: data.nationwide?.hazardLayers?.floodZones ?? emptyCollection,
      hazardErosion: data.nationwide?.hazardLayers?.erosionCorridors ?? emptyCollection,
      hazardHabitations: data.nationwide?.hazardLayers?.habitations ?? emptyCollection,
      hazardFacilities: data.nationwide?.hazardLayers?.facilities ?? emptyCollection,
      hazardClassification: data.nationwide?.classificationLayer ?? emptyCollection,
    };
  }, [data, selectedId, simPoint, activeNavigation]);

  // ── Map initialization — runs ONCE per mount ──────────────────────────────
  useEffect(() => {
    if (!containerRef.current || !data || !sources) return;

    const initialCenter = data.center;
    const initialZoom = clampMapZoom(zoomOverride ?? activeZoom(data.activeLocation?.location));

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: mapStyle,
      center: initialCenter,
      zoom: initialZoom,
      maxZoom: MAP_MAX_ZOOM,
      attributionControl: false,
    });
    mapRef.current = map;
    (window as any).__divaMap = map;
    mapReadyRef.current = false;

    const resize = () => map.resize();
    const observer = new ResizeObserver(resize);
    observer.observe(containerRef.current);
    if (containerRef.current.parentElement) observer.observe(containerRef.current.parentElement);
    const timer = window.setTimeout(resize, 250);

    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

    console.log("[DivaMap] initializing with center:", initialCenter, "hazardClassification features:", sources.hazardClassification.features.length);
    map.on("load", () => {
      if (!mapRef.current) return; // unmounted before load fired
      console.log("[DivaMap] map loaded. Adding sources. hazard-redzones has:", sources.hazardClassification.features.length, "features");

      const add = (id: string, source: unknown) => map.addSource(id, { type: "geojson", data: source as GeoJSON.FeatureCollection | GeoJSON.Feature });
      add("areas", sources.areas);
      add("selected-area", sources.selectedArea);
      add("relocation-route", sources.relocationRoute);
      add("relocation-midpoint", sources.relocationMidpoint);
      add("relocation-destination", sources.relocationDestination);
      add("relocation-origin", sources.relocationOrigin);
      add("relocation-sim", sources.relocationSim);
      add("active-marker", sources.activeMarker);
      add("hazards", sources.hazards);
      add("roads", sources.roads);
      add("infrastructure", sources.infrastructure);
      add("boundary", sources.boundary);
      add("districts", sources.districts);
      add("environmental", sources.environmental);
      add("selected-location", sources.selectedLocation);
      add("states", sources.states);
      add("weather", sources.weather);
      add("geology", sources.geology);
      add("sensitivity", sources.sensitivity);
      add("hazard-seismic", sources.hazardSeismic);
      add("hazard-cwc", sources.hazardCwc);
      add("hazard-landslides", sources.hazardLandslides);
      add("hazard-cyclones", sources.hazardCyclones);
      add("hazard-floodplains", sources.hazardFloodplains);
      add("hazard-erosion", sources.hazardErosion);
      add("hazard-habitations", sources.hazardHabitations);
      add("hazard-facilities", sources.hazardFacilities);
      add("hazard-redzones", sources.hazardClassification);

      // Live Doppler precipitation radar from RainViewer (global real-time meteorological feed)
      fetch("https://api.rainviewer.com/public/weather-maps.json")
        .then(r => r.json())
        .then(rvData => {
          const radarPath = rvData?.radar?.past?.slice(-1)?.[0]?.path;
          if (radarPath && mapRef.current) {
            const tileUrl = `https://tilecache.rainviewer.com${radarPath}/256/{z}/{x}/{y}/2/1_1.png`;
            if (!mapRef.current.getSource("live-radar")) {
              mapRef.current.addSource("live-radar", {
                type: "raster",
                tiles: [tileUrl],
                tileSize: 256,
                attribution: "RainViewer Live Doppler Radar"
              });
              if (!mapRef.current.getLayer("live-radar")) {
                mapRef.current.addLayer({
                  id: "live-radar",
                  type: "raster",
                  source: "live-radar",
                  paint: { "raster-opacity": 0.65 },
                  layout: { visibility: layers.liveRadar ? "visible" : "none" }
                }, "hazard-redzone-fill");
              }
            }
          }
        })
        .catch(() => {});

      if (data.nationwide) {
        map.addSource("national-terrain", { type: "image", url: data.nationwide.terrainImage, coordinates: data.nationwide.imageCoordinates });
        map.addSource("national-population", { type: "image", url: data.nationwide.populationImage, coordinates: data.nationwide.imageCoordinates });
        map.addLayer({ id: "national-terrain", type: "raster", source: "national-terrain", paint: { "raster-opacity": 0.48 }, layout: { visibility: layers.terrain ? "visible" : "none" } });
        map.addLayer({ id: "national-population", type: "raster", source: "national-population", paint: { "raster-opacity": 0.56 }, layout: { visibility: layers.population ? "visible" : "none" } });
        if (data.nationwide.geologyImage) {
          map.addSource("national-geology", { type: "image", url: data.nationwide.geologyImage, coordinates: data.nationwide.imageCoordinates });
          map.addLayer({ id: "national-geology", type: "raster", source: "national-geology", paint: { "raster-opacity": 0.45 }, layout: { visibility: layers.gsiGeology ? "visible" : "none" } });
        }
        if (data.nationwide.tectonicsImage) {
          map.addSource("national-tectonics", { type: "image", url: data.nationwide.tectonicsImage, coordinates: data.nationwide.imageCoordinates });
          map.addLayer({ id: "national-tectonics", type: "raster", source: "national-tectonics", paint: { "raster-opacity": 0.65 }, layout: { visibility: layers.gsiTectonics ? "visible" : "none" } });
        }
      }

      // Group 1: Base administrative boundaries and geographic context
      map.addLayer({ id: "national-state-fill", type: "fill", source: "states", paint: { "fill-color": "#cf4c3f", "fill-opacity": 0.035 } });
      map.addLayer({ id: "national-state-line", type: "line", source: "states", paint: { "line-color": "#24485a", "line-width": 1.15 } });
      map.addLayer({ id: "national-state-label", type: "symbol", source: "states", layout: { "text-field": ["get", "stateName"], "text-size": 9, "text-allow-overlap": false }, paint: { "text-color": "#153847", "text-halo-color": "#ffffff", "text-halo-width": 1.1 } });
      map.addLayer({ id: "district-fill", type: "fill", source: "districts", paint: { "fill-color": "transparent" } });
      map.addLayer({ id: "district-line", type: "line", source: "districts", paint: { "line-color": "#64748b", "line-width": 0.85, "line-opacity": 0.45 } });
      map.addLayer({ minzoom: 6.5, maxzoom: 11, id: "district-label", type: "symbol", source: "districts", layout: { "text-field": ["coalesce", ["get", "districtName"], ["get", "name"], ""], "text-size": 10, "text-allow-overlap": false }, paint: { "text-color": "#cbd5e1", "text-halo-color": "#0b1d28", "text-halo-width": 2.2 } });
      map.addLayer({ id: "boundary-line", type: "line", source: "boundary", paint: { "line-color": "#a8d4b0", "line-width": 1.35, "line-dasharray": [3, 2] } });
      map.addLayer({ id: "selected-location-fill", type: "fill", source: "selected-location", paint: { "fill-color": "transparent", "fill-opacity": 0 } });
      map.addLayer({ id: "selected-location-line", type: "line", source: "selected-location", paint: { "line-color": "#f8fafc", "line-width": 2.0, "line-opacity": 0.85, "line-dasharray": [4, 2] } });

      // Group 2: Macro weather & Sensitivity overlays (underneath assessment zones)
      map.addLayer({ id: "national-weather-fill", type: "fill", source: "weather", paint: { "fill-color": ["interpolate", ["linear"], ["coalesce", ["get", "temperatureC"], 0], 10, "#5ba96a", 22, "#d1cf50", 30, "#f68f37", 38, "#c83f36"], "fill-opacity": 0.34 } });
      map.addLayer({ id: "national-weather-line", type: "line", source: "weather", paint: { "line-color": "#ffffff", "line-opacity": 0.65, "line-width": 0.6 } });
      map.addLayer({ id: "national-wind-symbol", type: "symbol", source: "weather", layout: { "text-field": "↟", "text-size": 13, "text-rotate": ["coalesce", ["get", "windDirectionDegrees"], 0] }, paint: { "text-color": "#133e59", "text-halo-color": "#ffffff", "text-halo-width": 1 } });
      (["earthquake", "landslide", "flood"] as const).forEach(kind => {
        const hazard = `${kind[0].toUpperCase()}${kind.slice(1)} sensitivity`;
        const color = kind === "earthquake" ? "#8b3f72" : kind === "landslide" ? "#a76932" : "#0ea5e9";
        map.addLayer({ id: `national-sensitivity-${kind}-fill`, type: "fill", source: "sensitivity", filter: ["==", ["get", "hazard"], hazard], paint: { "fill-color": color, "fill-opacity": kind === "flood" ? 0 : 0.12 } });
        map.addLayer({ id: `national-sensitivity-${kind}-line`, type: "line", source: "sensitivity", filter: ["==", ["get", "hazard"], hazard], paint: { "line-color": color, "line-width": 1.25, "line-dasharray": [3, 2] } });
      });

      // Group 3: Macro authoritative hazard background fills
      map.addLayer({ id: "hazard-seismic-fill", type: "fill", source: "hazard-seismic", paint: { "fill-color": ["match", ["get", "zone"], "ZONE_V", "#9c27b0", "ZONE_IV", "#e91e63", "#ff9800"], "fill-opacity": 0.16 } });
      map.addLayer({ id: "hazard-seismic-line", type: "line", source: "hazard-seismic", paint: { "line-color": "#ab47bc", "line-width": 1.15 } });
      map.addLayer({ minzoom: 5.5, maxzoom: 8.5, id: "hazard-seismic-label", type: "symbol", source: "hazard-seismic", layout: { "text-field": ["concat", "BIS IS 1893 SEISMIC ", ["get", "zone"]], "text-size": 9.5, "text-allow-overlap": false }, paint: { "text-color": "#86198f", "text-halo-color": "#ffffff", "text-halo-width": 1.6 } });
      
      // Actual authoritative CWC / riverine flood inundation corridor
      // Fill transparent to eliminate blue shade/wash; clean boundary stroke
      map.addLayer({ id: "hazard-floodplain-fill", type: "fill", source: "hazard-floodplains", paint: { "fill-color": "transparent", "fill-opacity": 0 } });
      map.addLayer({ id: "hazard-floodplain-line", type: "line", source: "hazard-floodplains", paint: { "line-color": "#38bdf8", "line-width": 1.2, "line-opacity": 0.45, "line-dasharray": [4, 2] } });
      map.addLayer({ minzoom: 7, id: "hazard-floodplain-label", type: "symbol", source: "hazard-floodplains", layout: { "text-field": ["concat", "HISTORICAL FLOODPLAIN (NRSC): ", ["get", "name"]], "text-size": 8.5, "text-offset": [0, 1.2], "text-anchor": "top", "text-allow-overlap": false }, paint: { "text-color": "#0369a1", "text-halo-color": "#ffffff", "text-halo-width": 1.6 } });
      map.addLayer({ id: "hazard-fill", type: "fill", source: "hazards", layout: { "visibility": "none" }, filter: ["!=", ["get", "type"], "Landslide"], paint: { "fill-color": ["match", ["get", "level"], "Critical", "#d9534f", "High", "#e58b3a", "Moderate", "#edc856", "#e58b3a"], "fill-opacity": 0.2 } });
      map.addLayer({ id: "hazard-line", type: "line", source: "hazards", layout: { "visibility": "none" }, filter: ["!=", ["get", "type"], "Landslide"], paint: { "line-color": "#bc7041", "line-width": 1.2 } });
      map.addLayer({ id: "landslide-fill", type: "fill", source: "hazards", layout: { "visibility": "none" }, filter: ["==", ["get", "type"], "Landslide"], paint: { "fill-color": "#bd3034", "fill-opacity": 0.2 } });
      map.addLayer({ id: "landslide-line", type: "line", source: "hazards", layout: { "visibility": "none" }, filter: ["==", ["get", "type"], "Landslide"], paint: { "line-color": "#984b2d", "line-width": 1.2 } });

      // Group 4: PS191 ASSESSMENT ZONE DISTRICT POLYGONS (Administrative screening context)
      // Subtle tint so satellite geography remains clearly visible underneath
      // Note: GREEN classification on district polygons is suppressed to avoid misleading "safe zone" polygons
      map.addLayer({ id: "hazard-redzone-fill", type: "fill", source: "hazard-redzones", filter: ["!=", ["get", "classification"], "GREEN"], paint: { "fill-color": ["match", ["get", "classification"], "RED", "#dc2626", "ORANGE", "#ea580c", "YELLOW", "#eab308", "rgba(0,0,0,0)"], "fill-opacity": 0.12 } });
      map.addLayer({ id: "hazard-redzone-line", type: "line", source: "hazard-redzones", filter: ["!=", ["get", "classification"], "GREEN"], paint: { "line-color": ["match", ["get", "classification"], "RED", "#dc2626", "ORANGE", "#ea580c", "YELLOW", "#eab308", "rgba(0,0,0,0)"], "line-width": 2.2 } });
      map.addLayer({ id: "hazard-redzone-label", type: "symbol", source: "hazard-redzones", filter: ["!=", ["get", "classification"], "GREEN"], layout: { "text-field": ["concat", ["get", "areaName"], " [", ["get", "classification"], " SCREENING]"], "text-size": 10.5, "text-offset": [0, 0], "text-anchor": "center", "text-allow-overlap": false }, paint: { "text-color": ["match", ["get", "classification"], "RED", "#ffffff", "ORANGE", "#ffffff", "#ffffff"], "text-halo-color": ["match", ["get", "classification"], "RED", "#7f1d1d", "ORANGE", "#7c2d12", "#1e293b"], "text-halo-width": 2.4 } });

      // Group 5: Linear hazards and background roads
      map.addLayer({ id: "roads", type: "line", source: "roads", layout: { "visibility": "none" }, paint: { "line-color": "#f3f7ef", "line-width": 1.35, "line-opacity": 0.82, "line-dasharray": [2.5, 2.5] } });
      map.addLayer({ id: "hazard-erosion-line", type: "line", source: "hazard-erosion", paint: { "line-color": "#d81b60", "line-width": 2.2, "line-dasharray": [2, 2] } });
      map.addLayer({ id: "hazard-cyclone-line", type: "line", source: "hazard-cyclones", paint: { "line-color": "#00897b", "line-width": 2.0, "line-dasharray": [3, 2] } });
      map.addLayer({ id: "hazard-cyclone-label", type: "symbol", source: "hazard-cyclones", layout: { "text-field": ["concat", "CYCLONE TRACK: ", ["get", "name"]], "text-size": 8.5, "text-allow-overlap": false }, paint: { "text-color": "#004d40", "text-halo-color": "#ffffff", "text-halo-width": 1.2 } });

      // Group 6: Point features & facilities & infrastructure (underneath evacuation route) - Decluttered with minzoom
      map.addLayer({ minzoom: 5, id: "hazard-cwc-circle", type: "circle", source: "hazard-cwc", paint: { "circle-radius": 5.5, "circle-color": "#00acc1", "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5 } });
      map.addLayer({ minzoom: 8, id: "hazard-cwc-label", type: "symbol", source: "hazard-cwc", layout: { "text-field": ["concat", "CWC GAUGE: ", ["get", "name"]], "text-size": 8.5, "text-offset": [0, 1.2], "text-allow-overlap": false }, paint: { "text-color": "#006064", "text-halo-color": "#ffffff", "text-halo-width": 1.2 } });
      map.addLayer({ minzoom: 5.5, id: "hazard-landslide-circle", type: "circle", source: "hazard-landslides", paint: { "circle-radius": 6.5, "circle-color": "#e53935", "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.8 } });
      map.addLayer({ minzoom: 8.5, id: "hazard-landslide-label", type: "symbol", source: "hazard-landslides", layout: { "text-field": ["concat", "OBSERVED LANDSLIDE: ", ["get", "name"]], "text-size": 8.5, "text-offset": [0, 1.2], "text-allow-overlap": false }, paint: { "text-color": "#b71c1c", "text-halo-color": "#ffffff", "text-halo-width": 1.2 } });
      map.addLayer({ minzoom: 5, id: "hazard-habitation-circle", type: "circle", source: "hazard-habitations", paint: { "circle-radius": 5.5, "circle-color": "#fb8c00", "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.2 } });
      map.addLayer({ minzoom: 8, id: "hazard-habitation-label", type: "symbol", source: "hazard-habitations", layout: { "text-field": ["get", "name"], "text-size": 8.5, "text-offset": [0, 1.2], "text-allow-overlap": false }, paint: { "text-color": "#e65100", "text-halo-color": "#ffffff", "text-halo-width": 1 } });
      
      // Evacuation Shelters & Relief Centres (excluding hospitals)
      map.addLayer({ minzoom: 6, id: "hazard-facility-circle", type: "circle", source: "hazard-facilities", filter: ["!=", ["get", "role"], "HOSPITAL_MEDICAL_SUPPORT"], paint: { "circle-radius": 6.5, "circle-color": ["match", ["get", "suitability"], "PREFERRED", "#15803d", "CONDITIONAL", "#ea580c", "UNSUITABLE", "#b91c1c", "#475569"], "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } });
      map.addLayer({ minzoom: 9, id: "hazard-facility-label", type: "symbol", source: "hazard-facilities", filter: ["!=", ["get", "role"], "HOSPITAL_MEDICAL_SUPPORT"], layout: { "text-field": ["get", "name"], "text-size": 8.5, "text-offset": [0, 1.25], "text-anchor": "top" }, paint: { "text-color": "#1e3a8a", "text-halo-color": "#ffffff", "text-halo-width": 1.4 } });

      // Hospitals / Medical Support (controlled by layers.hospitals, default off)
      map.addLayer({ minzoom: 6.5, id: "hazard-hospital-circle", type: "circle", source: "hazard-facilities", filter: ["==", ["get", "role"], "HOSPITAL_MEDICAL_SUPPORT"], paint: { "circle-radius": 6.0, "circle-color": "#0284c7", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } });
      map.addLayer({ minzoom: 9.5, id: "hazard-hospital-label", type: "symbol", source: "hazard-facilities", filter: ["==", ["get", "role"], "HOSPITAL_MEDICAL_SUPPORT"], layout: { "text-field": ["concat", "🏥 ", ["get", "name"]], "text-size": 8.5, "text-offset": [0, 1.25], "text-anchor": "top" }, paint: { "text-color": "#0369a1", "text-halo-color": "#ffffff", "text-halo-width": 1.4 } });

      map.addLayer({ id: "infrastructure-points", type: "circle", source: "infrastructure", paint: { "circle-radius": 6, "circle-color": "#163e5b", "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5 } });
      map.addLayer({ id: "population-points", type: "circle", source: "areas", paint: { "circle-radius": ["interpolate", ["linear"], ["get", "populationDensity"], 800, 5, 2200, 10, 5000, 17], "circle-color": ["get", "markerColor"], "circle-opacity": 0.78, "circle-stroke-color": "#f7fff5", "circle-stroke-width": 1.2 } });
      map.addLayer({ id: "selected-area-ring", type: "circle", source: "selected-area", paint: { "circle-radius": 15, "circle-color": "#ffffff", "circle-opacity": 0.18, "circle-stroke-color": "#ffffff", "circle-stroke-width": 2.2 } });
      map.addLayer({ id: "selected-area-core", type: "circle", source: "selected-area", paint: { "circle-radius": 7, "circle-color": "#ff4a4f", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2.2 } });
      map.addLayer({ id: "assessment-labels", type: "symbol", source: "areas", layout: { "text-field": ["get", "name"], "text-size": 10, "text-offset": [0, 1.35], "text-anchor": "top" }, paint: { "text-color": "#ffffff", "text-halo-color": "#10232a", "text-halo-width": 1.4, "text-opacity": 0.92 } });
      map.addLayer({ id: "active-marker", type: "circle", source: "active-marker", paint: { "circle-radius": 9, "circle-color": ["coalesce", ["get", "markerColor"], "#1d788d"], "circle-stroke-color": "#ffffff", "circle-stroke-width": 2.3 } });
      map.addLayer({
        id: "active-marker-label",
        type: "symbol",
        source: "active-marker",
        layout: {
          "text-field": [
            "concat",
            "📍 ", ["get", "name"], "\n[", ["get", "categoryLabel"], "]\n",
            ["get", "coordinatesFormatted"]
          ],
          "text-size": 10.5,
          "text-offset": [0, -1.9],
          "text-anchor": "bottom",
          "text-justify": "center",
          "text-line-height": 1.25
        },
        paint: {
          "text-color": "#ffffff",
          "text-halo-color": "#0b1d28",
          "text-halo-width": 3.2
        }
      });

      // ── Group 7: GOOGLE MAPS NAVIGATION ROAD LINE (RED ZONE ➔ GREEN ZONE) ───────
      // Layer A: Universal corridor baseline — ONLY rendered when isRoadRoute === true
      map.addLayer({
        id: "relocation-corridor-base",
        type: "line",
        source: "relocation-route",
        filter: ["==", ["get", "isRoadRoute"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#0c4a6e", "line-width": 6.5, "line-opacity": 0.82, "line-dasharray": [4, 3] }
      });
      map.addLayer({
        id: "relocation-corridor-line",
        type: "line",
        source: "relocation-route",
        filter: ["==", ["get", "isRoadRoute"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#38bdf8", "line-width": 3.5, "line-opacity": 0.88, "line-dasharray": [4, 3] }
      });

      // Layer B: High-fidelity road rendering only when isRoadRoute=true
      // Multi-layer: ambient glow + deep casing + vibrant navigation blue core + animated pulse
      map.addLayer({
        id: "relocation-route-glow",
        type: "line",
        source: "relocation-route",
        filter: ["==", ["get", "isRoadRoute"], true],
        paint: { "line-color": "#2563eb", "line-width": 8.0, "line-opacity": 0.25, "line-blur": 1.5 }
      });
      map.addLayer({
        id: "relocation-route-casing",
        type: "line",
        source: "relocation-route",
        filter: ["==", ["get", "isRoadRoute"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#082f49", "line-width": 7.0, "line-opacity": 0.98 }
      });
      map.addLayer({
        id: "relocation-route-line",
        type: "line",
        source: "relocation-route",
        filter: ["==", ["get", "isRoadRoute"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#38bdf8", "line-width": 4.5, "line-opacity": 1.0 }
      });
      map.addLayer({
        id: "relocation-route-pulse",
        type: "line",
        source: "relocation-route",
        filter: ["==", ["get", "isRoadRoute"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#ffffff", "line-width": 2.0, "line-dasharray": [1.5, 3.5], "line-opacity": 0.95 }
      });
      // Floating Google Maps ETA badge pinned directly on the roadway route
      map.addLayer({
        id: "relocation-midpoint-label",
        type: "symbol",
        source: "relocation-midpoint",
        layout: {
          "text-field": ["get", "label"],
          "text-size": 11.5,
          "text-offset": [0, -1.0],
          "text-anchor": "bottom",
          "text-justify": "center"
        },
        paint: {
          "text-color": "#ffffff",
          "text-halo-color": "#0284c7",
          "text-halo-width": 3.5
        }
      });

      // ── Group 8: RED ZONE ORIGIN & SAFE / CANDIDATE DESTINATION MARKERS ─────────
      // Red Zone Origin Radar Halo & Marker
      map.addLayer({
        id: "relocation-origin-halo",
        type: "circle",
        source: "relocation-origin",
        paint: { "circle-radius": 19, "circle-color": "#ef4444", "circle-opacity": 0.28, "circle-stroke-color": "#dc2626", "circle-stroke-width": 2.0 }
      });
      map.addLayer({
        id: "relocation-origin-marker",
        type: "circle",
        source: "relocation-origin",
        paint: { "circle-radius": 11, "circle-color": "#dc2626", "circle-stroke-color": "#ffffff", "circle-stroke-width": 3.2 }
      });
      map.addLayer({
        id: "relocation-origin-label",
        type: "symbol",
        source: "relocation-origin",
        layout: {
          "text-field": [
            "concat",
            ["case", ["==", ["get", "exposureLevel"], "ORANGE"], "📍 ORANGE ZONE ORIGIN\n", "📍 RED ZONE ORIGIN\n"],
            ["get", "name"],
            "\n[",
            ["get", "exposureLevel"],
            " EXPOSURE]"
          ],
          "text-size": 11,
          "text-offset": [0, -2.0],
          "text-anchor": "bottom",
          "text-justify": "center",
          "text-line-height": 1.25
        },
        paint: { "text-color": "#ffffff", "text-halo-color": "#7f1d1d", "text-halo-width": 3.2 }
      });

      // Destination Radar Halo & Marker — Color and label reflect verified safety
      map.addLayer({
        id: "relocation-destination-halo",
        type: "circle",
        source: "relocation-destination",
        paint: {
          "circle-radius": 20,
          "circle-color": ["match", ["get", "safetyStatus"], "SAFE", "#22c55e", "CONDITIONAL", "#ea580c", "UNSAFE", "#ef4444", "#f59e0b"],
          "circle-opacity": 0.28,
          "circle-stroke-color": ["match", ["get", "safetyStatus"], "SAFE", "#16a34a", "CONDITIONAL", "#c2410c", "UNSAFE", "#dc2626", "#d97706"],
          "circle-stroke-width": 2.0
        }
      });
      map.addLayer({
        id: "relocation-route-destination",
        type: "circle",
        source: "relocation-destination",
        paint: {
          "circle-radius": 12,
          "circle-color": ["match", ["get", "safetyStatus"], "SAFE", "#16a34a", "CONDITIONAL", "#ea580c", "UNSAFE", "#dc2626", "#f59e0b"],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 3.5
        }
      });
      map.addLayer({
        id: "relocation-destination-label",
        type: "symbol",
        source: "relocation-destination",
        layout: {
          "text-field": [
            "concat",
            ["match", ["get", "safetyStatus"],
              "SAFE", "🟢 VERIFIED SAFE DESTINATION\n",
              "CONDITIONAL", "🟠 CONDITIONAL DESTINATION\n",
              "UNSAFE", "🔴 REJECTED DESTINATION (HAZARD CONFLICT)\n",
              "🟡 CANDIDATE DESTINATION (SAFETY UNKNOWN)\n"
            ],
            ["get", "name"],
            "\n[", ["get", "capacityNote"], "]"
          ],
          "text-size": 11,
          "text-offset": [0, 2.0],
          "text-anchor": "top",
          "text-justify": "center",
          "text-line-height": 1.25
        },
        paint: {
          "text-color": "#ffffff",
          "text-halo-color": ["match", ["get", "safetyStatus"],
            "SAFE", "#14532d",
            "CONDITIONAL", "#7c2d12",
            "UNSAFE", "#7f1d1d",
            "#78350f"
          ],
          "text-halo-width": 3.2
        }
      });

      // Simulation moving vehicle layers
      map.addLayer({
        id: "relocation-sim-halo",
        type: "circle",
        source: "relocation-sim",
        paint: { "circle-radius": 17, "circle-color": "#38bdf8", "circle-opacity": 0.4, "circle-stroke-color": "#0284c7", "circle-stroke-width": 2.0 }
      });
      map.addLayer({
        id: "relocation-sim-vehicle",
        type: "circle",
        source: "relocation-sim",
        paint: { "circle-radius": 9.5, "circle-color": "#0284c7", "circle-stroke-color": "#ffffff", "circle-stroke-width": 3.0 }
      });
      map.addLayer({
        id: "relocation-sim-label",
        type: "symbol",
        source: "relocation-sim",
        layout: {
          "text-field": ["concat", "🚗 EVACUATION • ", ["get", "progress"]],
          "text-size": 9.5,
          "text-offset": [0, -1.8],
          "text-anchor": "bottom"
        },
        paint: { "text-color": "#ffffff", "text-halo-color": "#0369a1", "text-halo-width": 2.6 }
      });

      // Click handlers
      map.on("click", "population-points", event => {
        const feat = event.features?.[0];
        const p = feat?.properties as Record<string, unknown> | undefined;
        const id = p?.id;
        if (typeof id === "string") onSelectRef.current(id);
        const severity = String(p?.hazardSeverity || "").toLowerCase();
        const overallRisk = Number(p?.overallRisk || 0);
        if (severity === "critical" || severity === "high" || overallRisk >= 50) {
          const coords = (feat?.geometry as any)?.coordinates ?? [event.lngLat.lng, event.lngLat.lat];
          activateRouteRef.current({
            name: String(p?.name || "Vulnerable Habitation"),
            latitude: coords[1],
            longitude: coords[0],
            classification: severity === "critical" || overallRisk >= 70 ? "RED" : "ORANGE",
            hazardType: String(p?.primaryHazard || "High Vulnerability Hazard"),
          });
        }
      });

      map.on("click", "hazard-redzone-fill", event => {
        const feat = event.features?.[0];
        if (!feat || !feat.properties) return;
        const p = feat.properties as Record<string, unknown>;
        const name = String(p.areaName || p.areaId || "Assessment Area");
        const classification = String(p.classification || "UNAVAILABLE").toUpperCase();
        const tier = String(p.redZoneTier || "N/A");
        const score = p.score !== undefined ? `${p.score}/100` : "N/A";
        const state = String(p.state || "");
        const district = String(p.district || "");
        let dominantHazardsStr = "None";
        if (p.dominantHazards) { dominantHazardsStr = typeof p.dominantHazards === "string" ? p.dominantHazards : (Array.isArray(p.dominantHazards) ? p.dominantHazards.join(", ") : String(p.dominantHazards)); }

        // When RED or ORANGE zone is clicked, activate Google Maps road navigation route & dropdown!
        if (classification === "RED" || classification === "ORANGE") {
          activateRouteRef.current({
            name,
            latitude: event.lngLat.lat,
            longitude: event.lngLat.lng,
            classification: classification as "RED" | "ORANGE",
            hazardType: dominantHazardsStr !== "None" ? dominantHazardsStr : "Screening Hazard Vulnerability",
          });
          return;
        }

        let triggersStr = "None";
        if (p.deterministicTriggers) { triggersStr = typeof p.deterministicTriggers === "string" ? p.deterministicTriggers : (Array.isArray(p.deterministicTriggers) ? p.deterministicTriggers.join(", ") : String(p.deterministicTriggers)); }
        const resolution = String(p.spatialResolution || "DISTRICT");
        const evidence = String(p.evidenceStatus || "DERIVED");
        const limitations = String(p.limitations || "");
        const badgeColor = classification === "GREEN" ? "#2e7d32" : "#555555";
        const popupHtml = `<div style="font-family:inherit;padding:4px;max-width:280px;color:#1e293b"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px"><strong style="font-size:13px;color:#0f172a">${name}</strong><span style="background:${badgeColor};color:#fff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:4px">${classification}</span></div><div style="font-size:11px;color:#64748b;margin-bottom:6px">${district}, ${state}</div><div style="font-size:11px;display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:6px;background:#f8fafc;padding:6px;border-radius:6px;border:1px solid #e2e8f0"><div><strong>Tier:</strong> ${tier}</div><div><strong>Score:</strong> ${score}</div><div><strong>Status:</strong> ${evidence}</div><div><strong>Resolution:</strong> ${resolution}</div></div>${dominantHazardsStr !== "None" && dominantHazardsStr !== "[]" ? `<div style="font-size:10.5px;margin-bottom:4px"><strong>Hazards:</strong> ${dominantHazardsStr}</div>` : ""}<div style="margin-top:6px;padding:4px 6px;background:#f0fdf4;border-radius:4px;font-size:9px;color:#15803d;font-weight:600">Lower assessed hazard concern</div></div>`;
        new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: "320px" }).setLngLat(event.lngLat).setHTML(popupHtml).addTo(map);
      });
      map.on("mouseenter", "hazard-redzone-fill", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "hazard-redzone-fill", () => { map.getCanvas().style.cursor = ""; });

      // Click handler on hazard habitations (exposed villages/settlements in Red & Orange zones)
      const handleHabitationClick = (event: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
        const feat = event.features?.[0];
        if (!feat || !feat.properties) return;
        const p = feat.properties as Record<string, unknown>;
        const name = String(p.name || "Habitation");
        const exposure = String(p.exposureLevel || "HIGH").toUpperCase();
        const coords = (feat.geometry as any)?.coordinates ?? [event.lngLat.lng, event.lngLat.lat];
        activateRouteRef.current({
          name,
          latitude: coords[1],
          longitude: coords[0],
          classification: exposure === "CRITICAL" ? "RED" : "ORANGE",
          hazardType: String(p.hazardType || "Exposed Habitation Zone"),
        });
      };
      map.on("click", "hazard-habitation-circle", handleHabitationClick);
      map.on("click", "hazard-habitation-label", handleHabitationClick);
      map.on("mouseenter", "hazard-habitation-circle", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "hazard-habitation-circle", () => { map.getCanvas().style.cursor = ""; });
      map.on("click", "hazard-facility-circle", event => {
        const feat = event.features?.[0];
        if (!feat || !feat.properties) return;
        const p = feat.properties as Record<string, unknown>;
        const name = String(p.name || "Evacuation Facility");
        const role = String(p.role || "UNKNOWN").replace(/_/g, " ");
        const suitability = String(p.suitability || "UNKNOWN");
        const tier = String(p.hazardTier || "UNSCREENED");
        const score = p.hazardScore !== null && p.hazardScore !== undefined ? `${p.hazardScore}/100` : "N/A";
        const note = String(p.note || "");
        const source = String(p.source || "OpenStreetMap");
        const badgeColor = suitability === "PREFERRED" ? "#15803d" : suitability === "CONDITIONAL" ? "#ea580c" : suitability === "UNSUITABLE" ? "#b91c1c" : "#64748b";
        const popupHtml = `<div style="font-family:inherit;padding:4px;max-width:280px;color:#1e293b"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px"><strong style="font-size:12px;color:#0f172a">${name}</strong><span style="background:${badgeColor};color:#fff;font-size:9px;font-weight:700;padding:2px 6px;border-radius:4px">${suitability}</span></div><div style="font-size:10.5px;color:#475569;margin-bottom:6px">Role: <strong>${role}</strong></div><div style="font-size:10px;background:#f8fafc;padding:5px;border-radius:6px;border:1px solid #e2e8f0;margin-bottom:6px"><div><strong>Hazard screening:</strong> ${tier} (${score})</div><div><strong>Capacity:</strong> <span style="color:#64748b">UNAVAILABLE from OSM</span></div></div><div style="font-size:9.5px;color:#334155;line-height:1.3;margin-bottom:4px">${note}</div><div style="font-size:8.5px;color:#94a3b8;border-top:1px solid #e2e8f0;padding-top:4px">Source: ${source}</div></div>`;
        new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: "300px" }).setLngLat(event.lngLat).setHTML(popupHtml).addTo(map);
      });
      map.on("mouseenter", "hazard-facility-circle", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "hazard-facility-circle", () => { map.getCanvas().style.cursor = ""; });

      // Hospital Click Handler (Medical support only - not mass evacuation)
      map.on("click", "hazard-hospital-circle", event => {
        const feat = event.features?.[0];
        if (!feat || !feat.properties) return;
        const p = feat.properties as Record<string, unknown>;
        const name = String(p.name || "Medical Facility");
        const source = String(p.source || "OpenStreetMap");
        const popupHtml = `<div style="font-family:inherit;padding:4px;max-width:280px;color:#1e293b"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px"><strong style="font-size:12px;color:#0f172a">🏥 ${name}</strong><span style="background:#0284c7;color:#fff;font-size:9px;font-weight:700;padding:2px 6px;border-radius:4px">MEDICAL SUPPORT</span></div><div style="font-size:10.5px;color:#475569;margin-bottom:6px">Role: <strong>Medical Support & Specialized Care</strong></div><div style="background:#fef2f2;border:1px solid #fecaca;padding:6px;border-radius:6px;margin-bottom:6px;font-size:10px;color:#991b1b;line-height:1.35"><strong>IMPORTANT:</strong> Specialized healthcare facility. <em>Not designated as a general mass-evacuation destination.</em></div><div style="font-size:8.5px;color:#94a3b8;border-top:1px solid #e2e8f0;padding-top:4px">Source: ${source}</div></div>`;
        new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: "300px" }).setLngLat(event.lngLat).setHTML(popupHtml).addTo(map);
      });
      map.on("mouseenter", "hazard-hospital-circle", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "hazard-hospital-circle", () => { map.getCanvas().style.cursor = ""; });

      const showOriginPopup = (event: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
        const feat = event.features?.[0];
        if (!feat || !feat.properties) return;
        const p = feat.properties as Record<string, unknown>;
        const name = String(p.name || "Vulnerable Habitation");
        const exposureLevel = String(p.exposureLevel || "UNKNOWN").toUpperCase();
        const badgeBg = exposureLevel === "CRITICAL" || exposureLevel === "RED" ? "#dc2626" : exposureLevel === "ORANGE" || exposureLevel === "HIGH" ? "#ea580c" : "#64748b";
        const pop = p.population !== null && p.population !== undefined && Number(p.population) > 0 ? Number(p.population).toLocaleString("en-IN") : "Unavailable (Unverified)";
        const popupHtml = `<div style="font-family:inherit;padding:4px 2px;max-width:270px;color:#0f172a"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px"><strong style="font-size:13px;color:#0f172a;font-weight:700">📍 ${name}</strong><span style="background:${badgeBg};color:#fff;font-size:9px;font-weight:700;padding:2px 6px;border-radius:4px;letter-spacing:0.04em">${exposureLevel} ORIGIN</span></div><div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:6px 8px;font-size:11px;margin-bottom:6px;display:grid;gap:4px"><div><span style="color:#64748b">Population:</span> <strong style="color:#1e293b">${pop}</strong></div><div><span style="color:#64748b">Exposure:</span> <strong style="color:${badgeBg}">${exposureLevel}</strong></div></div><div style="font-size:10px;font-weight:600;color:#991b1b;background:#fef2f2;border:1px solid #fecaca;border-radius:4px;padding:4px 6px">⚠️ Vulnerable Origin Habitation — Canonical Screening Active</div></div>`;
        new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: "300px" }).setLngLat(event.lngLat).setHTML(popupHtml).addTo(map);
      };
      map.on("click", "relocation-origin-marker", showOriginPopup);
      map.on("click", "relocation-origin-label", showOriginPopup);
      map.on("mouseenter", "relocation-origin-marker", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "relocation-origin-marker", () => { map.getCanvas().style.cursor = ""; });

      const showDestPopup = (event: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
        const feat = event.features?.[0];
        if (!feat || !feat.properties) return;
        const p = feat.properties as Record<string, unknown>;
        const name = String(p.name || "Evacuation Destination");
        const role = String(p.role || "Emergency Shelter").replace(/_/g, " ");
        const safetyStatus = String(p.safetyStatus || "UNKNOWN").toUpperCase();
        const cap = String(p.capacityNote || "Capacity: UNAVAILABLE (Field Verification Required)");
        const isSafe = safetyStatus === "SAFE";
        const icon = isSafe ? "🟢" : safetyStatus === "CONDITIONAL" ? "🟠" : safetyStatus === "UNSAFE" ? "🔴" : "🟡";
        const badgeColor = isSafe ? "#16a34a" : safetyStatus === "CONDITIONAL" ? "#ea580c" : safetyStatus === "UNSAFE" ? "#dc2626" : "#f59e0b";
        const badgeText = isSafe ? "VERIFIED SAFE DESTINATION" : safetyStatus === "CONDITIONAL" ? "CONDITIONAL DESTINATION" : safetyStatus === "UNSAFE" ? "REJECTED DESTINATION" : "CANDIDATE DESTINATION (SAFETY UNKNOWN)";
        const popupHtml = `<div style="font-family:inherit;padding:4px 2px;max-width:290px;color:#0f172a"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px"><strong style="font-size:13px;color:#0f172a;font-weight:700">${icon} ${name}</strong><span style="background:${badgeColor};color:#fff;font-size:9px;font-weight:700;padding:2px 6px;border-radius:4px;letter-spacing:0.04em">${badgeText}</span></div><div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:6px 8px;font-size:11px;margin-bottom:6px;display:grid;gap:4px"><div><span style="color:#64748b">Role:</span> <strong style="color:#1e293b">${role}</strong></div><div><span style="color:#64748b">Safety Status:</span> <strong style="color:${badgeColor}">${safetyStatus}</strong></div><div><span style="color:#64748b">Capacity:</span> <strong style="color:#1e293b">${cap}</strong></div></div><div style="font-size:10px;font-weight:600;color:${isSafe ? "#166534" : "#92400e"};background:${isSafe ? "#f0fdf4" : "#fffbeb"};border:1px solid ${isSafe ? "#bbf7d0" : "#fef3c7"};border-radius:4px;padding:4px 6px">${isSafe ? "✓ Recommended Safe Evacuation Destination" : "⚠️ Candidate Facility — Field verification of structural integrity and carrying capacity required"}</div></div>`;
        new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: "310px" }).setLngLat(event.lngLat).setHTML(popupHtml).addTo(map);
      };
      map.on("click", "relocation-route-destination", showDestPopup);
      map.on("click", "relocation-destination-label", showDestPopup);
      map.on("mouseenter", "relocation-route-destination", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "relocation-route-destination", () => { map.getCanvas().style.cursor = ""; });

      const showRoutePopup = (event: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
        const feat = event.features?.[0];
        if (!feat || !feat.properties) return;
        const p = feat.properties as Record<string, unknown>;
        const dist = p.distanceKm !== null && p.distanceKm !== undefined ? `${p.distanceKm} km` : "Unavailable";
        const mins = p.travelTimeMinutes !== null && p.travelTimeMinutes !== undefined ? `~${p.travelTimeMinutes} min` : "Estimated driving time unavailable";
        const popupHtml = `<div style="font-family:inherit;padding:4px 2px;max-width:260px;color:#0f172a"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px"><strong style="font-size:12px;color:#0f172a;font-weight:700">🛣️ ROADWAY NAVIGATION</strong><span style="background:#0284c7;color:#fff;font-size:9px;font-weight:700;padding:2px 6px;border-radius:4px">OSRM</span></div><div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:6px 8px;font-size:11px;display:grid;gap:4px"><div><span style="color:#64748b">Route:</span> <strong style="color:#0f172a">Red Zone ➔ Green Zone</strong></div><div><span style="color:#64748b">Driving distance:</span> <strong style="color:#0f172a">${dist}</strong></div><div><span style="color:#64748b">Estimated travel time:</span> <strong style="color:#0284c7">${mins}</strong></div></div><div style="font-size:9px;color:#64748b;margin-top:6px;padding-top:4px;border-top:1px solid #e2e8f0">Exact roadway connectivity line via OpenStreetMap / OSRM</div></div>`;
        new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: "300px" }).setLngLat(event.lngLat).setHTML(popupHtml).addTo(map);
      };
      map.on("click", "relocation-route-line", showRoutePopup);
      map.on("click", "relocation-route-casing", showRoutePopup);
      map.on("mouseenter", "relocation-route-line", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "relocation-route-line", () => { map.getCanvas().style.cursor = ""; });
      map.on("mouseenter", "relocation-route-casing", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "relocation-route-casing", () => { map.getCanvas().style.cursor = ""; });

      // Active selected-location marker click handler (Canonical ResQ Decision)
      map.on("click", "active-marker", event => {
        const feat = event.features?.[0];
        if (!feat || !feat.properties) return;
        const p = feat.properties as Record<string, unknown>;
        const name = String(p.name || "Selected Location");
        const hazardTier = String(p.hazardTier || "UNAVAILABLE");
        const hazardScore = p.hazardScore !== undefined && p.hazardScore !== null ? `${p.hazardScore}/100` : "Unavailable";
        const priority = String(p.priority || "UNAVAILABLE");
        const hazard = String(p.primaryHazard || "UNAVAILABLE");
        const decId = p.decisionId ? String(p.decisionId) : null;
        const color = hazardTier === "RED" ? "#dc2626" : hazardTier === "ORANGE" ? "#ea580c" : hazardTier === "GREEN" ? "#16a34a" : "#475569";
        const popupHtml = `<div style="font-family:inherit;padding:4px 2px;max-width:290px;color:#0f172a"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px"><strong style="font-size:13px;color:#0f172a;font-weight:700">📍 ${name}</strong><span style="background:${color};color:#fff;font-size:9px;font-weight:700;padding:2px 6px;border-radius:4px">${hazardTier} (${hazardScore})</span></div><div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:6px 8px;font-size:11px;margin-bottom:6px;display:grid;gap:4px"><div><span style="color:#64748b">Primary Hazard:</span> <strong style="color:#0f172a">${hazard}</strong></div><div><span style="color:#64748b">Response Priority:</span> <strong style="color:#334155">${priority}</strong></div>${decId ? `<div><span style="color:#64748b">Canonical Decision:</span> <strong style="color:#0284c7;font-size:10px">${decId}</strong></div>` : ""}</div><div style="font-size:9.5px;color:#475569">Single canonical ResQ Decision Context — Map and Decision synchronized.</div></div>`;
        new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: "300px" }).setLngLat(event.lngLat).setHTML(popupHtml).addTo(map);
      });
      map.on("mouseenter", "active-marker", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "active-marker", () => { map.getCanvas().style.cursor = ""; });

      // Apply initial layer visibility and fly to active location if any
      applyLayers(map, layers, opacity, baseStyle);
      if (data.activeLocation?.location.boundingBox) {
        const [south, west, north, east] = data.activeLocation.location.boundingBox;
        map.fitBounds([[west, south], [east, north]], { padding: 56, maxZoom: initialZoom, duration: 0 });
      }

      mapReadyRef.current = true;
    });

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      mapReadyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally empty — map mounts once per DOM container

  // ── Update GeoJSON sources when data/selectedId changes ───────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !sources) return;
    const doUpdate = () => {
      safeSetData(map, "areas", sources.areas);
      safeSetData(map, "selected-area", sources.selectedArea);
      safeSetData(map, "relocation-route", sources.relocationRoute);
      safeSetData(map, "relocation-midpoint", sources.relocationMidpoint);
      safeSetData(map, "relocation-destination", sources.relocationDestination);
      safeSetData(map, "relocation-origin", sources.relocationOrigin);
      safeSetData(map, "relocation-sim", sources.relocationSim);
      safeSetData(map, "active-marker", sources.activeMarker);
      safeSetData(map, "hazards", sources.hazards);
      safeSetData(map, "roads", sources.roads);
      safeSetData(map, "infrastructure", sources.infrastructure);
      safeSetData(map, "boundary", sources.boundary);
      safeSetData(map, "districts", sources.districts);
      safeSetData(map, "environmental", sources.environmental);
      safeSetData(map, "selected-location", sources.selectedLocation);
      safeSetData(map, "states", sources.states);
      safeSetData(map, "weather", sources.weather);
      safeSetData(map, "geology", sources.geology);
      safeSetData(map, "sensitivity", sources.sensitivity);
      safeSetData(map, "hazard-seismic", sources.hazardSeismic);
      safeSetData(map, "hazard-cwc", sources.hazardCwc);
      safeSetData(map, "hazard-landslides", sources.hazardLandslides);
      safeSetData(map, "hazard-cyclones", sources.hazardCyclones);
      safeSetData(map, "hazard-floodplains", sources.hazardFloodplains);
      safeSetData(map, "hazard-erosion", sources.hazardErosion);
      safeSetData(map, "hazard-habitations", sources.hazardHabitations);
      safeSetData(map, "hazard-facilities", sources.hazardFacilities);
      safeSetData(map, "hazard-redzones", sources.hazardClassification);
      applyLayers(map, layers, opacity, baseStyle);
    };
    if (map.isStyleLoaded()) {
      doUpdate();
    } else {
      map.once("load", doUpdate);
    }
  }, [sources, layers, opacity, baseStyle]);

  // ── Update layer visibility / opacity / base style ────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    applyLayers(map, layers, opacity, baseStyle);
  }, [layers, opacity, baseStyle]);

  // ── Fly to new active location ────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    const location = data?.activeLocation?.location;
    if (!map) return;
    const doFly = () => {
      if (!mapRef.current) return;
      if (location?.boundingBox) {
        const [south, west, north, east] = location.boundingBox;
        if (Math.abs(north - south) > 0.001 && Math.abs(east - west) > 0.001) {
          map.fitBounds([[west, south], [east, north]], { padding: 56, maxZoom: activeZoom(location), duration: 720 });
          return;
        }
      }
      if (location) {
        map.flyTo({ center: [location.longitude, location.latitude], zoom: activeZoom(location), duration: 720, essential: true });
      } else if (data?.center) {
        map.flyTo({ center: data.center, zoom: zoomOverride ?? 6.8, duration: 720, essential: true });
      }
    };
    if (map.isStyleLoaded()) {
      doFly();
    } else {
      map.once("load", doFly);
    }
  }, [data?.activeLocation?.location?.id, data?.activeLocation?.location?.latitude, data?.activeLocation?.location?.longitude, data?.center?.[0], data?.center?.[1]]);

  // ── Simulation animation loop ─────────────────────────────────────────────
  useEffect(() => {
    if (!isSimulating || !activeNavigation?.coordinates || activeNavigation.coordinates.length < 2) {
      return;
    }
    const coords = activeNavigation.coordinates;
    const interval = setInterval(() => {
      setSimIndex((prev) => {
        const next = prev + 1;
        if (next >= coords.length) {
          setIsSimulating(false);
          return 0;
        }
        return next;
      });
    }, 220);
    return () => clearInterval(interval);
  }, [isSimulating, activeNavigation?.coordinates]);

  const fitNavigationRoute = useCallback(() => {
    const map = mapRef.current;
    if (!map || !currentNav || currentNav.coordinates.length < 2) return;
    const coords = currentNav.coordinates;
    let minLon = coords[0][0], maxLon = coords[0][0];
    let minLat = coords[0][1], maxLat = coords[0][1];
    for (const [lon, lat] of coords) {
      minLon = Math.min(minLon, lon);
      maxLon = Math.max(maxLon, lon);
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
    }
    map.fitBounds([[minLon, minLat], [maxLon, maxLat]], {
      padding: { top: 120, bottom: 90, left: 80, right: 80 },
      duration: 850,
    });
  }, [currentNav]);

  useEffect(() => {
    const handleCustomRoute = (event: Event) => {
      const custom = event as CustomEvent;
      if (custom.detail && custom.detail.latitude && custom.detail.longitude) {
        activateRouteForZone(custom.detail);
      }
    };
    window.addEventListener("akashvani:show-zone-route", handleCustomRoute);
    (window as any).__triggerZoneRoute = (origin: any) => activateRouteForZone(origin);
    return () => {
      window.removeEventListener("akashvani:show-zone-route", handleCustomRoute);
      delete (window as any).__triggerZoneRoute;
    };
  }, [activateRouteForZone]);

  const changeZoom = useCallback((delta: number) => {
    const map = mapRef.current;
    if (map) map.zoomTo(clampMapZoom((map.getZoom() ?? zoom) + delta), { duration: 250 });
  }, [zoom]);

  return (
    <div className={cn("relative overflow-hidden bg-[#07141b]", className)}>
      <div
        ref={containerRef}
        data-testid="india-gis-map"
        data-map-mode={data?.nationwide ? "nationwide" : "selected-location"}
        data-active-layers={Object.entries(layers).filter(([, enabled]) => enabled).map(([key]) => key).join(",")}
        data-map-max-zoom={MAP_MAX_ZOOM}
        className="absolute inset-0 h-full w-full"
        style={{ position: "absolute", inset: 0 }}
        aria-label="Interactive India GIS map"
      />

      {/* 2D / 3D Mode Toggle & Zoom Controls */}
      <div className="absolute right-4 top-4 z-20 flex flex-col gap-2">
        <div className="flex overflow-hidden rounded-xl border border-[#395460] bg-[#0b202a]/95 shadow-2xl backdrop-blur p-0.5">
          <Button
            size="sm"
            onClick={toggle3D}
            data-testid="map-terrain-3d-toggle"
            className={cn(
              "h-8 px-2.5 text-xs font-black rounded-lg transition-all gap-1.5",
              is3D
                ? "bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-lg shadow-emerald-900/50"
                : "bg-transparent text-[#94a3b8] hover:text-white hover:bg-[#153440]"
            )}
            title={is3D ? "Switch to 2D Top-Down View" : "Switch to 3D Real Elevation Terrain"}
          >
            <Layers className="h-3.5 w-3.5" />
            {is3D ? "3D TERRAIN" : "2D FLAT"}
          </Button>
        </div>

        {/* Zoom controls */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-[#395460] bg-[#0b202a]/95 shadow-2xl backdrop-blur">
          <Button
            variant="ghost"
            className="h-9 w-full rounded-none rounded-t-xl border-b border-[#2b4651] text-[#d8e9ed] hover:bg-[#153440] hover:text-white transition-colors flex items-center justify-center p-0 cursor-pointer focus-visible:ring-0 focus-visible:outline-none"
            aria-label="Zoom in"
            onClick={() => changeZoom(1)}
          >
            <Plus className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            className="h-9 w-full rounded-none border-b border-[#2b4651] text-[#d8e9ed] hover:bg-[#153440] hover:text-white transition-colors flex items-center justify-center p-0 cursor-pointer focus-visible:ring-0 focus-visible:outline-none"
            aria-label="Zoom out"
            onClick={() => changeZoom(-1)}
          >
            <Minus className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            className="h-9 w-full rounded-none border-b border-[#2b4651] text-[#d8e9ed] hover:bg-[#153440] hover:text-white transition-colors flex items-center justify-center p-0 cursor-pointer focus-visible:ring-0 focus-visible:outline-none"
            aria-label="Reset map view"
            onClick={() => mapRef.current?.flyTo({ center: data?.center, zoom: clampMapZoom(zoom), duration: 650 })}
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            className="h-9 w-full rounded-none rounded-b-xl text-[#d8e9ed] hover:bg-[#153440] hover:text-white transition-colors flex items-center justify-center p-0 cursor-pointer focus-visible:ring-0 focus-visible:outline-none"
            aria-label="Toggle fullscreen map"
            onClick={() => containerRef.current?.requestFullscreen()}
          >
            <Expand className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {terrain3dError && (
        <div data-testid="terrain-3d-error-banner" className="absolute top-24 right-4 z-30 flex items-center gap-2 rounded-xl border border-amber-500/50 bg-[#1e1709]/95 px-3 py-2 text-xs font-medium text-amber-200 shadow-xl backdrop-blur max-w-xs">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
          <span>{terrain3dError}</span>
          <button onClick={() => setTerrain3dError(null)} className="ml-auto text-amber-400 hover:text-amber-100">&times;</button>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-4 right-4 z-10 flex items-center gap-1.5 rounded-lg border border-[#415c67] bg-[#081720]/90 px-2.5 py-1.5 text-[10px] font-medium text-[#b4c9ce] shadow-lg backdrop-blur"><MapIcon className="h-3.5 w-3.5 text-[#77cc81]" /> Satellite imagery · Esri</div>
      {data?.activeLocation?.location.boundary && <div data-testid="map-boundary-status" className="pointer-events-none absolute bottom-14 left-4 z-10 rounded-lg border border-[#415c67] bg-[#081720]/90 px-2.5 py-1.5 text-[10px] font-semibold text-[#c6dadd]">Boundary rendered · {data.activeLocation.location.name} state extent</div>}
      <div className="pointer-events-none absolute bottom-4 left-4 z-10 flex items-center gap-1.5 rounded-lg border border-[#415c67] bg-[#081720]/90 px-2.5 py-1.5 text-[10px] font-bold tracking-[0.08em] text-[#add7b0] shadow-lg backdrop-blur"><Crosshair className="h-3.5 w-3.5" /> INDIA LOCATION CONTEXT</div>


      {/* ── COMPACT MAP NAVIGATION DROPDOWN (PHASE 18) ─── */}
      {currentNav && (
        <div data-testid="safest-road-control-wrapper" className="absolute top-4 left-4 z-30 flex flex-col items-start gap-1.5 max-w-[360px]">
          {/* Compact Trigger Button */}
          <button
            data-testid="safest-road-toggle-btn"
            onClick={() => setIsNavDropdownOpen(prev => !prev)}
            aria-expanded={isNavDropdownOpen}
            aria-label="Toggle Navigation Control"
            className={cn(
              "group flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold shadow-2xl backdrop-blur-xl transition-all duration-200 border cursor-pointer",
              isNavDropdownOpen
                ? "bg-[#0b2436] border-cyan-400/70 text-cyan-200 shadow-cyan-950/50"
                : "bg-[#071926]/92 border-[#224458] text-[#d8eaf0] hover:bg-[#0c2c40] hover:border-cyan-500/50 hover:text-white"
            )}
          >
            {/* Paper-plane style navigation icon */}
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-400 group-hover:bg-cyan-500/30">
              <Send className="h-3 w-3 -rotate-45" />
            </div>
            <span className="font-extrabold tracking-wide">Navigate</span>
            {currentNav.isRoadRoute && (currentNav.travelTimeMinutes ?? 0) > 0 ? (
              <span className="rounded px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider bg-emerald-950 border border-emerald-500/40 text-emerald-300">
                ~{currentNav.travelTimeMinutes} min
              </span>
            ) : (
              <span className="rounded px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider bg-slate-800 border border-slate-600/40 text-slate-300">
                Route Unavailable
              </span>
            )}
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-200 text-cyan-400/80", isNavDropdownOpen && "rotate-180")} />
          </button>

          {/* Compact Dropdown Panel */}
          {isNavDropdownOpen && (
            <div
              data-testid="evacuation-route-badge"
              className="w-[340px] overflow-hidden rounded-2xl border border-[#244b63] bg-[#071826]/98 text-[#e2e8f0] shadow-[0_20px_50px_rgba(0,0,0,0.85)] backdrop-blur-2xl transition-all duration-200 animate-in fade-in slide-in-from-top-2"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[#1b384c] bg-gradient-to-r from-[#0a273b] to-[#103750] px-3.5 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Navigation className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                  <span className="text-[11px] font-black tracking-wider uppercase text-cyan-100 truncate">
                    Navigate to:
                  </span>
                </div>
                <button
                  onClick={() => setIsNavDropdownOpen(false)}
                  className="rounded-lg p-1 text-[#94a3b8] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  aria-label="Close dropdown"
                  title="Close"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-3 space-y-2.5">
                {/* Destination Options */}
                <div className="space-y-2 text-xs">
                  {/* Option 1: Selected Hazard Location */}
                  <button
                    onClick={() => {
                      mapRef.current?.flyTo({ center: currentNav.originCoords, zoom: 12, duration: 750 });
                      setIsNavDropdownOpen(false);
                    }}
                    className="w-full flex items-start gap-2 p-2 rounded-xl border border-[#1b3a4d] bg-[#0c2433] hover:bg-[#12364c] hover:border-cyan-500/50 text-left transition-all cursor-pointer"
                  >
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-red-600 text-[8px] font-black text-white">
                      📍
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-white truncate text-[11px]">{currentNav.originLabel}</p>
                      <p className="text-[9px] font-bold text-red-400 uppercase">Selected Hazard Location · Center map</p>
                    </div>
                  </button>

                  {/* Option 2: Safest / Candidate Destination */}
                  <button
                    onClick={() => {
                      mapRef.current?.flyTo({ center: currentNav.destinationCoords, zoom: 12, duration: 750 });
                      setIsNavDropdownOpen(false);
                    }}
                    className="w-full flex items-start gap-2 p-2 rounded-xl border border-[#1b3a4d] bg-[#0c2433] hover:bg-[#12364c] hover:border-emerald-500/50 text-left transition-all cursor-pointer"
                  >
                    <span className={cn(
                      "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-black text-white",
                      currentNav.safetyStatus === "SAFE" ? "bg-emerald-600" : "bg-amber-600"
                    )}>
                      🏁
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-white truncate text-[11px]">{currentNav.destinationLabel}</p>
                      <p className={cn(
                        "text-[9px] font-bold uppercase",
                        currentNav.safetyStatus === "SAFE"
                          ? "text-emerald-400"
                          : currentNav.safetyStatus === "CONDITIONAL"
                          ? "text-amber-400"
                          : currentNav.safetyStatus === "UNSAFE"
                          ? "text-rose-400"
                          : "text-slate-400"
                      )}>
                        {currentNav.safetyStatus === "SAFE"
                          ? "Safest Validated Destination"
                          : currentNav.safetyStatus === "CONDITIONAL"
                          ? "CONDITIONAL Destination (Field Verification)"
                          : currentNav.safetyStatus === "UNSAFE"
                          ? "Rejected Destination (Hazard Conflict)"
                          : "Candidate Destination (Safety Unknown)"} · Center map
                      </p>
                    </div>
                  </button>
                </div>

                {/* Road Routing Status */}
                {currentNav.isRoadRoute && (currentNav.travelTimeMinutes ?? 0) > 0 ? (
                  <div className="border-t border-[#163142] pt-2.5 space-y-2">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="text-xl font-black text-white tracking-tight">
                          ~{currentNav.travelTimeMinutes} min
                        </span>
                        <span className="ml-2 text-xs font-bold text-cyan-400">
                          ({currentNav.distanceKm} km)
                        </span>
                      </div>
                      <span className="rounded-full bg-emerald-950/80 px-2 py-0.5 text-[9px] font-bold text-emerald-300 border border-emerald-500/40">
                        OSRM Road Route
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        onClick={fitNavigationRoute}
                        size="sm"
                        className="h-7 flex-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[10.5px] font-bold shadow-md gap-1 cursor-pointer"
                      >
                        <Compass className="h-3 w-3" />
                        Fit Route
                      </Button>
                      <Button
                        onClick={() => {
                          if (isSimulating) {
                            setIsSimulating(false);
                          } else {
                            setSimIndex(0);
                            setIsSimulating(true);
                          }
                        }}
                        variant="outline"
                        size="sm"
                        className={cn(
                          "h-7 rounded-lg text-[10.5px] font-bold border-cyan-500/40 gap-1 cursor-pointer",
                          isSimulating
                            ? "bg-red-600 text-white hover:bg-red-500"
                            : "bg-[#0b202e] text-cyan-300 hover:bg-[#13324d]"
                        )}
                      >
                        {isSimulating ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                        {isSimulating ? "Stop" : "Simulate"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="border-t border-[#163142] pt-2">
                    <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-700/60 text-[10px] text-slate-300">
                      <strong>Status:</strong> ROAD ROUTING UNAVAILABLE. Turn-by-turn road network could not be verified between points. No vehicular route rendered.
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Dynamic Map Legend — Displays only visible layers */}
      <div data-testid="map-persistent-legend" className="absolute bottom-12 right-4 z-20 max-w-xs">
        {isLegendOpen ? (
          <div className="rounded-xl border border-[#334e5b] bg-[#071722]/95 p-3 text-xs text-[#cbd5e1] shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-[#1e2f38] pb-1.5 mb-2">
              <span className="font-bold text-white tracking-wider text-[11px] uppercase flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-cyan-400" />
                ResQ Map Legend
              </span>
              <button
                onClick={() => setIsLegendOpen(false)}
                className="text-[10px] text-[#94a3b8] hover:text-white px-1.5 py-0.5 rounded bg-[#0f2430] hover:bg-[#1a3848] cursor-pointer"
                aria-label="Collapse map legend"
              >
                Hide
              </button>
            </div>
            <div className="space-y-1.5 text-[11px]">
              {/* Always show Selected Location */}
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-[#1d788d] border border-white/60 shadow-sm shrink-0" />
                <span><strong className="text-cyan-300">Target:</strong> Selected Location Reference</span>
              </div>
              {layers.redZones !== false && (
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-[#dc2626] border border-white/40 shadow-sm shrink-0" />
                  <span><strong className="text-red-400">RED:</strong> Screening Priority Tier P1</span>
                </div>
              )}
              {layers.facilities !== false && (
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-[#16a34a] border border-white/40 shadow-sm shrink-0" />
                  <span><strong className="text-emerald-400">GREEN:</strong> Verified Safe Haven</span>
                </div>
              )}
              {layers.facilities !== false && (
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-[#f59e0b] border border-white/40 shadow-sm shrink-0" />
                  <span><strong className="text-amber-400">AMBER:</strong> Candidate Facility (Safety Unknown)</span>
                </div>
              )}
              {layers.routes !== false && (
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-4 rounded-full bg-[#38bdf8] shrink-0" />
                  <span><strong className="text-cyan-400">BLUE:</strong> Verified Road Evacuation Route</span>
                </div>
              )}
              {layers.floodPlains && (
                <div className="flex items-center gap-2">
                  <span className="h-2 w-4 rounded bg-[#38bdf8]/50 border border-[#38bdf8] shrink-0" />
                  <span><strong className="text-sky-300">Floodplain:</strong> Historical Extent (NRSC)</span>
                </div>
              )}
              {layers.cwcGauges && (
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#00acc1] border border-white shrink-0" />
                  <span><strong className="text-cyan-300">CWC:</strong> River Monitoring Gauge</span>
                </div>
              )}
              {layers.landslideEvents && (
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#e53935] border border-white shrink-0" />
                  <span><strong className="text-rose-400">Landslide:</strong> Observed Event (ISRO/GSI)</span>
                </div>
              )}
              {layers.cycloneTracks && (
                <div className="flex items-center gap-2">
                  <span className="h-1 w-4 bg-[#00897b] rounded shrink-0" />
                  <span><strong className="text-teal-300">Cyclone:</strong> Track Line (NOAA/IMD)</span>
                </div>
              )}
              {layers.seismicOfficial && (
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-4 bg-[#9c27b0]/40 border border-[#ab47bc] rounded shrink-0" />
                  <span><strong className="text-purple-300">Seismic:</strong> BIS IS 1893 Zone IV/V</span>
                </div>
              )}
              {layers.placeLabels !== false && (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-300 font-medium">Aa</span>
                  <span><strong className="text-slate-300">Labels:</strong> Esri / OSM Reference</span>
                </div>
              )}
            </div>
            <div className="mt-2.5 pt-2 border-t border-[#1e2f38] text-[9.5px] text-[#94a3b8] flex flex-wrap gap-1.5 items-center">
              <span className="uppercase tracking-wider text-[#64748b]">CRS:</span>
              <span className="font-mono text-cyan-300">EPSG:4326 (WGS84)</span>
              <span className="ml-auto text-[9px] text-emerald-400 font-semibold">Canonical ResQ Sync</span>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setIsLegendOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-[#334e5b] bg-[#071722]/90 px-2.5 py-1 text-[11px] font-bold text-[#94a3b8] hover:text-white shadow-lg backdrop-blur cursor-pointer"
            aria-label="Expand map legend"
          >
            <Layers className="h-3.5 w-3.5 text-cyan-400" /> ResQ Legend
          </button>
        )}
      </div>

      {data?.nationwide ? <IndiaOverviewProvenance sources={data.nationwide.sources} statuses={data.nationwide.statuses} updatedAt={data.nationwide.updatedAt} locationContext={data.activeLocation} /> : <div className="pointer-events-none absolute bottom-14 right-4 z-10 hidden items-center gap-1.5 rounded-lg bg-white/90 px-2 py-1 text-[10px] text-[#547080] lg:flex"><LocateFixed className="h-3 w-3" /> Coordinates WGS84</div>}
    </div>
  );
}
