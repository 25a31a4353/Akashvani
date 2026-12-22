import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { IndiaLocationContext } from "@shared/india";
import { LanguageProvider, type Language } from "./LanguageContext";
import {
  computeLocationInsightsCharts,
  DEFAULT_WHATIF_PARAMS,
  WorkspaceCaseStudiesGallery,
  WorkspaceFocusedSidebar,
  WorkspaceScenarioStressSimulator,
} from "@/components/diva/WorkspaceFocusedPanels";
import {
  IndiaLocationSummaryStrip,
  SelectedLocationPriorityQueue,
} from "@/components/diva/SelectedLocationDecisionPanels";
import { LiveWeatherCommandCenter } from "@/components/diva/LiveWeatherCommandCenter";
import { NotificationsWorkspace } from "@/components/diva/NotificationsWorkspace";
import { AssamStateProfile } from "@/components/diva/AssamStateProfile";
import { AssamDisasterHistory } from "@/components/diva/AssamDisasterHistory";

const sampleContext = {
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
    boundary: null,
    address: { state: "Assam", district: "Dibrugarh" },
    source: "Test",
  },
  environment: {
    temperatureC: 24,
    precipitationMm: 4,
    usAqi: 55,
    weatherDescription: "Rain",
    observedAt: "2026-12-21T10:00:00Z",
    forecast: [
      {
        date: "2026-12-21",
        temperatureMinC: 17,
        temperatureMaxC: 26,
        precipitationProbability: 45,
        precipitationSumMm: 5,
        windSpeedMaxKph: 14,
        weatherDescription: "Partly cloudy",
      },
    ],
    source: "Open-Meteo",
    status: "LIVE MODELLED ENVIRONMENTAL CONTEXT",
  },
  screening: {
    riskScore: 34,
    riskLevel: "Moderate",
    priority: "Medium",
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
    flood: { status: "CRITICAL", insideHistoricalFloodExtent: true, distanceToFloodExtentKm: 0, floodFrequencyTier: "ANNUAL", nearestRiver: "Brahmaputra", riverDistanceKm: 1.2, currentRainfallMm: 4, recentAccumulationMm: 12, evidence: [], provenance: { sourceId: "cwc", sourceName: "CWC", sourceType: "OFFICIAL", confidence: "HIGH", lastUpdated: "2026" } },
    landslide: { status: "LOW", susceptibilityClass: "LOW", districtName: "Dibrugarh", districtRank: null, nearestEvent: null, evidence: [], provenance: { sourceId: "gsi", sourceName: "GSI", sourceType: "OFFICIAL", confidence: "HIGH", lastUpdated: "2026" } },
    cyclone: { status: "LOW", coastalVulnerabilityClass: "Inland", distanceToCoastKm: 500, historicalTrackCount100km: 0, nearestTrack: null, evidence: [], provenance: { sourceId: "imd", sourceName: "IMD", sourceType: "OFFICIAL", confidence: "HIGH", lastUpdated: "2026" } },
    seismic: { status: "HIGH", zone: "Zone V", zoneFactor: 0.36, historicalEvents50km: 4, nearestMajorEvent: null, recentEvents50km: [], evidence: [], provenance: { sourceId: "bis", sourceName: "BIS", sourceType: "OFFICIAL", confidence: "HIGH", lastUpdated: "2026" } },
    erosion: { status: "HIGH", nearestRiskZoneKm: 1.5, coastlineDistKm: null, evidence: [], provenance: { sourceId: "nrsc", sourceName: "NRSC", sourceType: "OFFICIAL", confidence: "HIGH", lastUpdated: "2026" } },
    redZone: {
      classification: "RED",
      score: 88,
      primaryHazard: "FLOOD",
      secondaryHazards: ["SEISMIC"],
      explainability: "Inside Brahmaputra flood envelope",
      triggers: ["NRSC flood extent"],
    },
  },
  decision: {
    decisionId: "DEC-TEST-1",
    decisionSnapshotHash: "abcdef1234567890",
    decisionTimestamp: "2026-12-21T10:00:00Z",
    location: {
      name: "Dibrugarh",
      category: "District",
      latitude: 27.4728,
      longitude: 94.912,
      address: { state: "Assam", district: "Dibrugarh" },
    },
    hazardAssessment: {
      tier: "RED",
      compositeHazardScore: 88,
      primaryHazard: "FLOOD",
      secondaryHazards: ["SEISMIC"],
      primaryDriverReason: "Flood corridor overlap",
      triggers: ["NRSC flood extent"],
      contributions: [],
      limitations: [],
      provenance: { sourceId: "cwc", sourceName: "CWC", sourceType: "OFFICIAL", confidence: "HIGH", lastUpdated: "2026" },
    },
    exposureAssessment: {
      populationValue: 1326335,
      populationSource: "Census of India 2011",
      populationYear: 2011,
      exposureMethod: "HABITATION_SUM",
      exposedHabitationsCount: 1,
      exposedPopulationEstimate: 1980,
      exposedHabitations: [
        {
          habitationId: "hab-1",
          name: "Rohmoria Miripathar",
          district: "Dibrugarh",
          latitude: 27.47,
          longitude: 94.91,
          population: 1980,
          hazardType: "FLOOD",
          distanceToHazardKm: 0.4,
          insideHazardZone: true,
        },
      ],
      exposureRationale: "Matched flood extent",
    },
    vulnerabilityAssessment: {
      status: "AVAILABLE",
      vulnerabilityScore: 14,
      factors: [],
    },
    capacityAssessment: {
      totalNearbyFacilities: 4,
      eligibleRelocationShelters: 2,
      hospitalsExcludedFromShelters: 2,
      requiredCapacity: 1980,
      availableCapacity: null,
      capacityDeficit: null,
      capacityVerified: false,
      capacityStatus: "CAPACITY_UNAVAILABLE",
      capacitySource: "OSM",
      notes: "OSM facilities mapped; bed capacity unverified",
      nearbyFacilities: [],
    },
    accessibilityAssessment: {
      status: "ACCESSIBLE",
      evidence: "NH-37 corridor",
    },
    relocationAssessment: {
      candidateStatus: "PREFERRED_CANDIDATE",
      bestCandidate: {
        facilityId: "fac-1",
        name: "Dikom Relief High School",
        facilityRole: "SCHOOL_EVACUATION_SUPPORT",
        latitude: 27.44,
        longitude: 94.98,
        straightLineDistanceKm: 11.2,
        routeDistanceKm: 14.2,
        estimatedTravelTimeMinutes: 26,
        distanceType: "ROAD_NETWORK",
        relocationSuitability: "PREFERRED",
        capacity: null,
        capacityConfidence: "UNAVAILABLE",
        hazardScreeningNote: "Elevated terrace",
        facilityHazardTier: "GREEN",
        facilityHazardScore: 18,
        source: "OSM",
      },
      conditionalAlternatives: [],
      facilitiesWithHazardConflict: [],
      nearestFacilities: [],
      destinationSafety: {
        destinationSafetyStatus: "SAFE",
        rationale: "Outside flood polygon",
      },
      rationale: "Safe elevated school facility",
    },
    routingAssessment: {
      status: "ROAD_ROUTE_VERIFIED",
      isRoadRoute: true,
      distanceKm: 14.2,
      durationMinutes: 26,
      geometry: null,
      source: "OSRM",
    },
    responsePriority: {
      priorityLevel: "HIGH",
      priorityScore: 76,
      badgeText: "HIGH PRIORITY",
      criticalDataMissing: false,
      components: {
        hazardSeverity: { normalizedValue: 26 },
        populationExposure: { normalizedValue: 16 },
        vulnerability: { normalizedValue: 14 },
        capacityDeficit: { normalizedValue: 12 },
        accessibility: { normalizedValue: 8 },
      },
      scoreBreakdown: {
        total: 76,
        hazardSeverity: 26,
        populationExposure: 16,
        vulnerability: 14,
        capacityDeficit: 12,
        accessibility: 8,
      },
    },
    confidence: { level: "HIGH", score: 0.85 },
    uncertainty: { level: "LOW", missingDatasets: [] },
    evidenceCoverage: { availableCount: 6, totalCount: 8, coverageRatio: 0.75, label: "6 / 8 available", categories: [] },
    consistencyChecks: [],
    explanation: {
      whyThisHazard: "CWC flood extent",
      whyThisSeverity: "Multi-hazard score 88/100",
      whyThisPriority: "High exposure flood corridor",
      whatDataIsMissing: "Verified shelter bed counts",
      whyThisDestination: "Elevated school ground",
      whyThisRoute: "OSRM driving corridor",
      whyNotAnotherDestination: "Hospitals excluded",
    },
    provenance: { sourceId: "resq", sourceName: "ResQ", sourceType: "OFFICIAL", confidence: "HIGH", lastUpdated: "2026", provenanceLabel: "Official multi-source" },
  },
} as unknown as IndiaLocationContext;

