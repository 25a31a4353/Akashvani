import type {
  AlertPlaceDetails,
  AlertSourceTag,
  AlertVulnerabilitySnapshot,
  AlertWeatherSnapshot,
  DailyAlertFeedSnapshot,
  IndiaHighAlertNotification,
  LiveCoordinatesAlertResponse,
} from "../../shared/notifications";
import type {
  EnvironmentalContext,
  IndiaLocation,
} from "../../shared/india";
import { getStateByName, STATE_CONFIGURATIONS } from "../../shared/india";
import type { ImdWarningContext } from "../../shared/multiState";
import { VERIFIED_ROAD_CORRIDORS } from "../../shared/verifiedRoadCorridors";
import {
  ALL_REAL_DISTRICTS,
  CENSUS_2011_DISTRICT_POPULATION,
} from "./hazards/data/realDistricts";
import { TARGET_STATE_HABITATIONS } from "./hazards/data/habitations";
import { buildMultiHazardProfile } from "./hazards/engine";
import { discoverFacilitiesSync } from "./hazards/facilityDiscovery";
import {
  fetchAllImdNowcasts,
  getEnvironmentalContext,
  resolveImdDistrictWarning,
} from "./environment";
import { resolveTerrain } from "./multiState";
import { predictProblemsFromWeather } from "./weatherPredictiveEngine";
import { evaluateHazardV2 } from "./decision/hazardEngineV2";
import { evaluateExposure } from "./decision/exposureEngine";
import { evaluateVulnerability } from "./decision/vulnerabilityEngine";
import { evaluateCapacity } from "./decision/capacityEngine";
import { selectSafeHaven } from "./decision/safeHavenEngine";
import { evaluatePriorityV2 } from "./decision/priorityEngine";

const OFFICIAL_SOURCES_POLLED = [
  "IMD Mausam District Nowcast",
  "CWC Hydrological Network",
  "ISRO/GSI Landslide Atlas",
  "IMD/IBTrACS Cyclone Tracks",
  "BIS IS 1893:2016 Seismic Zones",
  "Open-Meteo NWP Live Telemetry",
];

const COASTAL_STATE_CODES = new Set([
  "AP",
  "OD",
  "TN",
  "KL",
  "MH",
  "KA",
  "WB",
  "GJ",
  "GA",
]);

const ADDITIONAL_HIGH_RISK_CORRIDORS: Array<{
  id: string;
  name: string;
  district: string;
  state: string;
  stateCode: string;
  latitude: number;
  longitude: number;
  population: number | null;
}> = [
  {
    id: "DIST-UK-CHA",
    name: "Chamoli",
    district: "Chamoli",
    state: "Uttarakhand",
    stateCode: "UK",
    latitude: 30.405,
    longitude: 79.33,
    population: 391605,
  },
  {
    id: "DIST-UK-UTK",
    name: "Uttarkashi",
    district: "Uttarkashi",
    state: "Uttarakhand",
    stateCode: "UK",
    latitude: 30.7268,
    longitude: 78.4354,
    population: 330086,
  },
  {
    id: "DIST-WB-HGL",
    name: "Hooghly",
    district: "Hooghly",
    state: "West Bengal",
    stateCode: "WB",
    latitude: 22.8963,
    longitude: 88.2461,
    population: 5519145,
  },
  {
    id: "DIST-AP-VSP",
    name: "Visakhapatnam",
    district: "Visakhapatnam",
    state: "Andhra Pradesh",
    stateCode: "AP",
    latitude: 17.6868,
    longitude: 83.2185,
    population: 4290589,
  },
  {
    id: "DIST-AP-VIJ",
    name: "Vijayawada",
    district: "NTR",
    state: "Andhra Pradesh",
    stateCode: "AP",
    latitude: 16.5062,
    longitude: 80.648,
    population: 1048240,
  },
];

let cachedDailySnapshot: DailyAlertFeedSnapshot | null = null;
let cachedSnapshotExpiresAt = 0;
let dailyRefreshTimer: ReturnType<typeof setInterval> | null = null;
const manualGeneratedAlerts = new Map<string, IndiaHighAlertNotification>();

export function getIstDateKey(date: Date = new Date()): string {
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function getNextDailyRefreshIso(now: Date = new Date()): string {
  const next = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return next.toISOString();
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeDistrictKey(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z]/g, "");
}

