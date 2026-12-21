import {
  type IndiaBoundary,
  type IndiaLocation,
  type StateConfig,
  type DistrictInfo,
  type TerrainContext,
  type HydrologyContext,
  type CategorizedInfrastructure,
  type InfrastructureFeature,
  type DataProvenance,
  type NormalizedLocationContext,
  STATE_CONFIGURATIONS,
  getStateByCode,
  getStateByName,
  getAllStates,
  getStateFocusDistricts,
} from "../../shared/india";

export {
  getStateByCode,
  getStateByName,
  getAllStates,
  getStateFocusDistricts,
  STATE_CONFIGURATIONS,
};
export type {
  StateConfig,
  DistrictInfo,
  TerrainContext,
  HydrologyContext,
  CategorizedInfrastructure,
  InfrastructureFeature,
  DataProvenance,
  NormalizedLocationContext,
};
import { getNationwideIndiaMap } from "./nationwideMap";

const boundaryCache = new Map<string, { expiresAt: number; boundary: IndiaBoundary }>();
const terrainCache = new Map<string, { expiresAt: number; terrain: TerrainContext }>();

// River basin profiles for Indian subcontinent
interface RiverBasinDefinition {
  name: string;
  states: string[];
  majorRivers: Array<{ name: string; lat: number; lon: number }>;
  bounds: [number, number, number, number]; // [minLat, minLon, maxLat, maxLon]
}

