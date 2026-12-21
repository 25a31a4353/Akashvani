import type {
  DecisionTier,
  ResQDecisionContext,
  ResQHazardAssessment,
  ResQResponsePriority,
} from "@shared/decisionEngine";
import type { CWCGaugeObservation, FloodExposure } from "@shared/hazards";
import type { IndiaLocationContext } from "@shared/india";

export const LOCAL_CWC_GAUGE_MAX_DISTANCE_KM = 50;

export type CanonicalDisplayTier = DecisionTier | "UNAVAILABLE";
export type CanonicalDisplayPriority = ResQResponsePriority["priorityLevel"] | "UNAVAILABLE";
export type DestinationSafetyDisplayStatus = "SAFE" | "CONDITIONAL" | "UNSAFE" | "UNKNOWN";

export interface CanonicalDecisionUiState {
  hasCanonicalDecision: boolean;
  isGreenBaseline: boolean;

  // Hazard assessment (strictly from decision.hazardAssessment when present)
  hazardTier: CanonicalDisplayTier;
  hazardScore: number | null;
  primaryHazard: string | null;
  secondaryHazards: string[];
  primaryDriverReason: string;
  supportingEvidence: string[];
  triggers: string[];
  contributions: ResQHazardAssessment["contributions"];
  localCwcGauge: CWCGaugeObservation | null;

  // Priority & confidence (UNKNOWN is never converted to LOW)
  priorityLevel: CanonicalDisplayPriority;
  priorityScore: number | null;
  isPriorityPreliminary: boolean;
  priorityBadgeText: string;
  priorityScoreText: string;
  priorityExplanation: string;
  confidenceLevel: string;
  confidenceScorePercent: number | null;
  missingDataSummary: string;

  // Exposure & population (strictly preserves null/UNAVAILABLE)
  areaPopulation: number | null;
  areaPopulationSource: string;
  areaPopulationResolution: string;
  areaPopulationYear: string | number | null;
  exposedHabitationsCount: number;
  exposedHabitations: ResQDecisionContext["exposureAssessment"]["exposedHabitations"];
  exposedPopulationEstimate: number | null;
  exposureMethod: string;
  exposureRationale: string;
  originHabitation: {
    name: string;
    latitude: number;
    longitude: number;
    exposureLevel: string;
    population: number | null;
    hazardType: string;
    insideHazardZone: boolean;
  } | null;

  // Capacity & shelters
  capacityStatus: string;
  capacityVerified: boolean;
  totalNearbyFacilities: number;
  eligibleRelocationShelters: number;
  hospitalsExcludedFromShelters: number;
  availableCapacity: number | null;
  requiredCapacity: number | null;
  capacityDeficit: number | null;
  capacityNotes: string;

  // Relocation & destination safety (CONDITIONAL stays CONDITIONAL)
  candidateStatus: string;
  bestCandidate: ResQDecisionContext["relocationAssessment"]["bestCandidate"];
  destinationSafetyStatus: DestinationSafetyDisplayStatus;
  destinationSuitabilityLabel: "PREFERRED" | "CONDITIONAL" | "UNSUITABLE" | "UNKNOWN" | "NONE";
  destinationSummaryText: string;

  // Road routing (missing routes never shown as road routes or 0 km / 0 min)
  routingStatus: "ROAD_ROUTE_VERIFIED" | "DIRECT_DISTANCE_FALLBACK" | "ROAD_ROUTING_UNAVAILABLE" | "GREEN_NOT_REQUIRED";
  isRoadRoute: boolean;
  routeDistanceKm: number | null;
  routeDurationMinutes: number | null;
  routeSummaryText: string;
  routeSubnoteText: string;
}

function mapLegacyTier(status?: string | null): CanonicalDisplayTier {
  if (!status) return "UNAVAILABLE";
  const upper = status.toUpperCase();
  if (upper === "RED") return "RED";
  if (upper === "ORANGE" || upper === "YELLOW") return "ORANGE";
  if (upper === "LOW" || upper === "GREEN") return "GREEN";
  if (upper === "UNKNOWN") return "UNKNOWN";
  return "UNAVAILABLE";
}

function mapLegacyPriority(priority?: string | null): CanonicalDisplayPriority {
  if (!priority) return "UNAVAILABLE";
  const upper = priority.toUpperCase();
  if (upper === "IMMEDIATE" || upper === "HIGH") return "HIGH";
  if (upper === "MODERATE" || upper === "MEDIUM") return "MEDIUM";
  if (upper === "LOW") return "LOW";
  if (upper === "UNKNOWN") return "UNKNOWN";
  return "UNAVAILABLE";
}