function buildImdLookupMap(items: ImdWarningContext[]): Map<string, ImdWarningContext> {
  const map = new Map<string, ImdWarningContext>();
  for (const item of items) {
    const key = normalizeDistrictKey(item.district);
    if (!key) continue;
    map.set(key, item);
  }
  return map;
}

function matchImdWarning(
  lookup: Map<string, ImdWarningContext>,
  districtName: string,
  stateName?: string
): ImdWarningContext | null {
  const norm = normalizeDistrictKey(districtName);
  if (!norm) return null;
  const exact = lookup.get(norm);
  if (exact) return { ...exact, state: stateName ?? exact.state };
  let matched: ImdWarningContext | null = null;
  lookup.forEach((value, key) => {
    if (matched) return;
    if (key.includes(norm) || norm.includes(key)) {
      matched = { ...value, state: stateName ?? value.state };
    }
  });
  return matched;
}

async function fetchBatchLiveWeather(
  candidates: Array<{ latitude: number; longitude: number }>
): Promise<Array<{ currentRainfallMm: number | null; forecastMaxMm: number | null; currentTemperatureC: number | null }>> {
  const empty = candidates.map(() => ({
    currentRainfallMm: null,
    forecastMaxMm: null,
    currentTemperatureC: null,
  }));
  if (!candidates.length) return empty;

  try {
    const lats = candidates.map((c) => c.latitude.toFixed(3)).join(",");
    const lons = candidates.map((c) => c.longitude.toFixed(3)).join(",");
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,precipitation&daily=precipitation_sum&forecast_days=3&timezone=Asia%2FKolkata`;
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return empty;
    const raw = (await res.json()) as unknown;
    const rows = Array.isArray(raw) ? raw : [raw];
    return candidates.map((_, idx) => {
      const item = rows[idx] as
        | {
            current?: { temperature_2m?: number; precipitation?: number };
            daily?: { precipitation_sum?: Array<number | null> };
          }
        | undefined;
      if (!item) return empty[idx];
      const dailyRain = (item.daily?.precipitation_sum ?? []).filter(
        (v): v is number => typeof v === "number" && Number.isFinite(v)
      );
      return {
        currentTemperatureC:
          typeof item.current?.temperature_2m === "number" ? item.current.temperature_2m : null,
        currentRainfallMm:
          typeof item.current?.precipitation === "number" ? item.current.precipitation : null,
        forecastMaxMm: dailyRain.length > 0 ? Math.max(...dailyRain) : null,
      };
    });
  } catch {
    return empty;
  }
}

function buildMinimalEnvironment(
  imdWarning: ImdWarningContext | null,
  weather: { currentRainfallMm: number | null; forecastMaxMm: number | null; currentTemperatureC: number | null }
): EnvironmentalContext {
  return {
    temperatureC: weather.currentTemperatureC,
    precipitationMm: weather.currentRainfallMm,
    usAqi: null,
    pm25: null,
    observedAt: weather.currentTemperatureC !== null ? new Date().toISOString() : null,
    forecast:
      weather.forecastMaxMm !== null
        ? [
            {
              date: getIstDateKey(),
              temperatureMinC: null,
              temperatureMaxC: weather.currentTemperatureC,
              precipitationProbability: null,
              precipitationSumMm: weather.forecastMaxMm,
              windSpeedMaxKph: null,
              windGustMaxKph: null,
              weatherCode: null,
            },
          ]
        : [],
    imdWarning,
    source: imdWarning
      ? "IMD Mausam District Nowcast + Open-Meteo NWP"
      : "Open-Meteo NWP",
    status: imdWarning
      ? "LIVE IMD WARNING & MODELLED TELEMETRY"
      : weather.currentTemperatureC !== null
      ? "LIVE MODELLED ENVIRONMENTAL CONTEXT"
      : "UNAVAILABLE",
  };
}

function buildCandidatePool(): Array<{
  location: IndiaLocation;
  district: string;
  state: string;
  stateCode: string;
  dedupeKey: string;
}> {
  const seenDistrict = new Set<string>();
  const pool: Array<{
    location: IndiaLocation;
    district: string;
    state: string;
    stateCode: string;
    dedupeKey: string;
  }> = [];

  // 1. Prioritize named high-exposure benchmark habitations first (ensures landmark hotspots keep full locality resolution)
  for (const hab of TARGET_STATE_HABITATIONS) {
    const key = `${hab.stateCode}:${hab.district.toLowerCase()}`;
    if (seenDistrict.has(key)) continue;
    seenDistrict.add(key);
    pool.push({
      location: {
        id: hab.id,
        name: `${hab.name} (${hab.district})`,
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
              : "Unavailable",
          countType: "COUNT",
        },
        boundingBox: [
          Number((hab.latitude - 0.15).toFixed(3)),
          Number((hab.longitude - 0.15).toFixed(3)),
          Number((hab.latitude + 0.15).toFixed(3)),
          Number((hab.longitude + 0.15).toFixed(3)),
        ],
        boundary: null,
        address: {
          state: hab.state,
          district: hab.district,
          locality: hab.name,
        },
        source: `Authoritative Habitation Record: ${hab.source}`,
      },
      district: hab.district,
      state: hab.state,
      stateCode: hab.stateCode,
      dedupeKey: key,
    });
  }

  // 2. Add remaining authoritative real districts from 13+ states
  for (const d of ALL_REAL_DISTRICTS) {
    const key = `${d.stateCode}:${d.district.toLowerCase()}`;
    if (seenDistrict.has(key)) continue;
    seenDistrict.add(key);
    const pop = d.population ?? CENSUS_2011_DISTRICT_POPULATION[d.district.toLowerCase()] ?? null;
    pool.push({
      location: {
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
          formatted: pop !== null ? `${pop.toLocaleString("en-IN")} people` : "Unavailable",
          countType: "COUNT",
        },
        boundingBox: [
          Number((d.latitude - 0.25).toFixed(3)),
          Number((d.longitude - 0.25).toFixed(3)),
          Number((d.latitude + 0.25).toFixed(3)),
          Number((d.longitude + 0.25).toFixed(3)),
        ],
        boundary: null,
        address: {
          state: d.state,
          district: d.district,
        },
        source: d.source,
      },
      district: d.district,
      state: d.state,
      stateCode: d.stateCode,
      dedupeKey: key,
    });
  }

  // 3. Add national high-risk mountain/delta corridors (e.g. Chamoli, Uttarkashi, Hooghly, Visakhapatnam)
  for (const extra of ADDITIONAL_HIGH_RISK_CORRIDORS) {
    const key = `${extra.stateCode}:${extra.district.toLowerCase()}`;
    if (seenDistrict.has(key)) continue;
    seenDistrict.add(key);
    pool.push({
      location: {
        id: extra.id,
        name: extra.name,
        displayName: `${extra.name}, ${extra.state}, India`,
        category: "District",
        latitude: extra.latitude,
        longitude: extra.longitude,
        population: extra.population,
        populationSource: "Census of India 2011 (Primary Census Abstract — District)",
        boundingBox: [
          Number((extra.latitude - 0.25).toFixed(3)),
          Number((extra.longitude - 0.25).toFixed(3)),
          Number((extra.latitude + 0.25).toFixed(3)),
          Number((extra.longitude + 0.25).toFixed(3)),
        ],
        boundary: null,
        address: {
          state: extra.state,
          district: extra.district,
        },
        source: "ResQ National Hazard Corridor Directory",
      },
      district: extra.district,
      state: extra.state,
      stateCode: extra.stateCode,
      dedupeKey: key,
    });
  }

  return pool;
}

function evaluateNotificationForCandidate(
  input: {
    location: IndiaLocation;
    district: string;
    state: string;
    stateCode: string;
  },
  imdWarning: ImdWarningContext | null,
  weather: {
    currentRainfallMm: number | null;
    forecastMaxMm: number | null;
    currentTemperatureC: number | null;
    windSpeedKph?: number | null;
    usAqi?: number | null;
    weatherSummary?: string | null;
    fullEnv?: EnvironmentalContext | null;
    terrain?: Awaited<ReturnType<typeof resolveTerrain>> | null;
  },
  dateKey: string
): IndiaHighAlertNotification {
  const { location, district, state, stateCode } = input;
  const profile = buildMultiHazardProfile({
    locationName: location.name,
    latitude: location.latitude,
    longitude: location.longitude,
    stateCode,
    stateName: state,
    district,
    slopeDegrees: weather.terrain?.slopeDegrees ?? null,
    elevationMeters: weather.terrain?.elevationMeters ?? null,
    currentRainfallMm: weather.currentRainfallMm,
    forecastMaxMm: weather.forecastMaxMm,
    currentTemperatureC: weather.currentTemperatureC,
    isCoastalState: COASTAL_STATE_CODES.has(stateCode),
  });

  const env = weather.fullEnv ?? buildMinimalEnvironment(imdWarning, weather);
  const hazard = evaluateHazardV2(profile, env, null);

  const hasActiveEvidence =
    hazard.tier !== "GREEN" &&
    hazard.tier !== "UNKNOWN" &&
    (hazard.triggers.length > 0 ||
      hazard.contributions.some((c) => c.score > 0 && c.hierarchyLevel !== "STATIC_REGULATORY_REFERENCE"));

  const exposure = evaluateExposure(location, district, stateCode, 35, {
    hazardClassification: hazard.tier,
    primaryHazardHint: hazard.primaryHazard,
    supportingHazards: hazard.secondaryHazards,
    hasActiveHazardEvidence: hasActiveEvidence,
  });

  const vulnerability = evaluateVulnerability(
    exposure,
    weather.terrain ?? null,
    hazard.compositeHazardScore
  );
  const originHab = exposure.selectedOriginHabitation;
  const facilities = discoverFacilitiesSync(originHab.latitude, originHab.longitude, 35, stateCode);
  const isGreen = hazard.tier === "GREEN";
  const capacity = evaluateCapacity(facilities, exposure.exposedPopulationEstimate, isGreen);
  const reloc = isGreen
    ? {
        candidateStatus: "NO_CANDIDATE" as const,
        bestCandidate: null,
        destinationSafety: {
          destinationSafetyStatus: "SAFE" as const,
        },
      }
    : selectSafeHaven(facilities, hazard.primaryHazard);

  const bestCandidate = reloc.bestCandidate;
  const matchedCorridor =
    bestCandidate && !isGreen
      ? VERIFIED_ROAD_CORRIDORS.find(
          (c) => haversineKm(c.matchLat, c.matchLon, originHab.latitude, originHab.longitude) <= c.toleranceKm
        )
      : undefined;

  const accessibility = {
    status: (bestCandidate ? "ACCESSIBLE" : "CONSTRAINED") as "ACCESSIBLE" | "CONSTRAINED" | "UNAVAILABLE",
    roadAccessVerified: Boolean(matchedCorridor),
    evidence: (matchedCorridor ? "ROAD_NETWORK" : "STRAIGHT_LINE_PROXY") as "ROAD_NETWORK" | "STRAIGHT_LINE_PROXY",
    obstaclesIdentified: [],
    travelTimeMinutes: matchedCorridor ? matchedCorridor.travelTimeMinutes : null,
    accessibilityScore: bestCandidate ? 5 : 12,
    notes: bestCandidate
      ? `${bestCandidate.straightLineDistanceKm.toFixed(1)} km from origin habitation.`
      : "No verified shelter mapped within 35 km perimeter.",
  };

  const priority = evaluatePriorityV2(hazard, exposure, vulnerability, capacity, accessibility);

  const hasActiveImd = imdWarning && imdWarning.warningLevel !== "NO_WARNING";
  const imdBoost =
    imdWarning?.warningLevel === "WARNING"
      ? 25
      : imdWarning?.warningLevel === "ALERT"
      ? 15
      : imdWarning?.warningLevel === "WATCH"
      ? 7
      : 0;

  const effectiveScore = Math.min(100, hazard.compositeHazardScore + imdBoost);
  const effectiveTier: IndiaHighAlertNotification["hazardTier"] =
    imdWarning?.warningLevel === "WARNING" || effectiveScore >= 70
      ? "RED"
      : hazard.tier === "ORANGE" || imdWarning?.warningLevel === "ALERT" || effectiveScore >= 45
      ? "ORANGE"
      : hazard.tier === "GREEN"
      ? "GREEN"
      : "UNKNOWN";

  const sourceTag: AlertSourceTag = hasActiveImd
    ? "OFFICIAL_IMD_NOWCAST"
    : weather.currentTemperatureC !== null
    ? "LIVE_WEATHER_PLUS_BASELINE"
    : "OFFICIAL_CWC_ISRO_GSI";

  const sourceLabel = hasActiveImd
    ? `IMD ${imdWarning!.warningLevel} + CWC / ISRO / GSI`
    : weather.currentTemperatureC !== null
    ? "CWC · ISRO/GSI · IBTrACS + Open-Meteo"
    : "CWC · ISRO/GSI · BIS IS 1893:2016";

  const primaryLabel = (hazard.primaryHazard ?? "MULTI_HAZARD").replace(/_/g, " ");
  const reasonParts: string[] = [];
  if (hasActiveImd) {
    reasonParts.push(`IMD ${imdWarning!.warningLevel}: ${imdWarning!.headline}`);
  }
  if (hazard.primaryDriverReason) {
    reasonParts.push(hazard.primaryDriverReason);
  } else if (hazard.triggers[0]) {
    reasonParts.push(hazard.triggers[0]);
  }
  if (weather.forecastMaxMm !== null && weather.forecastMaxMm >= 35) {
    reasonParts.push(`Forecast 24h peak rainfall ${weather.forecastMaxMm.toFixed(1)} mm`);
  }
  const reason =
    reasonParts.join(" · ") ||
    `${effectiveTier} zone multi-hazard exposure (${primaryLabel}) identified across official district screening datasets.`;

  const routeSummary = isGreen
    ? "Relocation not required (GREEN baseline)"
    : matchedCorridor
    ? `${matchedCorridor.distanceKm} km verified road route (~${matchedCorridor.travelTimeMinutes} min)`
    : bestCandidate
    ? `${bestCandidate.straightLineDistanceKm.toFixed(1)} km direct distance (OSRM route check via Dashboard)`
    : "No verified shelter route available in 35 km perimeter";

  const actionSummary = isGreen
    ? `Monitor local IMD bulletins for ${district}; no mass evacuation triggered.`
    : bestCandidate
    ? `Stage evacuation from ${originHab.name} to ${bestCandidate.name} (${reloc.destinationSafety.destinationSafetyStatus}) — ${routeSummary}.`
    : `Alert DDMA ${district} control room to stage nearest elevated community shelter for ${originHab.name}.`;

  const steps = isGreen
    ? [
        `Maintain routine IMD Mausam weather watch across ${district}, ${state}.`,
        `Verify standby shelter readiness (${capacity.eligibleRelocationShelters} mapped facilities).`,
      ]
    : [
        `Issue pre-alert to ${originHab.name} (${exposure.exposedPopulationEstimate !== null ? `${exposure.exposedPopulationEstimate.toLocaleString("en-IN")} est. exposed` : `${exposure.exposedHabitationsCount} exposed habitation(s)`}) for ${primaryLabel}.`,
        bestCandidate
          ? `Direct movement toward ${bestCandidate.name} (${bestCandidate.facilityRole.replace(/_/g, " ")}, Safety: ${reloc.destinationSafety.destinationSafetyStatus}). Bed capacity pending DDMA audit.`
          : `Request ${district} DDMA to designate elevated safe-haven shelters outside the hazard corridor.`,
        `Corridor status: ${routeSummary}. Hospitals (${capacity.hospitalsExcludedFromShelters}) reserved strictly for medical triage.`,
      ];

  const popValue = location.population ?? exposure.populationValue ?? null;
  const placeDetails: AlertPlaceDetails = {
    name: location.name,
    district,
    state,
    stateCode,
    category: location.category,
    latitude: location.latitude,
    longitude: location.longitude,
    population: popValue,
    populationFormatted: popValue !== null ? popValue.toLocaleString("en-IN") : "Unavailable",
  };

  const predictedWeather = weather.fullEnv
    ? predictProblemsFromWeather(
        {
          temperatureC: weather.fullEnv.temperatureC ?? null,
          apparentTemperatureC: weather.fullEnv.apparentTemperatureC ?? null,
          precipitationMm: weather.fullEnv.precipitationMm ?? null,
          windSpeedKph: weather.fullEnv.windSpeedKph ?? null,
          windGustKph: weather.fullEnv.windGustKph ?? null,
          uvIndex: weather.fullEnv.uvIndex ?? null,
          weatherCode: weather.fullEnv.weatherCode ?? null,
          usAqi: weather.fullEnv.usAqi ?? null,
          pm25: weather.fullEnv.pm25 ?? null,
          forecast: weather.fullEnv.forecast ?? [],
        },
        location,
        weather.terrain ?? undefined
      )
    : null;

  const weatherSnapshot: AlertWeatherSnapshot = {
    temperatureC: weather.currentTemperatureC,
    precipitationMm: weather.currentRainfallMm,
    forecastMaxMm: weather.forecastMaxMm,
    windSpeedKph: weather.windSpeedKph ?? weather.fullEnv?.windSpeedKph ?? null,
    usAqi: weather.usAqi ?? weather.fullEnv?.usAqi ?? null,
    weatherSummary: weather.weatherSummary ?? weather.fullEnv?.weatherDescription ?? null,
    predictedWeatherRisks: (predictedWeather?.predictedProblems ?? []).map(
      (p) => `${p.severity}: ${p.title}`
    ),
  };

  const vulnerabilitySnapshot: AlertVulnerabilitySnapshot = {
    status: vulnerability.status === "ASSESSED" ? "AVAILABLE" : "UNAVAILABLE",
    score: vulnerability.vulnerabilityScore,
    slopeDegrees: weather.terrain?.slopeDegrees ?? null,
    terrainNote: weather.terrain?.slopeRiskContext ?? weather.terrain?.terrainClass ?? null,
    exposedHabitationsCount: exposure.exposedHabitationsCount,
    exposedPopulation: exposure.exposedPopulationEstimate,
    factors: vulnerability.factors.slice(0, 4).map((f) => `${f.name}: ${f.value}`),
  };

  return {
    id: `ALERT-${dateKey}-${location.id}`,
    rank: 0,
    location,
    placeDetails,
    severityScore: effectiveScore,
    hazardTier: effectiveTier,
    primaryHazard: hazard.primaryHazard ?? "UNAVAILABLE",
    secondaryHazards: hazard.secondaryHazards ?? [],
    sourceTag,
    sourceLabel,
    imdWarning,
    weatherSnapshot,
    vulnerabilitySnapshot,
    reason,
    triggers: hazard.triggers.slice(0, 4),
    evacuationPlan: {
      priorityLevel: priority.priorityLevel,
      priorityScore: priority.priorityScore,
      originName: originHab.name,
      exposedHabitationsCount: exposure.exposedHabitationsCount,
      exposedPopulation: exposure.exposedPopulationEstimate,
      destinationName: bestCandidate?.name ?? null,
      destinationRole: bestCandidate?.facilityRole ?? null,
      destinationSuitability: isGreen
        ? "SAFE"
        : (reloc.destinationSafety.destinationSafetyStatus as any) ?? "UNKNOWN",
      eligibleSheltersCount: capacity.eligibleRelocationShelters,
      capacityStatus: capacity.capacityStatus,
      routeSummary,
      actionSummary,
      steps,
    },
    generatedAt: new Date().toISOString(),
    alertDate: dateKey,
  };
}

export async function getDailyHighAlertsFeed(options?: {
  forceRefresh?: boolean;
  skipLiveNetwork?: boolean;
}): Promise<DailyAlertFeedSnapshot> {
  const dateKey = getIstDateKey();
  const nowMs = Date.now();

  if (
    !options?.forceRefresh &&
    cachedDailySnapshot &&
    cachedDailySnapshot.dateKey === dateKey &&
    cachedSnapshotExpiresAt > nowMs
  ) {
    return cachedDailySnapshot;
  }

  const candidates = buildCandidatePool();

  const imdItems = options?.skipLiveNetwork
    ? []
    : await fetchAllImdNowcasts().catch(() => []);
  const imdLookup = buildImdLookupMap(imdItems);
  const activeImdCount = imdItems.filter((i) => i.warningLevel !== "NO_WARNING").length;

  const weatherRows = options?.skipLiveNetwork
    ? candidates.map(() => ({
        currentRainfallMm: null,
        forecastMaxMm: null,
        currentTemperatureC: null,
      }))
    : await fetchBatchLiveWeather(candidates.map((c) => c.location));

  const evaluated = candidates.map((cand, idx) => {
    const imd = matchImdWarning(imdLookup, cand.district, cand.state);
    return evaluateNotificationForCandidate(cand, imd, weatherRows[idx], dateKey);
  });

  // Merge any operator-generated live alert cards for today so they stay visible on the feed
  manualGeneratedAlerts.forEach((alert, id) => {
    if (alert.alertDate === dateKey && !evaluated.some((a) => a.location.id === alert.location.id)) {
      evaluated.push(alert);
    } else if (alert.alertDate !== dateKey) {
      manualGeneratedAlerts.delete(id);
    }
  });

  const tierWeight = (t: IndiaHighAlertNotification["hazardTier"]) =>
    t === "RED" ? 3 : t === "ORANGE" ? 2 : t === "UNKNOWN" ? 1 : 0;

  const sorted = evaluated
    .sort((a, b) => {
      const tierDiff = tierWeight(b.hazardTier) - tierWeight(a.hazardTier);
      if (tierDiff !== 0) return tierDiff;
      const imdA = a.imdWarning && a.imdWarning.warningLevel !== "NO_WARNING" ? 1 : 0;
      const imdB = b.imdWarning && b.imdWarning.warningLevel !== "NO_WARNING" ? 1 : 0;
      if (imdB !== imdA) return imdB - imdA;
      if (b.severityScore !== a.severityScore) return b.severityScore - a.severityScore;
      return (b.evacuationPlan.exposedPopulation ?? 0) - (a.evacuationPlan.exposedPopulation ?? 0);
    })
    .slice(0, 20)
    .map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));

  const snapshot: DailyAlertFeedSnapshot = {
    dateKey,
    lastUpdatedAt: new Date().toISOString(),
    nextScheduledRefreshAt: getNextDailyRefreshIso(),
    refreshSchedule: "DAILY_24H_IST",
    imdLiveConnected: imdItems.length > 0,
    imdActiveDistrictCount: activeImdCount,
    officialSourcesPolled: OFFICIAL_SOURCES_POLLED,
    totalEvaluatedLocations: candidates.length,
    alerts: sorted,
  };

  cachedDailySnapshot = snapshot;
  cachedSnapshotExpiresAt = nowMs + 24 * 60 * 60 * 1000;
  return snapshot;
}

export async function generateNotificationForLocation(
  location: IndiaLocation,
  options?: { skipLiveNetwork?: boolean }
): Promise<IndiaHighAlertNotification> {
  const dateKey = getIstDateKey();
  const stateName = location.address?.state ?? "India";
  const matchedState = getStateByName(stateName);
  const stateCode =
    matchedState?.code ??
    Object.values(STATE_CONFIGURATIONS).find(
      (s) => s.name.toLowerCase() === stateName.toLowerCase()
    )?.code ??
    "IN";
  const district = location.address?.district ?? location.address?.city ?? location.name;

  const imdItems = options?.skipLiveNetwork ? [] : await fetchAllImdNowcasts().catch(() => []);
  const imdLookup = buildImdLookupMap(imdItems);
  const imd = matchImdWarning(imdLookup, district, stateName);
  const weather = options?.skipLiveNetwork
    ? { currentRainfallMm: null, forecastMaxMm: null, currentTemperatureC: null }
    : (await fetchBatchLiveWeather([{ latitude: location.latitude, longitude: location.longitude }]))[0];

  const generated = {
    ...evaluateNotificationForCandidate(
      { location, district, state: stateName, stateCode },
      imd,
      weather,
      dateKey
    ),
    rank: 1,
    generatedAt: new Date().toISOString(),
  };

  manualGeneratedAlerts.set(location.id, generated);

  // Ensure cached snapshot immediately reflects this generated notification at rank #1 (keeping top 20)
  if (cachedDailySnapshot && cachedDailySnapshot.dateKey === dateKey) {
    const rest = cachedDailySnapshot.alerts
      .filter((a) => a.location.id !== location.id && a.location.name.toLowerCase() !== location.name.toLowerCase())
      .slice(0, 19);
    cachedDailySnapshot = {
      ...cachedDailySnapshot,
      lastUpdatedAt: generated.generatedAt,
      alerts: [generated, ...rest].map((item, idx) => ({ ...item, rank: idx + 1 })),
    };
  }

  return generated;
}

/**
 * Generates a rich, location-specific alert for the user's live GPS coordinates,
 * combining weather & AQI forecast, terrain & vulnerability scoring, IMD warnings,
 * hazard assessment, and safe shelter evacuation steps.
 */
export async function generateNotificationForLiveCoordinates(
  coords: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number | null;
  },
  options?: { skipLiveNetwork?: boolean }
): Promise<LiveCoordinatesAlertResponse> {
  const { latitude, longitude, accuracyMeters = null } = coords;
  const dateKey = getIstDateKey();

  // Match nearest authoritative district & optional nearby habitation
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
  const stateCode = nearestHab?.stateCode ?? nearestDist.stateCode;
  const pop =
    nearestHab?.population ??
    nearestDist.population ??
    CENSUS_2011_DISTRICT_POPULATION[district.toLowerCase()] ??
    null;

  const locationName = nearestHab
    ? `${nearestHab.name} (Live GPS)`
    : `${district} — Live GPS Location`;

  const liveLocation: IndiaLocation = {
    id: `live-gps-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
    name: locationName,
    displayName: `${locationName}, ${district}, ${state}, India`,
    category: nearestHab ? "Locality" : "District",
    latitude,
    longitude,
    population: pop,
    populationSource: nearestHab
      ? nearestHab.source
      : "Census of India 2011 (Nearest District PCA)",
    boundingBox: null,
    boundary: nearestDist.geometry
      ? {
          type: "Feature",
          properties: {
            id: nearestDist.id,
            district,
            state,
            source: nearestDist.source,
          },
          geometry: nearestDist.geometry as { type: string; coordinates: unknown },
        }
      : null,
    address: {
      state,
      district,
      locality: nearestHab?.name,
    },
    source: "Device GPS + Akashvani District Screening",
  };

  const [fullEnv, imd, terrain] = options?.skipLiveNetwork
    ? [null, null, null]
    : await Promise.all([
        getEnvironmentalContext(latitude, longitude, liveLocation).catch(() => null),
        resolveImdDistrictWarning(district, state).catch(() => null),
        resolveTerrain(latitude, longitude, stateCode).catch(() => null),
      ]);

  const dailyRain = (fullEnv?.forecast ?? [])
    .slice(0, 2)
    .map((f) => f.precipitationSumMm)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));

  const alert = evaluateNotificationForCandidate(
    { location: liveLocation, district, state, stateCode },
    imd ?? fullEnv?.imdWarning ?? null,
    {
      currentTemperatureC: fullEnv?.temperatureC ?? null,
      currentRainfallMm: fullEnv?.precipitationMm ?? null,
      forecastMaxMm: dailyRain.length > 0 ? Math.max(...dailyRain) : null,
      windSpeedKph: fullEnv?.windSpeedKph ?? null,
      usAqi: fullEnv?.usAqi ?? null,
      weatherSummary: fullEnv?.weatherDescription ?? null,
      fullEnv,
      terrain,
    },
    dateKey
  );

  alert.rank = 1;
  alert.generatedAt = new Date().toISOString();

  const tempStr =
    alert.weatherSnapshot?.temperatureC !== null &&
    alert.weatherSnapshot?.temperatureC !== undefined
      ? `${alert.weatherSnapshot.temperatureC.toFixed(1)}°C`
      : "N/A";
  const rainStr =
    alert.weatherSnapshot?.precipitationMm !== null &&
    alert.weatherSnapshot?.precipitationMm !== undefined
      ? `${alert.weatherSnapshot.precipitationMm.toFixed(1)} mm rain`
      : "no live rain reading";
  const vulnStr =
    alert.vulnerabilitySnapshot?.score !== null &&
    alert.vulnerabilitySnapshot?.score !== undefined
      ? `Vulnerability ${alert.vulnerabilitySnapshot.score}/20`
      : "Vulnerability pending";

  const notificationHeadline = `Akashvani ${alert.hazardTier} Alert — ${district}, ${state}`;
  const notificationBody = `${alert.primaryHazard.replace(/_/g, " ")} (${alert.severityScore}/100) · Weather: ${tempStr}, ${rainStr} · ${vulnStr}. ${alert.evacuationPlan.actionSummary}`;

  return {
    alert,
    matchedDistrict: district,
    matchedState: state,
    distanceToDistrictKm: Number(minDistKm.toFixed(1)),
    accuracyMeters,
    notificationHeadline,
    notificationBody,
  };
}

export function startDailyNotificationScheduler(): void {
  if (dailyRefreshTimer) return;
  // Warm up today's live daily alerts right after boot (non-blocking)
  setTimeout(() => {
    void getDailyHighAlertsFeed().catch(() => {});
  }, 1500);

  // Check every 60 minutes whether the IST calendar day rolled over or 24h expired
  dailyRefreshTimer = setInterval(() => {
    const currentDay = getIstDateKey();
    if (!cachedDailySnapshot || cachedDailySnapshot.dateKey !== currentDay || cachedSnapshotExpiresAt <= Date.now()) {
      void getDailyHighAlertsFeed({ forceRefresh: true }).catch(() => {});
    }
  }, 60 * 60 * 1000);
}

export function stopDailyNotificationScheduler(): void {
  if (dailyRefreshTimer) {
    clearInterval(dailyRefreshTimer);
    dailyRefreshTimer = null;
  }
}
