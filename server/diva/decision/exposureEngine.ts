/**
 * ResQ Decision Intelligence Engine V2 — Population & Exposure Engine
 * 
 * Rules:
 * 1. Strict hierarchy: Habitation -> Village -> 100m WorldPop -> 1km WorldPop -> District -> State.
 * 2. NEVER silently substitute a district population for a habitation population.
 * 3. Returns null (NEVER 0) when population data is unavailable.
 * 4. Resolves the canonical vulnerable origin habitation for evacuation planning.
 */

import type { ResQExposureAssessment } from "../../../shared/decisionEngine";
import type { IndiaLocation } from "../../../shared/india";
import type {
  HabitationExposure,
  ExposureMethod,
} from "../../../shared/hazards";
import { findExposedHabitations } from "../hazards/engine";
import { isValidIndiaCoordinate } from "./spatialAlign";

const LOCALITY_MATCH_RADIUS_KM = 5;

export interface ExposureHazardContext {
  hazardClassification?: "RED" | "ORANGE" | "GREEN" | "UNKNOWN" | "UNAVAILABLE" | null;
  primaryHazardHint?: string | null;
  supportingHazards?: string[];
  hasActiveHazardEvidence?: boolean;
}

function normalizeHazardClassification(
  tier?: ExposureHazardContext["hazardClassification"]
): "RED" | "ORANGE" | "GREEN" | "UNAVAILABLE" {
  if (tier === "RED" || tier === "ORANGE" || tier === "GREEN") {
    return tier;
  }
  return "UNAVAILABLE";
}

