import type { IndiaLocationContext } from "@shared/india";
import type {
  DailyAlertFeedSnapshot,
  LiveCoordinatesAlertResponse,
} from "@shared/notifications";

const ALERTS_FEED_KEY = "akashvani:offline:alerts_feed:v1";
const LIVE_ALERT_KEY = "akashvani:offline:live_gps_alert:v1";
const LOCATION_CONTEXT_PREFIX = "akashvani:offline:loc_ctx:v1:";
const SOS_QUEUE_KEY = "akashvani:offline:sos_queue:v1";
const NOTIFIED_KEY = "akashvani:last_browser_alert:v1";

export interface QueuedOfflineSos {
  localId: string;
  category: string;
  latitude: number | null;
  longitude: number | null;
  locationSource: string;
  isSimulated: boolean;
  notes?: string;
  queuedAt: string;
}

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function saveOfflineAlertsFeed(feed: DailyAlertFeedSnapshot): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(ALERTS_FEED_KEY, JSON.stringify(feed));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOfflineAlertsFeed(): DailyAlertFeedSnapshot | undefined {
  if (!canUseStorage()) return undefined;
  try {
    const raw = window.localStorage.getItem(ALERTS_FEED_KEY);
    return raw ? (JSON.parse(raw) as DailyAlertFeedSnapshot) : undefined;
  } catch {
    return undefined;
  }
}

export function saveLiveLocationAlert(alert: LiveCoordinatesAlertResponse): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(LIVE_ALERT_KEY, JSON.stringify(alert));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLiveLocationAlert(): LiveCoordinatesAlertResponse | null {
  if (!canUseStorage()) return null;
  try {
    const raw = window.localStorage.getItem(LIVE_ALERT_KEY);
    return raw ? (JSON.parse(raw) as LiveCoordinatesAlertResponse) : null;
  } catch {
    return null;
  }
}

export function saveOfflineLocationContext(ctx: IndiaLocationContext): void {
  if (!canUseStorage()) return;
  try {
    const key = `${LOCATION_CONTEXT_PREFIX}${ctx.location.id}`;
    window.localStorage.setItem(key, JSON.stringify(ctx));
  } catch {
    // Ignore quota errors
  }
}

export function loadOfflineLocationContext(locationId: string): IndiaLocationContext | undefined {
  if (!canUseStorage()) return undefined;
  try {
    const raw = window.localStorage.getItem(`${LOCATION_CONTEXT_PREFIX}${locationId}`);
    return raw ? (JSON.parse(raw) as IndiaLocationContext) : undefined;
  } catch {
    return undefined;
  }
}

export function getOfflineSosQueue(): QueuedOfflineSos[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(SOS_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedOfflineSos[]) : [];
  } catch {
    return [];
  }
}

export function queueOfflineSosDispatch(item: Omit<QueuedOfflineSos, "localId" | "queuedAt">): QueuedOfflineSos {
  const entry: QueuedOfflineSos = {
    ...item,
    localId: `OFFLINE-SOS-${Date.now().toString(36).toUpperCase()}`,
    queuedAt: new Date().toISOString(),
  };
  if (canUseStorage()) {
    try {
      const current = getOfflineSosQueue();
      window.localStorage.setItem(SOS_QUEUE_KEY, JSON.stringify([entry, ...current].slice(0, 20)));
    } catch {
      // Ignore quota errors
    }
  }
  return entry;
}

export function removeOfflineSosItem(localId: string): void {
  if (!canUseStorage()) return;
  try {
    const next = getOfflineSosQueue().filter((item) => item.localId !== localId);
    window.localStorage.setItem(SOS_QUEUE_KEY, JSON.stringify(next));
  } catch {
    // Ignore errors
  }
}

export function registerAkashvaniServiceWorker(): void {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const proto = window.location.protocol;
  const isCapacitorWebview =
    Boolean((window as any).Capacitor?.isNativePlatform?.()) ||
    proto === "capacitor:" ||
    (proto === "https:" && window.location.hostname === "localhost" && !window.location.port);

  // Inside native Capacitor APK, dist/public is already bundled in android assets; remove stale SW caches across APK upgrades
  if (isCapacitorWebview) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
    return;
  }

  // Delay registration until window has finished loading so first-paint performance is unaffected
  const doRegister = () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  };
  if (document.readyState === "complete") {
    setTimeout(doRegister, 100);
  } else {
    window.addEventListener("load", () => setTimeout(doRegister, 100), { once: true });
  }
}

/**
 * Triggers a native mobile/browser notification if user granted Notification permission.
 * Deduplicated per alert signature + day unless forceNotify is true.
 */
export async function dispatchLiveLocationBrowserNotification(
  response: LiveCoordinatesAlertResponse,
  options?: { forceNotify?: boolean }
): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;

  const signature = `${response.alert.alertDate}:${response.matchedDistrict}:${response.alert.hazardTier}:${response.alert.severityScore}`;
  if (!options?.forceNotify && canUseStorage()) {
    try {
      if (window.localStorage.getItem(NOTIFIED_KEY) === signature) {
        return false;
      }
      window.localStorage.setItem(NOTIFIED_KEY, signature);
    } catch {
      // Continue
    }
  }

  const notifOptions: NotificationOptions = {
    body: response.notificationBody,
    icon: "/resq-logo.png",
    badge: "/resq-logo.png",
    tag: `akashvani-live-${response.matchedDistrict}`,
    requireInteraction: response.alert.hazardTier === "RED",
  };

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && "showNotification" in reg) {
        await reg.showNotification(response.notificationHeadline, notifOptions);
        return true;
      }
    }
    new Notification(response.notificationHeadline, notifOptions);
    return true;
  } catch {
    return false;
  }
}
