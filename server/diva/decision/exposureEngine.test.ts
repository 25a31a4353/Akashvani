import { describe, expect, it } from "vitest";
import type { IndiaLocation } from "../../../shared/india";
import { buildMultiHazardProfile } from "../hazards/engine";
import { computeCanonicalDecision } from "./pipeline";
import { evaluateExposure } from "./exposureEngine";

const EVIDENCE_FULL = {
  availableCount: 6,
  totalCount: 8,
  coverageRatio: 0.75,
  label: "6 / 8 evidence categories available",
  categories: [],
};

const CASE_A_ROHMORIA: IndiaLocation = {
  id: "HAB-AS-DIB-01",
  name: "Rohmoria Miripathar",
  displayName: "Rohmoria Miripathar, Dibrugarh, Assam, India",
  category: "Locality",
  latitude: 27.535,
  longitude: 95.125,
  population: 1980,
  populationSource: "Census of India 2011 & Brahmaputra Board Erosion Survey",
  boundingBox: null,
  boundary: null,
  address: { state: "Assam", district: "Dibrugarh", locality: "Rohmoria Miripathar" },
  source: "Authoritative Habitation Record",
};

const CASE_B_CHOORALMALA: IndiaLocation = {
  id: "HAB-KL-WAY-01",
  name: "Chooralmala Hamlet",
  displayName: "Chooralmala Hamlet, Wayanad, Kerala, India",
  category: "Locality",
  latitude: 11.5385,
  longitude: 76.1825,
  population: 3450,
  populationSource: "KSDMA Official Incident Register & Census 2011",
  boundingBox: null,
  boundary: null,
  address: { state: "Kerala", district: "Wayanad", locality: "Chooralmala Hamlet" },
  source: "Authoritative Habitation Record",
};

const CASE_C_PENTAKATA: IndiaLocation = {
  id: "HAB-OD-PUR-01",
  name: "Pentakata Fishermen Village",
  displayName: "Pentakata Fishermen Village, Puri, Odisha, India",
  category: "Locality",
  latitude: 19.805,
  longitude: 85.852,
  population: 9450,
  populationSource: "Census of India 2011 & OSDMA Coastal Vulnerability Baseline",
  boundingBox: null,
  boundary: null,
  address: { state: "Odisha", district: "Puri", locality: "Pentakata Fishermen Village" },
  source: "Authoritative Habitation Record",
};

const CASE_D_MANDORE: IndiaLocation = {
  id: "HAB-RJ-JOD-01",
  name: "Mandore Arid Cluster",
  displayName: "Mandore Arid Cluster, Jodhpur, Rajasthan, India",
  category: "Locality",
  latitude: 26.358,
  longitude: 73.045,
  population: 16400,
  populationSource: "Census of India 2011 & Rajasthan SDMA Heat Action Plan",
  boundingBox: null,
  boundary: null,
  address: { state: "Rajasthan", district: "Jodhpur", locality: "Mandore Arid Cluster" },
  source: "Authoritative Habitation Record",
};

