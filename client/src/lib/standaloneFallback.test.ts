import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { andhraPradeshDefault } from "@shared/india";
import {
  buildStandaloneIndiaContext,
  buildStandaloneLiveGpsAlert,
  buildStandaloneNotificationForLocation,
  buildStandaloneNotificationsFeed,
  getStandaloneAssessment,
  getStandaloneDashboardData,
  getStandaloneMapData,
  getStandaloneNationwideMap,
  isStandaloneMobileOrOffline,
  searchStandaloneIndiaLocations,
} from "./standaloneFallback";

describe("standaloneFallback (mobile APK & offline desktop/laptop workspace engine)", () => {
  beforeEach(() => {
    vi.stubGlobal("navigator", { onLine: false });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("provides synchronous dashboard, map, assessment, and nationwide baselines without backend connectivity", () => {
    const dashboard = getStandaloneDashboardData();
    const mapData = getStandaloneMapData();
    const assessment = getStandaloneAssessment("KER-WAY");
    const nationwide = getStandaloneNationwideMap();

    expect(dashboard.totals.habitations).toBeGreaterThan(0);
    expect(dashboard.ranked.length).toBeGreaterThan(0);
    expect(mapData.areas.length).toBeGreaterThan(0);
    expect(assessment.area.id).toBe("KER-WAY");
    expect(assessment.analysis.overallRisk).toBeGreaterThanOrEqual(0);
    expect(nationwide.hazardLayers).toBeDefined();
    expect(nationwide.classificationLayer).toBeDefined();
  });

  it("searches embedded districts and 13 target states cleanly offline", () => {
    const dibrugarh = searchStandaloneIndiaLocations("dibrugarh");
    const puri = searchStandaloneIndiaLocations("puri");
    const assam = searchStandaloneIndiaLocations("Assam");

    expect(dibrugarh.length).toBeGreaterThan(0);
    expect(dibrugarh[0]?.address?.district?.toLowerCase() ?? "").toContain("dibrugarh");
    expect(puri.length).toBeGreaterThan(0);
    expect(puri[0]?.address?.state?.toLowerCase() ?? "").toContain("odisha");
    expect(assam.length).toBeGreaterThan(0);
  });

  it("builds a complete canonical IndiaLocationContext offline without hiding unverified capacity", async () => {
    const dibrugarh = searchStandaloneIndiaLocations("dibrugarh")[0] ?? andhraPradeshDefault;
    const ctx = await buildStandaloneIndiaContext(dibrugarh);

    expect(ctx.location.displayName.toLowerCase()).toContain("dibrugarh");
    expect(ctx.location.address?.district?.toLowerCase() ?? "").toContain("dibrugarh");
    expect(ctx.decision).toBeDefined();
    expect(ctx.decision?.hazardAssessment.tier).toBeDefined();
    expect(ctx.decision?.responsePriority.priorityLevel).toBeDefined();
    expect(ctx.decision?.capacityAssessment.capacityVerified).toBe(false);
    expect(ctx.decision?.capacityAssessment.availableCapacity).toBeNull();
    expect(ctx.environment.status).toContain("UNAVAILABLE");
  });

  it("builds the top-20 India alerts feed, per-location alert, and live GPS alert completely on-device", async () => {
    const feed = await buildStandaloneNotificationsFeed();
    expect(feed.alerts.length).toBe(20);
    expect(feed.alerts[0].rank).toBe(1);
    expect(feed.alerts[0].evacuationPlan.actionSummary.length).toBeGreaterThan(0);

    const defaultAlert = await buildStandaloneNotificationForLocation(andhraPradeshDefault);
    expect(defaultAlert.placeDetails.state).toBe("Andhra Pradesh");

    const wayanadGpsAlert = await buildStandaloneLiveGpsAlert(11.6103, 76.0825, 25);
    expect(wayanadGpsAlert.matchedState).toBe("Kerala");
    expect(wayanadGpsAlert.matchedDistrict.toLowerCase()).toContain("wayanad");
    expect(wayanadGpsAlert.notificationHeadline).toContain("Akashvani");
  });

  it("detects Capacitor https://localhost APK WebView and offline states without breaking local dev http://localhost:3000", () => {
    vi.stubGlobal("window", { location: { protocol: "https:", hostname: "localhost", port: "" } });
    vi.stubGlobal("navigator", { onLine: true });
    expect(isStandaloneMobileOrOffline()).toBe(true);

    vi.stubGlobal("window", { location: { protocol: "http:", hostname: "localhost", port: "3000" } });
    vi.stubGlobal("navigator", { onLine: true });
    expect(isStandaloneMobileOrOffline()).toBe(false);

    vi.stubGlobal("navigator", { onLine: false });
    expect(isStandaloneMobileOrOffline()).toBe(true);
  });
});
