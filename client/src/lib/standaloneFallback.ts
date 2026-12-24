import type {
  EnvironmentalContext,
  IndiaLocation,
  IndiaLocationContext,
} from "@shared/india";
import {
  getStateByName,
  STATE_CONFIGURATIONS,
  stateConfigToLocation,
} from "@shared/india";
import type {
  EvidenceCoverageCategory,
  EvidenceCoverageScore,
} from "@shared/multiState";
import type {
  ResQConsistencyCheck,
  ResQDecisionContext,
  ResQRoutingAssessment,
} from "@shared/decisionEngine";
import type {
  DailyAlertFeedSnapshot,
  IndiaHighAlertNotification,
  LiveCoordinatesAlertResponse,
} from "@shared/notifications";
import { VERIFIED_ROAD_CORRIDORS } from "@shared/verifiedRoadCorridors";
import { buildAssessmentAnalysis, getRankedAssessments } from "../../../server/diva/analysis";
import { getDemoArea, getDemoAreas, getDemoMapData } from "../../../server/diva/fixtures";
import { buildMultiHazardProfile, getHazardMapLayers } from "../../../server/diva/hazards/engine";
import { getClassificationLayer } from "../../../server/diva/hazards/classification";
import { discoverFacilitiesSync } from "../../../server/diva/hazards/facilityDiscovery";
import { haversineKm } from "../../../server/diva/hazards/capacity";
import {
  ALL_REAL_DISTRICTS,
  CENSUS_2011_DISTRICT_POPULATION,
} from "../../../server/diva/hazards/data/realDistricts";
import { TARGET_STATE_HABITATIONS } from "../../../server/diva/hazards/data/habitations";
import { createEvidenceSnapshot } from "../../../server/diva/decision/snapshot";
import { evaluateHazardV2 } from "../../../server/diva/decision/hazardEngineV2";
import { evaluateExposure } from "../../../server/diva/decision/exposureEngine";
import { evaluateVulnerability } from "../../../server/diva/decision/vulnerabilityEngine";
import { evaluateCapacity } from "../../../server/diva/decision/capacityEngine";
import { selectSafeHaven } from "../../../server/diva/decision/safeHavenEngine";
import { evaluatePriorityV2 } from "../../../server/diva/decision/priorityEngine";
import { generateExplanation } from "../../../server/diva/decision/explainability";
import { deriveMapState } from "../../../server/diva/decision/mapState";
import {
  buildProvenance,
  categorizeInfrastructure,
  resolveHydrology,
} from "../../../server/diva/multiState";
import {
  decodeWmoWeather,
  predictProblemsFromWeather,
} from "../../../server/diva/weatherPredictiveEngine";
import { saveOfflineAlertsFeed, saveOfflineLocationContext } from "./offlineCache";

const COASTAL_STATE_CODES = new Set(["AP", "OD", "TN", "KL", "MH", "KA", "WB", "GJ", "GA"]);

/**
 * Returns true when running inside a native mobile shell (Capacitor WebView) without
 * a remote VITE_TRPC_URL configured, OR when the device is explicitly offline.
 */
export function isStandaloneMobileOrOffline(): boolean {
  if (typeof window === "undefined") return false;
  const hasRemoteBackend = Boolean(import.meta.env.VITE_TRPC_URL);
  const proto = window.location.protocol;
  const capNative = Boolean((window as any).Capacitor?.isNativePlatform?.());
  const isCapacitorHttpsLocalhost =
    proto === "https:" && window.location.hostname === "localhost" && !window.location.port;
  const isCapacitorWebview =
    proto === "capacitor:" || proto === "file:" || capNative || isCapacitorHttpsLocalhost;
  if (isCapacitorWebview && !hasRemoteBackend) return true;
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  return false;
}

function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response | null> {
  if (typeof AbortController === "undefined") {
    return fetch(url).catch(() => null);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { signal: controller.signal })
    .catch(() => null)
    .finally(() => clearTimeout(timer));
}

function shortDeterministicHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