export function getLocalCwcGauge(
  flood?: FloodExposure | null,
  maxDistanceKm: number = LOCAL_CWC_GAUGE_MAX_DISTANCE_KM
): CWCGaugeObservation | null {
  const gauge = flood?.nearestCwcGauge;
  if (!gauge) return null;
  if (typeof gauge.distanceKm === "number" && Number.isFinite(gauge.distanceKm) && gauge.distanceKm > maxDistanceKm) {
    return null;
  }
  return gauge;
}

export function formatHazardLabel(hazard?: string | null): string {
  if (!hazard) return "UNAVAILABLE";
  return hazard.replace(/_/g, " ");
}

export function canonicalTierBadgeClass(tier: CanonicalDisplayTier): string {
  switch (tier) {
    case "RED":
      return "bg-[#fee2e2] text-[#b91c1c] border-[#f87171]";
    case "ORANGE":
      return "bg-[#ffedd5] text-[#c2410c] border-[#fb923c]";
    case "GREEN":
      return "bg-[#dcfce7] text-[#15803d] border-[#86efac]";
    case "UNKNOWN":
    case "UNAVAILABLE":
    default:
      return "bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]";
  }
}

export function canonicalPriorityBadgeClass(level: CanonicalDisplayPriority): string {
  switch (level) {
    case "HIGH":
      return "bg-[#fee8e7] text-[#b23c35] border-[#fca5a5]";
    case "MEDIUM":
      return "bg-[#fff0e5] text-[#b86728] border-[#fdba74]";
    case "LOW":
      return "bg-[#e6f5ec] text-[#267553] border-[#86efac]";
    case "UNKNOWN":
      return "bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]";
    case "UNAVAILABLE":
    default:
      return "bg-[#edf1f3] text-[#64748b] border-[#cbd5e1]";
  }
}

