import { describe, expect, it, vi } from "vitest";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { IndiaLocationContext } from "@shared/india";
import {
  BENCHMARK_CASE_STUDIES,
  computeLocationInsightsCharts,
  DEFAULT_WHATIF_PARAMS,
  WorkspaceCaseStudiesGallery,
  WorkspaceDatasetCoverageHeader,
  WorkspaceFocusedSidebar,
  WorkspaceHistoricalCatalogSection,
  WorkspaceScenarioStressSimulator,
} from "./WorkspaceFocusedPanels";

const mockContext = {
  location: {
    id: "test-dibrugarh",
    name: "Dibrugarh",
    displayName: "Dibrugarh, Assam, India",
    category: "District",
    latitude: 27.4728,
    longitude: 94.912,
    population: 1326335,
    populationSource: "Census of India 2011",
    boundingBox: [27.3, 94.7, 27.6, 95.1],
    boundary: {
      type: "Feature",
      properties: {},
      geometry: {
        type: "Polygon",
        coordinates: [[[94.7, 27.3], [95.1, 27.3], [95.1, 27.6], [94.7, 27.6], [94.7, 27.3]]],
      },
    },
    address: { state: "Assam", district: "Dibrugarh" },
    source: "Test",
  },
  environment: {
    temperatureC: 24,
    precipitationMm: 4,
    usAqi: 55,
    weatherDescription: "Rain",
    observedAt: "2026-12-21T10:00:00Z",
    forecast: [],
    source: "Open-Meteo",
    status: "LIVE MODELLED ENVIRONMENTAL CONTEXT",
  },
  screening: {
    riskScore: 18,
    riskLevel: "Low",
    priority: "Low",
    hazardContext: "Screening context",
    status: "LOCATION-SPECIFIC SCREENING CONTEXT",
  },
  infrastructure: { items: [], source: "OSM", status: "AVAILABLE" },
  hydrology: {
    nearestRiver: "Brahmaputra",
    riverDistanceKm: 1.2,
    basin: "Brahmaputra Basin",
    subBasin: "Upper Brahmaputra",
    watershed: "Dibrugarh",
    nearbyWaterBodies: [],
    floodplainIndicator: true,
    source: "CWC",
    timestamp: "2026-12-21",
    status: "REGIONAL_MAPPING",
  },
  hazardProfile: {
    flood: {
      insideHistoricalFloodExtent: true,
      distanceToFloodExtentKm: 0,
      floodFrequencyTier: "ANNUAL",
      nearestRiver: "Brahmaputra",
      riverDistanceKm: 1.2,
      nearestCwcGauge: {
        stationId: "CWC-DIB",
        stationName: "Dibrugarh CWC",
        river: "Brahmaputra",
        basin: "Brahmaputra",
        latitude: 27.48,
        longitude: 94.9,
        distanceKm: 1,
        warningLevelMeters: 104.2,
        dangerLevelMeters: 105.7,
        hflMeters: 106.48,
        currentLevelMeters: null,
        status: "NORMAL",
        source: "CWC",
      },
      currentRainfallMm: 4,
      recentAccumulationMm: 12,
      status: "CRITICAL",
      evidence: [],
      provenance: { sourceId: "cwc", sourceName: "CWC", sourceType: "OFFICIAL", confidence: "HIGH", lastUpdated: "2026" },
    },
    landslide: {
      districtRank: null,
      districtName: "Dibrugarh",
      susceptibilityClass: "LOW",
      nearestEvent: null,
      slopeDegrees: 1,
      elevationMeters: 111,
      status: "LOW",
      evidence: [],
      provenance: { sourceId: "gsi", sourceName: "GSI", sourceType: "OFFICIAL", confidence: "MEDIUM", lastUpdated: "2026" },
    },
    cyclone: {
      nearestTrack: null,
      distanceToTrackKm: null,
      distanceToCoastKm: null,
      elevationMeters: 111,
      coastalVulnerabilityClass: "NOT_COASTAL",
      status: "LOW",
      evidence: [],
      provenance: { sourceId: "ibtracs", sourceName: "IBTrACS", sourceType: "HISTORICAL", confidence: "LOW", lastUpdated: "2026" },
    },
    seismic: {
      zone: "ZONE_V",
      zoneFactor: 0.36,
      intensityDescription: "Very High",
      peakGroundAccelerationG: 0.36,
      regulatoryStatus: "OFFICIAL_REGULATORY_BASELINE",
      status: "HIGH",
      evidence: [],
      provenance: { sourceId: "bis", sourceName: "BIS", sourceType: "OFFICIAL", confidence: "HIGH", lastUpdated: "2016" },
    },
    erosion: {
      insideErosionCorridor: true,
      riverSystem: "Brahmaputra",
      distanceToBankKm: 0.5,
      corridorBufferMeters: 500,
      riskTier: "CRITICAL",
      status: "CRITICAL",
      evidence: [],
      provenance: { sourceId: "wrd", sourceName: "WRD", sourceType: "OFFICIAL", confidence: "HIGH", lastUpdated: "2026" },
    },
    geology: { available: false, lithology: null, formation: null, age: null, geologicalProvince: null, structuralBelt: null, nearestFaultName: null, nearestFaultDesc: null, faultDistanceKm: null, source: "GSI", limitations: "Polygon unavailable" },
  },
  evidenceCoverage: {
    availableCount: 6,
    totalCount: 8,
    coverageRatio: 0.75,
    label: "6 / 8 evidence categories available",
    categories: [
      { id: "admin", name: "Administrative Boundaries", available: true, status: "AVAILABLE", source: "geoBoundaries", details: "Polygon loaded" },
    ],
  },
  decision: {
    decisionId: "RESQ-TEST-1",
    decisionSnapshotHash: "abc1234567890",
    hazardAssessment: {
      tier: "RED",
      compositeHazardScore: 92,
      primaryHazard: "FLOOD",
      secondaryHazards: ["RIVERBANK_EROSION", "SEISMIC"],
      triggers: ["[CWC_CORRIDOR] Brahmaputra floodplain"],
      contributions: [
        { hazard: "FLOOD", hierarchyLevel: "HISTORICAL_EVENT", score: 45, reason: "Inside flood extent", provenance: { sourceType: "HISTORICAL", sourceName: "NRSC" } },
      ],
    },
    exposureAssessment: {
      exposedPopulationEstimate: 1980,
      exposedHabitationsCount: 1,
      populationValue: 1326335,
      selectedOriginHabitation: {
        name: "Rohmoria Miripathar",
        latitude: 27.4728,
        longitude: 94.912,
        population: 1980,
        exposureLevel: "RED",
        hazardType: "FLOOD",
        insideHazardZone: true,
      },
    },
    capacityAssessment: {
      capacityVerified: false,
      capacityStatus: "CAPACITY_UNAVAILABLE",
      totalNearbyFacilities: 8,
      eligibleRelocationShelters: 5,
      hospitalsExcludedFromShelters: 3,
      requiredCapacity: 1980,
      availableCapacity: null,
      capacityDeficit: null,
      notes: "Audit pending",
    },
    relocationAssessment: {
      bestCandidate: {
        facilityId: "OSM-AS-DIB-S1",
        name: "Dikom Multi-Purpose Relief Shelter",
        facilityRole: "EMERGENCY_SHELTER",
        latitude: 27.45,
        longitude: 95.02,
      },
      conditionalAlternatives: [
        { facilityId: "OSM-AS-DIB-S2", name: "Dibrugarh Government HS School", facilityRole: "SCHOOL_EVACUATION_SUPPORT", latitude: 27.4788, longitude: 94.9111 },
      ],
      destinationSafety: { destinationSafetyStatus: "CONDITIONAL" },
    },
    routingAssessment: {
      status: "ROAD_ROUTE_VERIFIED",
      isRoadRoute: true,
      distanceKm: 14.2,
      durationMinutes: 26,
      displayBadge: "Road Route: 14.2 km (26 min)",
    },
    responsePriority: {
      priorityLevel: "UNKNOWN",
      priorityScore: 76,
    },
    confidence: { level: "MODERATE", score: 0.72 },
    uncertainty: { level: "MODERATE", missingDatasets: ["DDMA Shelter Capacity"] },
    mapState: { primaryHazard: "FLOOD" },
  },
} as unknown as IndiaLocationContext;