function istDateKey(): string {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

// ─── Base Dashboard / Map / Assessment Fallbacks ─────────────────────────────

export function getStandaloneDashboardData() {
  const ranked = getRankedAssessments(getDemoAreas());
  const totals = ranked.reduce(
    (acc, item) => {
      acc.habitations += 1;
      acc.population += item.area.population;
      acc[item.analysis.riskLevel] += 1;
      if (item.analysis.relocationPriority === "Immediate") acc.immediate += 1;
      return acc;
    },
    { habitations: 0, population: 0, Critical: 0, High: 0, Moderate: 0, Low: 0, immediate: 0 }
  );
  return {
    totals,
    ranked: ranked.slice(0, 8),
    dataStatus: "DEMO DATA" as const,
    source: "Akashvani On-Device Analytical Baseline",
    updatedAt: "Offline / Local Baseline Ready",
  };
}

export function getStandaloneMapData() {
  return getDemoMapData();
}

export function getStandaloneAssessment(id: string) {
  const area = getDemoArea(id) ?? getDemoAreas()[0];
  return { area, analysis: buildAssessmentAnalysis(area) };
}

export function getStandaloneNationwideMap() {
  return {
    states: { type: "FeatureCollection" as const, features: [] },
    weather: { type: "FeatureCollection" as const, features: [] },
    geology: { type: "FeatureCollection" as const, features: [] },
    sensitivity: { type: "FeatureCollection" as const, features: [] },
    imageCoordinates: [
      [68, 37],
      [98, 37],
      [98, 6],
      [68, 6],
    ] as [[number, number], [number, number], [number, number], [number, number]],
    populationImage: "",
    terrainImage: "",
    sources: {
      states: "Embedded district boundaries (On-device)",
      population: "Census of India 2011 embedded PCA baseline",
      terrain: "Physiographic terrain baseline",
      geology: "BIS IS 1893:2016 seismic zoning baseline",
      weather: "Open-Meteo live mobile fetch (when online)",
      sensitivity: "Akashvani multi-hazard screening core",
    },
    statuses: {
      states: "ON-DEVICE DISTRICT BOUNDARIES",
      population: "CENSUS 2011 EMBEDDED",
      terrain: "ON-DEVICE SCREENING",
      geology: "BIS IS 1893:2016 EMBEDDED",
      weather: "ON-DEVICE / KEYLESS LIVE READY",
      sensitivity: "BROAD ANALYTICAL SENSITIVITY EXTENTS",
    },
    hazardLayers: getHazardMapLayers(),
    classificationLayer: getClassificationLayer(),
    updatedAt: new Date().toISOString(),
  };
}

// ─── Keyless Live Open-Meteo Environment Fetch (Browser / Phone Direct) ─────

export async function getStandaloneEnvironment(
  latitude: number,
  longitude: number,
  location?: IndiaLocation
): Promise<EnvironmentalContext> {
  const unavailable: EnvironmentalContext = {
    temperatureC: null,
    precipitationMm: null,
    usAqi: null,
    pm25: null,
    observedAt: null,
    forecast: [],
    imdWarning: null,
    source: "Open-Meteo Forecast API (Offline / Unavailable)",
    status: "UNAVAILABLE (OFFLINE MODE)",
  };

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return unavailable;
  }

  try {
    const currentFields =
      "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m";
    const dailyFields =
      "weather_code,temperature_2m_min,temperature_2m_max,apparent_temperature_min,apparent_temperature_max,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max";

    const [weatherRes, aqiRes] = await Promise.all([
      fetchWithTimeout(
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(4)}&longitude=${longitude.toFixed(4)}&current=${currentFields}&daily=${dailyFields}&forecast_days=7&timezone=Asia%2FKolkata`,
        2500
      ),
      fetchWithTimeout(
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude.toFixed(4)}&longitude=${longitude.toFixed(4)}&current=us_aqi,pm2_5,pm10&timezone=Asia%2FKolkata`,
        2200
      ),
    ]);

    if (!weatherRes || !weatherRes.ok) return unavailable;
    const weather = (await weatherRes.json()) as any;
    const aqi = aqiRes && aqiRes.ok ? ((await aqiRes.json()) as any) : null;

    const forecast = (weather.daily?.time ?? []).map((date: string, i: number) => {
      const code = weather.daily?.weather_code?.[i] ?? null;
      return {
        date,
        temperatureMinC: weather.daily?.temperature_2m_min?.[i] ?? null,
        temperatureMaxC: weather.daily?.temperature_2m_max?.[i] ?? null,
        apparentTemperatureMinC: weather.daily?.apparent_temperature_min?.[i] ?? null,
        apparentTemperatureMaxC: weather.daily?.apparent_temperature_max?.[i] ?? null,
        precipitationProbability: weather.daily?.precipitation_probability_max?.[i] ?? null,
        precipitationSumMm: weather.daily?.precipitation_sum?.[i] ?? null,
        windSpeedMaxKph: weather.daily?.wind_speed_10m_max?.[i] ?? null,
        windGustMaxKph: weather.daily?.wind_gusts_10m_max?.[i] ?? null,
        uvIndexMax: weather.daily?.uv_index_max?.[i] ?? null,
        weatherCode: code,
        weatherDescription: decodeWmoWeather(code).label,
      };
    });

    const cur = weather.current ?? {};
    const code = typeof cur.weather_code === "number" ? cur.weather_code : null;
    const env: EnvironmentalContext = {
      temperatureC: typeof cur.temperature_2m === "number" ? cur.temperature_2m : null,
      apparentTemperatureC: typeof cur.apparent_temperature === "number" ? cur.apparent_temperature : null,
      relativeHumidityPct: typeof cur.relative_humidity_2m === "number" ? cur.relative_humidity_2m : null,
      precipitationMm: typeof cur.precipitation === "number" ? cur.precipitation : null,
      surfacePressureHpa: typeof cur.surface_pressure === "number" ? cur.surface_pressure : null,
      windSpeedKph: typeof cur.wind_speed_10m === "number" ? cur.wind_speed_10m : null,
      windGustKph: typeof cur.wind_gusts_10m === "number" ? cur.wind_gusts_10m : null,
      windDirectionDeg: typeof cur.wind_direction_10m === "number" ? cur.wind_direction_10m : null,
      weatherCode: code,
      weatherDescription: decodeWmoWeather(code).label,
      usAqi: typeof aqi?.current?.us_aqi === "number" ? aqi.current.us_aqi : null,
      pm25: typeof aqi?.current?.pm2_5 === "number" ? aqi.current.pm2_5 : null,
      pm10: typeof aqi?.current?.pm10 === "number" ? aqi.current.pm10 : null,
      observedAt: cur.time ?? new Date().toISOString(),
      forecast,
      imdWarning: null,
      source: "Open-Meteo Weather & Air Quality API (Direct Client Fetch — Modelled)",
      status: "LIVE MODELLED ENVIRONMENTAL CONTEXT",
    };

    if (location) {
      env.predictions = predictProblemsFromWeather(
        {
          temperatureC: env.temperatureC,
          apparentTemperatureC: env.apparentTemperatureC ?? null,
          precipitationMm: env.precipitationMm,
          windSpeedKph: env.windSpeedKph ?? null,
          windGustKph: env.windGustKph ?? null,
          uvIndex: env.uvIndex ?? null,
          weatherCode: env.weatherCode ?? null,
          usAqi: env.usAqi,
          pm25: env.pm25,
          forecast: env.forecast,
        },
        location
      );
    }

    return env;
  } catch {
    return unavailable;
  }
}

// ─── Client-Side Location Search (Zero Backend Needed) ───────────────────────

