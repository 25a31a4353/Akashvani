import { describe, expect, it } from "vitest";
import { selectSafeHaven } from "./safeHavenEngine";
import { evaluateCapacity } from "./capacityEngine";
import { evaluateRoadRoute } from "./routingEngine";
import type { EvacuationFacility } from "../../../shared/hazards";

function makeFacility(overrides: Partial<EvacuationFacility>): EvacuationFacility {
  return {
    facilityId: "FAC-DEFAULT",
    name: "Default Facility",
    facilityRole: "EMERGENCY_SHELTER",
    latitude: 27.4985,
    longitude: 95.082,
    source: "CURATED_OSM_BASELINE",
    provenance: "OpenStreetMap / Curated baseline",
    lastUpdated: "2026-09-01",
    capacity: null,
    capacitySource: "OSM does not publish capacity",
    capacityConfidence: "UNAVAILABLE",
    facilityHazardTier: "LOW",
    facilityHazardScore: 20,
    relocationSuitability: "PREFERRED",
    hazardScreeningNote: "Outside hazard footprint",
    straightLineDistanceKm: 5.0,
    routeDistanceKm: null,
    distanceType: "STRAIGHT_LINE",
    estimatedTravelTimeMinutes: null,
    accessibilityNote: "Straight-line proxy",
    ...overrides,
  };
}

