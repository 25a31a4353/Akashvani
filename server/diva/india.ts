import {
  andhraPradeshDefault,
  type IndiaBoundary,
  type IndiaLocation,
  type IndiaLocationContext,
  getStateByName,
  getStateByCode,
  type DistrictInfo,
  STATE_CONFIGURATIONS,
  stateConfigToLocation,
} from "../../shared/india";
import type {
  PopulationMetadata,
  EvidenceCoverageScore,
  EvidenceCoverageCategory,
} from "../../shared/multiState";
import { ALL_REAL_DISTRICTS, CENSUS_2011_DISTRICT_POPULATION } from "./hazards/data/realDistricts";
import { TARGET_STATE_HABITATIONS } from "./hazards/data/habitations";
import { getEnvironmentalContext } from "./environment";
import {
  resolveTerrain,
  resolveHydrology,
  categorizeInfrastructure,
  resolveStateBoundary,
  buildProvenance,
} from "./multiState";
import { buildMultiHazardProfile } from "./hazards/engine";
import { resolveGeologyContext } from "./hazards/data/gsiGeology";
import { computeCanonicalDecision } from "./decision/pipeline";
import { discoverFacilities } from "./hazards/facilityDiscovery";

type NominatimResult = { place_id: number; display_name: string; lat: string; lon: string; type?: string; addresstype?: string; class?: string; boundingbox?: string[]; geojson?: { type: string; coordinates: unknown }; address?: Record<string, string> };
type OpenMeteoResult = { id: number; name: string; latitude: number; longitude: number; population?: number; admin1?: string; admin2?: string; admin3?: string; admin4?: string; feature_code?: string };

const cache = new Map<string, { expiresAt: number; values: IndiaLocation[] }>();
const infrastructureCache = new Map<string, { expiresAt: number; value: IndiaLocationContext["infrastructure"] }>();
const header = { "User-Agent": "DIVA-PS191-location-context/1.0 (educational decision-support application)" };
const category = (value?: string): IndiaLocation["category"] => value === "state" || value === "administrative" ? "State" : value === "district" || value === "county" ? "District" : value === "city" || value === "town" ? "City" : value === "village" || value === "suburb" || value === "neighbourhood" ? "Locality" : "Place";
const toBox = (box?: string[]): IndiaLocation["boundingBox"] => box?.length === 4 ? [Number(box[0]), Number(box[2]), Number(box[1]), Number(box[3])] : null;
const toBoundary = (item: NominatimResult): IndiaBoundary => item.geojson ? { type: "Feature", properties: { source: "Nominatim / OpenStreetMap", displayName: item.display_name }, geometry: item.geojson } : null;
const idFor = (name: string, latitude: number, longitude: number) => `india-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${latitude.toFixed(3)}-${longitude.toFixed(3)}`;

async function resolveWithin<T>(operation: Promise<T>, milliseconds: number, fallback: T): Promise<T> {
  return Promise.race([operation.catch(() => fallback), new Promise<T>(resolve => setTimeout(() => resolve(fallback), milliseconds))]);
}

async function parseProviderJson<T>(response: Response, fallback: T): Promise<T> {
  if (!response.ok) return fallback;
  try { return JSON.parse(await response.text()) as T; } catch { return fallback; }
}

function fromNominatim(item: NominatimResult): IndiaLocation {
  const address = item.address ?? {};
  const latitude = Number(item.lat); const longitude = Number(item.lon);
  const district = address.state_district ?? address.county ?? address.district;
  const localCategory = district && !address.city && !address.town && !address.village && !address.suburb && !address.neighbourhood ? "District" : category(item.addresstype ?? item.type);
  return { id: idFor(item.display_name, latitude, longitude), name: district ?? address.city ?? address.town ?? address.village ?? address.suburb ?? address.neighbourhood ?? address.state ?? item.display_name.split(",")[0] ?? "Selected location", displayName: item.display_name, category: localCategory, latitude, longitude, population: null, populationSource: "No population value is supplied by Nominatim for this selected place.", boundingBox: toBox(item.boundingbox), boundary: toBoundary(item), address: { state: address.state, district, city: address.city ?? address.town, locality: address.village ?? address.suburb ?? address.neighbourhood }, source: "Nominatim / OpenStreetMap search and boundary context" };
}