describe("WorkspaceFocusedPanels distinct frontends", () => {
  it("renders unique tailored sidebars for each non-dashboard workspace", () => {
    const workspaces = ["risk", "capacity", "relocation", "dataset", "replay", "whatif", "cases", "reports"] as const;
    const outputs = workspaces.map((ws) =>
      renderToStaticMarkup(
        createElement(WorkspaceFocusedSidebar, {
          workspace: ws,
          context: mockContext,
          whatIfParams: DEFAULT_WHATIF_PARAMS,
          reportCount: 3,
          onNavigate: vi.fn(),
          onSelectLocation: vi.fn(),
          onGenerateSelectedReport: vi.fn(),
        })
      )
    );

    expect(outputs[0]).toContain("Primary &amp; Composite Hazard");
    expect(outputs[1]).toContain("Shelter &amp; Hospital Separation");
    expect(outputs[2]).toContain("Origin → Safe Haven Corridor");
    expect(outputs[3]).toContain("EPSG:4326 (WGS84)");
    expect(outputs[4]).toContain("Authoritative Historical Footprint");
    expect(outputs[5]).toContain("Live Sensitivity Mode");
    expect(outputs[6]).toContain("Quick Fly-To Benchmark Cases");
    expect(outputs[7]).toContain("Canonical Decision Snapshot");
    expect(new Set(outputs).size).toBe(workspaces.length);
  });

  it("computes scenario stress projection and route-block failover without altering baseline", () => {
    const markup = renderToStaticMarkup(
      createElement(WorkspaceScenarioStressSimulator, {
        context: mockContext,
        params: {
          rainfallMultiplier: 1.5,
          populationMultiplier: 1.5,
          shelterMultiplier: 0.8,
          temperatureDeltaC: 3,
          routeBlocked: true,
        },
        onChange: vi.fn(),
        onReset: vi.fn(),
      })
    );
    expect(markup).toContain("ILLUSTRATIVE STRESS SIMULATION");
    expect(markup).toContain("92/100 (RED)");
    expect(markup).toContain("2,970"); // 1980 * 1.5
    expect(markup).toContain("Dibrugarh Government HS School"); // Failover alternate haven
  });

  it("lists Cases A-D and national validation benchmarks in Case studies gallery", () => {
    const markup = renderToStaticMarkup(
      createElement(WorkspaceCaseStudiesGallery, {
        activeLocation: mockContext.location,
        onSelectLocation: vi.fn(),
      })
    );
    for (const preset of BENCHMARK_CASE_STUDIES) {
      expect(markup).toContain(preset.title);
    }
    expect(markup).toContain("Active on Map");
  });

  it("renders Dataset Coverage Header and Historical Catalog without empty placeholders", () => {
    const dsMarkup = renderToStaticMarkup(createElement(WorkspaceDatasetCoverageHeader, { context: mockContext }));
    expect(dsMarkup).toContain("Administrative Boundaries");
    expect(dsMarkup).toContain("EPSG:4326");

    const histMarkup = renderToStaticMarkup(createElement(WorkspaceHistoricalCatalogSection, { context: mockContext }));
    expect(histMarkup).toContain("Inside Flood Footprint");
    expect(histMarkup).toContain("Dibrugarh CWC");
    expect(histMarkup).toContain("ZONE_V");
  });

  it("derives location-specific dashboard charts and active case profile without static fallback", () => {
    const charts = computeLocationInsightsCharts(mockContext);
    expect(charts.hazardDomains.find(d => d.name === "Flood")?.value).toBe(92);
    expect(charts.hazardDomains.find(d => d.name === "Seismic")?.value).toBe(74);
    expect(charts.priorityDrivers.length).toBeGreaterThanOrEqual(2);

    const customMarkup = renderToStaticMarkup(
      createElement(WorkspaceCaseStudiesGallery, {
        activeLocation: { ...mockContext.location, name: "Patna", address: { state: "Bihar", district: "Patna" } },
        context: { ...mockContext, location: { ...mockContext.location, name: "Patna", address: { state: "Bihar", district: "Patna" } } },
        onSelectLocation: vi.fn(),
      })
    );
    expect(customMarkup).toContain("Active Selected Area Case Profile");
    expect(customMarkup).toContain("Patna (District · Bihar)");
  });
});