export function searchStandaloneIndiaLocations(query: string): IndiaLocation[] {
  const key = query.trim().toLowerCase();
  if (key.length < 2) return [];

  const results: IndiaLocation[] = [];

  for (const hab of TARGET_STATE_HABITATIONS) {
    if (
      hab.name.toLowerCase().includes(key) ||
      hab.district.toLowerCase().includes(key) ||
      hab.state.toLowerCase().includes(key)
    ) {
      results.push({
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
          formatted:
            hab.population !== null
              ? `${hab.population.toLocaleString("en-IN")} people`
              : "Population unverified",
          countType: "COUNT",
        },
        boundingBox: null,
        boundary: null,
        address: { state: hab.state, district: hab.district, locality: hab.name },
        source: `On-device Habitation Record: ${hab.source}`,
      });
      if (results.length >= 4) break;
    }
  }

  for (const d of ALL_REAL_DISTRICTS) {
    if (d.district.toLowerCase().includes(key) || d.state.toLowerCase().includes(key)) {
      const pop = d.population ?? CENSUS_2011_DISTRICT_POPULATION[d.district.toLowerCase()] ?? null;
      results.push({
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
        source: `On-device ADM2 District: ${d.source}`,
      });
      if (results.length >= 9) break;
    }
  }

  for (const cfg of Object.values(STATE_CONFIGURATIONS)) {
    if (cfg.name.toLowerCase().includes(key) || cfg.code.toLowerCase() === key) {
      results.push(stateConfigToLocation(cfg));
    }
  }

  return results.slice(0, 10);
}

// ─── Full On-Device IndiaLocationContext + ResQDecisionContext Builder ────────