function fromOpenMeteo(item: OpenMeteoResult): IndiaLocation {
  const hierarchy = [item.admin4, item.admin3, item.admin2, item.admin1, "India"].filter(Boolean).join(", ");
  return { id: idFor(item.name, item.latitude, item.longitude), name: item.name, displayName: `${item.name}${hierarchy ? `, ${hierarchy}` : ", India"}`, category: item.feature_code?.startsWith("PPL") ? "Locality" : item.admin2 ? "District" : item.admin1 ? "State" : "Place", latitude: item.latitude, longitude: item.longitude, population: typeof item.population === "number" ? item.population : null, populationSource: typeof item.population === "number" ? "Open-Meteo Geocoding API / GeoNames" : "Open-Meteo Geocoding API did not return a population value for this place.", boundingBox: null, boundary: null, address: { state: item.admin1, district: item.admin2, locality: item.admin3 ?? item.admin4 }, source: "Open-Meteo Geocoding API / GeoNames" };
}

export async function searchIndiaLocations(query: string): Promise<IndiaLocation[]> {
  const normalized = query.trim(); if (normalized.length < 2) return [];
  const key = normalized.toLowerCase(); const cached = cache.get(key); if (cached && cached.expiresAt > Date.now()) return cached.values;

  // 1. Authoritative local district, habitation, and state matches (instant 0ms response)
  const localMatches: IndiaLocation[] = [];

  for (const hab of TARGET_STATE_HABITATIONS) {
    if (hab.name.toLowerCase().includes(key) || (key.length >= 3 && hab.district.toLowerCase() === key)) {
      localMatches.push({
        id: hab.id,
        name: hab.name,
        displayName: `${hab.name}, ${hab.district}, ${hab.state}, India`,
        category: "Locality",
        latitude: hab.latitude,
        longitude: hab.longitude,
        population: hab.population,
        populationSource: hab.source,
        populationMeta: {
          value: hab.population,
          unit: "people",
          resolution: "Habitation",
          year: 2011,
          source: hab.source,
          provenance: hab.population !== null ? "OFFICIAL" : "UNAVAILABLE",
          formatted: hab.population !== null ? `${hab.population.toLocaleString("en-IN")} people` : "Population unverified",
          countType: "COUNT",
        },
        boundingBox: null,
        boundary: null,
        address: { state: hab.state, district: hab.district, locality: hab.name },
        source: `Authoritative Habitation Record: ${hab.source}`,
      });
      if (localMatches.length >= 4) break;
    }
  }

  for (const d of ALL_REAL_DISTRICTS) {
    const distLower = d.district.toLowerCase();
    const stateLower = d.state.toLowerCase();
    if (distLower.includes(key) || (key.length >= 3 && stateLower.includes(key))) {
      const pop = d.population ?? CENSUS_2011_DISTRICT_POPULATION[distLower] ?? null;
      localMatches.push({
        id: d.id,
        name: d.district,
        displayName: `${d.district}, ${d.state}, India`,
        category: "District",
        latitude: d.latitude,
        longitude: d.longitude,
        population: pop,
        populationSource: "Census of India 2011 (Primary Census Abstract — District)",
        populationMeta: {
          value: pop,
          unit: "people",
          resolution: "District",
          year: 2011,
          source: "Census of India 2011 (Primary Census Abstract — District)",
          provenance: pop !== null ? "OFFICIAL" : "UNAVAILABLE",
          formatted: pop !== null ? `${pop.toLocaleString("en-IN")} people` : "Population unavailable",
          countType: "COUNT",
        },
        boundingBox: null,
        boundary: {
          type: "Feature",
          properties: { id: d.id, district: d.district, state: d.state, source: d.source },
          geometry: d.geometry as { type: string; coordinates: unknown },
        },
        address: { state: d.state, district: d.district },
        source: `Authoritative ADM2 District: ${d.source}`,
      });
      if (localMatches.length >= 8) break;
    }
  }

  for (const cfg of Object.values(STATE_CONFIGURATIONS)) {
    if (cfg.name.toLowerCase().includes(key) || cfg.code.toLowerCase() === key) {
      localMatches.push(stateConfigToLocation(cfg));
      if (localMatches.length >= 8) break;
    }
  }

  const params = new URLSearchParams({ q: `${normalized}, India`, format: "jsonv2", addressdetails: "1", polygon_geojson: "1", countrycodes: "in", limit: "6" });
  const geo = new URLSearchParams({ name: normalized, countryCode: "IN", count: "6", language: "en" });
  const [nominatim, openMeteo] = await Promise.allSettled([
    fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, { headers: header, signal: AbortSignal.timeout(4000) }).then(async result => {
      const parsed = await parseProviderJson<unknown>(result, []);
      return Array.isArray(parsed) ? parsed as NominatimResult[] : [];
    }),
    fetch(`https://geocoding-api.open-meteo.com/v1/search?${geo.toString()}`, { signal: AbortSignal.timeout(4000) }).then(async result => {
      const parsed = await parseProviderJson<unknown>(result, { results: [] });
      return parsed && typeof parsed === "object" && Array.isArray((parsed as { results?: unknown }).results) ? parsed as { results: OpenMeteoResult[] } : { results: [] };
    }),
  ]);
  const result: IndiaLocation[] = [...localMatches];
  if (nominatim.status === "fulfilled") result.push(...nominatim.value.filter(item => Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lon))).map(fromNominatim));
  if (openMeteo.status === "fulfilled") result.push(...(openMeteo.value.results ?? []).map(fromOpenMeteo));
  const values = result.reduce<IndiaLocation[]>((output, item) => {
    const existingIndex = output.findIndex(other => Math.abs(other.latitude - item.latitude) < .015 && Math.abs(other.longitude - item.longitude) < .015);
    if (existingIndex < 0) { output.push(item); return output; }
    const existing = output[existingIndex];
    if (existing && existing.population === null && item.population !== null) output[existingIndex] = { ...existing, population: item.population, populationSource: item.populationSource, source: `${existing.source}; population: ${item.source}` };
    return output;
  }, []).slice(0, 10);
  cache.set(key, { expiresAt: Date.now() + 15 * 60 * 1000, values });
  return values;
}