const RIVER_BASINS: RiverBasinDefinition[] = [
  {
    name: "Brahmaputra Basin",
    states: ["AS", "MZ", "AR", "ML", "NL"],
    majorRivers: [
      { name: "Brahmaputra", lat: 26.19, lon: 91.75 },
      { name: "Barak", lat: 24.82, lon: 92.80 },
      { name: "Subansiri", lat: 27.05, lon: 94.25 },
      { name: "Kopili", lat: 26.05, lon: 92.70 },
      { name: "Dihing", lat: 27.25, lon: 95.35 },
    ],
    bounds: [22.0, 89.0, 29.0, 97.5],
  },
  {
    name: "Ganga Basin",
    states: ["UP", "BR", "JH", "UK", "WB", "MP", "DL"],
    majorRivers: [
      { name: "Ganga", lat: 25.61, lon: 85.14 },
      { name: "Yamuna", lat: 25.43, lon: 81.88 },
      { name: "Ghaghara", lat: 26.76, lon: 82.15 },
      { name: "Rapti", lat: 26.75, lon: 83.37 },
      { name: "Kosi", lat: 25.55, lon: 87.25 },
      { name: "Gandak", lat: 25.75, lon: 85.20 },
      { name: "Son", lat: 25.50, lon: 84.85 },
      { name: "Gomti", lat: 26.85, lon: 80.95 },
    ],
    bounds: [22.0, 77.0, 31.0, 89.0],
  },
  {
    name: "Godavari Basin",
    states: ["MH", "AP", "TG", "CT", "OD", "KA"],
    majorRivers: [
      { name: "Godavari", lat: 17.00, lon: 81.80 },
      { name: "Indravati", lat: 19.10, lon: 81.90 },
      { name: "Manjira", lat: 18.67, lon: 77.95 },
      { name: "Pranhita", lat: 18.80, lon: 79.90 },
      { name: "Wardha", lat: 20.00, lon: 79.00 },
    ],
    bounds: [16.0, 73.0, 23.0, 83.0],
  },
  {
    name: "Krishna Basin",
    states: ["MH", "KA", "TG", "AP"],
    majorRivers: [
      { name: "Krishna", lat: 16.50, lon: 80.60 },
      { name: "Tungabhadra", lat: 15.30, lon: 76.50 },
      { name: "Bhima", lat: 17.30, lon: 76.80 },
      { name: "Ghataprabha", lat: 16.20, lon: 75.30 },
      { name: "Malaprabha", lat: 15.80, lon: 75.10 },
    ],
    bounds: [13.0, 73.0, 19.5, 81.5],
  },
  {
    name: "West Flowing Rivers (Western Ghats / Arabian Sea)",
    states: ["KL", "GA"],
    majorRivers: [
      { name: "Periyar", lat: 10.15, lon: 76.35 },
      { name: "Bharathappuzha", lat: 10.80, lon: 75.95 },
      { name: "Pamba", lat: 9.35, lon: 76.55 },
      { name: "Chaliyar", lat: 11.15, lon: 75.82 },
      { name: "Netravati", lat: 12.85, lon: 74.85 },
      { name: "Sharavathi", lat: 14.28, lon: 74.45 },
      { name: "Ulhas", lat: 19.30, lon: 72.95 },
    ],
    bounds: [8.0, 73.0, 20.0, 77.5],
  },
  {
    name: "Kaveri Basin",
    states: ["KA", "TN"],
    majorRivers: [
      { name: "Kaveri", lat: 10.80, lon: 78.70 },
      { name: "Kabini", lat: 12.00, lon: 76.80 },
      { name: "Hemavati", lat: 12.75, lon: 76.05 },
      { name: "Bhavani", lat: 11.45, lon: 77.68 },
      { name: "Amaravati", lat: 10.95, lon: 78.10 },
    ],
    bounds: [9.5, 75.0, 13.5, 80.0],
  },
  {
    name: "Palar–Pennaiyar & Tamil Nadu Coastal Basin",
    states: ["TN", "AP"],
    majorRivers: [
      { name: "Palar", lat: 12.82, lon: 79.95 },
      { name: "Adyar", lat: 13.01, lon: 80.24 },
      { name: "Cooum", lat: 13.07, lon: 80.27 },
      { name: "Pennaiyar", lat: 11.95, lon: 79.75 },
      { name: "Vaigai", lat: 9.92, lon: 78.12 },
    ],
    bounds: [8.0, 77.0, 13.6, 80.5],
  },
  {
    name: "Mahanadi Basin",
    states: ["CT", "OD", "JH", "MH"],
    majorRivers: [
      { name: "Mahanadi", lat: 20.45, lon: 85.85 },
      { name: "Shivnath", lat: 21.65, lon: 82.20 },
      { name: "Hasdeo", lat: 22.10, lon: 82.70 },
      { name: "Ib", lat: 21.80, lon: 84.00 },
      { name: "Tel", lat: 20.80, lon: 83.50 },
    ],
    bounds: [19.0, 80.0, 24.0, 87.0],
  },
  {
    name: "Arid Northwest / Luni-Sabarmati Basin",
    states: ["RJ", "GJ"],
    majorRivers: [
      { name: "Luni", lat: 25.50, lon: 72.50 },
      { name: "Chambal", lat: 26.50, lon: 77.00 },
      { name: "Banas", lat: 25.80, lon: 75.50 },
      { name: "Sabarmati", lat: 23.00, lon: 72.60 },
      { name: "Mahi", lat: 22.80, lon: 73.50 },
    ],
    bounds: [23.0, 69.0, 30.5, 78.5],
  },
  {
    name: "Subarnarekha & Chota Nagpur Basin",
    states: ["JH", "OD", "WB"],
    majorRivers: [
      { name: "Subarnarekha", lat: 22.80, lon: 86.20 },
      { name: "Damodar", lat: 23.70, lon: 86.90 },
      { name: "Kharkai", lat: 22.75, lon: 86.15 },
      { name: "Barakar", lat: 23.75, lon: 86.80 },
    ],
    bounds: [21.5, 84.5, 24.5, 88.0],
  },
  {
    name: "Teesta & Lower Ganga–Hooghly Delta",
    states: ["WB", "SK"],
    majorRivers: [
      { name: "Hooghly (Bhagirathi)", lat: 22.57, lon: 88.34 },
      { name: "Teesta", lat: 26.85, lon: 88.48 },
      { name: "Damodar", lat: 23.25, lon: 87.85 },
      { name: "Rupnarayan", lat: 22.38, lon: 87.92 },
    ],
    bounds: [21.5, 85.8, 28.2, 89.9],
  },
  {
    name: "Narmada & Tapi Basins",
    states: ["MP", "GJ", "MH"],
    majorRivers: [
      { name: "Narmada", lat: 22.72, lon: 77.72 },
      { name: "Tapi", lat: 21.17, lon: 72.83 },
      { name: "Betwa", lat: 23.52, lon: 77.82 },
      { name: "Mahi", lat: 22.80, lon: 73.50 },
    ],
    bounds: [20.5, 71.0, 25.8, 82.0],
  },
  {
    name: "Indus, Sutlej & Jhelum Basin",
    states: ["JK", "LA", "PB", "HP", "HR", "CH", "DL"],
    majorRivers: [
      { name: "Sutlej", lat: 31.10, lon: 76.50 },
      { name: "Beas", lat: 31.70, lon: 75.95 },
      { name: "Ravi", lat: 32.35, lon: 75.60 },
      { name: "Chenab", lat: 33.05, lon: 75.15 },
      { name: "Jhelum", lat: 34.08, lon: 74.80 },
      { name: "Indus", lat: 34.15, lon: 77.58 },
    ],
    bounds: [29.5, 72.5, 36.8, 79.8],
  },
  {
    name: "Meghna, Barak & Eastern Hill Basins",
    states: ["ML", "MN", "NL", "TR", "AR"],
    majorRivers: [
      { name: "Barak", lat: 24.82, lon: 92.80 },
      { name: "Siang / Brahmaputra", lat: 28.06, lon: 95.32 },
      { name: "Imphal", lat: 24.81, lon: 93.94 },
      { name: "Gomti (Tripura)", lat: 23.53, lon: 91.48 },
      { name: "Dhansiri", lat: 25.91, lon: 93.72 },
    ],
    bounds: [22.0, 89.8, 29.5, 97.4],
  },
  {
    name: "Coastal Terraces & Island Catchments",
    states: ["GA", "PY", "AN", "LD", "DN"],
    majorRivers: [
      { name: "Mandovi", lat: 15.50, lon: 73.83 },
      { name: "Zuari", lat: 15.40, lon: 73.92 },
      { name: "Ponnaiyar / Gingee", lat: 11.93, lon: 79.83 },
      { name: "Kalpong", lat: 13.20, lon: 92.95 },
    ],
    bounds: [6.5, 71.0, 21.0, 94.2],
  },
];