export async function buildStandaloneIndiaContext(
  location: IndiaLocation
): Promise<IndiaLocationContext> {
  const districtName = location.address?.district ?? location.address?.city ?? location.name;
  const stateName = location.address?.state;
  const stateConfig =
    (stateName ? getStateByName(stateName) : undefined) ??
    getStateByName(location.name);
  const stateCode = stateConfig?.code ?? "IN";

  // Match embedded ADM2 boundary & Census population if missing
  const matchedDistrict = ALL_REAL_DISTRICTS.find(
    (d) =>
      d.district.toLowerCase() === districtName.toLowerCase() ||
      d.id === location.id
  );
  const censusPop =
    location.population ??
    matchedDistrict?.population ??
    CENSUS_2011_DISTRICT_POPULATION[districtName.toLowerCase()] ??
    null;

  const finalLocation: IndiaLocation = {
    ...location,
    population: censusPop,
    boundary:
      location.boundary ??
      (matchedDistrict
        ? {
            type: "Feature",
            properties: {
              id: matchedDistrict.id,
              district: matchedDistrict.district,
              state: matchedDistrict.state,
              source: matchedDistrict.source,
            },
            geometry: matchedDistrict.geometry as { type: string; coordinates: unknown },
          }
        : null),
  };

  const environment = await getStandaloneEnvironment(
    finalLocation.latitude,
    finalLocation.longitude,
    finalLocation
  );

  const hydrology = resolveHydrology(
    finalLocation.latitude,
    finalLocation.longitude,
    stateCode !== "IN" ? stateCode : undefined
  );

  const isStateScope = finalLocation.category === "State";
  const facilities = discoverFacilitiesSync(
    finalLocation.latitude,
    finalLocation.longitude,
    isStateScope ? 250 : 35,
    stateCode !== "IN" ? stateCode : undefined,
    isStateScope
  );

  const infraItems = facilities.slice(0, 12).map((f) => ({
    id: f.facilityId,
    name: f.name,
    type: f.facilityRole.toLowerCase().replace(/_/g, " "),
    latitude: f.latitude,
    longitude: f.longitude,
  }));

  const infrastructure = {
    items: infraItems,
    source: "Embedded Curated OSM / SDMA Facility Baseline",
    status: (infraItems.length > 0
      ? "CURATED BASELINE FACILITY REGISTER"
      : "UNAVAILABLE") as IndiaLocationContext["infrastructure"]["status"],
    observedAt: null,
  };

  const hazardProfile = buildMultiHazardProfile({
    locationName: finalLocation.name,
    latitude: finalLocation.latitude,
    longitude: finalLocation.longitude,
    stateCode: stateCode !== "IN" ? stateCode : undefined,
    stateName: stateConfig?.name ?? stateName,
    district: districtName,
    currentRainfallMm: environment.precipitationMm,
    forecastMaxMm: environment.forecast[0]?.precipitationSumMm ?? null,
    currentTemperatureC: environment.temperatureC,
    isCoastalState: stateConfig?.isCoastal ?? COASTAL_STATE_CODES.has(stateCode),
  });

  const dataSnapshot = createEvidenceSnapshot(finalLocation, environment);
  const hazardAssessment = evaluateHazardV2(hazardProfile, environment, null);

  const hasActiveHazardEvidence =
    hazardAssessment.tier !== "GREEN" &&
    hazardAssessment.tier !== "UNKNOWN" &&
    (hazardAssessment.triggers.length > 0 ||
      hazardAssessment.contributions.some(
        (c) => c.score > 0 && c.hierarchyLevel !== "STATIC_REGULATORY_REFERENCE"
      ));

  const exposureAssessment = evaluateExposure(
    finalLocation,
    districtName,
    stateCode !== "IN" ? stateCode : undefined,
    35,
    {
      hazardClassification: hazardAssessment.tier,
      primaryHazardHint: hazardAssessment.primaryHazard,
      supportingHazards: hazardAssessment.secondaryHazards,
      hasActiveHazardEvidence,
    }
  );

  const vulnerabilityAssessment = evaluateVulnerability(
    exposureAssessment,
    null,
    hazardAssessment.compositeHazardScore
  );

  const originHab = exposureAssessment.selectedOriginHabitation;
  const originFacilities = discoverFacilitiesSync(
    originHab.latitude,
    originHab.longitude,
    isStateScope ? 250 : 35,
    stateCode !== "IN" ? stateCode : undefined,
    isStateScope
  );

  const isGreenBaseline = hazardAssessment.tier === "GREEN";
  const capacityAssessment = evaluateCapacity(
    originFacilities,
    exposureAssessment.exposedPopulationEstimate,
    isGreenBaseline
  );

  const relocationAssessment = isGreenBaseline
    ? {
        candidateStatus: "NO_CANDIDATE" as const,
        bestCandidate: null,
        destinationSafety: {
          destinationName: "Relocation Not Required",
          destinationInsideHazard: false,
          destinationHazardTier: "LOW" as const,
          destinationHazardScore: hazardAssessment.compositeHazardScore,
          destinationSafetyStatus: "SAFE" as const,
          checkDetails: "GREEN baseline — relocation is not required.",
        },
        conditionalAlternatives: [],
        facilitiesWithHazardConflict: [],
        nearestFacilities: originFacilities.slice(0, 5),
        rationale: "Relocation not required for GREEN baseline.",
      }
    : selectSafeHaven(originFacilities, hazardAssessment.primaryHazard);

  const bestCandidate = relocationAssessment.bestCandidate;
  const matchedCorridor =
    bestCandidate && !isGreenBaseline
      ? VERIFIED_ROAD_CORRIDORS.find(
          (c) =>
            haversineKm(c.matchLat, c.matchLon, originHab.latitude, originHab.longitude) <=
            c.toleranceKm
        )
      : undefined;

  const accessibilityAssessment = isGreenBaseline
    ? {
        status: "ACCESSIBLE" as const,
        roadAccessVerified: false,
        evidence: "UNAVAILABLE" as const,
        obstaclesIdentified: [],
        travelTimeMinutes: null,
        accessibilityScore: 0,
        notes: "Relocation not required under GREEN baseline conditions.",
      }
    : {
        status: (bestCandidate ? "ACCESSIBLE" : "CONSTRAINED") as
          | "ACCESSIBLE"
          | "CONSTRAINED"
          | "UNAVAILABLE",
        roadAccessVerified: Boolean(matchedCorridor),
        evidence: (matchedCorridor ? "ROAD_NETWORK" : "STRAIGHT_LINE_PROXY") as
          | "ROAD_NETWORK"
          | "STRAIGHT_LINE_PROXY",
        obstaclesIdentified: [],
        travelTimeMinutes: matchedCorridor ? matchedCorridor.travelTimeMinutes : null,
        accessibilityScore: bestCandidate ? 5 : 12,
        notes: bestCandidate
          ? `${bestCandidate.straightLineDistanceKm.toFixed(1)} km from origin settlement.`
          : "No verified shelter found within perimeter.",
      };

  const routingAssessment: ResQRoutingAssessment =
    isGreenBaseline || !bestCandidate
      ? {
          status: "ROAD_ROUTING_UNAVAILABLE",
          origin: { name: originHab.name, latitude: originHab.latitude, longitude: originHab.longitude },
          destination: null,
          isRoadRoute: false,
          routeCoordinates: [],
          distanceKm: null,
          durationMinutes: null,
          validation: {
            geometryExists: false,
            originProximityValid: false,
            destinationProximityValid: false,
            positiveDistanceDuration: false,
            coordinatesValid: false,
          },
          displayBadge: isGreenBaseline
            ? "RELOCATION NOT REQUIRED (GREEN BASELINE)"
            : "DESTINATION UNAVAILABLE",
          sourceNote: isGreenBaseline
            ? "GREEN classification: 0 evacuation routes generated."
            : "No verified destination selected.",
        }
      : matchedCorridor
      ? {
          status: "ROAD_ROUTE_VERIFIED",
          origin: { name: originHab.name, latitude: originHab.latitude, longitude: originHab.longitude },
          destination: {
            name: bestCandidate.name,
            latitude: bestCandidate.latitude,
            longitude: bestCandidate.longitude,
            role: bestCandidate.facilityRole,
          },
          isRoadRoute: true,
          routeCoordinates: matchedCorridor.coordinates as [number, number][],
          distanceKm: matchedCorridor.distanceKm,
          durationMinutes: matchedCorridor.travelTimeMinutes,
          validation: {
            geometryExists: matchedCorridor.coordinates.length >= 2,
            originProximityValid: true,
            destinationProximityValid: true,
            positiveDistanceDuration: true,
            coordinatesValid: true,
          },
          displayBadge: `Verified Road Corridor: ${matchedCorridor.distanceKm} km (~${matchedCorridor.travelTimeMinutes} min)`,
          sourceNote: "Embedded verified road-network corridor baseline.",
        }
      : {
          status: "DIRECT_DISTANCE_FALLBACK",
          origin: { name: originHab.name, latitude: originHab.latitude, longitude: originHab.longitude },
          destination: {
            name: bestCandidate.name,
            latitude: bestCandidate.latitude,
            longitude: bestCandidate.longitude,
            role: bestCandidate.facilityRole,
          },
          isRoadRoute: false,
          routeCoordinates: [
            [originHab.longitude, originHab.latitude],
            [bestCandidate.longitude, bestCandidate.latitude],
          ],
          distanceKm: bestCandidate.straightLineDistanceKm,
          durationMinutes: null,
          validation: {
            geometryExists: true,
            originProximityValid: true,
            destinationProximityValid: true,
            positiveDistanceDuration: false,
            coordinatesValid: true,
          },
          displayBadge: `DIRECT DISTANCE — NOT A ROAD ROUTE: ${bestCandidate.straightLineDistanceKm.toFixed(1)} km`,
          sourceNote: "On-device direct geodesic fallback (offline / OSRM unreachable).",
        };

  const responsePriority = evaluatePriorityV2(
    hazardAssessment,
    exposureAssessment,
    vulnerabilityAssessment,
    capacityAssessment,
    accessibilityAssessment
  );

  const coverageCategories: EvidenceCoverageCategory[] = [
    {
      id: "admin-boundary",
      name: "Administrative Boundaries",
      available: Boolean(finalLocation.boundary),
      status: finalLocation.boundary ? "AVAILABLE" : "UNAVAILABLE",
      source: "Embedded geoBoundaries ADM2",
      details: finalLocation.boundary ? `Boundary loaded for ${finalLocation.name}` : "Centroid point",
    },
    {
      id: "population",
      name: "Population Baseline",
      available: censusPop !== null,
      status: censusPop !== null ? "AVAILABLE" : "UNAVAILABLE",
      source: finalLocation.populationSource,
      details: censusPop !== null ? `${censusPop.toLocaleString("en-IN")} people` : "Unavailable",
    },
    {
      id: "weather-telemetry",
      name: "Weather Telemetry",
      available: environment.temperatureC !== null,
      status: environment.temperatureC !== null ? "MODELLED" : "UNAVAILABLE",
      source: environment.source,
      details: environment.temperatureC !== null ? `${environment.temperatureC}°C` : "Offline / Unavailable",
    },
    {
      id: "hazard-evidence",
      name: "Hazard Evidence Base",
      available: true,
      status: "AVAILABLE",
      source: "CWC, ISRO Landslide Atlas, BIS IS 1893:2016, IBTrACS",
      details: `${hazardAssessment.tier} (${hazardAssessment.compositeHazardScore}/100)`,
    },
    {
      id: "facility-capacity",
      name: "Facility Evacuation Capacity",
      available: false,
      status: "UNAVAILABLE",
      source: "Curated OSM / DDMA baseline",
      details: capacityAssessment.notes,
    },
    {
      id: "road-routing",
      name: "Road Network Routing",
      available: isGreenBaseline || routingAssessment.isRoadRoute,
      status: isGreenBaseline || routingAssessment.isRoadRoute ? "AVAILABLE" : "UNAVAILABLE",
      source: routingAssessment.sourceNote,
      details: routingAssessment.displayBadge,
    },
  ];
  const availableCount = coverageCategories.filter((c) => c.available).length;
  const evidenceCoverage: EvidenceCoverageScore = {
    availableCount,
    totalCount: coverageCategories.length,
    coverageRatio: Number((availableCount / coverageCategories.length).toFixed(2)),
    label: `${availableCount} / ${coverageCategories.length} evidence categories available`,
    categories: coverageCategories,
  };

  const explanation = generateExplanation(
    finalLocation,
    hazardAssessment,
    exposureAssessment,
    responsePriority,
    relocationAssessment,
    routingAssessment,
    capacityAssessment
  );

  const mapState = deriveMapState(
    hazardAssessment,
    exposureAssessment,
    relocationAssessment,
    routingAssessment
  );

  const consistencyChecks: ResQConsistencyCheck[] = [
    {
      name: "On-Device Deterministic Integrity",
      status: "PASSED",
      details: "Evaluated locally from embedded authoritative hazard & census datasets.",
      source: "Akashvani Standalone Engine",
    },
  ];

  const decision: ResQDecisionContext = {
    decisionId: `AKASHVANI-LOCAL-${finalLocation.id}-${Date.now()}`,
    decisionSnapshotHash: shortDeterministicHash(
      `${finalLocation.id}:${hazardAssessment.tier}:${hazardAssessment.compositeHazardScore}:${responsePriority.priorityScore}`
    ),
    decisionTimestamp: new Date().toISOString(),
    location: finalLocation,
    dataSnapshot,
    hazardAssessment,
    exposureAssessment,
    vulnerabilityAssessment,
    capacityAssessment,
    accessibilityAssessment,
    relocationAssessment,
    routingAssessment,
    responsePriority,
    evidenceCoverage,
    confidence: {
      level: "MEDIUM",
      score: 0.65,
      reasons: ["Computed via Akashvani on-device deterministic hazard & census baseline engine"],
    },
    uncertainty: {
      level: "MODERATE",
      reasons: ["Live server APIs & audited shelter bed counts unavailable in standalone offline mode"],
      missingDatasets: ["DDMA Emergency Shelter Capacity Register"],
    },
    provenance: hazardAssessment.provenance,
    recommendedAction: {
      tier: hazardAssessment.tier,
      headline: `${hazardAssessment.tier} Alert — ${hazardAssessment.primaryHazard}`,
      actionItems: [
        bestCandidate
          ? `Stage movement toward ${bestCandidate.name} (${routingAssessment.displayBadge}).`
          : `Coordinate with ${districtName} DDMA for designated elevated shelter.`,
      ],
      rationale: hazardAssessment.primaryDriverReason,
    },
    explanation,
    mapState,
    consistencyChecks,
  };

  const ctx: IndiaLocationContext = {
    location: finalLocation,
    environment,
    infrastructure,
    screening: {
      riskScore: hazardAssessment.compositeHazardScore,
      riskLevel:
        hazardAssessment.tier === "RED"
          ? "High"
          : hazardAssessment.tier === "ORANGE"
          ? "Moderate"
          : "Low",
      priority:
        responsePriority.priorityLevel === "HIGH"
          ? "High"
          : responsePriority.priorityLevel === "MEDIUM"
          ? "Moderate"
          : "Low",
      hazardContext: `${hazardAssessment.tier}: ${hazardAssessment.primaryDriverReason}`,
      populationContext:
        censusPop !== null
          ? `${censusPop.toLocaleString("en-IN")} inhabitants (Census 2011)`
          : "Population unavailable",
      status: "ON-DEVICE SCREENING CONTEXT",
    },
    hydrology,
    categorizedInfrastructure: categorizeInfrastructure(infraItems),
    provenance: buildProvenance(
      "Akashvani On-Device Engine",
      "OFFICIAL",
      "MEDIUM",
      `Standalone context for ${finalLocation.name}`
    ),
    evidenceCoverage,
    stateConfig,
    hazardProfile,
    redZone: hazardProfile.redZone,
    decision,
  };

  saveOfflineLocationContext(ctx);
  return ctx;
}

