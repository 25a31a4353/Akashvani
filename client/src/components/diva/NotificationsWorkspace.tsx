import React, { useMemo, useState } from "react";
import type { IndiaLocation } from "@shared/india";
import type {
  DailyAlertFeedSnapshot,
  IndiaHighAlertNotification,
  LiveCoordinatesAlertResponse,
} from "@shared/notifications";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { canonicalTierBadgeClass } from "./canonicalDecisionUi";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  CloudRain,
  Compass,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Sparkles,
  WifiOff,
} from "lucide-react";

export function NotificationsWorkspace({
  feed,
  isLoading,
  isRefreshing,
  isGenerating,
  isCheckingLiveLocation,
  isOnline = true,
  canInstallApp = false,
  liveLocationAlert,
  liveLocationError,
  activeLocation,
  latestGeneratedAlert,
  onRefreshFeed,
  onGenerateCurrentLocationAlert,
  onCheckLiveLocation,
  onInstallApp,
  onSelectNotification,
}: {
  feed?: DailyAlertFeedSnapshot;
  isLoading?: boolean;
  isRefreshing?: boolean;
  isGenerating?: boolean;
  isCheckingLiveLocation?: boolean;
  isOnline?: boolean;
  canInstallApp?: boolean;
  liveLocationAlert?: LiveCoordinatesAlertResponse | null;
  liveLocationError?: string | null;
  activeLocation: IndiaLocation;
  latestGeneratedAlert?: IndiaHighAlertNotification | null;
  onRefreshFeed: () => void;
  onGenerateCurrentLocationAlert: () => void;
  onCheckLiveLocation?: () => void;
  onInstallApp?: () => void;
  onSelectNotification: (
    alert: IndiaHighAlertNotification,
    targetWorkspace?: "dashboard" | "relocation" | "map"
  ) => void;
}) {
  const { language, tr, trHazard, trSuitability, trTier, trCategory } = useLanguage();
  const locale = language === "hi" ? "hi-IN" : language === "te" ? "te-IN" : "en-IN";
  const [filterQuery, setFilterQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<"ALL" | "RED" | "ORANGE">("ALL");

  const alerts = feed?.alerts ?? [];

  const filteredAlerts = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return alerts.filter((alert) => {
      if (tierFilter !== "ALL" && alert.hazardTier !== tierFilter) return false;
      if (!q) return true;
      return (
        alert.placeDetails.name.toLowerCase().includes(q) ||
        alert.placeDetails.district.toLowerCase().includes(q) ||
        alert.placeDetails.state.toLowerCase().includes(q) ||
        alert.primaryHazard.toLowerCase().includes(q) ||
        alert.reason.toLowerCase().includes(q)
      );
    });
  }, [alerts, filterQuery, tierFilter]);

  return (
    <section
      data-testid="notifications-workspace"
      className="mt-4 space-y-4"
    >
      {/* Daily Live Feed Control Header */}
      <div className="rounded-2xl border border-[#c7e0e5] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.05)] sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e5eef0] pb-4">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#b91c1c] text-white shadow-sm">
              <Bell className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1d788d]">
                  {tr("All-India Live Daily Alert System")}
                </p>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  <Radio className="h-2.5 w-2.5 animate-pulse" />
                  {feed?.imdLiveConnected
                    ? tr("IMD Live Feed Connected")
                    : tr("Official Multi-Hazard Baseline Sync")}
                </span>
                <span className="rounded-full bg-[#eef6f8] px-2 py-0.5 text-[9px] font-bold text-[#17627d]">
                  {tr("Daily 24h Refresh (IST)")}
                </span>
              </div>
              <h2 className="mt-1 text-lg font-bold tracking-tight text-[#15384f]">
                {tr("Top 20 High Alerts Across India")}
              </h2>
              <p className="mt-0.5 max-w-3xl text-xs text-[#647d88]">
                {tr("Click any notification card or generate an alert to immediately inspect full place details, hazard drivers, shelter capacity, and evacuation corridors on the Dashboard.")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onCheckLiveLocation && (
              <Button
                type="button"
                size="sm"
                onClick={onCheckLiveLocation}
                disabled={isCheckingLiveLocation || !isOnline}
                data-testid="enable-live-gps-alerts-btn"
                className="h-9 rounded-xl bg-[#0f766e] text-xs font-semibold text-white hover:bg-[#115e59]"
              >
                {isCheckingLiveLocation ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Crosshair className="mr-1.5 h-3.5 w-3.5" />
                )}
                {tr("Enable Live GPS Alerts")}
              </Button>
            )}
            {onInstallApp && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onInstallApp}
                data-testid="install-akashvani-btn"
                className="h-9 rounded-xl border-[#1d788d] bg-[#edf6f8] text-xs font-semibold text-[#15384f] hover:bg-[#dfeff2]"
              >
                <Smartphone className="mr-1.5 h-3.5 w-3.5 text-[#1d788d]" />
                {canInstallApp ? tr("Install Akashvani App") : tr("Get Mobile App")}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefreshFeed}
              disabled={isRefreshing || isLoading || !isOnline}
              data-testid="refresh-daily-alerts-btn"
              className="h-9 rounded-xl border-[#bcd9df] text-xs font-semibold text-[#17627d]"
            >
              <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", isRefreshing && "animate-spin")} />
              {isRefreshing ? tr("Refreshing IMD & Official Feeds…") : tr("Refresh Daily Live Alerts")}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onGenerateCurrentLocationAlert}
              disabled={isGenerating || !isOnline}
              data-testid="generate-location-alert-btn"
              className="h-9 rounded-xl bg-[#173d59] text-xs font-semibold text-white hover:bg-[#0d304a]"
            >
              {isGenerating ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              )}
              {tr("Generate Alert for")}: {activeLocation.name}
            </Button>
          </div>
        </div>

        {/* Source Schedule Strip + Filter Controls */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#5e7782]">
            <span className="inline-flex items-center gap-1 rounded-md bg-[#f5fafb] px-2 py-1 border border-[#e1ecef]">
              <Clock className="h-3 w-3 text-[#1d788d]" />
              <strong>{tr("Last Updated:")}</strong>{" "}
              {feed?.lastUpdatedAt
                ? new Date(feed.lastUpdatedAt).toLocaleString(locale, {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : tr("Syncing…")}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-[#f5fafb] px-2 py-1 border border-[#e1ecef]">
              <strong>{tr("Next Daily Sync:")}</strong>{" "}
              {feed?.nextScheduledRefreshAt
                ? new Date(feed.nextScheduledRefreshAt).toLocaleDateString(locale, {
                    day: "numeric",
                    month: "short",
                  })
                : "24h"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-[#f5fafb] px-2 py-1 border border-[#e1ecef]">
              <strong>{tr("Sources:")}</strong> IMD Mausam · CWC · ISRO/GSI · IBTrACS · Open-Meteo
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#76909b]" />
              <Input
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder={tr("Filter alerts by state, district, hazard…")}
                className="h-8 w-56 rounded-lg border-[#cfe0e4] pl-8 text-xs"
              />
            </div>
            <div className="flex rounded-lg border border-[#d6e5e8] bg-[#f7fbfb] p-0.5 text-[10px] font-bold">
              {(["ALL", "RED", "ORANGE"] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setTierFilter(tier)}
                  className={cn(
                    "rounded-md px-2.5 py-1 transition",
                    tierFilter === tier
                      ? "bg-[#173d59] text-white"
                      : "text-[#577380] hover:text-[#15384f]"
                  )}
                >
                  {tier === "ALL" ? tr("All") : trTier(tier)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Offline Status Strip */}
      {!isOnline && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
          <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
          <span>{tr("Offline Mode — Serving Cached Akashvani Telemetry & Daily Alerts")}</span>
        </div>
      )}

      {/* Live GPS User Location Alerts (Weather, Vulnerability & Local Evacuation) */}
      {(liveLocationAlert || liveLocationError) && (
        <div
          data-testid="live-gps-location-alert-card"
          className="rounded-2xl border-2 border-[#0f766e]/40 bg-gradient-to-br from-[#f0fdfa] via-white to-[#eef7f9] p-4 shadow-sm"
        >
          {liveLocationError ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9a3412]">
              <span>{liveLocationError}</span>
              {onCheckLiveLocation && (
                <Button type="button" size="sm" variant="outline" onClick={onCheckLiveLocation} className="h-8 text-xs">
                  {tr("Retry Live GPS")}
                </Button>
              )}
            </div>
          ) : liveLocationAlert ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded bg-[#0f766e] px-2 py-0.5 text-[9px] font-extrabold uppercase text-white">
                      <Crosshair className="h-2.5 w-2.5" />
                      {tr("My Live Location Alert")}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[9px] font-extrabold uppercase",
                        canonicalTierBadgeClass(liveLocationAlert.alert.hazardTier)
                      )}
                    >
                      {trTier(liveLocationAlert.alert.hazardTier)} · {liveLocationAlert.alert.severityScore}/100 ·{" "}
                      {trHazard(liveLocationAlert.alert.primaryHazard)}
                    </span>
                    {liveLocationAlert.accuracyMeters !== null && (
                      <span className="text-[10px] font-medium text-[#54727d]">
                        GPS ±{Math.round(liveLocationAlert.accuracyMeters)}m
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-base font-bold text-[#15384f]">
                    {liveLocationAlert.matchedDistrict}, {tr(liveLocationAlert.matchedState)} ({liveLocationAlert.alert.placeDetails.latitude.toFixed(3)}°N, {liveLocationAlert.alert.placeDetails.longitude.toFixed(3)}°E)
                  </h3>
                  <p className="mt-0.5 text-xs text-[#3b5968]">{liveLocationAlert.alert.reason}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onSelectNotification(liveLocationAlert.alert, "dashboard")}
                  className="h-8 rounded-lg bg-[#173d59] text-xs font-semibold text-white hover:bg-[#0d304a]"
                >
                  {tr("Sync Dashboard to My Location")}
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="grid gap-2.5 md:grid-cols-3">
                <div className="rounded-xl border border-[#cce5e9] bg-white p-3">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[#17627d]">
                    <CloudRain className="mr-1 inline h-3 w-3" />
                    {tr("Live Weather & Forecast Alerts")}
                  </p>
                  <p className="mt-1 text-xs font-bold text-[#15384f]">
                    {liveLocationAlert.alert.weatherSnapshot?.temperatureC !== null &&
                    liveLocationAlert.alert.weatherSnapshot?.temperatureC !== undefined
                      ? `${liveLocationAlert.alert.weatherSnapshot.temperatureC.toFixed(1)}°C`
                      : tr("Unavailable")}{" "}
                    ·{" "}
                    {liveLocationAlert.alert.weatherSnapshot?.precipitationMm !== null &&
                    liveLocationAlert.alert.weatherSnapshot?.precipitationMm !== undefined
                      ? `${liveLocationAlert.alert.weatherSnapshot.precipitationMm.toFixed(1)} mm`
                      : "0 mm"}{" "}
                    · AQI {liveLocationAlert.alert.weatherSnapshot?.usAqi ?? "—"}
                  </p>
                  <p className="mt-1 text-[10px] text-[#55707b]">
                    {liveLocationAlert.alert.weatherSnapshot?.predictedWeatherRisks?.length
                      ? liveLocationAlert.alert.weatherSnapshot.predictedWeatherRisks.join(" · ")
                      : liveLocationAlert.alert.weatherSnapshot?.weatherSummary ?? tr("Routine meteorological watch")}
                  </p>
                </div>

                <div className="rounded-xl border border-[#e3d9f5] bg-white p-3">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[#6d28d9]">
                    {tr("Vulnerability & Terrain")}
                  </p>
                  <p className="mt-1 text-xs font-bold text-[#15384f]">
                    {liveLocationAlert.alert.vulnerabilitySnapshot?.score !== null &&
                    liveLocationAlert.alert.vulnerabilitySnapshot?.score !== undefined
                      ? `${liveLocationAlert.alert.vulnerabilitySnapshot.score}/20`
                      : tr("Unavailable")}{" "}
                    · {liveLocationAlert.alert.vulnerabilitySnapshot?.slopeDegrees !== null &&
                    liveLocationAlert.alert.vulnerabilitySnapshot?.slopeDegrees !== undefined
                      ? `${liveLocationAlert.alert.vulnerabilitySnapshot.slopeDegrees}° ${tr("Slope")}`
                      : tr("Terrain checked")}
                  </p>
                  <p className="mt-1 text-[10px] text-[#55707b]">
                    {liveLocationAlert.alert.vulnerabilitySnapshot?.exposedPopulation !== null &&
                    liveLocationAlert.alert.vulnerabilitySnapshot?.exposedPopulation !== undefined
                      ? `${liveLocationAlert.alert.vulnerabilitySnapshot.exposedPopulation.toLocaleString(locale)} ${tr("Exposed")}`
                      : `${liveLocationAlert.alert.vulnerabilitySnapshot?.exposedHabitationsCount ?? 0} ${tr("Exposed settlements")}`}{" "}
                    · {liveLocationAlert.alert.vulnerabilitySnapshot?.terrainNote ?? ""}
                  </p>
                </div>

                <div className="rounded-xl border border-[#cce8dc] bg-white p-3">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[#14644d]">
                    {tr("Evacuation Plan")}
                  </p>
                  <p className="mt-1 text-xs font-bold text-[#15384f]">
                    {liveLocationAlert.alert.evacuationPlan.destinationName ?? tr("Pending DDMA shelter")}
                  </p>
                  <p className="mt-1 text-[10px] text-[#3c6055]">
                    {liveLocationAlert.alert.evacuationPlan.routeSummary}
                  </p>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Highlighted Banner when a specific notification was just generated/activated */}
      {latestGeneratedAlert && (
        <div
          data-testid="generated-alert-banner"
          className="rounded-2xl border-2 border-[#b91c1c]/40 bg-gradient-to-r from-[#fff5f5] via-white to-[#f2fafb] p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-[#b91c1c] px-2 py-0.5 text-[9px] font-extrabold uppercase text-white">
                  {tr("Active Notification Synced to Dashboard")}
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[9px] font-extrabold uppercase",
                    canonicalTierBadgeClass(latestGeneratedAlert.hazardTier)
                  )}
                >
                  {trTier(latestGeneratedAlert.hazardTier)} · {trHazard(latestGeneratedAlert.primaryHazard)}
                </span>
                <span className="text-[10px] font-semibold text-[#647d88]">
                  {latestGeneratedAlert.sourceLabel}
                </span>
              </div>
              <h3 className="text-base font-bold text-[#15384f]">
                {latestGeneratedAlert.placeDetails.name} — {latestGeneratedAlert.placeDetails.district}, {tr(latestGeneratedAlert.placeDetails.state)}
              </h3>
              <p className="text-xs text-[#425e6b]">
                <strong>{tr("Reason:")}</strong> {latestGeneratedAlert.reason}
              </p>
              <p className="text-xs text-[#165b47] font-medium">
                <strong>{tr("Evacuation Plan:")}</strong> {latestGeneratedAlert.evacuationPlan.actionSummary}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => onSelectNotification(latestGeneratedAlert, "dashboard")}
                className="h-8 rounded-lg bg-[#173d59] text-xs font-semibold text-white hover:bg-[#0d304a]"
              >
                {tr("View Full Dashboard")}
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onSelectNotification(latestGeneratedAlert, "relocation")}
                className="h-8 rounded-lg border-[#b9d7de] text-xs font-semibold text-[#17627d]"
              >
                <Compass className="mr-1.5 h-3.5 w-3.5" />
                {tr("Evacuation Plan")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Loading State */}
      {isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-2xl border border-[#dce8ec] bg-white p-4"
            />
          ))}
        </div>
      ) : filteredAlerts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#c8dee3] bg-white p-8 text-center">
          <AlertTriangle className="mx-auto h-7 w-7 text-[#94a3b8]" />
          <p className="mt-2 text-sm font-bold text-[#1f4458]">
            {tr("No notifications match the current filter.")}
          </p>
        </div>
      ) : (
        <div
          data-testid="top-20-alerts-grid"
          className="grid gap-3 md:grid-cols-2"
        >
          {filteredAlerts.map((alert) => {
            const isSelected =
              activeLocation.id === alert.location.id ||
              activeLocation.name.toLowerCase() === alert.location.name.toLowerCase();

            return (
              <article
                key={alert.id}
                data-testid={`alert-card-${alert.rank}`}
                onClick={() => onSelectNotification(alert)}
                className={cn(
                  "group cursor-pointer rounded-2xl border bg-white p-4 transition shadow-[0_6px_20px_rgba(24,56,74,0.04)] hover:border-[#1d788d]",
                  isSelected
                    ? "border-2 border-[#1d788d] bg-[#f4fafb]"
                    : "border-[#d8e6ea]"
                )}
              >
                {/* Compact Notification Top Row: Rank, Place Details, Tier */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={cn(
                        "grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-extrabold",
                        alert.hazardTier === "RED"
                          ? "bg-rose-100 text-rose-800"
                          : alert.hazardTier === "ORANGE"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                      )}
                    >
                      #{alert.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-bold text-[#15384f] truncate">
                          {alert.placeDetails.name}
                        </h3>
                        {isSelected && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[#17627d] px-1.5 py-0.2 text-[8px] font-bold uppercase text-white">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            {tr("Synced")}
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] font-medium text-[#5e7782]">
                        {alert.placeDetails.district} · {tr(alert.placeDetails.state)} ({trCategory(alert.placeDetails.category)}) ·{" "}
                        {alert.placeDetails.latitude.toFixed(2)}°N, {alert.placeDetails.longitude.toFixed(2)}°E
                      </p>
                      <p className="text-[9.5px] text-[#78919b]">
                        {tr("Population")}: {alert.placeDetails.populationFormatted} · {alert.sourceLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[9px] font-extrabold uppercase",
                        canonicalTierBadgeClass(alert.hazardTier)
                      )}
                    >
                      {trTier(alert.hazardTier)} · {alert.severityScore}/100
                    </span>
                    <span className="rounded bg-[#eef6f8] px-1.5 py-0.5 text-[8.5px] font-bold text-[#17627d]">
                      {trHazard(alert.primaryHazard)}
                    </span>
                  </div>
                </div>

                {/* Official IMD Warning Highlight (when live IMD bulletin applies) */}
                {alert.imdWarning && alert.imdWarning.warningLevel !== "NO_WARNING" && (
                  <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50/80 px-2.5 py-1.5 text-[10px] text-amber-950">
                    <strong>IMD {alert.imdWarning.warningLevel}:</strong> {alert.imdWarning.headline}
                    {alert.imdWarning.validUpto ? ` (${tr("Valid:")} ${alert.imdWarning.validUpto})` : ""}
                  </div>
                )}

                {/* Reason */}
                <div className="mt-2.5 rounded-xl border border-[#e6eff1] bg-[#f8fbfc] p-2.5">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[#647d88]">
                    <ShieldAlert className="mr-1 inline h-3 w-3 text-[#b91c1c]" />
                    {tr("Alert Reason")}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#2c4b5b]">
                    {alert.reason}
                  </p>
                  {(alert.weatherSnapshot || alert.vulnerabilitySnapshot) && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5 text-[9.5px] font-medium text-[#476472]">
                      {alert.weatherSnapshot?.temperatureC !== null && alert.weatherSnapshot?.temperatureC !== undefined && (
                        <span className="rounded bg-white px-1.5 py-0.5 border border-[#dce8ec]">
                          🌡 {alert.weatherSnapshot.temperatureC.toFixed(1)}°C / {alert.weatherSnapshot.forecastMaxMm ?? 0} mm
                        </span>
                      )}
                      {alert.vulnerabilitySnapshot?.score !== null && alert.vulnerabilitySnapshot?.score !== undefined && (
                        <span className="rounded bg-white px-1.5 py-0.5 border border-[#dce8ec]">
                          {tr("Vulnerability")}: {alert.vulnerabilitySnapshot.score}/20
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Small Evacuation Plan Box */}
                <div className="mt-2 rounded-xl border border-[#d6ece5] bg-[#f3fbf8] p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#14644d]">
                      <Building2 className="mr-1 inline h-3 w-3" />
                      {tr("Evacuation Plan")}
                    </p>
                    <span className="text-[9px] font-bold text-[#14644d]">
                      {alert.evacuationPlan.eligibleSheltersCount} {tr("Eligible Shelters")} ·{" "}
                      {trSuitability(alert.evacuationPlan.destinationSuitability)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-semibold text-[#15384f]">
                    {alert.evacuationPlan.actionSummary}
                  </p>
                  <div className="mt-1.5 space-y-0.5 text-[10px] text-[#3c6055]">
                    {alert.evacuationPlan.steps.slice(0, 2).map((step, i) => (
                      <p key={i} className="leading-snug">
                        • {step}
                      </p>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#d8ece5] pt-2">
                    <span className="text-[9.5px] font-medium text-[#527468]">
                      <MapPin className="mr-1 inline h-3 w-3" />
                      {alert.evacuationPlan.originName} →{" "}
                      {alert.evacuationPlan.destinationName ?? tr("Pending DDMA shelter")}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectNotification(alert, "dashboard");
                        }}
                        className="h-7 rounded-lg bg-[#173d59] px-2.5 text-[10px] font-semibold text-white hover:bg-[#0d304a]"
                      >
                        {tr("Open Full Dashboard")}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectNotification(alert, "map");
                        }}
                        className="h-7 rounded-lg border-[#bcd8df] px-2 text-[10px] font-semibold text-[#17627d]"
                      >
                        <Navigation className="mr-1 h-3 w-3" />
                        {tr("Map")}
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