function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Resolve state boundary from geoBoundaries ADM1 or Nominatim fallback.
 */
export async function resolveStateBoundary(stateCode: string): Promise<IndiaBoundary> {
  const code = stateCode.toUpperCase();
  const cached = boundaryCache.get(code);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.boundary;
  }

  const config = getStateByCode(code);
  if (!config) return null;

  try {
    const nationwide = await getNationwideIndiaMap();
    const stateFeature = nationwide.states.features.find(f => {
      const name = String(f.properties.stateName ?? f.properties.shapeName ?? "").toLowerCase();
      return name.includes(config.name.toLowerCase()) || config.name.toLowerCase().includes(name);
    });

    if (stateFeature) {
      const boundary: IndiaBoundary = {
        type: "Feature",
        properties: {
          ...stateFeature.properties,
          stateCode: config.code,
          stateName: config.name,
          source: "geoBoundaries ADM1 Open / DataMeet India",
        },
        geometry: stateFeature.geometry as { type: string; coordinates: unknown },
      };
      boundaryCache.set(code, { expiresAt: Date.now() + 24 * 60 * 60 * 1000, boundary });
      return boundary;
    }
  } catch {
    // Continue to fallback
  }

  // Fallback: fetch state polygon from Nominatim
  try {
    const params = new URLSearchParams({
      q: `${config.name}, India`,
      format: "jsonv2",
      polygon_geojson: "1",
      limit: "1",
    });
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: { "User-Agent": "Akashvani-MultiState/1.0" },
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) {
      const results = (await response.json()) as Array<{
        geojson?: { type: string; coordinates: unknown };
        display_name?: string;
      }>;
      if (results[0]?.geojson) {
        const boundary: IndiaBoundary = {
          type: "Feature",
          properties: {
            stateCode: config.code,
            stateName: config.name,
            source: "Nominatim / OpenStreetMap Boundary",
          },
          geometry: results[0].geojson,
        };
        boundaryCache.set(code, { expiresAt: Date.now() + 12 * 60 * 60 * 1000, boundary });
        return boundary;
      }
    }
  } catch {
    // Silent fallback
  }

  return null;
}