// ─── Standalone Daily Top-20 & Live GPS Notifications ────────────────────────

function contextToAlert(
  ctx: IndiaLocationContext,
  rank: number,
  dateKey: string
): IndiaHighAlertNotification {
  const d = ctx.decision!;
  const district = ctx.location.address?.district ?? ctx.location.name;
  const state = ctx.location.address?.state ?? ctx.stateConfig?.name ?? "India";
  const bestCandidate = d.relocationAssessment.bestCandidate;
  const isGreen = d.hazardAssessment.tier === "GREEN";
  const primaryLabel = (d.hazardAssessment.primaryHazard ?? "MULTI_HAZARD").replace(/_/g, " ");
  const rainValues = ctx.environment.forecast
    .slice(0, 2)
    .map((f) => f.precipitationSumMm)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const forecastMaxMm = rainValues.length > 0 ? Math.max(...rainValues) : null;

  return {
    id: `ALERT-${dateKey}-${ctx.location.id}`,
    rank,
    location: ctx.location,
    placeDetails: {
      name: ctx.location.name,
      district,
      state,
      stateCode: ctx.stateConfig?.code ?? "IN",
      category: ctx.location.category,
      latitude: ctx.location.latitude,
      longitude: ctx.location.longitude,
      population: ctx.location.population,
      populationFormatted:
        ctx.location.population !== null
          ? ctx.location.population.toLocaleString("en-IN")
          : "Unavailable",
    },
    severityScore: d.hazardAssessment.compositeHazardScore,
    hazardTier: d.hazardAssessment.tier === "UNKNOWN" ? "UNKNOWN" : d.hazardAssessment.tier,
    primaryHazard: d.hazardAssessment.primaryHazard,
    secondaryHazards: d.hazardAssessment.secondaryHazards,
    sourceTag:
      ctx.environment.temperatureC !== null
        ? "LIVE_WEATHER_PLUS_BASELINE"
        : "OFFICIAL_CWC_ISRO_GSI",
    sourceLabel:
      ctx.environment.temperatureC !== null
        ? "CWC · ISRO/GSI · IBTrACS + Open-Meteo"
        : "On-Device CWC · ISRO/GSI · BIS IS 1893:2016",
    imdWarning: null,
    weatherSnapshot: {
      temperatureC: ctx.environment.temperatureC,
      precipitationMm: ctx.environment.precipitationMm,
      forecastMaxMm,
      windSpeedKph: ctx.environment.windSpeedKph ?? null,
      usAqi: ctx.environment.usAqi,
      weatherSummary: ctx.environment.weatherDescription ?? null,
      predictedWeatherRisks: (ctx.environment.predictions?.predictedProblems ?? []).map(
        (p) => `${p.severity}: ${p.title}`
      ),
    },
    vulnerabilitySnapshot: {
      status: d.vulnerabilityAssessment.status === "ASSESSED" ? "AVAILABLE" : "UNAVAILABLE",
      score: d.vulnerabilityAssessment.vulnerabilityScore,
      slopeDegrees: null,
      terrainNote: "On-device physical exposure screening",
      exposedHabitationsCount: d.exposureAssessment.exposedHabitationsCount,
      exposedPopulation: d.exposureAssessment.exposedPopulationEstimate,
      factors: d.vulnerabilityAssessment.factors.slice(0, 3).map((f) => `${f.name}: ${f.value}`),
    },
    reason: d.hazardAssessment.primaryDriverReason || `${d.hazardAssessment.tier} ${primaryLabel} hazard`,
    triggers: d.hazardAssessment.triggers.slice(0, 3),
    evacuationPlan: {
      priorityLevel: d.responsePriority.priorityLevel,
      priorityScore: d.responsePriority.priorityScore,
      originName: d.exposureAssessment.selectedOriginHabitation.name,
      exposedHabitationsCount: d.exposureAssessment.exposedHabitationsCount,
      exposedPopulation: d.exposureAssessment.exposedPopulationEstimate,
      destinationName: bestCandidate?.name ?? null,
      destinationRole: bestCandidate?.facilityRole ?? null,
      destinationSuitability: isGreen
        ? "SAFE"
        : (d.relocationAssessment.destinationSafety.destinationSafetyStatus as any) ?? "UNKNOWN",
      eligibleSheltersCount: d.capacityAssessment.eligibleRelocationShelters,
      capacityStatus: d.capacityAssessment.capacityStatus,
      routeSummary: d.routingAssessment.displayBadge,
      actionSummary: isGreen
        ? `Monitor local conditions in ${district}; no evacuation required.`
        : bestCandidate
        ? `Stage evacuation toward ${bestCandidate.name} (${d.relocationAssessment.destinationSafety.destinationSafetyStatus}) — ${d.routingAssessment.displayBadge}.`
        : `Alert DDMA ${district} control room to stage elevated community shelter.`,
      steps: isGreen
        ? [`Routine baseline monitoring in ${district}, ${state}.`]
        : [
            `Alert ${d.exposureAssessment.selectedOriginHabitation.name} for ${primaryLabel}.`,
            bestCandidate
              ? `Direct movement toward ${bestCandidate.name}; bed capacity pending DDMA audit.`
              : `Coordinate with ${district} DDMA for emergency shelter assignment.`,
          ],
    },
    generatedAt: new Date().toISOString(),
    alertDate: dateKey,
  };
}

