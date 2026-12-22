import { beforeEach, describe, expect, it } from "vitest";
import {
  getOfflineSosQueue,
  loadLiveLocationAlert,
  loadOfflineAlertsFeed,
  queueOfflineSosDispatch,
  removeOfflineSosItem,
  saveLiveLocationAlert,
  saveOfflineAlertsFeed,
} from "./offlineCache";

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
}

describe("Akashvani Offline Cache & SOS Queue", () => {
  beforeEach(() => {
    const store = new MemoryStorage();
    (globalThis as any).window = { localStorage: store };
  });

  it("persists and restores daily alerts and live GPS alert snapshots offline", () => {
    const sampleFeed = {
      dateKey: "2026-12-22",
      lastUpdatedAt: "2026-12-22T06:00:00Z",
      nextScheduledRefreshAt: "2026-12-23T06:00:00Z",
      refreshSchedule: "DAILY_24H_IST" as const,
      imdLiveConnected: false,
      imdActiveDistrictCount: 0,
      officialSourcesPolled: ["CWC"],
      totalEvaluatedLocations: 1,
      alerts: [],
    };
    saveOfflineAlertsFeed(sampleFeed);
    expect(loadOfflineAlertsFeed()?.dateKey).toBe("2026-12-22");

    saveLiveLocationAlert({
      matchedDistrict: "Dibrugarh",
      matchedState: "Assam",
      distanceToDistrictKm: 2.1,
      accuracyMeters: 18,
      notificationHeadline: "Akashvani RED Alert — Dibrugarh, Assam",
      notificationBody: "FLOOD (100/100)",
      alert: {} as any,
    });
    expect(loadLiveLocationAlert()?.matchedDistrict).toBe("Dibrugarh");
  });

  it("queues offline SOS dispatches and removes them cleanly after sync", () => {
    const entry = queueOfflineSosDispatch({
      category: "EVACUATION",
      latitude: 27.47,
      longitude: 94.91,
      locationSource: "GPS",
      isSimulated: false,
      notes: "Need boat rescue",
    });

    expect(entry.localId).toContain("OFFLINE-SOS-");
    expect(getOfflineSosQueue().length).toBe(1);

    removeOfflineSosItem(entry.localId);
    expect(getOfflineSosQueue().length).toBe(0);
  });
});