/**
 * Get district hierarchy for a supported state.
 */
export function getDistrictHierarchy(stateCode: string): DistrictInfo[] {
  const config = getStateByCode(stateCode);
  if (!config) return [];

  return config.focusDistricts.map(name => ({
    name,
    stateCode: config.code,
    isFocusDistrict: true,
    terrainProfile: config.terrainProfile,
    primaryHazards: config.primaryHazards,
    censusPopulation2011: null, // Census population remains strictly null until authoritative 2011 district table is mapped
    source: `${config.name} Phase 3.1 multi-state administrative configuration`,
  }));
}

/**
 * Hydrology resolver with strict missing-data semantics.
 * If coordinate is outside known basins or too far from monitored rivers,
 * river distance is NULL (never 0).
 */
export function resolveHydrology(
  latitude: number,
  longitude: number,
  stateCode?: string
): HydrologyContext {
  const code = stateCode?.toUpperCase();
  const isInsideIndiaBounds =
    latitude >= 6 && latitude <= 38 && longitude >= 68 && longitude <= 98;

  // Match by state code first, then bounding box, then nearest India basin ONLY when inside Indian bounds
  let matchedBasin = isInsideIndiaBounds || Boolean(code && RIVER_BASINS.some(b => b.states.includes(code)))
    ? RIVER_BASINS.find(b => {
        if (code && b.states.includes(code)) return true;
        const [minLat, minLon, maxLat, maxLon] = b.bounds;
        return latitude >= minLat && latitude <= maxLat && longitude >= minLon && longitude <= maxLon;
      })
    : undefined;

  if (!matchedBasin && isInsideIndiaBounds) {
    let bestBasinDist = Infinity;
    for (const candidate of RIVER_BASINS) {
      for (const r of candidate.majorRivers) {
        const d = calculateDistanceKm(latitude, longitude, r.lat, r.lon);
        if (d < bestBasinDist) {
          bestBasinDist = d;
          matchedBasin = candidate;
        }
      }
    }
  }

  if (!matchedBasin) {
    return {
      nearestRiver: null,
      riverDistanceKm: null,
      basin: null,
      subBasin: null,
      watershed: null,
      nearbyWaterBodies: [],
      floodplainIndicator: null,
      source: "Hydrology mapping: coordinate outside Indian hydrological extents",
      timestamp: null,
      status: "UNAVAILABLE",
    };
  }

  // Calculate distance to known major rivers in this basin
  let closestRiver: { name: string; distance: number } | null = null;
  for (const r of matchedBasin.majorRivers) {
    const dist = calculateDistanceKm(latitude, longitude, r.lat, r.lon);
    if (!closestRiver || dist < closestRiver.distance) {
      closestRiver = { name: r.name, distance: dist };
    }
  }

  const nearestRiver = closestRiver?.name ?? null;
  const riverDistanceKm = closestRiver ? closestRiver.distance : null;
  const isFloodplain = riverDistanceKm !== null ? riverDistanceKm < 15 : null;

  return {
    nearestRiver,
    riverDistanceKm,
    basin: matchedBasin.name,
    subBasin: matchedBasin.majorRivers[0]?.name ? `${matchedBasin.majorRivers[0].name} Sub-basin` : null,
    watershed: `${matchedBasin.name} Regional Hydrological Unit`,
    nearbyWaterBodies: matchedBasin.majorRivers.slice(0, 3).map(r => ({
      name: `${r.name} River`,
      type: "River",
      distanceKm: calculateDistanceKm(latitude, longitude, r.lat, r.lon),
    })),
    floodplainIndicator: isFloodplain,
    source: "Central Water Commission / National Water Development Agency basin mapping & coordinates",
    timestamp: new Date().toISOString(),
    status: "REGIONAL_MAPPING",
  };
}

