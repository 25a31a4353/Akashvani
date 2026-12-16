import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { IndiaLocationContext } from "@shared/india";
import type { ResQDecisionContext } from "@shared/decisionEngine";
import {
  canonicalPriorityBadgeClass,
  getLocalCwcGauge,
  resolveCanonicalDecisionState,
} from "./canonicalDecisionUi";
import { buildSelectedLocationSummary } from "./mapCommandUi";
import { buildResqAssistantContext } from "./ResqAiAssistant";
import {
  IndiaContextSidebar,
  IndiaLocationSummaryStrip,
  SelectedLocationHazardDecisionPanel,
  SelectedLocationPriorityDecisionTable,
  SelectedLocationPriorityQueue,
  SelectedLocationRelocationPanel,
} from "./SelectedLocationDecisionPanels";

function makeCanonicalContext(overrides?: {
  location?: Partial<IndiaLocationContext["location"]>;
  screening?: Partial<IndiaLocationContext["screening"]>;
  legacyRedZone?: Partial<NonNullable<IndiaLocationContext["redZone"]>>;
  nearestCwcGauge?: any;
  decision?: Partial<ResQDecisionContext>;
}): IndiaLocationContext {
  const baseLocation: IndiaLocationContext["location"] = {
    id: "HAB-AS-ROHMORIA",
    name: "Rohmoria Miripathar",
    displayName: "Rohmoria Miripathar, Dibrugarh, Assam, India",
    category: "Locality",
    latitude: 27.49,
    longitude: 95.07,
    population: 1980,
    populationSource: "Census of India 2011 (PCA Village Directory)",
    populationMeta: {
      value: 1980,
      unit: "people",
      resolution: "Habitation",
      year: 2011,
      source: "Census of India 2011 (PCA Village Directory)",
      provenance: "OFFICIAL",
      formatted: "1,980 people",
      countType: "COUNT",
    },
    boundingBox: null,
    boundary: null,
    address: { state: "Assam", district: "Dibrugarh", locality: "Rohmoria Miripathar" },
    source: "Authoritative Habitation Record",
    ...overrides?.location,
  };

  const baseDecision: ResQDecisionContext = {
    decisionId: "RESQ-DEC-TEST-1",
    decisionSnapshotHash: "abcdef1234567890",
    decisionTimestamp: "2026-12-16T12:00:00.000Z",
    location: baseLocation,
    dataSnapshot: {
      snapshotId: "SNAP-1",
      timestamp: "2026-12-16T12:00:00.000Z",
      sources: {},
      evidenceGroups: {},
    },
    hazardAssessment: {
      tier: "RED",
      compositeHazardScore: 100,
      primaryHazard: "FLOOD",
      primaryDriverReason: "Inside annual Brahmaputra inundation corridor",
      secondaryHazards: ["RIVERBANK_EROSION", "SEISMIC"],
      supportingEvidence: ["Erosion within 250m", "BIS Zone V design standard"],
      triggers: ["[HISTORICAL_FLOODPLAIN] Brahmaputra Flood Corridor"],
      contributions: [],
      specificExposures: {
        flood: {
          insideHistoricalFloodExtent: true,
          distanceToFloodExtentKm: 0,
          floodFrequencyTier: "ANNUAL",
          nearestRiver: "Brahmaputra",
          riverDistanceKm: 1.5,
          nearestCwcGauge: overrides?.nearestCwcGauge ?? {
            stationId: "CWC-AS-DIB",
            stationName: "Dibrugarh",
            river: "Brahmaputra",
            basin: "Brahmaputra Basin",
            latitude: 27.482,
            longitude: 94.912,
            distanceKm: 15.6,
            warningLevelMeters: 104.7,
            dangerLevelMeters: 105.7,
            hflMeters: 106.48,
            currentLevelMeters: null,
            status: "NORMAL",
            source: "CWC",
          },
          currentRainfallMm: 4,
          recentAccumulationMm: 7.2,
          status: "CRITICAL",
          evidence: [],
          provenance: { sourceName: "CWC", sourceType: "OFFICIAL", observedAt: null, confidence: "HIGH", provenanceLabel: "CWC" },
        },
        landslide: { status: "LOW", districtRank: null, susceptibilityClass: "LOW", slopeDegrees: 1.2, nearestEvent: null, evidence: [], provenance: { sourceName: "ISRO", sourceType: "OFFICIAL", observedAt: null, confidence: "HIGH", provenanceLabel: "ISRO" } } as any,
        cyclone: { status: "LOW", coastalVulnerabilityClass: "INLAND", distanceToCoastKm: null, distanceToTrackKm: null, elevationMeters: 106, evidence: [], provenance: { sourceName: "IMD", sourceType: "OFFICIAL", observedAt: null, confidence: "HIGH", provenanceLabel: "IMD" } } as any,
        seismic: { zone: "ZONE_V", zoneFactor: 0.36, status: "CRITICAL", evidence: [], provenance: { sourceName: "BIS", sourceType: "OFFICIAL", observedAt: null, confidence: "HIGH", provenanceLabel: "BIS" } } as any,
        erosion: { status: "CRITICAL", riverSystem: "Brahmaputra", distanceToBankKm: 0.2, evidence: [], provenance: { sourceName: "BB", sourceType: "OFFICIAL", observedAt: null, confidence: "HIGH", provenanceLabel: "BB" } } as any,
        rainfall: { status: "LOW", currentRainfallMm: 4, forecastMaxMm: 6, evidence: [], provenance: { sourceName: "Open-Meteo", sourceType: "MODELLED", observedAt: null, confidence: "MEDIUM", provenanceLabel: "OM" } } as any,
        drought: { status: "LOW", vulnerabilityClass: "LOW", dstClimateVulnerabilityScore: 0.1, evidence: [], provenance: { sourceName: "DST", sourceType: "OFFICIAL", observedAt: null, confidence: "HIGH", provenanceLabel: "DST" } } as any,
        heat: { status: "LOW", currentTemperatureC: 24, climatologicalDaysAbove40CPerYear: 1, isHeatwaveProneDistrict: false, evidence: [], provenance: { sourceName: "IMD", sourceType: "OFFICIAL", observedAt: null, confidence: "HIGH", provenanceLabel: "IMD" } } as any,
      },
      provenance: { sourceName: "ResQ Hazard V2", sourceType: "DERIVED", observedAt: null, confidence: "HIGH", provenanceLabel: "ResQ V2" },
      limitations: [],
    },
    exposureAssessment: {
      populationValue: baseLocation.population,
      populationUnit: "people",
      populationResolution: baseLocation.category === "Locality" ? "Habitation" : "District",
      populationYear: 2011,
      populationSource: baseLocation.populationSource,
      exposedPopulationEstimate: 1980,
      exposureMethod: "HABITATION_SUM",
      exposureRationale: "Summed verified population across 1 exposed settlement (1,980 persons).",
      exposedHabitationsCount: 1,
      exposedHabitations: [
        {
          habitationId: "HAB-AS-ROHMORIA",
          name: "Rohmoria Miripathar",
          state: "Assam",
          stateCode: "AS",
          district: "Dibrugarh",
          latitude: 27.49,
          longitude: 95.07,
          population: 1980,
          hazardType: "FLOOD",
          exposureLevel: "CRITICAL",
          distanceToHazardKm: 0.2,
          insideHazardZone: true,
          hazardEvidence: ["Brahmaputra floodplain"],
          provenance: { sourceName: "Census 2011", sourceType: "OFFICIAL", observedAt: null, confidence: "HIGH", provenanceLabel: "Census 2011" },
          confidence: "HIGH",
        },
      ],
      selectedOriginHabitation: {
        name: "Rohmoria Miripathar",
        latitude: 27.49,
        longitude: 95.07,
        exposureLevel: "CRITICAL",
        population: 1980,
        hazardType: "FLOOD",
        insideHazardZone: true,
      },
    },
    vulnerabilityAssessment: {
      status: "UNKNOWN",
      vulnerabilityScore: 10,
      demographicDataAvailable: false,
      factors: [],
      terrainVulnerabilityScore: 4,
      accessibilityConstraintScore: 6,
      rationale: "Demographic micro-vulnerability unavailable.",
    },
    capacityAssessment: {
      capacityStatus: "CAPACITY_UNAVAILABLE",
      capacityVerified: false,
      capacitySource: "OpenStreetMap",
      capacityTimestamp: null,
      totalNearbyFacilities: 8,
      eligibleRelocationShelters: 2,
      hospitalsExcludedFromShelters: 3,
      requiredCapacity: 1980,
      availableCapacity: null,
      capacityDeficit: null,
      notes: "Shelter capacity strictly null pending DDMA audit.",
    },
    accessibilityAssessment: {
      status: "ACCESSIBLE",
      roadAccessVerified: true,
      evidence: "ROAD_NETWORK",
      obstaclesIdentified: [],
      travelTimeMinutes: 26,
      accessibilityScore: 3,
      notes: "Verified road access via OSRM.",
    },
    relocationAssessment: {
      candidateStatus: "CONDITIONAL_FALLBACK",
      bestCandidate: {
        facilityId: "FAC-AS-DIKOM",
        name: "Dikom Multi-Purpose Relief Shelter",
        facilityRole: "EMERGENCY_SHELTER",
        latitude: 27.47,
        longitude: 95.01,
        capacity: null,
        capacitySource: "OSM",
        capacityConfidence: "UNAVAILABLE",
        relocationSuitability: "CONDITIONAL",
        straightLineDistanceKm: 11.4,
        routeDistanceKm: 14.2,
        distanceType: "ROAD_NETWORK",
        estimatedTravelTimeMinutes: 26,
        hazardScreeningNote: "Elevated plinth relief facility",
        facilityHazardTier: "ORANGE",
        facilityHazardScore: 45,
        source: "OpenStreetMap",
        provenance: "OpenStreetMap / SDMA Relief Shelter Registry",
        lastUpdated: "2026-12-16T12:00:00.000Z",
        accessibilityNote: "OSRM road connected",
      },
      destinationSafety: {
        destinationName: "Dikom Multi-Purpose Relief Shelter",
        destinationInsideHazard: false,
        destinationHazardTier: "ORANGE",
        destinationHazardScore: 45,
        destinationSafetyStatus: "CONDITIONAL",
        checkDetails: "Outside active flood footprint; field verification advised.",
      },
      conditionalAlternatives: [],
      facilitiesWithHazardConflict: [],
      nearestFacilities: [],
      rationale: "Selected elevated conditional shelter outside active flood zone.",
    },
    routingAssessment: {
      status: "ROAD_ROUTE_VERIFIED",
      origin: { name: "Rohmoria Miripathar", latitude: 27.49, longitude: 95.07 },
      destination: { name: "Dikom Multi-Purpose Relief Shelter", latitude: 27.47, longitude: 95.01, role: "EMERGENCY_SHELTER" },
      isRoadRoute: true,
      routeCoordinates: [[95.07, 27.49], [95.01, 27.47]],
      distanceKm: 14.2,
      durationMinutes: 26,
      validation: {
        geometryExists: true,
        originProximityValid: true,
        destinationProximityValid: true,
        positiveDistanceDuration: true,
        coordinatesValid: true,
      },
      displayBadge: "OSRM ROAD ROUTE VERIFIED (14.2 km · ~26 min)",
      sourceNote: "Verified turn-by-turn road route via OSRM.",
    },
    responsePriority: {
      priorityLevel: "UNKNOWN",
      priorityScore: 55,
      components: {
        hazardSeverity: { rawValue: 100, normalizedValue: 30, maxWeight: 30, contribution: 30, source: "ResQ", method: "Linear", uncertainty: "None" },
        populationExposure: { rawValue: 1980, normalizedValue: 8, maxWeight: 20, contribution: 8, source: "Census 2011", method: "Tiered", uncertainty: "2011 Census" },
        vulnerability: { rawValue: 10, normalizedValue: 10, maxWeight: 20, contribution: 10, source: "DEM", method: "Slope", uncertainty: "No SVI" },
        capacityDeficit: { rawValue: null, normalizedValue: 0, maxWeight: 15, contribution: 0, source: "OSM", method: "Null", uncertainty: "Missing beds" },
        accessibility: { rawValue: 26, normalizedValue: 3, maxWeight: 15, contribution: 3, source: "OSRM", method: "Road", uncertainty: "OK" },
      },
      scoreBreakdown: { hazardSeverity: 30, populationExposure: 8, vulnerability: 10, capacityDeficit: 0, accessibility: 3, total: 55 },
      criticalDataMissing: true,
      formulaExplanation: "Priority Score 55/100 classified as UNKNOWN because verified shelter capacity is missing.",
    },
    evidenceCoverage: { availableCount: 6, totalCount: 8, coverageRatio: 0.75, label: "6 / 8 categories", categories: [] },
    confidence: { level: "MEDIUM", score: 0.65, reasons: ["Capacity unverified"] },
    uncertainty: { level: "MODERATE", reasons: ["Facility capacity unverified"], missingDatasets: ["DDMA Shelter Capacity Register"] },
    provenance: { sourceName: "ResQ", sourceType: "DERIVED", observedAt: null, confidence: "HIGH", provenanceLabel: "ResQ V2" },
    recommendedAction: {
      tier: "RED",
      headline: "IMMEDIATE ACTION REQUIRED: Critical FLOOD Hazard",
      actionItems: ["Stage evacuation"],
      rationale: "Flood corridor trigger",
    },
    explanation: {
      whyThisHazard: "FLOOD",
      whyThisSeverity: "RED (100/100)",
      whyThisLocation: "Rohmoria Miripathar",
      whyThisPriority: "UNKNOWN priority due to missing shelter capacity (Preliminary 55/100).",
      whyThisDestination: "Dikom Multi-Purpose Relief Shelter (CONDITIONAL)",
      whyThisRoute: "14.2 km OSRM road route",
      whyNotAnotherDestination: "Closer facilities conflicted with hazard zone",
      whatDataIsMissing: "DDMA shelter bed capacity unverified",
    },
    mapState: {
      riskTier: "RED",
      tierColor: "#dc2626",
      primaryHazard: "FLOOD",
      secondaryHazards: ["RIVERBANK_EROSION", "SEISMIC"],
      compositeScore: 100,
      originMarker: { coordinates: [95.07, 27.49], label: "Rohmoria Miripathar", exposureLevel: "CRITICAL", population: 1980 },
      destinationMarker: { coordinates: [95.01, 27.47], label: "Dikom Multi-Purpose Relief Shelter", role: "EMERGENCY_SHELTER", safetyStatus: "CONDITIONAL", capacity: null },
      route: { coordinates: [[95.07, 27.49], [95.01, 27.47]], distanceKm: 14.2, durationMinutes: 26, isRoadRoute: true, displayBadge: "OSRM ROAD ROUTE VERIFIED", status: "ROAD_ROUTE_VERIFIED" },
      activeLayerKeys: ["boundaries", "redZones", "routes"],
      hazardSummary: "RED Zone — Primary: FLOOD (Score 100/100)",
    },
    consistencyChecks: [],
    ...overrides?.decision,
  };

  const legacyRedZone = {
    status: "LOW" as const,
    tier: "LOW" as const,
    isRedZone: false,
    score: 20,
    compositeScore: 20,
    primaryHazard: "FLOOD" as const,
    secondaryHazards: [],
    primaryDriverReason: "Legacy contradictory redZone fallback",
    supportingEvidence: [],
    triggers: [],
    explanation: "Legacy",
    explainability: "Legacy",
    confidence: "LOW" as const,
    provenance: { sourceName: "Legacy", sourceType: "DERIVED" as const, observedAt: null, confidence: "LOW" as const, provenanceLabel: "Legacy" },
    limitations: [],
    ...overrides?.legacyRedZone,
  };

  return {
    location: baseLocation,
    infrastructure: { items: [], source: "OpenStreetMap", status: "CURATED BASELINE FACILITY REGISTER", observedAt: null },
    environment: { temperatureC: 24, precipitationMm: 0, usAqi: 38, pm25: 10, observedAt: "2026-12-16T12:00:00.000Z", source: "Open-Meteo", status: "LIVE MODELLED ENVIRONMENTAL CONTEXT", forecast: [] },
    screening: {
      riskScore: 12,
      riskLevel: "Low",
      priority: "Low",
      hazardContext: "Legacy calm weather context",
      populationContext: "Legacy population context",
      status: "SCREENED",
      ...overrides?.screening,
    },
    hazardProfile: {
      locationName: baseLocation.name,
      stateCode: "AS",
      stateName: "Assam",
      district: baseLocation.address.district ?? null,
      latitude: baseLocation.latitude,
      longitude: baseLocation.longitude,
      redZone: legacyRedZone,
      observations: {} as any,
      hazards: [],
      flood: baseDecision.hazardAssessment.specificExposures.flood,
      landslide: baseDecision.hazardAssessment.specificExposures.landslide,
      cyclone: baseDecision.hazardAssessment.specificExposures.cyclone,
      seismic: baseDecision.hazardAssessment.specificExposures.seismic,
      erosion: baseDecision.hazardAssessment.specificExposures.erosion,
      rainfall: baseDecision.hazardAssessment.specificExposures.rainfall,
      drought: baseDecision.hazardAssessment.specificExposures.drought,
      heat: baseDecision.hazardAssessment.specificExposures.heat,
      exposedHabitations: [],
      dataCompletenessPercent: 75,
      updatedAt: "2026-12-16T12:00:00.000Z",
    },
    redZone: legacyRedZone,
    decision: baseDecision,
  };
}