describe("P0 Fix 1 — Locality-Level Hazard Exposure & Pipeline Integration", () => {
  it("1. RED flood locality (Rohmoria Miripathar, Dibrugarh) resolves HABITATION_SUM from canonical FLOOD hazard", async () => {
    const profile = buildMultiHazardProfile({
      locationName: CASE_A_ROHMORIA.name,
      latitude: CASE_A_ROHMORIA.latitude,
      longitude: CASE_A_ROHMORIA.longitude,
      stateCode: "AS",
      district: "Dibrugarh",
      elevationMeters: 111,
      slopeDegrees: 1,
    });

    const decision = await computeCanonicalDecision({
      location: CASE_A_ROHMORIA,
      hazardProfile: profile,
      evidenceCoverage: EVIDENCE_FULL,
    });

    expect(decision.hazardAssessment.tier).toBe("RED");
    expect(decision.hazardAssessment.primaryHazard).toBe("FLOOD");
    expect(decision.exposureAssessment.exposureMethod).toBe("HABITATION_SUM");
    expect(decision.exposureAssessment.exposedHabitationsCount).toBe(1);
    expect(decision.exposureAssessment.exposedPopulationEstimate).toBe(1980);
    expect(decision.exposureAssessment.exposedHabitations[0]?.habitationId).toBe("HAB-AS-DIB-01");
    expect(decision.exposureAssessment.selectedOriginHabitation.name).toBe("Rohmoria Miripathar");
    expect(decision.exposureAssessment.selectedOriginHabitation.insideHazardZone).toBe(true);
    expect(decision.exposureAssessment.exposedHabitations[0]?.provenance?.sourceName).toContain("Census of India 2011");
  });

  it("2. RED landslide locality (Chooralmala Hamlet, Wayanad) resolves HABITATION_SUM from canonical LANDSLIDE hazard", async () => {
    const profile = buildMultiHazardProfile({
      locationName: CASE_B_CHOORALMALA.name,
      latitude: CASE_B_CHOORALMALA.latitude,
      longitude: CASE_B_CHOORALMALA.longitude,
      stateCode: "KL",
      district: "Wayanad",
      elevationMeters: 840,
      slopeDegrees: 9.9,
    });

    const decision = await computeCanonicalDecision({
      location: CASE_B_CHOORALMALA,
      hazardProfile: profile,
      evidenceCoverage: EVIDENCE_FULL,
    });

    expect(decision.hazardAssessment.tier).toBe("RED");
    expect(decision.hazardAssessment.primaryHazard).toBe("LANDSLIDE");
    expect(decision.exposureAssessment.exposureMethod).toBe("HABITATION_SUM");
    expect(decision.exposureAssessment.exposedHabitationsCount).toBeGreaterThanOrEqual(1);
    expect(decision.exposureAssessment.exposedPopulationEstimate).toBeGreaterThanOrEqual(3450);
    expect(decision.exposureAssessment.selectedOriginHabitation.insideHazardZone).toBe(true);
    expect(decision.exposureAssessment.exposedHabitations[0]?.provenance?.sourceName).toContain("KSDMA");
  });

  it("3. RED cyclone locality (Pentakata Fishermen Village, Puri) resolves HABITATION_SUM from canonical CYCLONE hazard", async () => {
    const profile = buildMultiHazardProfile({
      locationName: CASE_C_PENTAKATA.name,
      latitude: CASE_C_PENTAKATA.latitude,
      longitude: CASE_C_PENTAKATA.longitude,
      stateCode: "OD",
      district: "Puri",
      elevationMeters: 7,
      slopeDegrees: 1.9,
      isCoastalState: true,
    });

    const decision = await computeCanonicalDecision({
      location: CASE_C_PENTAKATA,
      hazardProfile: profile,
      evidenceCoverage: EVIDENCE_FULL,
    });

    expect(decision.hazardAssessment.tier).toBe("RED");
    expect(decision.hazardAssessment.primaryHazard).toBe("CYCLONE");
    expect(decision.exposureAssessment.exposureMethod).toBe("HABITATION_SUM");
    expect(decision.exposureAssessment.exposedHabitationsCount).toBe(1);
    expect(decision.exposureAssessment.exposedPopulationEstimate).toBe(9450);
    expect(decision.exposureAssessment.exposedHabitations[0]?.habitationId).toBe("HAB-OD-PUR-01");
    expect(decision.exposureAssessment.selectedOriginHabitation.name).toBe("Pentakata Fishermen Village");
    expect(decision.exposureAssessment.selectedOriginHabitation.insideHazardZone).toBe(true);
  });

  it("4. GREEN locality with no qualifying exposure evidence (Mandore Arid Cluster, Jodhpur) does not fabricate exposed population", async () => {
    const profile = buildMultiHazardProfile({
      locationName: CASE_D_MANDORE.name,
      latitude: CASE_D_MANDORE.latitude,
      longitude: CASE_D_MANDORE.longitude,
      stateCode: "RJ",
      district: "Jodhpur",
      elevationMeters: 247,
      slopeDegrees: 9.6,
    });

    const decision = await computeCanonicalDecision({
      location: CASE_D_MANDORE,
      hazardProfile: profile,
      evidenceCoverage: EVIDENCE_FULL,
    });

    expect(decision.hazardAssessment.tier).toBe("GREEN");
    expect(decision.exposureAssessment.populationValue).toBe(16400);
    expect(decision.exposureAssessment.exposedHabitationsCount).toBe(0);
    expect(decision.exposureAssessment.exposedPopulationEstimate).toBeNull();
    expect(decision.exposureAssessment.exposureMethod).toBe("UNAVAILABLE");
    expect(decision.exposureAssessment.selectedOriginHabitation.insideHazardZone).toBe(false);
    expect(decision.relocationAssessment.destinationSafety.destinationSafetyStatus).toBe("SAFE");
    expect(decision.routingAssessment.routeCoordinates).toHaveLength(0);
  });

  it("5. Missing or UNKNOWN hazard classification preserves UNAVAILABLE exposure", () => {
    for (const missingTier of [undefined, null, "UNKNOWN", "UNAVAILABLE"] as const) {
      const result = evaluateExposure(CASE_A_ROHMORIA, "Dibrugarh", "AS", 35, {
        hazardClassification: missingTier,
        primaryHazardHint: "FLOOD",
      });

      expect(result.exposedHabitationsCount).toBe(0);
      expect(result.exposedPopulationEstimate).toBeNull();
      expect(result.exposureMethod).toBe("UNAVAILABLE");
      expect(result.selectedOriginHabitation.insideHazardZone).toBe(false);
    }
  });

  it("6. Missing primary hazard hint does not infer exposure merely from a RED tier", () => {
    const result = evaluateExposure(CASE_B_CHOORALMALA, "Wayanad", "KL", 35, {
      hazardClassification: "RED",
      primaryHazardHint: undefined,
    });

    expect(result.exposedHabitationsCount).toBe(0);
    expect(result.exposedPopulationEstimate).toBeNull();
    expect(result.exposureMethod).toBe("UNAVAILABLE");
    expect(result.selectedOriginHabitation.insideHazardZone).toBe(false);
  });

  it("7. District RED alone does not classify an unrelated/unestablished locality as exposed, while District screening remains separate", () => {
    // 7a. Remote upland locality inside RED Dibrugarh district (~29 km from Rohmoria, no local hazard settlement)
    const remoteLocality: IndiaLocation = {
      id: "LOC-AS-DIB-UPLAND",
      name: "Naharkatiya Upland Ridge",
      displayName: "Naharkatiya Upland Ridge, Dibrugarh, Assam, India",
      category: "Locality",
      latitude: 27.285,
      longitude: 95.335,
      population: null,
      populationSource: "Census 2011",
      boundingBox: null,
      boundary: null,
      address: { state: "Assam", district: "Dibrugarh", locality: "Naharkatiya Upland Ridge" },
      source: "Test",
    };

    const remoteRes = evaluateExposure(remoteLocality, "Dibrugarh", "AS", 35, {
      hazardClassification: "RED",
      primaryHazardHint: "FLOOD",
    });

    expect(remoteRes.exposedHabitationsCount).toBe(0);
    expect(remoteRes.exposedPopulationEstimate).toBeNull();
    expect(remoteRes.exposureMethod).toBe("UNAVAILABLE");
    expect(remoteRes.selectedOriginHabitation.insideHazardZone).toBe(false);

    // 7b. Macro-RED district where local active hazard evidence at the locality is explicitly unestablished
    const unestablishedLocal = evaluateExposure(CASE_A_ROHMORIA, "Dibrugarh", "AS", 35, {
      hazardClassification: "RED",
      primaryHazardHint: "FLOOD",
      hasActiveHazardEvidence: false,
    });

    expect(unestablishedLocal.exposedHabitationsCount).toBe(0);
    expect(unestablishedLocal.exposedPopulationEstimate).toBeNull();
    expect(unestablishedLocal.exposureMethod).toBe("UNAVAILABLE");

    // 7c. District-level screening preserves coarse District separation without overclaiming for GREEN/UNAVAILABLE
    const districtRes = evaluateExposure(
      {
        id: "DIST-AS-DIB",
        name: "Dibrugarh",
        displayName: "Dibrugarh, Assam, India",
        category: "District",
        latitude: 27.3019,
        longitude: 95.1112,
        population: 1326338,
        populationSource: "Census of India 2011 (Primary Census Abstract — District)",
        boundingBox: null,
        boundary: null,
        address: { state: "Assam", district: "Dibrugarh" },
        source: "Census 2011",
      },
      "Dibrugarh",
      "AS",
      35,
      { hazardClassification: "RED", primaryHazardHint: "FLOOD", hasActiveHazardEvidence: true }
    );

    expect(districtRes.exposureMethod).toBe("HABITATION_SUM");
    expect(districtRes.exposedPopulationEstimate).toBe(1980 + 3150);

    const greenDistrict = evaluateExposure(
      {
        id: "DIST-RJ-JOD",
        name: "Jodhpur",
        displayName: "Jodhpur, Rajasthan, India",
        category: "District",
        latitude: 26.2389,
        longitude: 73.0243,
        population: 3687165,
        populationSource: "Census of India 2011",
        boundingBox: null,
        boundary: null,
        address: { state: "Rajasthan", district: "Jodhpur" },
        source: "Census 2011",
      },
      "Jodhpur",
      "RJ",
      35,
      { hazardClassification: "GREEN", primaryHazardHint: "DROUGHT", hasActiveHazardEvidence: false }
    );

    expect(greenDistrict.exposedHabitationsCount).toBe(0);
    expect(greenDistrict.exposedPopulationEstimate).toBeNull();
    expect(greenDistrict.exposureMethod).toBe("UNAVAILABLE");
  });

  it("8. Missing/invalid spatial evidence preserves UNAVAILABLE and null population is never converted to 0", () => {
    const invalidCoordLoc: IndiaLocation = {
      ...CASE_A_ROHMORIA,
      latitude: Number.NaN,
      longitude: 200,
    };

    const invalidRes = evaluateExposure(invalidCoordLoc, "Dibrugarh", "AS", 35, {
      hazardClassification: "RED",
      primaryHazardHint: "FLOOD",
    });

    expect(invalidRes.exposedHabitationsCount).toBe(0);
    expect(invalidRes.exposedPopulationEstimate).toBeNull();
    expect(invalidRes.exposureMethod).toBe("UNAVAILABLE");
    expect(invalidRes.exposedHabitations).toHaveLength(0);

    // Null population in an exposed flood settlement (Velachery) stays strictly null (POINT_BASED_SCREENING, never 0)
    const velachery: IndiaLocation = {
      id: "HAB-TN-CHE-01",
      name: "Velachery Low-Lying Sector",
      displayName: "Velachery Low-Lying Sector, Chennai, Tamil Nadu, India",
      category: "Locality",
      latitude: 12.982,
      longitude: 80.221,
      population: null,
      populationSource: "Greater Chennai Corporation Flood Inundation Map",
      boundingBox: null,
      boundary: null,
      address: { state: "Tamil Nadu", district: "Chennai", locality: "Velachery Low-Lying Sector" },
      source: "Authoritative Habitation Record",
    };

    const nullPopRes = evaluateExposure(velachery, "Chennai", "TN", 35, {
      hazardClassification: "RED",
      primaryHazardHint: "FLOOD",
      hasActiveHazardEvidence: true,
    });

    expect(nullPopRes.exposedHabitationsCount).toBe(1);
    expect(nullPopRes.exposedPopulationEstimate).toBeNull();
    expect(nullPopRes.exposedPopulationEstimate).not.toBe(0);
    expect(nullPopRes.exposureMethod).toBe("POINT_BASED_SCREENING");
  });
});