async function enrichBoundary(location: IndiaLocation) {
  if (location.boundary) return location;
  try {
    const matches = await searchIndiaLocations(location.name);
    const boundaryMatch = matches.find(
      item =>
        item.boundary &&
        item.category === location.category &&
        Math.abs(item.latitude - location.latitude) < 1.2 &&
        Math.abs(item.longitude - location.longitude) < 1.2
    );
    return boundaryMatch ? { ...location, boundary: boundaryMatch.boundary, boundingBox: boundaryMatch.boundingBox ?? location.boundingBox, source: `${location.source}; ${boundaryMatch.source}` } : location;
  } catch {
    return location;
  }
}export const CENSUS_2011_STATE_POPULATION: Record<string, number> = {
  "assam": 31205576,
  "kerala": 33406061,
  "andhra pradesh": 49386799,
  "maharashtra": 112374333,
  "odisha": 41974218,
  "rajasthan": 68548437,
  "bihar": 104099452,
  "karnataka": 61095297,
  "tamil nadu": 72147030,
  "uttarakhand": 10086292,
  "jharkhand": 32988134,
  "chhattisgarh": 25545198,
  "uttar pradesh": 199812341,
  "mizoram": 1097206,
  "west bengal": 91347736,
  "madhya pradesh": 72597565,
  "gujarat": 60383628,
  "telangana": 35003674,
  "punjab": 27704236,
  "haryana": 25353081,
  "delhi": 16753235,
  "nct of delhi": 16753235,
  "jammu and kashmir": 12548926,
  "jammu & kashmir": 12548926,
  "himachal pradesh": 6856509,
  "tripura": 3671032,
  "meghalaya": 2964007,
  "manipur": 2721756,
  "nagaland": 1980602,
  "goa": 1457723,
  "arunachal pradesh": 1382611,
  "puducherry": 1247953,
  "chandigarh": 1055450,
  "sikkim": 607688,
  "andaman and nicobar islands": 380581,
  "andaman & nicobar islands": 380581,
  "dadra and nagar haveli": 343709,
  "daman and diu": 243247,
  "lakshadweep": 64473,
};