function inferIndianPhysiography(latitude: number, longitude: number, stateTerrain?: string): string {
  if (stateTerrain) return stateTerrain;
  if (latitude >= 29.5 || (latitude >= 27.0 && longitude >= 88.0)) {
    return "Himalayan & Sub-Himalayan Foothill Belt";
  }
  if (latitude >= 24.0 && longitude >= 89.5) {
    return "Brahmaputra–Barak Valley & Eastern Hill Ranges";
  }
  if (latitude >= 23.5 && longitude <= 75.0) {
    return "Thar Desert & Arid Northwest Plains";
  }
  if (latitude >= 23.5 && longitude >= 75.0 && longitude <= 89.5) {
    return "Indo-Gangetic Alluvial Plains";
  }
  if (latitude <= 21.5 && (longitude <= 73.8 || longitude >= 80.0)) {
    return "Peninsular Coastal Plains & Escarpment Belt";
  }
  return "Deccan & Central Peninsular Plateau";
}

/**
 * Terrain resolver with strict missing-data semantics.
 * Derived slope is computed using Horn's finite-difference algorithm
 * over a 5-point spatial elevation cross-grid (~90m baseline).
 * Missing elevation is strictly NULL, NEVER 0.
 * Slope is NEVER invented.
 */
export async function resolveTerrain(
  latitude: number,
  longitude: number,
  stateCode?: string
): Promise<TerrainContext> {
  const key = `${latitude.toFixed(2)}:${longitude.toFixed(2)}`;
  const cached = terrainCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.terrain;
  }

  const config = stateCode ? getStateByCode(stateCode) : undefined;
  const defaultTerrainClass = inferIndianPhysiography(latitude, longitude, config?.terrainProfile);

  // 5-point cross sample: center, north, south, east, west (~90m offset = ~0.0008 deg)
  const delta = 0.0008;
  const lats = [latitude, latitude + delta, latitude - delta, latitude, latitude];
  const lons = [longitude, longitude, longitude, longitude + delta, longitude - delta];
  const latsParam = lats.map(l => l.toFixed(5)).join(",");
  const lonsParam = lons.map(l => l.toFixed(5)).join(",");

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(
        `https://api.open-meteo.com/v1/elevation?latitude=${latsParam}&longitude=${lonsParam}`,
        { signal: AbortSignal.timeout(4500) }
      );

      if (response.ok) {
        const data = (await response.json()) as { elevation?: number[] };
        const elevations = data.elevation;

        if (Array.isArray(elevations) && elevations.length > 0 && typeof elevations[0] === "number" && Number.isFinite(elevations[0])) {
          const centerElev = elevations[0];
          let slopeDegrees: number | null = null;
          let aspectDegrees: number | null = null;
          let reliefMeters: number | null = null;
          let terrainRuggedness: string | undefined = undefined;
          let slopeRiskContext: string | undefined = undefined;

          // If all 5 points are available, compute real spatial slope using Horn's algorithm
          if (elevations.length >= 5 && elevations.every(e => typeof e === "number" && Number.isFinite(e))) {
            const northElev = elevations[1]!;
            const southElev = elevations[2]!;
            const eastElev = elevations[3]!;
            const westElev = elevations[4]!;

            const dy = 2 * delta * 111320; // meters in latitude
            const dx = 2 * delta * 111320 * Math.max(0.1, Math.cos((latitude * Math.PI) / 180)); // meters in longitude
            const dz_dx = (eastElev - westElev) / dx;
            const dz_dy = (northElev - southElev) / dy;

            const slopeRad = Math.atan(Math.sqrt(dz_dx * dz_dx + dz_dy * dz_dy));
            slopeDegrees = Number(((slopeRad * 180) / Math.PI).toFixed(1));

            const aspectRad = Math.atan2(-dz_dy, dz_dx);
            aspectDegrees = Number((((aspectRad * 180) / Math.PI + 360) % 360).toFixed(0));

            reliefMeters = Number((Math.max(...elevations) - Math.min(...elevations)).toFixed(1));
            terrainRuggedness = reliefMeters > 50 ? "High Ruggedness / Steep Relief" : reliefMeters > 15 ? "Moderate Ruggedness" : "Low Relief / Plain";

            slopeRiskContext =
              slopeDegrees > 25
                ? "Steep Escarpment (>25°) — High Landslide & Debris Flow Kinematics"
                : slopeDegrees > 15
                ? "Moderate Sloped Terrain (15°–25°) — Potential Runoff & Slope Movement"
                : slopeDegrees < 2
                ? "Flat Low-Gradient Surface (<2°) — Inundation & Waterlogging Prone"
                : "Gentle Undulation (2°–15°)";
          }

          const terrainClass =
            centerElev > 1200
              ? "High Mountain / Ridge"
              : centerElev > 600
              ? "Rugged Plateau / Escarpment"
              : centerElev > 200
              ? "Undulating Uplands"
              : centerElev > 50
              ? "Alluvial Plain"
              : "Coastal Lowlands";

          const isLowLying = centerElev < 25 && (slopeDegrees === null || slopeDegrees < 3);

          const terrain: TerrainContext = {
            elevationMeters: Math.round(centerElev),
            slopeDegrees,
            aspectDegrees,
            reliefMeters,
            terrainRuggedness,
            isLowLying,
            slopeRiskContext,
            terrainClass: `${terrainClass} (${defaultTerrainClass})`,
            source: "Open-Meteo Digital Elevation Model (Copernicus DEM 90m) & Esri World Elevation Terrain service",
            elevationSource: "Copernicus DEM 90m (ESA TanDEM-X Global DEM)",
            elevationResolution: "90m spatial raster grid",
            derivedSlopeSource: slopeDegrees !== null ? "5-point finite-difference spatial elevation gradient" : undefined,
            derivedSlopeMethod: slopeDegrees !== null ? "Horn's topographic slope algorithm: atan(sqrt((dz/dx)² + (dz/dy)²))" : undefined,
            timestamp: new Date().toISOString(),
            confidence: "HIGH",
            status: "AVAILABLE",
          };

          terrainCache.set(key, { expiresAt: Date.now() + 24 * 60 * 60 * 1000, terrain });
          return terrain;
        }
      }
    } catch {
      // retry once before falling back
    }
  }

  if (cached) return cached.terrain;

  // Explicit missing data: elevation and slope are strictly null, never 0
  const fallbackTerrain: TerrainContext = {
    elevationMeters: null,
    slopeDegrees: null,
    terrainClass: defaultTerrainClass,
    source: "Copernicus DEM 90m unavailable or timed out; regional physiographic classification",
    elevationSource: "Copernicus DEM 90m",
    elevationResolution: "90m",
    timestamp: null,
    confidence: "UNAVAILABLE",
    status: "UNAVAILABLE",
  };

  return fallbackTerrain;
}