describe("P0 Fix 2 — Canonical Decision UI Consistency", () => {
  it("1. Canonical decision overrides contradictory legacy redZone and screening values", () => {
    const ctx = makeCanonicalContext({
      screening: { riskScore: 12, riskLevel: "Low", priority: "Low" },
      legacyRedZone: { status: "LOW", score: 20, primaryHazard: "FLOOD" },
    });
    // Canonical decision is RED (100/100) CYCLONE
    ctx.decision!.hazardAssessment.tier = "RED";
    ctx.decision!.hazardAssessment.compositeHazardScore = 100;
    ctx.decision!.hazardAssessment.primaryHazard = "CYCLONE";

    const uiState = resolveCanonicalDecisionState(ctx);
    expect(uiState.hazardTier).toBe("RED");
    expect(uiState.hazardScore).toBe(100);
    expect(uiState.primaryHazard).toBe("CYCLONE");

    const summary = buildSelectedLocationSummary(ctx);
    expect(summary.risk).toBe("RED (100/100)");
    expect(summary.primaryHazard).toBe("CYCLONE");

    const sidebarHtml = renderToStaticMarkup(createElement(IndiaContextSidebar, { context: ctx, onOpenKeralaAssessment: () => undefined }));
    expect(sidebarHtml).toContain("RED ZONE (100/100)");
    expect(sidebarHtml).toContain("CYCLONE");
    expect(sidebarHtml).not.toContain("20/100");
  });

  it("2. UNKNOWN priority is never displayed as LOW PRIORITY or styled emerald green", () => {
    const ctx = makeCanonicalContext({
      screening: { riskScore: 10, riskLevel: "Low", priority: "Low" },
    });
    ctx.decision!.responsePriority.priorityLevel = "UNKNOWN";
    ctx.decision!.responsePriority.priorityScore = 55;

    const uiState = resolveCanonicalDecisionState(ctx);
    expect(uiState.priorityLevel).toBe("UNKNOWN");
    expect(uiState.priorityBadgeText).toBe("UNKNOWN (PRELIMINARY)");
    expect(uiState.priorityScoreText).toBe("UNKNOWN (Prelim. 55/100)");
    expect(canonicalPriorityBadgeClass("UNKNOWN")).not.toContain("e6f5ec");

    const sidebarHtml = renderToStaticMarkup(createElement(IndiaContextSidebar, { context: ctx, onOpenKeralaAssessment: () => undefined }));
    const stripHtml = renderToStaticMarkup(createElement(IndiaLocationSummaryStrip, { context: ctx }));
    const queueHtml = renderToStaticMarkup(createElement(SelectedLocationPriorityQueue, { context: ctx }));
    const tableHtml = renderToStaticMarkup(createElement(SelectedLocationPriorityDecisionTable, { context: ctx }));

    for (const html of [sidebarHtml, stripHtml, queueHtml, tableHtml]) {
      expect(html).toContain("UNKNOWN");
      expect(html).not.toContain("LOW PRIORITY");
    }

    const aiCtx = buildResqAssistantContext(ctx);
    expect(aiCtx.relocationPriority).toContain("UNKNOWN");
    expect(aiCtx.relocationPriority).not.toBe("RED");
  });

  it("3. Canonical primary hazard and Jodhpur DROUGHT guard suppress bogus FLOOD and >50 km Gorakhpur CWC gauge", () => {
    const gorakhpurGauge = {
      stationId: "CWC-UP-GOR",
      stationName: "Birdghat (Gorakhpur)",
      river: "Rapti",
      basin: "Ganga Basin",
      latitude: 26.745,
      longitude: 83.385,
      distanceKm: 1035.4,
      warningLevelMeters: 73.98,
      dangerLevelMeters: 74.98,
      hflMeters: 77.54,
      currentLevelMeters: null,
      status: "NORMAL",
      source: "CWC",
    };

    expect(getLocalCwcGauge({ nearestCwcGauge: gorakhpurGauge } as any, 50)).toBeNull();

    const jodhpurCtx = makeCanonicalContext({
      location: {
        id: "HAB-RJ-MANDORE",
        name: "Mandore Arid Cluster",
        displayName: "Mandore Arid Cluster, Jodhpur, Rajasthan, India",
        latitude: 26.35,
        longitude: 73.04,
        population: 6420,
        address: { state: "Rajasthan", district: "Jodhpur", locality: "Mandore Arid Cluster" },
      },
      legacyRedZone: { status: "LOW", score: 20, primaryHazard: "FLOOD" },
      nearestCwcGauge: gorakhpurGauge,
    });
    jodhpurCtx.decision!.hazardAssessment.tier = "GREEN";
    jodhpurCtx.decision!.hazardAssessment.compositeHazardScore = 20;
    jodhpurCtx.decision!.hazardAssessment.primaryHazard = "DROUGHT";
    jodhpurCtx.decision!.hazardAssessment.primaryDriverReason = "Arid/drought climatological baseline (DST index)";
    jodhpurCtx.decision!.hazardAssessment.secondaryHazards = [];
    jodhpurCtx.decision!.hazardAssessment.specificExposures.flood.status = "LOW";
    jodhpurCtx.decision!.exposureAssessment.exposedHabitationsCount = 0;
    jodhpurCtx.decision!.exposureAssessment.exposedHabitations = [];
    jodhpurCtx.decision!.exposureAssessment.exposedPopulationEstimate = null;
    jodhpurCtx.decision!.relocationAssessment.bestCandidate = null;
    jodhpurCtx.decision!.routingAssessment.isRoadRoute = false;
    jodhpurCtx.decision!.routingAssessment.distanceKm = null;
    jodhpurCtx.decision!.routingAssessment.durationMinutes = null;
    jodhpurCtx.decision!.mapState.riskTier = "GREEN";
    jodhpurCtx.decision!.mapState.primaryHazard = "DROUGHT";
    jodhpurCtx.decision!.mapState.destinationMarker = null;
    jodhpurCtx.decision!.mapState.route = null;

    const sidebarHtml = renderToStaticMarkup(createElement(IndiaContextSidebar, { context: jodhpurCtx, onOpenKeralaAssessment: () => undefined }));
    const hazardPanelHtml = renderToStaticMarkup(createElement(SelectedLocationHazardDecisionPanel, { context: jodhpurCtx }));
    const stripHtml = renderToStaticMarkup(createElement(IndiaLocationSummaryStrip, { context: jodhpurCtx }));
    const relocationHtml = renderToStaticMarkup(createElement(SelectedLocationRelocationPanel, { context: jodhpurCtx }));

    expect(sidebarHtml).toContain("GREEN ZONE (20/100)");
    expect(sidebarHtml).toContain("DROUGHT");
    expect(sidebarHtml).toContain("None within 50km");
    expect(sidebarHtml).not.toContain("Birdghat (Gorakhpur)");
    expect(sidebarHtml).not.toContain("Primary Driver:</strong> <span class=\"font-bold text-[#15803d]\">FLOOD");

    expect(hazardPanelHtml).toContain("GREEN");
    expect(hazardPanelHtml).toContain("DROUGHT");
    expect(stripHtml).toContain("DROUGHT");
    expect(relocationHtml).toContain("Relocation Not Required (GREEN)");

    const aiCtx = buildResqAssistantContext(jodhpurCtx);
    expect(aiCtx.primaryHazard).toBe("DROUGHT");
    expect(aiCtx.classificationZone).toBe("GREEN");
    expect(aiCtx.exposedHabitations).toHaveLength(0);
    expect(aiCtx.selectedDestination).toBeNull();
  });

  it("4. Canonical route distance is displayed accurately and unavailable/direct routes never show 0 km / 0 min", () => {
    const roadCtx = makeCanonicalContext();
    const queueRoadHtml = renderToStaticMarkup(createElement(SelectedLocationPriorityQueue, { context: roadCtx }));
    const relocRoadHtml = renderToStaticMarkup(createElement(SelectedLocationRelocationPanel, { context: roadCtx }));
    expect(queueRoadHtml).toContain("14.2 km · ~26 min (OSRM Road Route)");
    expect(relocRoadHtml).toContain("14.2 km · ~26 min (OSRM Road Route)");

    const directCtx = makeCanonicalContext();
    directCtx.decision!.routingAssessment.status = "DIRECT_DISTANCE_FALLBACK";
    directCtx.decision!.routingAssessment.isRoadRoute = false;
    directCtx.decision!.routingAssessment.distanceKm = 9.6;
    directCtx.decision!.routingAssessment.durationMinutes = null;
    directCtx.decision!.routingAssessment.routeCoordinates = [];
    const queueDirectHtml = renderToStaticMarkup(createElement(SelectedLocationPriorityQueue, { context: directCtx }));
    expect(queueDirectHtml).toContain("9.6 km DIRECT DISTANCE (Not a road route)");
    expect(queueDirectHtml).not.toContain("0 min");

    const unavailCtx = makeCanonicalContext();
    unavailCtx.decision!.routingAssessment.status = "ROAD_ROUTING_UNAVAILABLE";
    unavailCtx.decision!.routingAssessment.isRoadRoute = false;
    unavailCtx.decision!.routingAssessment.distanceKm = null;
    unavailCtx.decision!.routingAssessment.durationMinutes = null;
    unavailCtx.decision!.routingAssessment.routeCoordinates = [];
    const queueUnavailHtml = renderToStaticMarkup(createElement(SelectedLocationPriorityQueue, { context: unavailCtx }));
    expect(queueUnavailHtml).toContain("Road Routing Unavailable");
    expect(queueUnavailHtml).not.toContain("0 km · 0 min");
  });

  it("5. Missing exposure and missing capacity remain explicitly UNAVAILABLE rather than 0", () => {
    const ctx = makeCanonicalContext();
    ctx.decision!.exposureAssessment.exposedPopulationEstimate = null;
    ctx.decision!.exposureAssessment.exposedHabitationsCount = 0;
    ctx.decision!.exposureAssessment.exposedHabitations = [];
    ctx.decision!.capacityAssessment.capacityVerified = false;
    ctx.decision!.capacityAssessment.availableCapacity = null;
    ctx.decision!.capacityAssessment.capacityDeficit = null;

    const uiState = resolveCanonicalDecisionState(ctx);
    expect(uiState.exposedPopulationEstimate).toBeNull();
    expect(uiState.availableCapacity).toBeNull();
    expect(uiState.capacityDeficit).toBeNull();

    const sidebarHtml = renderToStaticMarkup(createElement(IndiaContextSidebar, { context: ctx, onOpenKeralaAssessment: () => undefined }));
    expect(sidebarHtml).toContain("Audit Pending");
    expect(sidebarHtml).toContain("CAPACITY UNAVAILABLE");
  });

  it("6. CONDITIONAL destination suitability remains CONDITIONAL and is never promoted to SAFE", () => {
    const ctx = makeCanonicalContext();
    const uiState = resolveCanonicalDecisionState(ctx);
    expect(uiState.destinationSafetyStatus).toBe("CONDITIONAL");
    expect(uiState.destinationSuitabilityLabel).toBe("CONDITIONAL");

    const queueHtml = renderToStaticMarkup(createElement(SelectedLocationPriorityQueue, { context: ctx }));
    const relocHtml = renderToStaticMarkup(createElement(SelectedLocationRelocationPanel, { context: ctx }));
    expect(queueHtml).toContain("Safety: CONDITIONAL");
    expect(queueHtml).not.toContain("Safety: SAFE");
    expect(relocHtml).toContain("Safety: CONDITIONAL");
    expect(relocHtml).not.toContain("Safety: SAFE");

    const aiCtx = buildResqAssistantContext(ctx);
    expect(aiCtx.selectedDestination?.suitability).toBe("CONDITIONAL");
  });

  it("7. District and locality exposure scopes remain separated without mixing counts", () => {
    const localityCtx = makeCanonicalContext({
      location: {
        id: "HAB-KL-CHOORALMALA",
        name: "Chooralmala Hamlet",
        category: "Locality",
        population: 1420,
        address: { state: "Kerala", district: "Wayanad", locality: "Chooralmala Hamlet" },
      },
    });
    localityCtx.decision!.exposureAssessment.populationValue = 1420;
    localityCtx.decision!.exposureAssessment.populationResolution = "Habitation";
    localityCtx.decision!.exposureAssessment.exposedPopulationEstimate = 1420;
    localityCtx.decision!.exposureAssessment.exposedHabitationsCount = 1;

    const districtCtx = makeCanonicalContext({
      location: {
        id: "DIST-KL-WAY",
        name: "Wayanad",
        category: "District",
        population: 817420,
        address: { state: "Kerala", district: "Wayanad" },
      },
    });
    districtCtx.decision!.exposureAssessment.populationValue = 817420;
    districtCtx.decision!.exposureAssessment.populationResolution = "District";
    districtCtx.decision!.exposureAssessment.exposedPopulationEstimate = 122613;
    districtCtx.decision!.exposureAssessment.exposedHabitationsCount = 3;

    const localityUi = resolveCanonicalDecisionState(localityCtx);
    const districtUi = resolveCanonicalDecisionState(districtCtx);

    expect(localityUi.areaPopulationResolution).toBe("Habitation");
    expect(localityUi.areaPopulation).toBe(1420);
    expect(localityUi.exposedPopulationEstimate).toBe(1420);

    expect(districtUi.areaPopulationResolution).toBe("District");
    expect(districtUi.areaPopulation).toBe(817420);
    expect(districtUi.exposedPopulationEstimate).toBe(122613);
  });
});