export function resolveCanonicalDecisionState(
  context?: IndiaLocationContext | null
): CanonicalDecisionUiState {
  const decision = context?.decision;
  const hazardAssessment = decision?.hazardAssessment;
  const exposureAssessment = decision?.exposureAssessment;
  const capacityAssessment = decision?.capacityAssessment;
  const relocationAssessment = decision?.relocationAssessment;
  const routingAssessment = decision?.routingAssessment;
  const responsePriority = decision?.responsePriority;

  const hasCanonicalDecision = Boolean(decision);
  const legacyRedZone = context?.redZone ?? context?.hazardProfile?.redZone;

  // 1. Hazard Classification
  const hazardTier: CanonicalDisplayTier = hazardAssessment
    ? hazardAssessment.tier
    : mapLegacyTier(legacyRedZone?.status);

  const isGreenBaseline = hazardTier === "GREEN";

  const hazardScore: number | null = hazardAssessment
    ? hazardAssessment.compositeHazardScore
    : legacyRedZone?.score ?? context?.screening.riskScore ?? null;

  const primaryHazard: string | null = hazardAssessment
    ? hazardAssessment.primaryHazard
    : legacyRedZone?.primaryHazard ?? null;

  const secondaryHazards: string[] = hazardAssessment
    ? hazardAssessment.secondaryHazards
    : legacyRedZone?.secondaryHazards ?? [];

  const primaryDriverReason = hazardAssessment
    ? hazardAssessment.primaryDriverReason
    : legacyRedZone?.primaryDriverReason ??
      context?.screening.hazardContext ??
      "Hazard assessment unavailable.";

  const supportingEvidence = hazardAssessment
    ? hazardAssessment.supportingEvidence
    : legacyRedZone?.supportingEvidence ?? [];

  const triggers = hazardAssessment
    ? hazardAssessment.triggers
    : legacyRedZone?.triggers ?? [];

  const contributions = hazardAssessment?.contributions ?? [];

  const floodExposure =
    hazardAssessment?.specificExposures?.flood ?? context?.hazardProfile?.flood ?? null;
  const localCwcGauge = getLocalCwcGauge(floodExposure, LOCAL_CWC_GAUGE_MAX_DISTANCE_KM);

  // 2. Priority & Uncertainty (UNKNOWN never collapses to LOW)
  const priorityLevel: CanonicalDisplayPriority = responsePriority
    ? responsePriority.priorityLevel
    : mapLegacyPriority(context?.screening.priority);

  const priorityScore: number | null = responsePriority
    ? responsePriority.priorityScore
    : context?.screening.riskScore ?? null;

  const isPriorityPreliminary = priorityLevel === "UNKNOWN";

  const missingDataSummary =
    decision?.uncertainty?.missingDatasets?.length
      ? decision.uncertainty.missingDatasets.join("; ")
      : decision?.explanation?.whatDataIsMissing ??
        (!capacityAssessment?.capacityVerified
          ? "Shelter bed capacity unverified"
          : "Primary datasets unavailable");

  const priorityBadgeText =
    priorityLevel === "UNKNOWN"
      ? "UNKNOWN (PRELIMINARY)"
      : priorityLevel === "UNAVAILABLE"
      ? "UNAVAILABLE"
      : `${priorityLevel} PRIORITY`;

  const priorityScoreText =
    priorityLevel === "UNKNOWN"
      ? `UNKNOWN${priorityScore != null ? ` (Prelim. ${priorityScore}/100)` : ""}`
      : priorityLevel === "UNAVAILABLE"
      ? "UNAVAILABLE"
      : `${priorityLevel}${priorityScore != null ? ` (${priorityScore}/100)` : ""}`;

  const priorityExplanation = decision?.explanation?.whyThisPriority
    ? decision.explanation.whyThisPriority
    : context?.screening.hazardContext ?? "Priority assessment unavailable.";

  const confidenceLevel = decision?.confidence?.level ?? (hasCanonicalDecision ? "LOW" : "SCREENING");
  const confidenceScorePercent =
    decision?.confidence?.score != null ? Math.round(decision.confidence.score * 100) : null;

  // 3. Exposure & Population
  const areaPopulation = exposureAssessment
    ? exposureAssessment.populationValue
    : context?.location.population ?? null;

  const areaPopulationSource = exposureAssessment
    ? exposureAssessment.populationSource
    : context?.location.populationSource ?? "Population unavailable";

  const areaPopulationResolution = exposureAssessment
    ? exposureAssessment.populationResolution
    : context?.location.populationMeta?.resolution ?? context?.location.category ?? "Unavailable";

  const areaPopulationYear: string | number | null = exposureAssessment
    ? exposureAssessment.populationYear
    : context?.location.populationMeta?.year ?? null;

  const exposedHabitations = exposureAssessment
    ? exposureAssessment.exposedHabitations
    : (context?.hazardProfile?.exposedHabitations ?? []).filter(h => h.insideHazardZone);

  const exposedHabitationsCount = exposureAssessment
    ? exposureAssessment.exposedHabitationsCount
    : exposedHabitations.length;

  const exposedPopulationEstimate = exposureAssessment
    ? exposureAssessment.exposedPopulationEstimate
    : null;

  const exposureMethod = exposureAssessment?.exposureMethod ?? "UNAVAILABLE";
  const exposureRationale =
    exposureAssessment?.exposureRationale ??
    context?.screening.populationContext ??
    "Locality exposure data is unavailable.";

  const originHabitation = exposureAssessment?.selectedOriginHabitation ?? null;

  // 4. Capacity & Shelters
  const capacityStatus = capacityAssessment?.capacityStatus ?? "CAPACITY_UNAVAILABLE";
  const capacityVerified = Boolean(capacityAssessment?.capacityVerified);
  const totalNearbyFacilities =
    capacityAssessment?.totalNearbyFacilities ??
    context?.categorizedInfrastructure?.totalCount ??
    context?.infrastructure.items.length ??
    0;
  const eligibleRelocationShelters =
    capacityAssessment?.eligibleRelocationShelters ??
    context?.categorizedInfrastructure?.shelters.length ??
    0;
  const hospitalsExcludedFromShelters =
    capacityAssessment?.hospitalsExcludedFromShelters ??
    context?.categorizedInfrastructure?.hospitals.length ??
    0;
  const availableCapacity = capacityAssessment?.availableCapacity ?? null;
  const requiredCapacity = capacityAssessment?.requiredCapacity ?? null;
  const capacityDeficit = capacityAssessment?.capacityDeficit ?? null;
  const capacityNotes =
    capacityAssessment?.notes ??
    "Shelter bed capacity remains unverified from open mapping sources (strictly null).";

  // 5. Relocation & Destination Safety
  const bestCandidate = isGreenBaseline ? null : relocationAssessment?.bestCandidate ?? null;
  const candidateStatus = isGreenBaseline
    ? "NO_CANDIDATE"
    : relocationAssessment?.candidateStatus ?? "NO_CANDIDATE";

  const destinationSafetyStatus: DestinationSafetyDisplayStatus = isGreenBaseline
    ? "SAFE"
    : relocationAssessment?.destinationSafety?.destinationSafetyStatus ?? "UNKNOWN";

  const destinationSuitabilityLabel: CanonicalDecisionUiState["destinationSuitabilityLabel"] =
    isGreenBaseline
      ? "NONE"
      : !bestCandidate
      ? "NONE"
      : destinationSafetyStatus === "SAFE"
      ? "PREFERRED"
      : destinationSafetyStatus === "CONDITIONAL"
      ? "CONDITIONAL"
      : destinationSafetyStatus === "UNSAFE"
      ? "UNSUITABLE"
      : "UNKNOWN";

  const destinationSummaryText = isGreenBaseline
    ? "Relocation Not Required (GREEN Baseline)"
    : bestCandidate
    ? `${bestCandidate.name} (${destinationSafetyStatus})`
    : "No eligible shelter verified";

  // 6. Routing (strict separation of road route vs geodesic fallback vs unavailable vs GREEN)
  let routingStatus: CanonicalDecisionUiState["routingStatus"] = "ROAD_ROUTING_UNAVAILABLE";
  let isRoadRoute = false;
  let routeDistanceKm: number | null = null;
  let routeDurationMinutes: number | null = null;
  let routeSummaryText = "Road Routing Unavailable";
  let routeSubnoteText =
    routingAssessment?.sourceNote ?? "Verified OSRM road route unavailable.";

  if (isGreenBaseline) {
    routingStatus = "GREEN_NOT_REQUIRED";
    routeSummaryText = "0 Active Routes — Relocation Not Required (GREEN)";
    routeSubnoteText =
      routingAssessment?.sourceNote ??
      "GREEN classification: routine monitoring only; 0 unnecessary routes generated.";
  } else if (
    routingAssessment?.isRoadRoute &&
    routingAssessment.distanceKm != null
  ) {
    routingStatus = "ROAD_ROUTE_VERIFIED";
    isRoadRoute = true;
    routeDistanceKm = routingAssessment.distanceKm;
    routeDurationMinutes = routingAssessment.durationMinutes;
    const durStr =
      routingAssessment.durationMinutes != null
        ? ` · ~${routingAssessment.durationMinutes} min`
        : "";
    routeSummaryText = `${routingAssessment.distanceKm} km${durStr} (OSRM Road Route)`;
  } else if (
    routingAssessment?.status === "DIRECT_DISTANCE_FALLBACK" &&
    routingAssessment.distanceKm != null
  ) {
    routingStatus = "DIRECT_DISTANCE_FALLBACK";
    routeDistanceKm = routingAssessment.distanceKm;
    routeSummaryText = `${routingAssessment.distanceKm} km DIRECT DISTANCE (Not a road route)`;
    routeSubnoteText =
      "OSRM road routing unavailable — travel time not fabricated.";
  } else {
    routingStatus = "ROAD_ROUTING_UNAVAILABLE";
    routeSummaryText = "Road Routing Unavailable";
  }

  return {
    hasCanonicalDecision,
    isGreenBaseline,
    hazardTier,
    hazardScore,
    primaryHazard,
    secondaryHazards,
    primaryDriverReason,
    supportingEvidence,
    triggers,
    contributions,
    localCwcGauge,
    priorityLevel,
    priorityScore,
    isPriorityPreliminary,
    priorityBadgeText,
    priorityScoreText,
    priorityExplanation,
    confidenceLevel,
    confidenceScorePercent,
    missingDataSummary,
    areaPopulation,
    areaPopulationSource,
    areaPopulationResolution,
    areaPopulationYear,
    exposedHabitationsCount,
    exposedHabitations,
    exposedPopulationEstimate,
    exposureMethod,
    exposureRationale,
    originHabitation,
    capacityStatus,
    capacityVerified,
    totalNearbyFacilities,
    eligibleRelocationShelters,
    hospitalsExcludedFromShelters,
    availableCapacity,
    requiredCapacity,
    capacityDeficit,
    capacityNotes,
    candidateStatus,
    bestCandidate,
    destinationSafetyStatus,
    destinationSuitabilityLabel,
    destinationSummaryText,
    routingStatus,
    isRoadRoute,
    routeDistanceKm,
    routeDurationMinutes,
    routeSummaryText,
    routeSubnoteText,
  };
}