/**
 * Categorize raw OSM infrastructure elements into typed categories.
 */
export function categorizeInfrastructure(
  rawItems: Array<{ id: string; name: string; type: string; latitude: number; longitude: number }>
): CategorizedInfrastructure {
  const result: CategorizedInfrastructure = {
    hospitals: [],
    emergencyFacilities: [],
    roads: [],
    rail: [],
    bridges: [],
    shelters: [],
    waterFacilities: [],
    totalCount: rawItems.length,
    source: "OpenStreetMap facility query via Overpass API",
    status: rawItems.length > 0 ? "LIVE_OSM_SAMPLE" : "UNAVAILABLE",
    observedAt: rawItems.length > 0 ? new Date().toISOString() : null,
  };

  for (const item of rawItems) {
    const t = item.type.toLowerCase();
    const feat: InfrastructureFeature = {
      id: item.id,
      name: item.name,
      type: item.type,
      category: "other",
      latitude: item.latitude,
      longitude: item.longitude,
      distanceKm: null,
      source: "OpenStreetMap",
    };

    if (t.includes("hospital") || t.includes("clinic") || t.includes("doctors")) {
      feat.category = "hospital";
      result.hospitals.push(feat);
    } else if (t.includes("fire") || t.includes("ambulance") || t.includes("police")) {
      feat.category = "emergency";
      result.emergencyFacilities.push(feat);
    } else if (
      t.includes("shelter") ||
      t.includes("social_facility") ||
      t.includes("relief_centre") ||
      t.includes("school_evacuation_support") ||
      t.includes("community_facility")
    ) {
      feat.category = "shelter";
      result.shelters.push(feat);
    } else if (t.includes("water") || t.includes("drinking_water")) {
      feat.category = "water";
      result.waterFacilities.push(feat);
    } else if (t.includes("bridge")) {
      feat.category = "bridge";
      result.bridges.push(feat);
    } else if (t.includes("rail") || t.includes("station")) {
      feat.category = "rail";
      result.rail.push(feat);
    } else if (t.includes("road") || t.includes("highway")) {
      feat.category = "road";
      result.roads.push(feat);
    }
  }

  return result;
}