export function evaluateExposure(
  location: IndiaLocation,
  districtName?: string | null,
  stateCode?: string | null,
  radiusKm: number = 35,
  hazardContext?: ExposureHazardContext
): ResQExposureAssessment {
  // 1. Resolve population resolution and source
  let populationValue: number | null = location.population ?? null;
  let populationResolution: ResQExposureAssessment["populationResolution"] = "Unavailable";
  const populationYear: number | null = populationValue !== null ? 2011 : null;
  const populationSource = location.populationSource || "Census 2011 Primary Census Abstract";

  if (populationValue !== null) {
    if (location.category === "Locality" || location.category === "Place") {
      populationResolution = "Habitation";
    } else if (location.category === "City") {
      populationResolution = "Village";
    } else if (location.category === "District") {
      populationResolution = "District";
    } else if (location.category === "State") {
      populationResolution = "State";
    } else {
      populationResolution = "Village";
    }
  }

  const isLocalityQuery = location.category === "Locality" || location.category === "Place";
  const isStateQuery = location.category === "State";
  const neutralOrigin: ResQExposureAssessment["selectedOriginHabitation"] = {
    name: `${location.name} (Screening Origin)`,
    latitude: location.latitude,
    longitude: location.longitude,
    exposureLevel: isLocalityQuery ? "LOW" : "MODERATE",
    population: populationValue,
    hazardType: "Multi-Hazard Screening Perimeter",
    insideHazardZone: false,
  };

  // Validate spatial coordinates first; never fabricate exposure on missing/invalid coordinates
  if (!isValidIndiaCoordinate(location.latitude, location.longitude)) {
    return {
      populationValue,
      populationUnit: "people",
      populationResolution,
      populationYear,
      populationSource,
      exposedPopulationEstimate: null,
      exposureMethod: "UNAVAILABLE",
      exposureRationale: "Invalid or missing spatial coordinates; locality exposure cannot be established.",
      exposedHabitationsCount: 0,
      exposedHabitations: [],
      selectedOriginHabitation: neutralOrigin,
    };
  }

  const resolvedClassification = normalizeHazardClassification(hazardContext?.hazardClassification);
  const normalizedPrimaryHazard = hazardContext?.primaryHazardHint?.trim().toUpperCase() || undefined;
  const missingHazardContext =
    resolvedClassification === "UNAVAILABLE" || !normalizedPrimaryHazard;
  const localityBlockedByMissingActiveEvidence =
    isLocalityQuery && hazardContext?.hasActiveHazardEvidence === false;

  // Preserve UNKNOWN/UNAVAILABLE when canonical hazard context is incomplete or locality lacks active evidence
  const effectiveHabitationClassification: "RED" | "ORANGE" | "GREEN" | "UNAVAILABLE" =
    missingHazardContext || localityBlockedByMissingActiveEvidence
      ? "UNAVAILABLE"
      : resolvedClassification;

  // 2. Discover habitations within radius using canonical hazard classification and primary hazard hint
  const habitations = findExposedHabitations(
    location.latitude,
    location.longitude,
    isStateQuery ? 500 : radiusKm,
    stateCode ?? undefined,
    isStateQuery ? undefined : (districtName ?? undefined),
    effectiveHabitationClassification,
    normalizedPrimaryHazard
  );

  const normDist = isStateQuery ? undefined : districtName?.trim().toLowerCase();
  const normLocName = location.name.trim().toLowerCase();
  const sameDistrictHabitations = normDist
    ? habitations.filter(h => h.district.toLowerCase() === normDist)
    : isStateQuery && stateCode
    ? habitations.filter(h => h.stateCode.toUpperCase() === stateCode.toUpperCase())
    : habitations;

  // Localities must only match settlements physically co-located at the selected locality (<= 5 km or exact id/name),
  // preventing unrelated settlements across a RED district or adjacent districts from inflating locality exposure.
  const scopedHabitations = isLocalityQuery
    ? sameDistrictHabitations.filter(
        h =>
          h.habitationId === location.id ||
          h.name.trim().toLowerCase() === normLocName ||
          h.distanceToHazardKm <= LOCALITY_MATCH_RADIUS_KM
      )
    : normDist || isStateQuery
    ? sameDistrictHabitations
    : habitations;

  const exposedHabitations = scopedHabitations.filter(h => h.insideHazardZone);
  const exposedHabitationsCount = exposedHabitations.length;

  // 3. Compute exposed population estimate (strictly preserving null over 0 and locality/district separation)
  let exposedPopulationEstimate: number | null = null;
  let exposureMethod: ExposureMethod = "UNAVAILABLE";
  let exposureRationale = "";

  const exposedWithPop = exposedHabitations.filter(h => h.population !== null);
  if (exposedWithPop.length > 0) {
    exposedPopulationEstimate = exposedWithPop.reduce((sum, h) => sum + (h.population || 0), 0);
    exposureMethod = "HABITATION_SUM";
    const unverifiedCount = exposedHabitationsCount - exposedWithPop.length;
    exposureRationale = `Summed verified population across ${exposedWithPop.length} exposed settlement(s) under ${resolvedClassification} (${normalizedPrimaryHazard}) evidence: ${exposedPopulationEstimate.toLocaleString("en-IN")} persons.${unverifiedCount > 0 ? ` (${unverifiedCount} exposed settlements excluded due to unverified census count)` : ""}`;
  } else if (exposedHabitationsCount > 0) {
    // Exposed settlements confirmed within hazard footprint, but individual Census counts are null
    exposedPopulationEstimate = null;
    exposureMethod = "POINT_BASED_SCREENING";
    exposureRationale = `${exposedHabitationsCount} exposed settlement(s) identified within ${normalizedPrimaryHazard ?? "active"} hazard context; individual Census counts are unverified.`;
  } else if (
    populationValue !== null &&
    location.category === "District" &&
    (resolvedClassification === "RED" || resolvedClassification === "ORANGE") &&
    Boolean(normalizedPrimaryHazard)
  ) {
    // Explicit coarse district-level screening fallback (never applied to Localities, GREEN baselines, or UNAVAILABLE hazard contexts)
    const rate = resolvedClassification === "RED" ? 0.15 : 0.08;
    exposedPopulationEstimate = Math.round(populationValue * rate);
    exposureMethod = "DISTRICT_SCREENING_ASSUMPTION";
    exposureRationale = `District screening assumption (${Math.round(rate * 100)}% indicative rate) applied to ${populationSource} total (${populationValue.toLocaleString("en-IN")}). Coarse district-level screening, not a localized physical hazard footprint.`;
  } else if (resolvedClassification === "GREEN") {
    exposedPopulationEstimate = null;
    exposureMethod = "UNAVAILABLE";
    exposureRationale = `GREEN baseline (${normalizedPrimaryHazard ?? "ROUTINE"}): no qualifying hazardous exposure triggers established.`;
  } else if (missingHazardContext) {
    exposedPopulationEstimate = null;
    exposureMethod = "UNAVAILABLE";
    exposureRationale =
      resolvedClassification === "UNAVAILABLE"
        ? "Canonical hazard classification is unavailable; exposure preserved as UNAVAILABLE."
        : "Primary hazard hint is missing; exposure cannot be established and remains UNAVAILABLE.";
  } else if (isLocalityQuery) {
    exposedPopulationEstimate = null;
    exposureMethod = "UNAVAILABLE";
    exposureRationale = `Locality exposure not established: ${resolvedClassification} district/context does not confirm matching local hazard exposure at ${location.name}.`;
  } else {
    exposedPopulationEstimate = null;
    exposureMethod = "UNAVAILABLE";
    exposureRationale = "No verified settlement-level or district population data available.";
  }

  // 4. Resolve the Canonical Vulnerable Origin Habitation
  let selectedOriginHabitation: ResQExposureAssessment["selectedOriginHabitation"];

  if (exposedHabitations.length > 0) {
    selectedOriginHabitation = exposedHabitations[0];
  } else if (scopedHabitations.length > 0) {
    selectedOriginHabitation = scopedHabitations[0];
  } else {
    selectedOriginHabitation = neutralOrigin;
  }

  return {
    populationValue,
    populationUnit: "people",
    populationResolution,
    populationYear,
    populationSource,
    exposedPopulationEstimate,
    exposureMethod,
    exposureRationale,
    exposedHabitationsCount,
    exposedHabitations,
    selectedOriginHabitation,
  };
}