describe("Phase 5: Safe-Haven Selection, Elevated-Ground Conditional Shelters & Unsafe Rejection", () => {
  it("accepts elevated-ground CONDITIONAL shelters in a macro-RED district without mislabeling them SAFE or UNSAFE", () => {
    const elevatedConditional = makeFacility({
      facilityId: "OSM-AS-DIB-R1",
      name: "Dikom Multi-Purpose Relief Shelter",
      facilityRole: "EMERGENCY_SHELTER",
      facilityHazardTier: "RED",
      facilityHazardScore: 100,
      relocationSuitability: "CONDITIONAL",
      hazardScreeningNote:
        "Facility is in a RED-classified district zone (score 100/100), but on elevated ground outside direct river breach paths.",
      straightLineDistanceKm: 7.2,
      capacity: null,
    });

    const directHazardConflict = makeFacility({
      facilityId: "OSM-AS-DIB-C1",
      name: "Dibrugarh Town Community Hall",
      facilityRole: "COMMUNITY_FACILITY",
      facilityHazardTier: "RED",
      facilityHazardScore: 100,
      relocationSuitability: "UNSUITABLE",
      hazardScreeningNote: "Facility coordinates fall within direct critical hazard conflict.",
      straightLineDistanceKm: 2.1,
    });

    const result = selectSafeHaven([directHazardConflict, elevatedConditional], "FLOOD");

    expect(result.candidateStatus).toBe("CONDITIONAL_FALLBACK");
    expect(result.bestCandidate?.facilityId).toBe("OSM-AS-DIB-R1");
    expect(result.destinationSafety.destinationSafetyStatus).toBe("CONDITIONAL");
    expect(result.destinationSafety.destinationSafetyStatus).not.toBe("SAFE");
    expect(result.destinationSafety.destinationSafetyStatus).not.toBe("UNSAFE");
    expect(result.destinationSafety.destinationInsideHazard).toBe(false);
    expect(result.facilitiesWithHazardConflict.map(f => f.facilityId)).toEqual(["OSM-AS-DIB-C1"]);
  });

  it("rejects all UNSUITABLE destinations inside actual unsafe hazard footprints and blocks routing", async () => {
    const unsafeFloodplainShelter = makeFacility({
      facilityId: "FAC-UNSAFE-01",
      name: "Riverbank Breach Shelter",
      facilityRole: "EMERGENCY_SHELTER",
      facilityHazardTier: "RED",
      facilityHazardScore: 95,
      relocationSuitability: "UNSUITABLE",
      straightLineDistanceKm: 1.4,
    });

    const unverifiedRedFacility = makeFacility({
      facilityId: "FAC-UNVERIFIED-RED",
      name: "Unscreened Red Zone Hall",
      facilityRole: "RELIEF_CENTRE",
      facilityHazardTier: "RED",
      facilityHazardScore: 88,
      relocationSuitability: "UNKNOWN",
      straightLineDistanceKm: 3.0,
    });

    const result = selectSafeHaven([unsafeFloodplainShelter, unverifiedRedFacility], "FLOOD");

    expect(result.bestCandidate).toBeNull();
    expect(result.candidateStatus).toBe("NO_PREFERRED_CANDIDATE");
    expect(result.destinationSafety.destinationSafetyStatus).toBe("UNKNOWN");
    expect(result.facilitiesWithHazardConflict).toHaveLength(2);

    // Routing engine must not fabricate a route when no safe destination exists
    const routing = await evaluateRoadRoute(
      { name: "Exposed Origin", latitude: 27.535, longitude: 95.125 },
      result.bestCandidate
    );
    expect(routing.status).toBe("ROAD_ROUTING_UNAVAILABLE");
    expect(routing.isRoadRoute).toBe(false);
    expect(routing.routeCoordinates).toEqual([]);
  });

  it("excludes hospitals from mass-evacuation shelters and preserves unknown (null) capacity", () => {
    const closerHospital = makeFacility({
      facilityId: "HOSP-01",
      name: "Assam Medical College & Hospital",
      facilityRole: "HOSPITAL_MEDICAL_SUPPORT",
      facilityHazardTier: "LOW",
      relocationSuitability: "PREFERRED",
      straightLineDistanceKm: 1.5,
      capacity: 500,
    });

    const conditionalShelter = makeFacility({
      facilityId: "SHELTER-01",
      name: "Chabua Central Evacuation Shelter",
      facilityRole: "RELIEF_CENTRE",
      facilityHazardTier: "ORANGE",
      relocationSuitability: "CONDITIONAL",
      straightLineDistanceKm: 6.5,
      capacity: null,
    });

    const relocation = selectSafeHaven([closerHospital, conditionalShelter], "FLOOD");
    expect(relocation.bestCandidate?.facilityId).toBe("SHELTER-01");
    expect(relocation.bestCandidate?.facilityRole).not.toBe("HOSPITAL_MEDICAL_SUPPORT");
    expect(relocation.destinationSafety.destinationSafetyStatus).toBe("CONDITIONAL");

    const capacity = evaluateCapacity([closerHospital, conditionalShelter], 2000);
    expect(capacity.hospitalsExcludedFromShelters).toBe(1);
    expect(capacity.eligibleRelocationShelters).toBe(1);

    // When only null-capacity shelters exist, capacity remains UNAVAILABLE (never 0)
    const nullCapOnly = evaluateCapacity([conditionalShelter], 2000);
    expect(nullCapOnly.capacityVerified).toBe(false);
    expect(nullCapOnly.capacityStatus).toBe("CAPACITY_UNAVAILABLE");
    expect(nullCapOnly.availableCapacity).toBeNull();
    expect(nullCapOnly.capacityDeficit).toBeNull();
  });

  it("enforces role hierarchy EMERGENCY_SHELTER > RELIEF_CENTRE > SCHOOL_EVACUATION_SUPPORT", () => {
    const closerSchool = makeFacility({
      facilityId: "SCH-01",
      name: "Puri Government HS School",
      facilityRole: "SCHOOL_EVACUATION_SUPPORT",
      facilityHazardTier: "ORANGE",
      relocationSuitability: "CONDITIONAL",
      straightLineDistanceKm: 2.1,
    });

    const cycloneShelter = makeFacility({
      facilityId: "SH-01",
      name: "Puri Cyclone Shelter (official)",
      facilityRole: "EMERGENCY_SHELTER",
      facilityHazardTier: "ORANGE",
      relocationSuitability: "CONDITIONAL",
      straightLineDistanceKm: 3.1,
    });

    const result = selectSafeHaven([closerSchool, cycloneShelter], "CYCLONE");
    expect(result.bestCandidate?.facilityId).toBe("SH-01");
    expect(result.bestCandidate?.facilityRole).toBe("EMERGENCY_SHELTER");
  });

  it("assesses route availability separately from destination safety (OSRM geometry does not make an unsafe destination safe)", async () => {
    // Even if OSRM returns a road corridor between two coordinates, route validity does not override destination safety
    const routing = await evaluateRoadRoute(
      { name: "Chooralmala Hamlet", latitude: 11.5385, longitude: 76.1825 },
      { name: "Wayanad District Collectorate (Relief Centre)", latitude: 11.6122, longitude: 76.0854, role: "RELIEF_CENTRE" }
    );
    expect(routing.validation.coordinatesValid).toBe(true);
    // Routing object contains no destinationSafety field; destination safety is strictly evaluated by selectSafeHaven
    expect((routing as any).destinationSafety).toBeUndefined();
  });
});