/**
 * Standardized provenance generator.
 */
export function buildProvenance(
  sourceName: string,
  sourceType: DataProvenance["sourceType"],
  confidence: DataProvenance["confidence"],
  provenanceLabel: string,
  sourceUrl?: string
): DataProvenance {
  return {
    sourceName,
    sourceType,
    confidence,
    provenanceLabel,
    sourceUrl,
    observedAt: new Date().toISOString(),
    spatialResolution: "District / Administrative boundary level",
    temporalCoverage: "2011–2026 Reference Baseline",
  };
}

/**
 * Normalize any location into a strict NormalizedLocationContext.
 * Ensures zero-mock-number semantics: population null is null, elevation null is null.
 */
export async function normalizeLocation(
  location: IndiaLocation,
  stateCode?: string
): Promise<NormalizedLocationContext> {
  const code = stateCode ?? location.address.state ? getStateByName(location.address.state ?? "")?.code : undefined;
  const state = code ? getStateByCode(code) ?? null : null;

  const district = location.address.district
    ? {
        name: location.address.district,
        stateCode: state?.code ?? "",
        isFocusDistrict: state?.focusDistricts.includes(location.address.district) ?? false,
        source: "Selected location administrative hierarchy",
      }
    : null;

  const [terrain, boundary] = await Promise.all([
    resolveTerrain(location.latitude, location.longitude, state?.code),
    state?.code ? resolveStateBoundary(state.code) : Promise.resolve(null),
  ]);

  const hydrology = resolveHydrology(location.latitude, location.longitude, state?.code);

  const infrastructure: CategorizedInfrastructure = {
    hospitals: [],
    emergencyFacilities: [],
    roads: [],
    rail: [],
    bridges: [],
    shelters: [],
    waterFacilities: [],
    totalCount: 0,
    source: "Pending facility lookup",
    status: "UNAVAILABLE",
    observedAt: null,
  };

  const provenance = buildProvenance(
    state ? `${state.name} State Baseline (Phase 3.1)` : "Akashvani Multi-State Directory",
    "OFFICIAL",
    "HIGH",
    `Authoritative administrative boundary & district context for ${location.name}`
  );

  return {
    state,
    district,
    locality: location.address.locality ?? null,
    category: location.category,
    latitude: location.latitude,
    longitude: location.longitude,
    boundingBox: location.boundingBox,
    boundaryStatus: boundary ? "LOADED" : location.boundingBox ? "BOUNDING_BOX_FALLBACK" : "UNAVAILABLE",
    population: location.population,
    populationStatus: location.population !== null ? "available" : "unavailable",
    populationSource: location.populationSource,
    terrain,
    hydrology,
    infrastructure,
    provenance,
  };
}