const ALL_INDIA_STATE_CODES: Record<string, string> = {
  "assam": "AS",
  "andhra pradesh": "AP",
  "maharashtra": "MH",
  "karnataka": "KA",
  "bihar": "BR",
  "jharkhand": "JH",
  "mizoram": "MZ",
  "odisha": "OD",
  "orissa": "OD",
  "chhattisgarh": "CT",
  "uttar pradesh": "UP",
  "rajasthan": "RJ",
  "tamil nadu": "TN",
  "kerala": "KL",
  "uttarakhand": "UK",
  "west bengal": "WB",
  "madhya pradesh": "MP",
  "gujarat": "GJ",
  "telangana": "TG",
  "punjab": "PB",
  "haryana": "HR",
  "delhi": "DL",
  "nct of delhi": "DL",
  "jammu and kashmir": "JK",
  "jammu & kashmir": "JK",
  "ladakh": "LA",
  "himachal pradesh": "HP",
  "tripura": "TR",
  "meghalaya": "ML",
  "manipur": "MN",
  "nagaland": "NL",
  "goa": "GA",
  "arunachal pradesh": "AR",
  "puducherry": "PY",
  "chandigarh": "CH",
  "sikkim": "SK",
  "andaman and nicobar islands": "AN",
  "dadra and nagar haveli": "DN",
  "daman and diu": "DN",
  "lakshadweep": "LD",
};

function resolvePanIndiaStateCode(stateName?: string): string | undefined {
  if (!stateName) return undefined;
  const trimmed = stateName.trim();
  const cfg = getStateByName(trimmed) ?? getStateByCode(trimmed);
  if (cfg) return cfg.code;
  return ALL_INDIA_STATE_CODES[trimmed.toLowerCase()];
}

type OverpassElement = { type?: string; id?: number; lat?: number; lon?: number; center?: { lat?: number; lon?: number }; tags?: Record<string, string> };

async function getNearbyInfrastructure(
  location: IndiaLocation,
  stateCode?: string,
  preloadedFacilities?: Awaited<ReturnType<typeof discoverFacilities>>
): Promise<IndiaLocationContext["infrastructure"]> {
  const isStateScope = location.category === "State";
  const key = `${location.latitude.toFixed(2)}:${location.longitude.toFixed(2)}:${stateCode ?? ""}:${isStateScope ? "S" : "L"}`;
  const cached = infrastructureCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const unavailable: IndiaLocationContext["infrastructure"] = {
    items: [],
    source: "Facility discovery unavailable from open mapping sources at this spatial extent.",
    status: "UNAVAILABLE",
    observedAt: null,
  };
  const radiusKm = isStateScope ? 250 : location.category === "Locality" ? 15 : 35;

  try {
    const resolved = preloadedFacilities ?? await discoverFacilities(location.latitude, location.longitude, radiusKm, stateCode, isStateScope);
    if (resolved.facilities.length > 0) {
      const items = resolved.facilities.map(f => ({
        id: f.facilityId,
        name: f.name,
        type: f.facilityRole,
        latitude: f.latitude,
        longitude: f.longitude,
      }));
      const isLiveOsm = resolved.source === "OSM_OVERPASS_LIVE";
      const value: IndiaLocationContext["infrastructure"] = {
        items,
        source: isLiveOsm
          ? `OpenStreetMap contributors via Overpass API; up to ${radiusKm} km facility discovery. Verified evacuation capacity unverified.`
          : `Curated facility directory & OpenStreetMap baseline (${resolved.source}); ${resolved.facilities.length} facilities mapped${isStateScope ? ` across ${location.name}` : ` within ${radiusKm} km`}. Verified evacuation capacity unverified.`,
        status: isLiveOsm ? "LIVE OSM FACILITY SAMPLE" : "CURATED BASELINE FACILITY REGISTER",
        observedAt: new Date().toISOString(),
      };
      infrastructureCache.set(key, { expiresAt: Date.now() + 10 * 60 * 1000, value });
      return value;
    }
  } catch {
    // ignore
  }

  return unavailable;
}

