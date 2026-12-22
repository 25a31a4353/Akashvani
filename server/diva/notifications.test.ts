import { describe, expect, it } from "vitest";
import {
  generateNotificationForLiveCoordinates,
  generateNotificationForLocation,
  getDailyHighAlertsFeed,
  getIstDateKey,
} from "./notifications";
import { resolveIndiaLocationFromSearch } from "@shared/india";

describe("Live Daily High Alerts & Notifications Engine", () => {
  it("generates ranked Top 20 high alerts across India with place details, reasons, and evacuation plans", async () => {
    const feed = await getDailyHighAlertsFeed({
      forceRefresh: true,
      skipLiveNetwork: true,
    });

    expect(feed.dateKey).toBe(getIstDateKey());
    expect(feed.refreshSchedule).toBe("DAILY_24H_IST");
    expect(feed.officialSourcesPolled.length).toBeGreaterThanOrEqual(4);
    expect(feed.alerts.length).toBe(20);

    for (let i = 0; i < feed.alerts.length; i++) {
      const alert = feed.alerts[i];
      expect(alert.rank).toBe(i + 1);
      expect(alert.placeDetails.name.length).toBeGreaterThan(0);
      expect(alert.placeDetails.district.length).toBeGreaterThan(0);
      expect(alert.placeDetails.state.length).toBeGreaterThan(0);
      expect(alert.reason.length).toBeGreaterThan(10);
      expect(alert.evacuationPlan.actionSummary.length).toBeGreaterThan(10);
      expect(alert.evacuationPlan.steps.length).toBeGreaterThanOrEqual(2);
      expect(alert.severityScore).toBeGreaterThan(0);
    }

    // Verify descending ranking by severity score
    for (let i = 1; i < feed.alerts.length; i++) {
      expect(feed.alerts[i - 1].severityScore).toBeGreaterThanOrEqual(
        feed.alerts[i].severityScore
      );
    }

    // Daily cache reuse on subsequent call without forceRefresh
    const cached = await getDailyHighAlertsFeed({ skipLiveNetwork: true });
    expect(cached.lastUpdatedAt).toBe(feed.lastUpdatedAt);
    expect(cached.alerts.length).toBe(20);
  });

  it("generates an actionable alert for any selected India location and updates the daily feed cache", async () => {
    const wayanad = resolveIndiaLocationFromSearch("location=wayanad");
    const alert = await generateNotificationForLocation(wayanad, {
      skipLiveNetwork: true,
    });

    expect(alert.placeDetails.name).toContain("Wayanad");
    expect(alert.placeDetails.state).toBe("Kerala");
    expect(alert.primaryHazard).not.toBe("UNAVAILABLE");
    expect(alert.reason.length).toBeGreaterThan(10);
    expect(alert.evacuationPlan.actionSummary.length).toBeGreaterThan(10);

    const updatedFeed = await getDailyHighAlertsFeed({ skipLiveNetwork: true });
    expect(updatedFeed.alerts.length).toBe(20);
    expect(
      updatedFeed.alerts.some(
        (item) => item.location.id === alert.location.id
      )
    ).toBe(true);
  });

  it("generates a live GPS alert with weather, vulnerability, and evacuation plan for user coordinates", async () => {
    const res = await generateNotificationForLiveCoordinates(
      {
        latitude: 11.6103,
        longitude: 76.0825,
        accuracyMeters: 25,
      },
      { skipLiveNetwork: true }
    );

    expect(res.matchedDistrict).toBe("Wayanad");
    expect(res.matchedState).toBe("Kerala");
    expect(res.accuracyMeters).toBe(25);
    expect(res.notificationHeadline).toContain("Akashvani");
    expect(res.notificationHeadline).toContain("Wayanad");
    expect(res.notificationBody).toContain("Vulnerability");
    expect(res.alert.weatherSnapshot).toBeDefined();
    expect(res.alert.vulnerabilitySnapshot).toBeDefined();
    expect(["AVAILABLE", "UNAVAILABLE"]).toContain(res.alert.vulnerabilitySnapshot?.status);
    expect(res.alert.vulnerabilitySnapshot?.score).toBeGreaterThanOrEqual(0);
    expect(res.alert.evacuationPlan.actionSummary.length).toBeGreaterThan(10);
  });
});