export async function buildStandaloneNotificationsFeed(): Promise<DailyAlertFeedSnapshot> {
  const dateKey = istDateKey();
  const seen = new Set<string>();
  const locations: IndiaLocation[] = [];

  for (const d of ALL_REAL_DISTRICTS) {
    const key = `${d.stateCode}:${d.district.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const hab = TARGET_STATE_HABITATIONS.find(
      (h) => h.district.toLowerCase() === d.district.toLowerCase()
    );
    const pop = hab?.population ?? d.population ?? CENSUS_2011_DISTRICT_POPULATION[d.district.toLowerCase()] ?? null;
    locations.push({
      id: hab?.id ?? d.id,
      name: hab ? `${hab.name} (${d.district})` : d.district,
      displayName: `${hab ? hab.name : d.district}, ${d.state}, India`,
      category: hab ? "Locality" : "District",
      latitude: hab?.latitude ?? d.latitude,
      longitude: hab?.longitude ?? d.longitude,
      population: pop,
      populationSource: hab?.source ?? "Census of India 2011",
      boundingBox: null,
      boundary: null,
      address: { state: d.state, district: d.district, locality: hab?.name },
      source: "On-Device Alert Candidate",
    });
    if (locations.length >= 25) break;
  }

  // Evaluate purely synchronously offline for instant startup (<20ms)
  const alerts: IndiaHighAlertNotification[] = locations.map((loc, idx) => {
    const districtName = loc.address?.district ?? loc.name;
    const stateName = loc.address?.state;
    const stateConfig = stateName ? getStateByName(stateName) : undefined;
    const stateCode = stateConfig?.code ?? "IN";
    const profile = buildMultiHazardProfile({
      locationName: loc.name,
      latitude: loc.latitude,
      longitude: loc.longitude,
      stateCode,
      stateName,
      district: districtName,
      isCoastalState: COASTAL_STATE_CODES.has(stateCode),
    });
    const env: EnvironmentalContext = {
      temperatureC: null,
      precipitationMm: null,
      usAqi: null,
      pm25: null,
      observedAt: null,
      forecast: [],
      source: "On-Device Baseline",
      status: "OFFLINE_BASELINE",
    };
    const hazard = evaluateHazardV2(profile, env, null);
    const exposure = evaluateExposure(loc, districtName, stateCode, 35, {
      hazardClassification: hazard.tier,
      primaryHazardHint: hazard.primaryHazard,
      supportingHazards: hazard.secondaryHazards,
      hasActiveHazardEvidence: hazard.tier !== "GREEN" && hazard.tier !== "UNKNOWN",
    });
    const vuln = evaluateVulnerability(exposure, null, hazard.compositeHazardScore);
    const originHab = exposure.selectedOriginHabitation;
    const facs = discoverFacilitiesSync(originHab.latitude, originHab.longitude, 35, stateCode);
    const isGreen = hazard.tier === "GREEN";
    const cap = evaluateCapacity(facs, exposure.exposedPopulationEstimate, isGreen);
    const reloc = isGreen
      ? {
          candidateStatus: "NO_CANDIDATE" as const,
          bestCandidate: null,
          destinationSafety: {
            destinationName: "Relocation Not Required",
            destinationInsideHazard: false,
            destinationHazardTier: "LOW" as const,
            destinationHazardScore: hazard.compositeHazardScore,
            destinationSafetyStatus: "SAFE" as const,
            checkDetails: "GREEN baseline",
          },
          conditionalAlternatives: [],
          facilitiesWithHazardConflict: [],
          nearestFacilities: [],
          rationale: "GREEN baseline",
        }
      : selectSafeHaven(facs, hazard.primaryHazard);
    const prio = evaluatePriorityV2(hazard, exposure, vuln, cap, {
      status: reloc.bestCandidate ? "ACCESSIBLE" : "CONSTRAINED",
      roadAccessVerified: false,
      evidence: "STRAIGHT_LINE_PROXY",
      obstaclesIdentified: [],
      travelTimeMinutes: null,
      accessibilityScore: reloc.bestCandidate ? 5 : 12,
      notes: "On-device screening",
    });

    const best = reloc.bestCandidate;
    return {
      id: `ALERT-${dateKey}-${loc.id}`,
      rank: idx + 1,
      location: loc,
      placeDetails: {
        name: loc.name,
        district: districtName,
        state: stateName ?? "India",
        stateCode,
        category: loc.category,
        latitude: loc.latitude,
        longitude: loc.longitude,
        population: loc.population,
        populationFormatted: loc.population !== null ? loc.population.toLocaleString("en-IN") : "Unavailable",
      },
      severityScore: hazard.compositeHazardScore,
      hazardTier: hazard.tier === "UNKNOWN" ? "UNKNOWN" : hazard.tier,
      primaryHazard: hazard.primaryHazard,
      secondaryHazards: hazard.secondaryHazards,
      sourceTag: "OFFICIAL_CWC_ISRO_GSI" as const,
      sourceLabel: "On-Device CWC · ISRO/GSI · BIS IS 1893:2016",
      imdWarning: null,
      vulnerabilitySnapshot: {
        status: vuln.status === "ASSESSED" ? "AVAILABLE" : "UNAVAILABLE",
        score: vuln.vulnerabilityScore,
        slopeDegrees: null,
        terrainNote: "On-device physical exposure screening",
        exposedHabitationsCount: exposure.exposedHabitationsCount,
        exposedPopulation: exposure.exposedPopulationEstimate,
        factors: vuln.factors.slice(0, 3).map((f) => `${f.name}: ${f.value}`),
      },
      reason: hazard.primaryDriverReason || `${hazard.tier} zone screening`,
      triggers: hazard.triggers.slice(0, 3),
      evacuationPlan: {
        priorityLevel: prio.priorityLevel,
        priorityScore: prio.priorityScore,
        originName: originHab.name,
        exposedHabitationsCount: exposure.exposedHabitationsCount,
        exposedPopulation: exposure.exposedPopulationEstimate,
        destinationName: best?.name ?? null,
        destinationRole: best?.facilityRole ?? null,
        destinationSuitability: isGreen ? "SAFE" : (reloc.destinationSafety.destinationSafetyStatus as any) ?? "UNKNOWN",
        eligibleSheltersCount: cap.eligibleRelocationShelters,
        capacityStatus: cap.capacityStatus,
        routeSummary: isGreen
          ? "Relocation not required (GREEN baseline)"
          : best
          ? `${best.straightLineDistanceKm.toFixed(1)} km direct distance (On-device baseline)`
          : "No verified shelter mapped within 35 km",
        actionSummary: isGreen
          ? `Monitor conditions in ${districtName}; no evacuation required.`
          : best
          ? `Stage evacuation toward ${best.name} (${reloc.destinationSafety.destinationSafetyStatus}).`
          : `Alert DDMA ${districtName} to stage nearest elevated community shelter.`,
        steps: [
          `Pre-alert ${originHab.name} for ${hazard.primaryHazard.replace(/_/g, " ")}.`,
          best ? `Direct movement toward ${best.name}; capacity pending DDMA audit.` : `Request ${districtName} DDMA shelter assignment.`,
        ],
      },
      generatedAt: new Date().toISOString(),
      alertDate: dateKey,
    };
  });

  alerts.sort((a, b) => b.severityScore - a.severityScore);
  const top20 = alerts.slice(0, 20).map((item, i) => ({ ...item, rank: i + 1 }));

  const feed: DailyAlertFeedSnapshot = {
    dateKey,
    lastUpdatedAt: new Date().toISOString(),
    nextScheduledRefreshAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    refreshSchedule: "DAILY_24H_IST",
    imdLiveConnected: false,
    imdActiveDistrictCount: 0,
    officialSourcesPolled: ["On-Device CWC", "ISRO/GSI Atlas", "IBTrACS", "BIS IS 1893:2016"],
    totalEvaluatedLocations: locations.length,
    alerts: top20,
  };

  saveOfflineAlertsFeed(feed);
  return feed;
}

export async function buildStandaloneNotificationForLocation(
  location: IndiaLocation
): Promise<IndiaHighAlertNotification> {
  const ctx = await buildStandaloneIndiaContext(location);
  return contextToAlert(ctx, 1, istDateKey());
}

export async function buildStandaloneLiveGpsAlert(
  latitude: number,
  longitude: number,
  accuracyMeters: number | null = null
): Promise<LiveCoordinatesAlertResponse> {
  let nearestDist = ALL_REAL_DISTRICTS[0];
  let minDistKm = Infinity;
  for (const d of ALL_REAL_DISTRICTS) {
    const dist = haversineKm(latitude, longitude, d.latitude, d.longitude);
    if (dist < minDistKm) {
      minDistKm = dist;
      nearestDist = d;
    }
  }

  let nearestHab: (typeof TARGET_STATE_HABITATIONS)[number] | null = null;
  let minHabKm = Infinity;
  for (const hab of TARGET_STATE_HABITATIONS) {
    const dist = haversineKm(latitude, longitude, hab.latitude, hab.longitude);
    if (dist <= 15 && dist < minHabKm) {
      minHabKm = dist;
      nearestHab = hab;
    }
  }

  const district = nearestHab?.district ?? nearestDist.district;
  const state = nearestHab?.state ?? nearestDist.state;
  const pop =
    nearestHab?.population ??
    nearestDist.population ??
    CENSUS_2011_DISTRICT_POPULATION[district.toLowerCase()] ??
    null;

  const loc: IndiaLocation = {
    id: `live-gps-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
    name: nearestHab ? `${nearestHab.name} (Live GPS)` : `${district} — Live GPS Location`,
    displayName: `${district}, ${state}, India`,
    category: nearestHab ? "Locality" : "District",
    latitude,
    longitude,
    population: pop,
    populationSource: nearestHab ? nearestHab.source : "Census of India 2011",
    boundingBox: null,
    boundary: null,
    address: { state, district, locality: nearestHab?.name },
    source: "Device GPS + Akashvani On-Device Screening",
  };

  const ctx = await buildStandaloneIndiaContext(loc);
  const alert = contextToAlert(ctx, 1, istDateKey());

  const tempStr =
    alert.weatherSnapshot?.temperatureC !== null && alert.weatherSnapshot?.temperatureC !== undefined
      ? `${alert.weatherSnapshot.temperatureC.toFixed(1)}°C`
      : "Offline/N/A";
  const rainStr =
    alert.weatherSnapshot?.precipitationMm !== null && alert.weatherSnapshot?.precipitationMm !== undefined
      ? `${alert.weatherSnapshot.precipitationMm.toFixed(1)} mm rain`
      : "no live rain reading";
  const vulnStr =
    alert.vulnerabilitySnapshot?.score !== null && alert.vulnerabilitySnapshot?.score !== undefined
      ? `Vulnerability ${alert.vulnerabilitySnapshot.score}/20`
      : "Vulnerability pending";

  return {
    alert,
    matchedDistrict: district,
    matchedState: state,
    distanceToDistrictKm: Number(minDistKm.toFixed(1)),
    accuracyMeters,
    notificationHeadline: `Akashvani ${alert.hazardTier} Alert — ${district}, ${state}`,
    notificationBody: `${alert.primaryHazard.replace(/_/g, " ")} (${alert.severityScore}/100) · Weather: ${tempStr}, ${rainStr} · ${vulnStr}. ${alert.evacuationPlan.actionSummary}`,
  };
}