function renderWithLanguage(lang: Language, node: React.ReactElement) {
  return renderToStaticMarkup(createElement(LanguageProvider, { initialLanguage: lang, children: node }));
}

describe("3-language (English, Hindi, Telugu) UI switching across all panels (excluding map canvas)", () => {
  it("translates chart domain labels cleanly in en, hi, and te", () => {
    const enCharts = computeLocationInsightsCharts(sampleContext, "en");
    const hiCharts = computeLocationInsightsCharts(sampleContext, "hi");
    const teCharts = computeLocationInsightsCharts(sampleContext, "te");

    expect(enCharts.hazardDomains[0].name).toBe("Flood");
    expect(hiCharts.hazardDomains[0].name).toBe("बाढ़");
    expect(teCharts.hazardDomains[0].name).toBe("వరద");

    expect(hiCharts.priorityDrivers[0].name).toBe("आपदा");
    expect(teCharts.priorityDrivers[0].name).toBe("విపత్తు");
  });

  it("renders SelectedLocationPriorityQueue, IndiaLocationSummaryStrip, WorkspaceFocusedSidebar, StressSimulator, CaseStudies, Weather & Assam panels in English, Hindi, and Telugu", () => {
    const renderAll = (lang: Language) =>
      renderWithLanguage(
        lang,
        createElement(
          "div",
          null,
          createElement(IndiaLocationSummaryStrip, { context: sampleContext }),
          createElement(SelectedLocationPriorityQueue, { context: sampleContext }),
          createElement(WorkspaceFocusedSidebar, {
            workspace: "capacity",
            context: sampleContext,
            whatIfParams: DEFAULT_WHATIF_PARAMS,
            reportCount: 2,
            onNavigate: () => {},
            onSelectLocation: () => {},
            onGenerateSelectedReport: () => {},
          }),
          createElement(WorkspaceScenarioStressSimulator, {
            context: sampleContext,
            params: DEFAULT_WHATIF_PARAMS,
            onChange: () => {},
            onReset: () => {},
          }),
          createElement(WorkspaceCaseStudiesGallery, {
            activeLocation: sampleContext.location,
            context: sampleContext,
            onSelectLocation: () => {},
          }),
          createElement(LiveWeatherCommandCenter, { context: sampleContext }),
          createElement(AssamStateProfile),
          createElement(AssamDisasterHistory)
        )
      );

    const enHtml = renderAll("en");
    const hiHtml = renderAll("hi");
    const teHtml = renderAll("te");

    // English markers preserved
    expect(enHtml).toContain("Location decision context");
    expect(enHtml).toContain("Carrying capacity");
    expect(enHtml).toContain("Live Weather &amp; Predictive Problem Center");
    expect(enHtml).toContain("Assam State intelligence profile");

    // Hindi translation markers rendered across panels
    expect(hiHtml).toContain("स्थान निर्णय संदर्भ");
    expect(hiHtml).toContain("वहन क्षमता");
    expect(hiHtml).toContain("लाइव मौसम एवं पूर्वानुमान चेतावनी केंद्र");
    expect(hiHtml).toContain("असम राज्य आसूचना प्रोफ़ाइल");
    expect(hiHtml).toContain("असम आपदा इतिहास");

    // Telugu translation markers rendered across panels
    expect(teHtml).toContain("ప్రాంత నిర్ణయ సందర్భం");
    expect(teHtml).toContain("ఆశ్రయ సామర్థ్యం");
    expect(teHtml).toContain("ప్రత్యక్ష వాతావరణం &amp; ముందస్తు విపత్తు అంచనా కేంద్రం");
    expect(teHtml).toContain("అస్సాం రాష్ట్ర సమాచార ప్రొఫైల్");
    expect(teHtml).toContain("అస్సాం విపత్తు చరిత్ర");
  });

  it("renders NotificationsWorkspace with Top 20 alerts across EN, Hindi, and Telugu", () => {
    const sampleFeed = {
      dateKey: "2026-12-21",
      lastUpdatedAt: "2026-12-21T06:00:00Z",
      nextScheduledRefreshAt: "2026-12-22T06:00:00Z",
      refreshSchedule: "DAILY_24H_IST" as const,
      imdLiveConnected: true,
      imdActiveDistrictCount: 3,
      officialSourcesPolled: ["IMD Mausam", "CWC", "ISRO/GSI"],
      totalEvaluatedLocations: 68,
      alerts: [
        {
          id: "ALERT-1",
          rank: 1,
          location: sampleContext.location,
          placeDetails: {
            name: "Dibrugarh",
            district: "Dibrugarh",
            state: "Assam",
            stateCode: "AS",
            category: "District" as const,
            latitude: 27.4728,
            longitude: 94.912,
            population: 1326335,
            populationFormatted: "13,26,335",
          },
          severityScore: 88,
          hazardTier: "RED" as const,
          primaryHazard: "FLOOD",
          secondaryHazards: ["SEISMIC"],
          sourceTag: "OFFICIAL_IMD_NOWCAST" as const,
          sourceLabel: "IMD RED_WARNING + CWC / ISRO / GSI",
          imdWarning: {
            district: "Dibrugarh",
            state: "Assam",
            warningLevel: "WARNING" as const,
            warningColor: "red" as const,
            headline: "Heavy rain warning",
            details: "Heavy rain and riverine surge warning across upper Brahmaputra.",
            issuedAt: "2026-12-21T05:30:00Z",
            validFrom: null,
            validUpto: null,
            source: "IMD Mausam",
            sourceUrl: "https://mausam.imd.gov.in",
            provenance: "OFFICIAL" as const,
          },
          reason: "Flood corridor overlap",
          triggers: ["NRSC flood extent"],
          evacuationPlan: {
            priorityLevel: "HIGH" as const,
            priorityScore: 76,
            originName: "Rohmoria Miripathar",
            exposedHabitationsCount: 1,
            exposedPopulation: 1980,
            destinationName: "Dikom Relief High School",
            destinationRole: "SCHOOL_EVACUATION_SUPPORT",
            destinationSuitability: "SAFE" as const,
            eligibleSheltersCount: 2,
            capacityStatus: "CAPACITY_UNAVAILABLE",
            routeSummary: "14.2 km verified road route (~26 min)",
            actionSummary: "Stage evacuation to Dikom Relief High School",
            steps: ["Issue pre-alert to Rohmoria Miripathar."],
          },
          generatedAt: "2026-12-21T06:00:00Z",
          alertDate: "2026-12-21",
        },
      ],
    };

    const renderNotifs = (lang: Language) =>
      renderWithLanguage(
        lang,
        createElement(NotificationsWorkspace, {
          feed: sampleFeed,
          activeLocation: sampleContext.location,
          latestGeneratedAlert: sampleFeed.alerts[0],
          onRefreshFeed: () => {},
          onGenerateCurrentLocationAlert: () => {},
          onSelectNotification: () => {},
        })
      );

    const enHtml = renderNotifs("en");
    const hiHtml = renderNotifs("hi");
    const teHtml = renderNotifs("te");

    expect(enHtml).toContain("Top 20 High Alerts Across India");
    expect(enHtml).toContain("Evacuation Plan");
    expect(hiHtml).toContain("भारत भर की शीर्ष 20 उच्च चेतावनियाँ");
    expect(hiHtml).toContain("निकासी योजना");
    expect(teHtml).toContain("భారతదేశంలో అత్యధిక ప్రాధాన్యత గల టాప్ 20 హెచ్చరికలు");
    expect(teHtml).toContain("తరలింపు ప్రణాళిక");
  });
});