export async function getIndiaLocationContext(location: IndiaLocation): Promise<IndiaLocationContext> {
  const seededLocation = location.id === andhraPradeshDefault.id ? { ...andhraPradeshDefault, ...location } : location;
  const stateName = seededLocation.address.state ?? seededLocation.name;
  const stateConfig = getStateByName(stateName) ?? (seededLocation.address.state ? getStateByCode(seededLocation.address.state) : undefined);
  const resolvedStateCode = stateConfig?.code ?? resolvePanIndiaStateCode(stateName);
  const isStateScope = seededLocation.category === "State";
  const facilitySearchRadiusKm = isStateScope ? 250 : 35;

  const unavailableEnvironment = { temperatureC: null, apparentTemperatureC: null, relativeHumidityPct: null, precipitationMm: null, surfacePressureHpa: null, windSpeedKph: null, windDirectionDeg: null, windGustKph: null, uvIndex: null, weatherCode: null, usAqi: null, pm25: null, pm10: null, observedAt: null, forecast: [], imdWarning: null, telemetryType: { temperature: "UNAVAILABLE" as const, wind: "UNAVAILABLE" as const, precipitation: "UNAVAILABLE" as const, airQuality: "UNAVAILABLE" as const, warning: "UNAVAILABLE" as const }, validPeriod: "Unavailable", retrievedAt: new Date().toISOString(), source: "Selected-location environmental context could not be refreshed before the response deadline.", status: "UNAVAILABLE" as const };

  const [selectedWithBoundary, environment, facilityLookup, terrain] = await Promise.all([
    resolveWithin(enrichBoundary(seededLocation), 4_500, seededLocation),
    resolveWithin(getEnvironmentalContext(seededLocation.latitude, seededLocation.longitude, seededLocation), 11_500, unavailableEnvironment),
    resolveWithin(
      discoverFacilities(seededLocation.latitude, seededLocation.longitude, facilitySearchRadiusKm, resolvedStateCode, isStateScope),
      8_500,
      { facilities: [], source: "UNAVAILABLE", fromCache: false }
    ),
    resolveWithin(
      resolveTerrain(seededLocation.latitude, seededLocation.longitude, resolvedStateCode),
      7_500,
      {
        elevationMeters: null,
        slopeDegrees: null,
        terrainClass: stateConfig?.terrainProfile ?? "Regional physiographic classification",
        source: "Open-Meteo DEM timed out; fallback physiographic context",
        timestamp: null,
        confidence: "UNAVAILABLE" as const,
        status: "UNAVAILABLE" as const,
      }
    ),
  ]);

  const infrastructure = await getNearbyInfrastructure(seededLocation, resolvedStateCode, facilityLookup);

  // If boundary is still null but we have a stateConfig and category is State, try authoritative state boundary
  let finalLocation = selectedWithBoundary;
  if (!finalLocation.boundary && stateConfig && finalLocation.category === "State") {
    try {
      const stateBoundary = await resolveStateBoundary(stateConfig.code);
      if (stateBoundary) {
        finalLocation = { ...finalLocation, boundary: stateBoundary, source: `${finalLocation.source}; geoBoundaries ADM1 boundary` };
      }
    } catch {
      // Continue with current location
    }
  }

  // Authoritative Census 2011 population resolution
  const rawDist = seededLocation.address.district ?? (finalLocation.category === "District" || finalLocation.category === "City" ? finalLocation.name : undefined);
  const districtName = rawDist ? rawDist.replace(/\s+district$/i, "").trim() : undefined;
  const distKey = districtName ? districtName.toLowerCase() : finalLocation.name.replace(/\s+district$/i, "").toLowerCase().trim();
  const cityKey = finalLocation.name.toLowerCase().trim();
  const censusDistrictPop = CENSUS_2011_DISTRICT_POPULATION[distKey] ?? CENSUS_2011_DISTRICT_POPULATION[cityKey] ?? null;
  const stateKey = (stateConfig?.name ?? finalLocation.address.state ?? finalLocation.name).toLowerCase().trim();
  const censusStatePop = finalLocation.category === "State" ? (CENSUS_2011_STATE_POPULATION[stateKey] ?? null) : null;

  // Check if matching a verified habitation (only for Locality / Place queries so District totals aren't overwritten)
  const isLocalityCategory = finalLocation.category === "Locality" || finalLocation.category === "Place";
  const habMatch = isLocalityCategory
    ? TARGET_STATE_HABITATIONS.find(h =>
        Math.abs(h.latitude - finalLocation.latitude) < 0.05 && Math.abs(h.longitude - finalLocation.longitude) < 0.05
      )
    : undefined;

  if (habMatch && habMatch.population !== null) {
    finalLocation.population = habMatch.population;
    finalLocation.populationSource = habMatch.source;
    finalLocation.populationMeta = {
      value: habMatch.population,
      unit: "people",
      resolution: "Habitation",
      year: 2011,
      source: habMatch.source,
      provenance: "OFFICIAL",
      formatted: `${habMatch.population.toLocaleString("en-IN")} people`,
      countType: "COUNT",
    };
  } else if (finalLocation.category === "State" && censusStatePop !== null) {
    finalLocation.population = censusStatePop;
    finalLocation.populationSource = "Census of India 2011 (Primary Census Abstract — State)";
    finalLocation.populationMeta = {
      value: censusStatePop,
      unit: "people",
      resolution: "State",
      year: 2011,
      source: "Census of India 2011 (Primary Census Abstract — State)",
      provenance: "OFFICIAL",
      formatted: censusStatePop >= 1_000_000 ? `${(censusStatePop / 1_000_000).toFixed(1)}M people` : `${(censusStatePop / 1000).toFixed(0)}K people`,
      countType: "COUNT",
    };
  } else if (censusDistrictPop !== null && (finalLocation.population === null || finalLocation.category === "District")) {
    finalLocation.population = censusDistrictPop;
    finalLocation.populationSource = "Census of India 2011 (Primary Census Abstract — District)";
    finalLocation.populationMeta = {
      value: censusDistrictPop,
      unit: "people",
      resolution: "District",
      year: 2011,
      source: "Census of India 2011 (Primary Census Abstract — District)",
      provenance: "OFFICIAL",
      formatted: `${censusDistrictPop.toLocaleString("en-IN")} people`,
      countType: "COUNT",
    };
  } else if (finalLocation.population !== null && !finalLocation.populationMeta) {
    finalLocation.populationMeta = {
      value: finalLocation.population,
      unit: "people",
      resolution: finalLocation.category === "State" ? "State" : "District",
      year: 2011,
      source: finalLocation.populationSource || "Census of India 2011",
      provenance: "OFFICIAL",
      formatted: `${finalLocation.population.toLocaleString("en-IN")} people`,
      countType: "COUNT",
    };
  } else if (!finalLocation.populationMeta) {
    finalLocation.populationMeta = {
      value: null,
      unit: "people",
      resolution: "District",
      year: 2011,
      source: "Population unavailable from selected location",
      provenance: "UNAVAILABLE",
      formatted: "Population unavailable",
      countType: "COUNT",
    };
  }

  const hydrology = resolveHydrology(seededLocation.latitude, seededLocation.longitude, resolvedStateCode);
  const categorizedInfra = categorizeInfrastructure(infrastructure.items);
  const geology = await resolveGeologyContext(seededLocation.latitude, seededLocation.longitude, resolvedStateCode);

  let districtInfo: DistrictInfo | undefined = undefined;
  if (districtName && stateConfig) {
    districtInfo = {
      name: districtName,
      stateCode: stateConfig.code,
      isFocusDistrict: stateConfig.focusDistricts.some(
        d => d.toLowerCase() === districtName.toLowerCase()
      ),
      terrainProfile: stateConfig.terrainProfile,
      primaryHazards: stateConfig.primaryHazards,
      censusPopulation2011: censusDistrictPop,
      source: `${stateConfig.name} district administrative directory & Census 2011 PCA`,
    };
  }

  const provenance = buildProvenance(
    stateConfig ? `${stateConfig.name} Multi-State Real Data Foundation` : "Akashvani Spatial Intelligence",
    "OFFICIAL",
    "HIGH",
    `Authoritative administrative boundary and multi-source context for ${finalLocation.name}`
  );

  const values = [environment.precipitationMm === null ? null : Math.min(42, environment.precipitationMm * 7), environment.temperatureC === null ? null : Math.max(0, environment.temperatureC - 28) * 4, environment.usAqi === null ? null : Math.max(0, environment.usAqi - 50) / 3].filter((value): value is number => value !== null);
  const riskScore = values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
  const riskLevel = riskScore === null ? "Unavailable" : riskScore >= 55 ? "High" : riskScore >= 25 ? "Moderate" : "Low";
  const priority = riskScore === null ? "Unavailable" : riskScore >= 70 ? "Immediate" : riskScore >= 50 ? "High" : riskScore >= 25 ? "Moderate" : "Low";

  const hazardProfile = buildMultiHazardProfile({
    locationName: finalLocation.name,
    latitude: finalLocation.latitude,
    longitude: finalLocation.longitude,
    stateCode: stateConfig?.code ?? resolvedStateCode,
    stateName: stateConfig?.name ?? finalLocation.address.state ?? stateName,
    district: districtName,
    slopeDegrees: terrain.slopeDegrees,
    elevationMeters: terrain.elevationMeters,
    currentRainfallMm: environment.precipitationMm,
    forecastMaxMm: environment.forecast[0]?.precipitationSumMm,
    currentTemperatureC: environment.temperatureC,
    isCoastalState: stateConfig?.isCoastal,
  });
  hazardProfile.geology = geology;

  const hazardContext = hazardProfile.redZone.triggers.length > 0
    ? `${hazardProfile.redZone.status} ZONE: ${hazardProfile.redZone.explainability}`
    : riskScore === null
      ? "Live environmental inputs are unavailable; no screening context is calculated."
      : "Screening context is derived from selected-location modelled precipitation, temperature and air quality. It is not an official hazard warning.";

  // Evidence coverage score per Section 18
  const coverageCategories: EvidenceCoverageCategory[] = [
    {
      id: "admin-boundary",
      name: "Administrative Boundaries",
      available: Boolean(finalLocation.boundary),
      status: finalLocation.boundary ? "AVAILABLE" : "UNAVAILABLE",
      source: "geoBoundaries ADM1/ADM2 (Official / Authoritative)",
      details: finalLocation.boundary ? `Boundary loaded for ${finalLocation.name}` : "Boundary not resolved"
    },
    {
      id: "population",
      name: "Population Baseline",
      available: finalLocation.population !== null,
      status: finalLocation.population !== null ? "AVAILABLE" : "UNAVAILABLE",
      source: finalLocation.populationSource,
      details: finalLocation.populationMeta?.formatted ?? "Population unavailable"
    },
    {
      id: "terrain-elevation",
      name: "Terrain Elevation & Slope",
      available: terrain.elevationMeters !== null,
      status: terrain.status === "AVAILABLE" ? "AVAILABLE" : "UNAVAILABLE",
      source: terrain.source,
      details: terrain.elevationMeters !== null ? `${terrain.elevationMeters}m MSL${terrain.slopeDegrees !== null ? ` · ${terrain.slopeDegrees}° slope (derived)` : ""}` : "Elevation unavailable"
    },
    {
      id: "geology",
      name: "Geology & Tectonics",
      available: geology.available,
      status: geology.available ? "AVAILABLE" : "UNAVAILABLE",
      source: "GSI Bhukosh (1:2M Geology & Seismotectonic Atlas)",
      details: geology.available
        ? `${geology.lithology || "Geological unit mapped"}${geology.faultDistanceKm !== null ? ` · ${geology.nearestFaultName || geology.nearestFaultDesc || "Fault"} (${geology.faultDistanceKm}km)` : ""}`
        : (geology.limitations ?? "Geology geometry unavailable at query location")
    },
    {
      id: "weather-telemetry",
      name: "Weather & Wind Telemetry",
      available: environment.temperatureC !== null,
      status: environment.imdWarning ? "LIVE" : environment.status === "AVAILABLE" ? "AVAILABLE" : "MODELLED",
      source: environment.source,
      details: environment.imdWarning ? `IMD ${environment.imdWarning.warningLevel} nowcast: ${environment.imdWarning.headline}` : "Modelled numerical forecast"
    },
    {
      id: "hazard-evidence",
      name: "Hazard Evidence Base",
      available: Boolean(hazardProfile),
      status: "AVAILABLE",
      source: "CWC Gauges, GSI/ISRO Landslide Atlas, BIS IS 1893:2016, IBTrACS",
      details: `${hazardProfile.redZone.tier} RedZone assessment (${hazardProfile.redZone.status})`
    },
    {
      id: "facility-capacity",
      name: "Facility Evacuation Capacity",
      available: false,
      status: "UNAVAILABLE",
      source: "OpenStreetMap / DDMA Contingency Registers",
      details: "OSM facility points mapped; capacity remains unverified until audited by local DDMA"
    },
    {
      id: "road-routing",
      name: "Road Network Routing",
      available: true,
      status: "AVAILABLE",
      source: "Project OSRM Driving Engine & Verified Corridors",
      details: "Real road network geometry connectivity enabled"
    }
  ];

  const availableCount = coverageCategories.filter(c => c.available).length;
  const totalCount = coverageCategories.length;
  const evidenceCoverage: EvidenceCoverageScore = {
    availableCount,
    totalCount,
    coverageRatio: Number((availableCount / totalCount).toFixed(2)),
    label: `${availableCount} / ${totalCount} evidence categories available`,
    categories: coverageCategories,
  };

  // Decision pipeline consumes the single facility lookup cleanly without a redundant second timeout
  const decision = await computeCanonicalDecision({
    location: finalLocation,
    environment,
    terrain,
    hydrology,
    geology,
    hazardProfile,
    evidenceCoverage,
    radiusKm: facilitySearchRadiusKm,
    facilities: facilityLookup.facilities,
  });

  // Update evidenceCoverage dynamically from actual pipeline outcomes (capacity & road routing)
  const capCat = evidenceCoverage.categories.find(c => c.id === "facility-capacity");
  if (capCat) {
    capCat.available = decision.capacityAssessment.capacityVerified;
    capCat.status = decision.capacityAssessment.capacityVerified ? "AVAILABLE" : "UNAVAILABLE";
    capCat.details = decision.capacityAssessment.notes;
  }
  const routeCat = evidenceCoverage.categories.find(c => c.id === "road-routing");
  if (routeCat) {
    const isGreen = decision.hazardAssessment.tier === "GREEN";
    routeCat.available = isGreen || decision.routingAssessment.isRoadRoute;
    routeCat.status = isGreen ? "AVAILABLE" : decision.routingAssessment.isRoadRoute ? "LIVE" : "UNAVAILABLE";
    routeCat.details = decision.routingAssessment.sourceNote;
  }
  evidenceCoverage.availableCount = evidenceCoverage.categories.filter(c => c.available).length;
  evidenceCoverage.coverageRatio = Number((evidenceCoverage.availableCount / evidenceCoverage.totalCount).toFixed(2));
  evidenceCoverage.label = `${evidenceCoverage.availableCount} / ${evidenceCoverage.totalCount} evidence categories available`;
  decision.evidenceCoverage = evidenceCoverage;

  return {
    location: finalLocation,
    environment,
    infrastructure,
    screening: {
      riskScore,
      riskLevel,
      priority,
      hazardContext,
      populationContext: finalLocation.population === null
        ? "Population value is unavailable from the selected geocoding result and is not estimated."
        : `${finalLocation.population.toLocaleString("en-IN")} inhabitants reported by ${finalLocation.populationSource}.`,
      status: "LOCATION-SPECIFIC SCREENING CONTEXT",
    },
    terrain,
    hydrology,
    geology,
    categorizedInfrastructure: categorizedInfra,
    provenance,
    evidenceCoverage,
    stateConfig,
    districtInfo,
    hazardProfile,
    redZone: hazardProfile.redZone,
    decision,
  };
}

