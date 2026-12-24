import { RiskBadge } from "@/components/diva/RiskBadge";
import { DivaMap } from "@/components/diva/DivaMap";
import { locationDetailsToggleLabel, selectedLocationFallbackMessage, selectedLocationLoadingMessage, workspaceSectionLabel, workspaceTitle, type WorkspaceId } from "./homeUi";
import { MapCommandWorkspace } from "@/components/diva/MapCommandWorkspace";
import { IndiaOverviewLayerControls } from "@/components/diva/IndiaOverviewLayerControls";
import { nationwideLayerControls } from "@/components/diva/nationwideLayerConfig";
import { IndiaLocationSearch } from "@/components/diva/IndiaLocationSearch";
import { HistoricalLab } from "@/components/diva/HistoricalLab";
import { ReportArchiveList } from "@/components/diva/ReportArchiveList";
import { IndiaContextSidebar, IndiaLocationSummaryStrip, SelectedLocationCandidateCapacityTable, SelectedLocationForecast, SelectedLocationForecastDetails, SelectedLocationHazardDecisionPanel, SelectedLocationPriorityQueue, SelectedLocationRelocationPanel, SelectedLocationReportAction, lookupRealDistrict } from "@/components/diva/SelectedLocationDecisionPanels";
import { computeLocationInsightsCharts, DEFAULT_WHATIF_PARAMS, WorkspaceCaseStudiesGallery, WorkspaceDatasetCoverageHeader, WorkspaceFocusedSidebar, WorkspaceHistoricalCatalogSection, WorkspaceScenarioStressSimulator, type WhatIfSimulationParams } from "@/components/diva/WorkspaceFocusedPanels";
import { NotificationsWorkspace } from "@/components/diva/NotificationsWorkspace";
import { canonicalTierBadgeClass, formatHazardLabel, resolveCanonicalDecisionState } from "@/components/diva/canonicalDecisionUi";
import { AssamDisasterHistory } from "@/components/diva/AssamDisasterHistory";
import { AssamStateProfile } from "@/components/diva/AssamStateProfile";
import { MetricCard } from "@/components/diva/MetricCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { trpc } from "@/lib/trpc";
import type { DecisionNarrative, RiskLevel } from "@shared/diva";
import type {
  DailyAlertFeedSnapshot,
  IndiaHighAlertNotification,
  LiveCoordinatesAlertResponse,
} from "@shared/notifications";
import { buildIndiaLocationSearch, resolveIndiaLocationFromSearch, resolveIndiaLocationSelection, type EnvironmentalContext, type IndiaLocation, type IndiaLocationContext } from "@shared/india";
import {
  dispatchLiveLocationBrowserNotification,
  getOfflineSosQueue,
  loadLiveLocationAlert,
  loadOfflineAlertsFeed,
  loadOfflineLocationContext,
  removeOfflineSosItem,
  saveLiveLocationAlert,
  saveOfflineAlertsFeed,
  saveOfflineLocationContext,
} from "@/lib/offlineCache";
import {
  buildStandaloneIndiaContext,
  buildStandaloneLiveGpsAlert,
  buildStandaloneNotificationForLocation,
  buildStandaloneNotificationsFeed,
  getStandaloneAssessment,
  getStandaloneDashboardData,
  getStandaloneEnvironment,
  getStandaloneMapData,
  getStandaloneNationwideMap,
  isStandaloneMobileOrOffline,
  searchStandaloneIndiaLocations,
} from "@/lib/standaloneFallback";
import { BarChart3, Bell, Bot, Building2, ChevronDown, CircleAlert, CloudRain, Crosshair, Database, Download, FileText, Filter, FlaskConical, History, Layers3, Loader2, MapPin, Menu, MoreHorizontal, PanelRightOpen, Radio, Search, ShieldAlert, SlidersHorizontal, Smartphone, Sparkles, Upload, Users, WifiOff, X } from "lucide-react";
import { MobileBottomNav } from "@/components/diva/MobileBottomNav";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Area, AreaChart, Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LanguageSelector } from "@/components/LanguageSelector";
import { useLanguage } from "@/contexts/LanguageContext";
import { SosModal } from "@/components/diva/SosModal";
import { SosResponderDrawer } from "@/components/diva/SosResponderDrawer";
import { ResqAiAssistant } from "@/components/diva/ResqAiAssistant";

type Workspace = WorkspaceId;

const navigation: Array<{ id: Workspace; label: string; icon: typeof BarChart3 }> = [
  { id: "dashboard", label: "Dashboard", icon: BarChart3 },
  { id: "map", label: "Map", icon: MapPin },
  { id: "risk", label: "Risk assessment", icon: ShieldAlert },
  { id: "capacity", label: "Site capacity", icon: Building2 },
  { id: "notifications", label: "Notification", icon: Bell },
  { id: "relocation", label: "Relocation", icon: Users },
  { id: "dataset", label: "Dataset Lab", icon: Database },
  { id: "replay", label: "Historical Replay", icon: History },
  { id: "whatif", label: "What-if simulation", icon: FlaskConical },
  { id: "cases", label: "Case studies", icon: Layers3 },
  { id: "reports", label: "Reports", icon: FileText },
];

const primaryNavigation = navigation.slice(0, 5);
const secondaryNavigation = navigation.slice(5);

const initialLayers: Record<string, boolean> = {
  placeLabels: true, // Progressive geographic place labels (Esri / OSM Reference)
  nationalStates: true,
  boundaries: true,
  population: false,
  terrain: false, // Default OFF on fresh load (manually toggleable in Layers menu)
  redZones: true,
  routes: true,
  exposedHabitations: true,
  facilities: true,
  hospitals: false,
  seismicOfficial: false,
  cwcGauges: false,
  floodPlains: false,
  erosionCorridors: true,
  landslideEvents: true,
  cycloneTracks: false,
  liveWeather: false,
  wind: false,
  earthquakeSensitivity: false,
  landslideSensitivity: false,
  floodSensitivity: false,
  infrastructure: false,
  gsiGeology: false, // Default OFF on fresh load (manually toggleable in Layers menu)
  gsiTectonics: false, // Default OFF on fresh load (manually toggleable in Layers menu)
};


function percentage(value: number) { return `${Math.max(0, Math.min(100, value))}%`; }

function formatHumanPopulation(raw: number | null | undefined): string {
  if (raw == null || isNaN(raw) || raw <= 0) return "Unavailable";
  if (raw >= 10_000_000) return `${(raw / 1_000_000).toFixed(1)}M people`;
  if (raw >= 1_000_000) return `${(raw / 1_000_000).toFixed(2)}M people`;
  if (raw >= 10_000) return `${Math.round(raw / 1000)}K people`;
  return `${raw.toLocaleString("en-IN")} people`;
}

function FactorBar({ label, score, description }: { label: string; score: number; description: string }) {
  return <div className="py-2.5"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold text-[#314b5c]">{label}</p><p className="mt-0.5 text-[10px] text-[#778894]">{description}</p></div><span className="text-xs font-bold text-[#1b435b]">{score}<span className="font-medium text-[#83929b]">/100</span></span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#e8eef1]"><div className="h-full rounded-full bg-[#1f788d] transition-all duration-500" style={{ width: percentage(score) }} /></div></div>;
}

export default function Home() {
  const { language, t, tr, trHazard, trTier, trCategory } = useLanguage();
  const numLocale = language === "hi" ? "hi-IN" : language === "te" ? "te-IN" : "en-IN";
  const initialIndiaLocation = resolveIndiaLocationSelection(window.location.search);
  const [workspace, setWorkspace] = useState<Workspace>(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedWorkspace = params.get("workspace");
    return navigation.some(item => item.id === requestedWorkspace) ? requestedWorkspace as Workspace : "dashboard";
  });
  const [selectedId, setSelectedId] = useState("KER-WAY");
  const [layers, setLayers] = useState(initialLayers);
  const [opacity, setOpacity] = useState(0.92);
  const [isLayerOpen, setIsLayerOpen] = useState(false);
  const [baseStyle, setBaseStyle] = useState<"muted" | "terrain">("muted");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isWorkspaceMenuOpen, setIsWorkspaceMenuOpen] = useState(true);
  const [isLocationDetailsOpen, setIsLocationDetailsOpen] = useState(true);
  const [isContextOpen, setIsContextOpen] = useState(true);
  const [isInsightsOpen, setIsInsightsOpen] = useState(true);
  const [whatIfParams, setWhatIfParams] = useState<WhatIfSimulationParams>(DEFAULT_WHATIF_PARAMS);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [showScenarioPanel, setShowScenarioPanel] = useState(true);
  const [search, setSearch] = useState("");
  const [indiaLocation, setIndiaLocation] = useState<IndiaLocation>(() => initialIndiaLocation.location);
  const [locationNotice, setLocationNotice] = useState<string | null>(() => initialIndiaLocation.isFallback && initialIndiaLocation.requested ? selectedLocationFallbackMessage(initialIndiaLocation.requested) : null);
  const [filters, setFilters] = useState({ hazards: [] as string[], riskLevels: [] as RiskLevel[], priority: [] as Array<"Immediate" | "High" | "Moderate" | "Low">, minimumPopulation: 0, capacity: [] as Array<"Adequate" | "Constrained" | "Insufficient"> });
  const [narrative, setNarrative] = useState<DecisionNarrative | null>(null);
  const [isSosOpen, setIsSosOpen] = useState(false);
  const [isResponderDrawerOpen, setIsResponderDrawerOpen] = useState(false);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);
  const [latestGeneratedAlert, setLatestGeneratedAlert] = useState<IndiaHighAlertNotification | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [installPromptEvent, setInstallPromptEvent] = useState<any>(null);
  const [isInstallGuideOpen, setIsInstallGuideOpen] = useState(false);
  const [liveLocationAlert, setLiveLocationAlert] = useState<LiveCoordinatesAlertResponse | null>(() => loadLiveLocationAlert());
  const [liveLocationError, setLiveLocationError] = useState<string | null>(null);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [standaloneIndiaCtx, setStandaloneIndiaCtx] = useState<IndiaLocationContext | null>(() => loadOfflineLocationContext(indiaLocation.id) ?? null);
  const [standaloneFeed, setStandaloneFeed] = useState<DailyAlertFeedSnapshot | undefined>(() => loadOfflineAlertsFeed());
  const [standaloneEnvironment, setStandaloneEnvironment] = useState<EnvironmentalContext | undefined>(undefined);
  const [isRefreshingStandaloneFeed, setIsRefreshingStandaloneFeed] = useState(false);
  const [isGeneratingStandaloneAlert, setIsGeneratingStandaloneAlert] = useState(false);
  const standaloneMode = !isOnline || isStandaloneMobileOrOffline();
  const standaloneDashboard = useMemo(() => getStandaloneDashboardData(), []);
  const standaloneMap = useMemo(() => getStandaloneMapData(), []);
  const standaloneAssessment = useMemo(() => getStandaloneAssessment(selectedId), [selectedId]);
  const standaloneNationwide = useMemo(() => getStandaloneNationwideMap(), []);
  const artifactInputRef = useRef<HTMLInputElement>(null);
  const utils = trpc.useUtils();
  const dashboardQuery = trpc.diva.dashboard.useQuery(undefined, { enabled: !standaloneMode });
  const mapQuery = trpc.diva.mapData.useQuery(undefined, { enabled: !standaloneMode });
  const assessmentQuery = trpc.diva.assessment.useQuery({ id: selectedId }, { enabled: !standaloneMode });
  const filteredQuery = trpc.diva.areas.useQuery(filters, { enabled: !standaloneMode });
  const reportsQuery = trpc.diva.reports.useQuery(undefined, { enabled: !standaloneMode });
  const notificationsQuery = trpc.diva.notifications.list.useQuery(undefined, {
    enabled: !standaloneMode,
    staleTime: 60 * 60 * 1000,
    refetchInterval: 60 * 60 * 1000,
    retry: 1,
    placeholderData: () => loadOfflineAlertsFeed(),
  });
  const refreshNotifications = trpc.diva.notifications.refresh.useMutation({
    onSuccess: data => {
      utils.diva.notifications.list.setData(undefined, data);
      saveOfflineAlertsFeed(data);
    },
  });
  const generateLocationNotification = trpc.diva.notifications.generateForLocation.useMutation({
    onSuccess: alert => {
      utils.diva.notifications.list.invalidate();
      setLatestGeneratedAlert(alert);
      setIndiaLocation(alert.location);
      setLocationNotice(null);
      window.history.replaceState(null, "", buildIndiaLocationSearch(alert.location, "dashboard"));
      setWorkspace("dashboard");
    },
  });
  const checkLiveCoordsAlert = trpc.diva.notifications.forLiveCoordinates.useMutation({
    onSuccess: async res => {
      setLiveLocationAlert(res);
      setLiveLocationError(null);
      saveLiveLocationAlert(res);
      await dispatchLiveLocationBrowserNotification(res);
    },
  });
  const flushSosMutation = trpc.diva.sos.create.useMutation();
  const generateNarrative = trpc.diva.generateNarrative.useMutation({ onSuccess: result => setNarrative(result.narrative) });
  const rerunAnalysis = trpc.diva.riskAnalyze.useMutation({ onSuccess: () => assessmentQuery.refetch() });
  const generateReport = trpc.diva.generateReport.useMutation({ onSuccess: result => { utils.diva.reports.invalidate(); window.open(result.url, "_blank", "noopener,noreferrer"); } });
  const generateSelectedLocationReport = trpc.diva.generateSelectedLocationReport.useMutation({ onSuccess: result => { utils.diva.reports.invalidate(); window.open(result.url, "_blank", "noopener,noreferrer"); } });
  const uploadArtifact = trpc.diva.uploadArtifact.useMutation({ onSuccess: result => window.alert(`Stored source artifact ${result.id}.`), onError: () => window.alert("Source artifact upload could not be completed. Please try again.") });
  const effectiveDashboardData = dashboardQuery.data ?? standaloneDashboard;
  const effectiveMapBase = mapQuery.data ?? standaloneMap;
  const effectiveSelected = assessmentQuery.data ?? standaloneAssessment;
  const allAreas = effectiveMapBase.areas ?? [];
  const selectedCoordinates = useMemo(() => {
    const current = allAreas.find(area => area.id === selectedId);
    return { latitude: current?.latitude ?? 11.7138, longitude: current?.longitude ?? 76.1021 };
  }, [allAreas, selectedId]);
  const environmentQuery = trpc.diva.environment.useQuery(selectedCoordinates, { enabled: !standaloneMode, staleTime: 10 * 60 * 1000 });
  const effectiveEnvironment = environmentQuery.data ?? standaloneEnvironment;
  const indiaContextRequest = trpc.diva.india.context.useQuery(indiaLocation, {
    enabled: !standaloneMode,
    staleTime: 10 * 60 * 1000,
    retry: 1,
    retryDelay: 500,
    placeholderData: () => loadOfflineLocationContext(indiaLocation.id),
  });

  // Compute on-device fallback context, environment, and alerts whenever offline, APK standalone, or server unreachable
  useEffect(() => {
    if (!standaloneMode && !indiaContextRequest.isError) return;
    let cancelled = false;
    buildStandaloneIndiaContext(indiaLocation)
      .then(ctx => {
        if (!cancelled) {
          setStandaloneIndiaCtx(ctx);
          saveOfflineLocationContext(ctx);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [indiaContextRequest.isError, indiaLocation, standaloneMode]);

  useEffect(() => {
    if (!standaloneMode && !environmentQuery.isError) return;
    let cancelled = false;
    getStandaloneEnvironment(selectedCoordinates.latitude, selectedCoordinates.longitude, indiaLocation)
      .then(env => {
        if (!cancelled) setStandaloneEnvironment(env);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [environmentQuery.isError, indiaLocation, selectedCoordinates.latitude, selectedCoordinates.longitude, standaloneMode]);

  useEffect(() => {
    if (!standaloneMode && !notificationsQuery.isError) return;
    if (notificationsQuery.data || standaloneFeed) return;
    let cancelled = false;
    buildStandaloneNotificationsFeed()
      .then(feed => {
        if (!cancelled) {
          setStandaloneFeed(feed);
          saveOfflineAlertsFeed(feed);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [notificationsQuery.data, notificationsQuery.isError, standaloneFeed, standaloneMode]);

  // Save latest daily alerts & selected location offline without blocking render
  useEffect(() => {
    if (notificationsQuery.data) {
      saveOfflineAlertsFeed(notificationsQuery.data);
    }
  }, [notificationsQuery.data]);

  useEffect(() => {
    if (indiaContextRequest.data) {
      saveOfflineLocationContext(indiaContextRequest.data);
    }
  }, [indiaContextRequest.data]);

  // Listen to online/offline & mobile PWA install prompt + flush offline SOS queue on reconnect
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleOnline = async () => {
      setIsOnline(true);
      const queued = getOfflineSosQueue();
      for (const item of queued) {
        try {
          await flushSosMutation.mutateAsync({
            category: item.category,
            latitude: item.latitude,
            longitude: item.longitude,
            locationSource: `${item.locationSource} (Synced after offline queue)`,
            isSimulated: item.isSimulated,
            notes: item.notes,
          });
          removeOfflineSosItem(item.localId);
        } catch {
          break;
        }
      }
    };
    const handleOffline = () => setIsOnline(false);
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  const triggerInstallApp = useCallback(async () => {
    if (installPromptEvent && typeof installPromptEvent.prompt === "function") {
      await installPromptEvent.prompt();
      setInstallPromptEvent(null);
      return;
    }
    setIsInstallGuideOpen(true);
  }, [installPromptEvent]);

  const checkUserLiveGpsAlerts = useCallback(async (userTriggered = true) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      if (userTriggered) setLiveLocationError("GPS geolocation is unavailable in this browser.");
      return;
    }
    if (userTriggered && "Notification" in window && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore browser notification permission rejection
      }
    }
    setIsLocatingGps(true);
    setLiveLocationError(null);
    navigator.geolocation.getCurrentPosition(
      async pos => {
        try {
          const res = standaloneMode
            ? await buildStandaloneLiveGpsAlert(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy ?? null)
            : await checkLiveCoordsAlert
                .mutateAsync({
                  latitude: pos.coords.latitude,
                  longitude: pos.coords.longitude,
                  accuracyMeters: pos.coords.accuracy ?? null,
                })
                .catch(() =>
                  buildStandaloneLiveGpsAlert(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy ?? null)
                );
          setLiveLocationAlert(res);
          setLiveLocationError(null);
          saveLiveLocationAlert(res);
          await dispatchLiveLocationBrowserNotification(res, userTriggered ? { forceNotify: true } : undefined);
        } catch {
          if (userTriggered) setLiveLocationError("Could not evaluate live GPS alert right now.");
        } finally {
          setIsLocatingGps(false);
        }
      },
      err => {
        setIsLocatingGps(false);
        if (userTriggered) {
          setLiveLocationError(`GPS permission unavailable (${err.message}).`);
        }
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 5 * 60 * 1000 }
    );
  }, [standaloneMode]);

  // Automatically check user's live GPS alert once on idle ONLY if geolocation permission was already granted
  useEffect(() => {
    if (typeof navigator === "undefined" || !("permissions" in navigator)) return;
    let cancelled = false;
    navigator.permissions
      .query({ name: "geolocation" as PermissionName })
      .then(status => {
        if (!cancelled && status.state === "granted") {
          setTimeout(() => {
            if (!cancelled) void checkUserLiveGpsAlerts(false);
          }, 2500);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [checkUserLiveGpsAlerts]);
  const nationwideMapQuery = trpc.diva.india.nationwideMap.useQuery(undefined, { enabled: !standaloneMode, staleTime: 5 * 60 * 1000, refetchInterval: 5 * 60 * 1000, retry: 1 });
  const effectiveNationwide = nationwideMapQuery.data ?? standaloneNationwide;
  const realDistrict = lookupRealDistrict(
    indiaLocation.name,
    indiaLocation.address?.district ?? indiaLocation.address?.city,
    indiaLocation.address?.state
  );

  const mapLocationContext = useMemo((): IndiaLocationContext | undefined => {
    const matchesTarget = (ctx?: IndiaLocationContext | null): ctx is IndiaLocationContext =>
      Boolean(
        ctx &&
        (ctx.location.id === indiaLocation.id ||
          ctx.location.name.toLowerCase() === indiaLocation.name.toLowerCase())
      );
    if (matchesTarget(indiaContextRequest.data)) {
      return indiaContextRequest.data;
    }
    if ((standaloneMode || indiaContextRequest.isError) && matchesTarget(standaloneIndiaCtx)) {
      return standaloneIndiaCtx;
    }
    if (matchesTarget(standaloneIndiaCtx) && !indiaContextRequest.isFetching) {
      return standaloneIndiaCtx;
    }
    return undefined;
  }, [indiaContextRequest.data, indiaContextRequest.isError, indiaContextRequest.isFetching, indiaLocation, standaloneIndiaCtx, standaloneMode]);
  const indiaContextQuery = { ...indiaContextRequest, data: mapLocationContext };
  const effectiveNotificationsFeed = notificationsQuery.data ?? standaloneFeed;

  const handleRefreshNotificationsFeed = useCallback(async () => {
    if (standaloneMode) {
      setIsRefreshingStandaloneFeed(true);
      try {
        const feed = await buildStandaloneNotificationsFeed();
        setStandaloneFeed(feed);
        saveOfflineAlertsFeed(feed);
      } finally {
        setIsRefreshingStandaloneFeed(false);
      }
      return;
    }
    try {
      await refreshNotifications.mutateAsync();
    } catch {
      setIsRefreshingStandaloneFeed(true);
      try {
        const feed = await buildStandaloneNotificationsFeed();
        setStandaloneFeed(feed);
        saveOfflineAlertsFeed(feed);
      } finally {
        setIsRefreshingStandaloneFeed(false);
      }
    }
  }, [refreshNotifications, standaloneMode]);

  const handleGenerateCurrentLocationAlert = useCallback(async () => {
    const applyAlert = (alert: IndiaHighAlertNotification) => {
      setLatestGeneratedAlert(alert);
      setIndiaLocation(alert.location);
      setLocationNotice(null);
      window.history.replaceState(null, "", buildIndiaLocationSearch(alert.location, "dashboard"));
      setWorkspace("dashboard");
    };
    if (standaloneMode) {
      setIsGeneratingStandaloneAlert(true);
      try {
        applyAlert(await buildStandaloneNotificationForLocation(indiaLocation));
      } finally {
        setIsGeneratingStandaloneAlert(false);
      }
      return;
    }
    try {
      await generateLocationNotification.mutateAsync(indiaLocation);
    } catch {
      setIsGeneratingStandaloneAlert(true);
      try {
        applyAlert(await buildStandaloneNotificationForLocation(indiaLocation));
      } finally {
        setIsGeneratingStandaloneAlert(false);
      }
    }
  }, [generateLocationNotification, indiaLocation, standaloneMode]);

  const habitationsQuery = trpc.diva.hazards.habitations.useQuery(
    {
      latitude: indiaLocation.latitude,
      longitude: indiaLocation.longitude,
      district: realDistrict?.name,
      stateCode: realDistrict?.stateCode,
      radiusKm: 35,
    },
    { enabled: Boolean(indiaLocation && realDistrict), staleTime: 10 * 60 * 1000 }
  );
  const habitationsList = habitationsQuery.data ?? [];
  const districtHabitations = realDistrict
    ? habitationsList.filter((h: any) =>
      h.district?.toLowerCase() === realDistrict.name?.toLowerCase() &&
      h.latitude != null && h.longitude != null
    )
    : [];
  const districtExposed = districtHabitations.filter((h: any) => h.insideHazardZone);
  const exposedHabitations = habitationsList.filter((h: any) => h.insideHazardZone && h.latitude != null && h.longitude != null);

  const relocationQuery = trpc.diva.hazards.relocation.useQuery(
    {
      districtId: realDistrict?.id || "",
      stateCode: realDistrict?.stateCode,
      radiusKm: 35,
      originLat: (districtExposed[0] ?? districtHabitations[0])?.latitude,
      originLon: (districtExposed[0] ?? districtHabitations[0])?.longitude,
    },
    { enabled: !standaloneMode && Boolean(realDistrict?.id), staleTime: 10 * 60 * 1000 }
  );

  const relRec = (relocationQuery.data && realDistrict && relocationQuery.data.sourceAreaId?.toLowerCase() === realDistrict.id.toLowerCase())
    ? relocationQuery.data
    : null;

  // Canonical ResQ Decision references (Phase 2 & 16 Invariant)
  const canonicalDecision = mapLocationContext?.decision;
  const canonicalState = useMemo(() => resolveCanonicalDecisionState(mapLocationContext), [mapLocationContext]);
  const isGreenBaseline = canonicalDecision?.hazardAssessment?.tier === "GREEN";
  const canonicalOriginMarker = canonicalDecision?.mapState?.originMarker;
  const canonicalDestinationMarker = canonicalDecision?.mapState?.destinationMarker;

  const canonicalOrigin = canonicalDecision?.exposureAssessment?.selectedOriginHabitation ? {
    name: canonicalDecision.exposureAssessment.selectedOriginHabitation.name,
    latitude: canonicalDecision.exposureAssessment.selectedOriginHabitation.latitude,
    longitude: canonicalDecision.exposureAssessment.selectedOriginHabitation.longitude,
    exposureLevel: canonicalDecision.exposureAssessment.selectedOriginHabitation.exposureLevel ?? canonicalDecision.hazardAssessment.tier,
    population: canonicalDecision.exposureAssessment.selectedOriginHabitation.population,
    hazardType: canonicalDecision.exposureAssessment.selectedOriginHabitation.hazardType ?? canonicalDecision.hazardAssessment.primaryHazard,
    insideHazardZone: canonicalDecision.exposureAssessment.selectedOriginHabitation.insideHazardZone,
  } : (canonicalOriginMarker ? {
    name: canonicalOriginMarker.label,
    latitude: canonicalOriginMarker.coordinates[1],
    longitude: canonicalOriginMarker.coordinates[0],
    exposureLevel: canonicalOriginMarker.exposureLevel ?? canonicalDecision?.hazardAssessment?.tier ?? "UNKNOWN",
    population: canonicalOriginMarker.population,
    hazardType: canonicalDecision?.mapState?.primaryHazard ?? "Red Zone Exposure",
    insideHazardZone: !isGreenBaseline,
  } : null);

  const selectedVulnerableHabitation = useMemo(() => {
    if (canonicalOrigin) return canonicalOrigin;
    if (districtExposed.length > 0) return districtExposed[0];
    if (districtHabitations.length > 0) return districtHabitations[0];
    if (exposedHabitations.length > 0 && realDistrict) return exposedHabitations[0];
    return {
      name: `${indiaLocation.name} (Screened Origin)`,
      latitude: indiaLocation.latitude,
      longitude: indiaLocation.longitude,
      exposureLevel: canonicalState.hazardTier,
      population: mapLocationContext?.decision?.exposureAssessment?.populationValue ?? indiaLocation.population ?? null,
      hazardType: mapLocationContext?.decision?.hazardAssessment?.primaryHazard ?? "Red Zone Hazard Screening",
      insideHazardZone: !isGreenBaseline,
    };
  }, [canonicalOrigin, canonicalState.hazardTier, districtExposed, districtHabitations, exposedHabitations, indiaLocation, isGreenBaseline, mapLocationContext, realDistrict]);

  const mapDestSuitability = (status?: string) =>
    status === "SAFE" ? "PREFERRED" : status === "CONDITIONAL" ? "CONDITIONAL" : status === "UNSAFE" ? "UNSUITABLE" : "UNKNOWN";

  const canonicalDestination = canonicalDecision?.relocationAssessment?.bestCandidate ? {
    name: canonicalDecision.relocationAssessment.bestCandidate.name,
    facilityRole: canonicalDecision.relocationAssessment.bestCandidate.facilityRole,
    relocationSuitability: mapDestSuitability(canonicalDecision.relocationAssessment.destinationSafety?.destinationSafetyStatus),
    latitude: canonicalDecision.relocationAssessment.bestCandidate.latitude,
    longitude: canonicalDecision.relocationAssessment.bestCandidate.longitude,
    capacity: canonicalDecision.relocationAssessment.bestCandidate.capacity,
  } : (canonicalDestinationMarker ? {
    name: canonicalDestinationMarker.label,
    facilityRole: canonicalDestinationMarker.role,
    relocationSuitability: mapDestSuitability(canonicalDestinationMarker.safetyStatus),
    latitude: canonicalDestinationMarker.coordinates[1],
    longitude: canonicalDestinationMarker.coordinates[0],
    capacity: canonicalDestinationMarker.capacity,
  } : null);

  const destinationCandidate = useMemo(() => {
    if (isGreenBaseline) return null;
    if (canonicalDecision) return canonicalDestination;
    if (relRec && realDistrict && relRec.sourceAreaId?.toLowerCase() === realDistrict.id.toLowerCase()) {
      if (relRec.bestCandidate) return relRec.bestCandidate;
      const alt = (relRec.conditionalAlternatives ?? []).find((f: any) => f.latitude != null && f.longitude != null);
      if (alt) return alt;
      const near = (relRec.nearestFacilities ?? []).find((f: any) => f.relocationSuitability !== "UNSUITABLE" && f.facilityRole !== "HOSPITAL_MEDICAL_SUPPORT" && f.latitude != null && f.longitude != null);
      if (near) return near;
    }
    return null;
  }, [canonicalDecision, canonicalDestination, isGreenBaseline, realDistrict, relRec]);

  const origLat = selectedVulnerableHabitation.latitude;
  const origLon = selectedVulnerableHabitation.longitude;
  const dstLat = destinationCandidate?.latitude ?? 0;
  const dstLon = destinationCandidate?.longitude ?? 0;
  const straightDistKm = Math.hypot((dstLat - origLat) * 111, (dstLon - origLon) * 111 * Math.cos((origLat * Math.PI) / 180));
  const calcDistKm = Math.round(Math.max(2.5, straightDistKm * 1.28) * 10) / 10;
  const calcMinutes = Math.max(6, Math.round((calcDistKm / 35) * 60));

  const isCandidateNearby = Boolean(destinationCandidate && straightDistKm <= 150);

  const routeQuery = trpc.diva.hazards.evacuationRoute.useQuery(
    {
      originLat: selectedVulnerableHabitation.latitude,
      originLon: selectedVulnerableHabitation.longitude,
      destinationLat: destinationCandidate?.latitude ?? 0,
      destinationLon: destinationCandidate?.longitude ?? 0,
      originName: selectedVulnerableHabitation.name,
      destinationName: destinationCandidate?.name,
    },
    {
      enabled: Boolean(
        !canonicalDecision &&
        isCandidateNearby &&
        selectedVulnerableHabitation &&
        destinationCandidate &&
        selectedVulnerableHabitation.latitude != null &&
        destinationCandidate.latitude != null
      ),
      staleTime: 15 * 60 * 1000,
    }
  );

  const verifiedRoadRoute = routeQuery.data && routeQuery.data.status === "OK" && routeQuery.data.coordinates.length > 0 ? {
    coordinates: routeQuery.data.coordinates,
    destinationLabel: destinationCandidate?.name ?? "Safe Relocation Haven",
    originLabel: selectedVulnerableHabitation.name,
    distanceKm: routeQuery.data.routeDistanceKm ?? calcDistKm,
    travelTimeMinutes: routeQuery.data.travelTimeMinutes ?? calcMinutes,
    isRoadRoute: true,
    sourceNote: routeQuery.data.note,
  } : undefined;

  const relocationOrigin = {
    latitude: selectedVulnerableHabitation.latitude,
    longitude: selectedVulnerableHabitation.longitude,
    name: selectedVulnerableHabitation.name,
    exposureLevel: selectedVulnerableHabitation.exposureLevel ?? "UNKNOWN",
    population: selectedVulnerableHabitation.population ?? null,
    hazardType: selectedVulnerableHabitation.hazardType ?? "Multi-Hazard Screening",
  };

  const relocationDestination = destinationCandidate && isCandidateNearby ? {
    latitude: destinationCandidate.latitude,
    longitude: destinationCandidate.longitude,
    name: destinationCandidate.name,
    role: (destinationCandidate as any).facilityRole ?? (destinationCandidate as any).role ?? "Relocation Safe Haven",
    suitability: (destinationCandidate as any).relocationSuitability ?? (destinationCandidate as any).suitability ?? "CONDITIONAL",
    capacityNote: (destinationCandidate as any).capacity ? `${(destinationCandidate as any).capacity} capacity` : "Capacity unavailable from open mapping sources",
  } : undefined;

  const planningCorridorFallback = !canonicalDecision && !isGreenBaseline && isCandidateNearby && destinationCandidate ? {
    coordinates: [
      [origLon, origLat],
      [dstLon, dstLat],
    ],
    destinationLabel: destinationCandidate.name,
    originLabel: selectedVulnerableHabitation.name,
    distanceKm: Math.round(straightDistKm * 10) / 10,
    travelTimeMinutes: null,
    isRoadRoute: false,
    isPlanningCorridor: true as const,
    sourceNote: `Direct geometric distance: ${(Math.round(straightDistKm * 10) / 10)} km (OSRM road route unavailable — not a road route).`,
  } : undefined;
  const selectedContextLoading =
    (!standaloneMode &&
      !mapLocationContext &&
      !indiaContextRequest.isError &&
      (indiaContextRequest.isLoading ||
        (indiaContextRequest.isFetching && indiaContextRequest.data?.location.id !== indiaLocation.id)));
  const mappedAreas = useMemo(() => filteredQuery.data ? filteredQuery.data.map(item => item.area) : allAreas, [allAreas, filteredQuery.data]);
  const searchResults = useMemo(() => search.trim().length > 1 ? allAreas.filter(area => `${area.name} ${area.district} ${area.id}`.toLowerCase().includes(search.toLowerCase())).slice(0, 6) : [], [allAreas, search]);
  const headerSearchRef = useRef<HTMLDivElement>(null);
  const [isHeaderSearchOpen, setIsHeaderSearchOpen] = useState(false);
  const [headerSearchActiveIndex, setHeaderSearchActiveIndex] = useState(-1);
  const indiaHeaderSearch = trpc.diva.india.search.useQuery({ query: search }, { enabled: !standaloneMode && search.trim().length >= 2, staleTime: 15 * 60 * 1000, retry: 0 });
  const effectiveIndiaHeaderItems = useMemo(() => {
    if (indiaHeaderSearch.data && indiaHeaderSearch.data.length > 0) return indiaHeaderSearch.data;
    if (search.trim().length >= 2 && (standaloneMode || indiaHeaderSearch.isError || !indiaHeaderSearch.isLoading)) {
      return searchStandaloneIndiaLocations(search);
    }
    return [];
  }, [indiaHeaderSearch.data, indiaHeaderSearch.isError, indiaHeaderSearch.isLoading, search, standaloneMode]);
  const mapData = useMemo(() => effectiveMapBase ? { ...effectiveMapBase, center: [indiaLocation.longitude, indiaLocation.latitude] as [number, number], areas: mappedAreas, nationwide: effectiveNationwide } : undefined, [indiaLocation.latitude, indiaLocation.longitude, effectiveMapBase, mappedAreas, effectiveNationwide]);

  const divaMapData = useMemo(() => {
    if (!mapData) return undefined;
    const canonicalMapState = mapLocationContext?.decision?.mapState;
    const canonicalRoute = canonicalMapState?.route;
    const canonicalReloc = mapLocationContext?.decision?.relocationAssessment;

    const effectiveRelocationRoute = canonicalDecision
      ? (canonicalRoute && canonicalRoute.coordinates.length > 0 && canonicalRoute.isRoadRoute
        ? {
          coordinates: canonicalRoute.coordinates,
          destinationLabel: canonicalMapState?.destinationMarker?.label ?? destinationCandidate?.name ?? "Designated Shelter",
          originLabel: canonicalMapState?.originMarker?.label ?? selectedVulnerableHabitation?.name ?? "Vulnerable Origin",
          distanceKm: canonicalRoute.distanceKm,
          travelTimeMinutes: canonicalRoute.durationMinutes,
          isRoadRoute: canonicalRoute.isRoadRoute,
          isPlanningCorridor: !canonicalRoute.isRoadRoute,
          sourceNote: canonicalRoute.displayBadge,
        }
        : undefined)
      : (verifiedRoadRoute ?? planningCorridorFallback);

    const effectiveOrigin = canonicalMapState?.originMarker ? {
      latitude: canonicalMapState.originMarker.coordinates[1],
      longitude: canonicalMapState.originMarker.coordinates[0],
      name: canonicalMapState.originMarker.label,
      exposureLevel: canonicalMapState.originMarker.exposureLevel,
      population: canonicalMapState.originMarker.population,
      hazardType: canonicalMapState.primaryHazard,
    } : relocationOrigin;

    const effectiveDestination = canonicalDecision
      ? (canonicalMapState?.destinationMarker ? {
        latitude: canonicalMapState.destinationMarker.coordinates[1],
        longitude: canonicalMapState.destinationMarker.coordinates[0],
        name: canonicalMapState.destinationMarker.label,
        role: canonicalMapState.destinationMarker.role,
        suitability: mapDestSuitability(canonicalMapState.destinationMarker.safetyStatus),
        capacityNote: canonicalReloc?.bestCandidate?.capacity != null
          ? `${canonicalReloc.bestCandidate.capacity} verified capacity`
          : "Capacity unverified (OSM/DDMA)",
      } : undefined)
      : relocationDestination;

    return {
      ...mapData,
      activeLocation: mapLocationContext,
      nearbyInfrastructure: mapLocationContext?.infrastructure.items,
      relocationOrigin: effectiveOrigin,
      relocationDestination: effectiveDestination,
      relocationRoute: effectiveRelocationRoute,
      environment: mapLocationContext ? { latitude: mapLocationContext.location.latitude, longitude: mapLocationContext.location.longitude, temperatureC: mapLocationContext.environment.temperatureC, precipitationMm: mapLocationContext.environment.precipitationMm, usAqi: mapLocationContext.environment.usAqi, status: mapLocationContext.environment.status } : effectiveEnvironment ? { latitude: selectedCoordinates.latitude, longitude: selectedCoordinates.longitude, temperatureC: effectiveEnvironment.temperatureC, precipitationMm: effectiveEnvironment.precipitationMm, usAqi: effectiveEnvironment.usAqi, status: effectiveEnvironment.status } : undefined
    };
  }, [canonicalDecision, destinationCandidate, effectiveEnvironment, mapData, mapLocationContext, planningCorridorFallback, relocationDestination, relocationOrigin, selectedCoordinates.latitude, selectedCoordinates.longitude, selectedVulnerableHabitation, verifiedRoadRoute]);

  useEffect(() => { setNarrative(null); }, [selectedId]);
  useEffect(() => {
    const closeButton = document.querySelector<HTMLButtonElement>("[aria-label='Close assessment panel']");
    const scenarioPanel = closeButton?.closest("aside");
    const close = () => setShowScenarioPanel(false);
    const selectedIndiaWorkspace = Boolean(mapLocationContext);
    if (scenarioPanel) scenarioPanel.hidden = !showScenarioPanel || selectedIndiaWorkspace;
    closeButton?.addEventListener("click", close);
    return () => { closeButton?.removeEventListener("click", close); if (scenarioPanel) scenarioPanel.hidden = false; };
  }, [mapLocationContext, showScenarioPanel, workspace]);
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (headerSearchRef.current && !headerSearchRef.current.contains(event.target as Node)) {
        setIsHeaderSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectWorkspace = useCallback((next: Workspace) => {
    setWorkspace(next);
    const params = new URLSearchParams(window.location.search);
    params.set("workspace", next);
    const nextSearch = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`);
    setLayers(current => {
      const base = {
        ...current,
        boundaries: true,
        redZones: true,
        exposedHabitations: next !== "capacity",
        routes: next === "dashboard" || next === "map" || next === "relocation" || next === "capacity" || next === "notifications" || next === "whatif" || next === "cases" || next === "reports",
        facilities: next === "dashboard" || next === "map" || next === "capacity" || next === "relocation" || next === "notifications" || next === "dataset" || next === "whatif" || next === "cases" || next === "reports",
        hospitals: next === "capacity",
        infrastructure: next === "capacity",
        floodPlains: next === "risk" || next === "replay",
        landslideEvents: next === "dashboard" || next === "risk" || next === "replay",
        erosionCorridors: next === "dashboard" || next === "risk" || next === "replay",
        cwcGauges: next === "risk",
        cycloneTracks: next === "risk" || next === "replay",
        seismicOfficial: next === "risk",
        liveWeather: next === "whatif",
        wind: next === "whatif",
      };
      return base;
    });
  }, []);

  const syncAlertToDashboard = useCallback(
    (alert: IndiaHighAlertNotification, targetWorkspace: "dashboard" | "relocation" | "map" = "dashboard") => {
      setLatestGeneratedAlert(alert);
      setIndiaLocation(alert.location);
      setLocationNotice(null);
      setWorkspace(targetWorkspace);
      window.history.replaceState(null, "", buildIndiaLocationSearch(alert.location, targetWorkspace));
      setLayers(current => ({
        ...current,
        boundaries: true,
        redZones: true,
        exposedHabitations: true,
        routes: true,
        facilities: true,
      }));
    },
    []
  );

  const selectArea = useCallback((id: string) => { setSelectedId(id); setSearch(""); setShowScenarioPanel(true); selectWorkspace("map"); }, [selectWorkspace]);
  const toggleArray = <T extends string,>(value: T, current: T[], set: (values: T[]) => void) => set(current.includes(value) ? current.filter(item => item !== value) : [...current, value]);
  const handleArtifact = async (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const encoded = String(reader.result).split(",")[1];
      if (encoded) uploadArtifact.mutate({ fileName: file.name, mimeType: file.type || "application/octet-stream", base64: encoded });
    };
    reader.readAsDataURL(file);
  };

  const backendInitialQueriesLoading =
    !standaloneMode &&
    ((dashboardQuery.isLoading && !dashboardQuery.isError) ||
      (mapQuery.isLoading && !mapQuery.isError) ||
      (assessmentQuery.isLoading && !assessmentQuery.isError));

  if (backendInitialQueriesLoading || selectedContextLoading)
    return (
      <div role="status" aria-live="polite" className="grid min-h-screen place-items-center bg-[#f0f4f7] p-6">
        <div className="flex max-w-sm flex-col items-center rounded-3xl border border-[#d3e2e6] bg-white/95 p-8 text-center shadow-[0_20px_50px_rgba(20,50,70,0.12)] backdrop-blur">
          <div className="relative mb-6 flex items-center justify-center">
            <div className="absolute h-24 w-24 animate-ping rounded-full bg-[#f97316]/20 duration-1000" />
            <div
              className="absolute -inset-2 animate-spin rounded-full border-2 border-dashed border-[#1f788d]/50"
              style={{ animationDuration: "8s" }}
            />
            <div className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-white p-1 shadow-lg ring-1 ring-black/5">
              <img
                src="/resq-logo.png"
                alt="ResQ Logo"
                className="h-full w-full object-contain"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-[#1f788d]" />
            <h2 className="text-base font-bold tracking-tight text-[#163c58]">
              {selectedContextLoading
                ? tr(selectedLocationLoadingMessage(indiaLocation.displayName))
                : tr("Loading ResQ Workspace")}
            </h2>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-[#68828e]">
            {selectedContextLoading
              ? tr("The map, hazard layers, and decision panels will update once this location is ready.")
              : tr("Preparing spatial hazard models, red-zones, and shelter network.")}
          </p>

          <div className="mt-6 flex items-center gap-2 rounded-full bg-[#f0f7f8] px-3.5 py-1 text-[11px] font-semibold text-[#1f788d]">
            <span className="h-2 w-2 rounded-full bg-[#10b981] animate-pulse" />
            <span>{tr("ResQ Intelligence Core")}</span>
          </div>
        </div>
      </div>
    );
  if (!effectiveSelected || !mapData || !effectiveDashboardData) return <div className="grid min-h-screen place-items-center bg-[#f4f7f8] p-6 text-center"><div><CircleAlert className="mx-auto h-8 w-8 text-[#bb443f]" /><h1 className="mt-3 text-lg font-bold">Workspace data is unavailable</h1><p className="mt-2 text-sm text-muted-foreground">Please refresh the page. No live data is represented in this demonstration workspace.</p></div></div>;

  const { area, analysis } = effectiveSelected;
  if (workspace === "map" && divaMapData) return <MapCommandWorkspace data={divaMapData} selectedId={selectedId} area={area} analysis={analysis} indiaLocation={indiaLocation} indiaContext={mapLocationContext} locationNotice={locationNotice} layers={layers} opacity={opacity} baseStyle={baseStyle} isReportPending={generateSelectedLocationReport.isPending || generateReport.isPending} onSelectArea={selectArea} onSelectLocation={location => { setIndiaLocation(location); setLocationNotice(null); window.history.replaceState(null, "", buildIndiaLocationSearch(location, "map")); selectWorkspace("map"); }} onLayerChange={(id, enabled) => setLayers(current => ({ ...current, [id]: enabled }))} onOpacityChange={setOpacity} onBaseStyleChange={setBaseStyle} onOpenDashboard={() => selectWorkspace("dashboard")} onOpenRelocation={() => selectWorkspace("relocation")} onGenerateReport={() => indiaContextQuery.data ? generateSelectedLocationReport.mutate(indiaContextQuery.data) : generateReport.mutate({ id: area.id, narrative })} onSelectWorkspace={selectWorkspace} />;
  const riskDistribution = (["Critical", "High", "Moderate", "Low"] as RiskLevel[]).map(name => ({ name, value: effectiveDashboardData.totals[name], color: name === "Critical" ? "#bd3034" : name === "High" ? "#e66e2d" : name === "Moderate" ? "#d3a52d" : "#31825d" }));
  const trendData = effectiveDashboardData.ranked.slice(0, 7).reverse().map((item, index) => ({ name: `A${index + 1}`, risk: item.analysis.overallRisk, population: item.area.population / 100 }));
  const locationInsights = indiaContextQuery.data ? computeLocationInsightsCharts(indiaContextQuery.data, language) : null;

  return <div className="min-h-screen bg-[#f4f7f8] text-[#173347]">
    <header className="sticky top-0 z-40 border-b border-[#e0e8eb] bg-[#fbfcfc]/95 pt-safe backdrop-blur-xl">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 px-3 py-2.5 lg:h-[68px] lg:flex-nowrap lg:gap-4 lg:px-6 lg:py-0">
        <div className="order-1 flex shrink-0 items-center gap-2.5">
          <img
            src="/resq-logo.png"
            alt="Akashvani ResQ Logo"
            className="h-9 w-9 rounded-xl object-contain bg-white p-0.5 shadow-[0_4px_12px_rgba(22,60,88,0.18)] ring-1 ring-[#163c58]/10 lg:h-10 lg:w-10"
          />
          <div>
            <p className="text-sm font-extrabold leading-tight tracking-tight text-[#15384f] lg:text-base">
              <span className="lg:hidden">Akashvani</span>
              <span className="hidden lg:inline">ResQ</span>
            </p>
            <p className="text-[9px] font-medium tracking-wide text-[#6c8691]">{tr("Safer Communities")}</p>
          </div>
        </div>
        <div ref={headerSearchRef} className="relative order-3 flex w-full basis-full items-center gap-2 lg:order-2 lg:mx-auto lg:w-full lg:max-w-[510px] lg:basis-auto">
          <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#84949d]" />
          <Input
            value={search}
            onChange={event => {
              setSearch(event.target.value);
              setIsHeaderSearchOpen(true);
              setHeaderSearchActiveIndex(-1);
            }}
            onFocus={() => {
              if (search.trim().length > 0) setIsHeaderSearchOpen(true);
            }}
            onKeyDown={event => {
              const indianItems = effectiveIndiaHeaderItems;
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setIsHeaderSearchOpen(true);
                if (indianItems.length > 0) {
                  setHeaderSearchActiveIndex(prev => (prev < indianItems.length - 1 ? prev + 1 : 0));
                }
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                if (indianItems.length > 0) {
                  setHeaderSearchActiveIndex(prev => (prev > 0 ? prev - 1 : indianItems.length - 1));
                }
              } else if (event.key === "Enter") {
                event.preventDefault();
                if (indianItems.length > 0) {
                  const loc = headerSearchActiveIndex >= 0 && headerSearchActiveIndex < indianItems.length
                    ? indianItems[headerSearchActiveIndex]
                    : indianItems[0];
                  setIndiaLocation(loc);
                  setLocationNotice(null);
                  window.history.replaceState(null, "", buildIndiaLocationSearch(loc));
                  setSearch("");
                  setIsHeaderSearchOpen(false);
                  setHeaderSearchActiveIndex(-1);
                } else if (searchResults.length > 0) {
                  selectArea(searchResults[0].id);
                  setSearch("");
                  setIsHeaderSearchOpen(false);
                  setHeaderSearchActiveIndex(-1);
                }
              } else if (event.key === "Escape") {
                setIsHeaderSearchOpen(false);
                setHeaderSearchActiveIndex(-1);
              }
            }}
            placeholder={tr("Search India: state, district, city, or area")}
            className="h-9 rounded-2xl border-[#dce6e9] bg-[#f2f7f8] pl-9 pr-8 text-sm shadow-none focus-visible:ring-[#4894a5] lg:h-10 lg:rounded-xl lg:bg-[#f6f9fa]"
            aria-label="Search assessment areas"
          />
          {search.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setIsHeaderSearchOpen(false);
                setHeaderSearchActiveIndex(-1);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#84949d] hover:text-black"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          {isHeaderSearchOpen && (searchResults.length > 0 || effectiveIndiaHeaderItems.length > 0 || (!standaloneMode && search.trim().length >= 2 && indiaHeaderSearch.isLoading)) && (
            <div className="absolute top-11 z-50 max-h-[420px] w-full overflow-y-auto rounded-xl border border-[#dce6e9] bg-white p-1.5 shadow-2xl">
              {!standaloneMode && indiaHeaderSearch.isLoading && <p className="px-3 py-2 text-xs text-[#7a8994]">{tr("Searching Indian locations…")}</p>}
              {effectiveIndiaHeaderItems.length > 0 && (
                <div className="mb-1">
                  <p className="px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.1em] text-[#1f788d]">{tr("Indian Locations & Districts")}</p>
                  {effectiveIndiaHeaderItems.map((item, idx) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setIndiaLocation(item);
                        setLocationNotice(null);
                        window.history.replaceState(null, "", buildIndiaLocationSearch(item));
                        setSearch("");
                        setIsHeaderSearchOpen(false);
                        setHeaderSearchActiveIndex(-1);
                      }}
                      onMouseEnter={() => setHeaderSearchActiveIndex(idx)}
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors",
                        idx === headerSearchActiveIndex ? "bg-[#e2f1f4] text-[#134958]" : "hover:bg-[#eff7f8]"
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-[#274a60]">{item.name}</span>
                        <span className="block truncate text-[10px] text-[#7a8994]">{item.category} · {item.displayName}</span>
                      </span>
                      <MapPin className="ml-2 h-3.5 w-3.5 shrink-0 text-[#1f788d]" />
                    </button>
                  ))}
                </div>
              )}
              {searchResults.length > 0 && effectiveIndiaHeaderItems.length === 0 && (standaloneMode || !indiaHeaderSearch.isLoading) && (
                <div>
                  <p className="px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.1em] text-[#1f788d]">{tr("Fallback Assessment Areas")}</p>
                  {searchResults.map(result => (
                    <button
                      key={result.id}
                      onClick={() => {
                        selectArea(result.id);
                        setIsHeaderSearchOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left hover:bg-[#eff7f8]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-[#274a60]">{result.name}</span>
                        <span className="block truncate text-[10px] text-[#7a8994]">{result.district} · {result.population.toLocaleString()} people</span>
                      </span>
                      <MapPin className="ml-2 h-3.5 w-3.5 shrink-0 text-[#1f788d]" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => void checkUserLiveGpsAlerts(true)}
            disabled={isLocatingGps || checkLiveCoordsAlert.isPending}
            className="h-9 w-9 shrink-0 rounded-2xl border-[#cde0e4] bg-[#eff8fa] text-[#16677e] lg:hidden"
            aria-label="Check Live GPS Alert"
            title="Live GPS Hazard Check"
          >
            {isLocatingGps ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
          </Button>
        </div>
        <div className="order-2 ml-auto flex items-center gap-1.5 lg:order-3 lg:gap-2">
          {!isOnline && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-900">
              <WifiOff className="h-3 w-3" />
              <span className="hidden sm:inline">{tr("Offline")}</span>
            </span>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={triggerInstallApp}
            data-testid="header-install-app-btn"
            className="hidden h-9 gap-1.5 rounded-xl border-[#c8dfe4] bg-white text-xs font-semibold text-[#15384f] hover:bg-[#edf6f8] md:inline-flex"
            title="Install Akashvani Mobile App"
          >
            <Smartphone className="h-3.5 w-3.5 text-[#1d788d]" />
            <span className="hidden md:inline">{tr("Mobile App")}</span>
          </Button>

          {/* Multi-language Selector */}
          <LanguageSelector tone="light" />

          {/* ResQ Grounded AI Assistant */}
          <Button
            data-testid="header-ai-assistant-btn"
            variant="outline"
            size="sm"
            onClick={() => setIsAiAssistantOpen(true)}
            className="h-8 gap-1 rounded-xl border-[#c8dfe4] bg-[#eff7f9] px-2 text-xs font-bold text-[#155a70] hover:bg-[#dff0f3] hover:text-[#0e4354] shadow-sm lg:h-9 lg:gap-1.5 lg:px-3"
            title="Ask ResQ AI Assistant about this location"
          >
            <Bot className="h-4 w-4 text-[#1a7a92]" />
            <span className="hidden sm:inline">{tr("ResQ AI")}</span>
          </Button>

          {/* Responder Emergency Dispatch Log */}
          <Button
            data-testid="header-responder-log-btn"
            variant="outline"
            size="sm"
            onClick={() => setIsResponderDrawerOpen(true)}
            className="hidden h-9 gap-1.5 rounded-xl border-[#dbe5e8] bg-white text-xs font-semibold text-[#456473] hover:bg-[#f2f7f8] sm:inline-flex"
            title="View SOS Dispatches (Responder View)"
          >
            <Radio className="h-3.5 w-3.5 text-[#e11d48]" />
            <span className="hidden md:inline">{tr("Dispatches")}</span>
          </Button>

          {/* Emergency SOS Action */}
          <Button
            data-testid="header-sos-btn"
            size="sm"
            onClick={() => setIsSosOpen(true)}
            className="h-8 gap-1 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-700 hover:to-rose-800 px-2.5 text-white font-black text-xs shadow-md shadow-red-500/25 animate-pulse lg:h-9 lg:gap-1.5 lg:px-3"
            title="Trigger Emergency SOS"
          >
            <span className="h-2 w-2 rounded-full bg-white" />
            {t.sosButton}
          </Button>

          <Button variant="outline" size="icon" onClick={() => setIsMobileNavOpen(true)} className="hidden h-9 w-9 rounded-xl border-[#dbe5e8] bg-white text-[#476574]" aria-label="Open navigation"><Menu className="h-4 w-4" /></Button>
          <Button variant="outline" size="icon" onClick={() => setIsMoreOpen(current => !current)} className="hidden h-9 w-9 rounded-xl border-[#dbe5e8] bg-white text-[#476574] sm:inline-flex" aria-label="More options"><MoreHorizontal className="h-4 w-4" /></Button>
        </div>
      </div>
    </header>
    {isMobileNavOpen && (
      <div
        className="fixed inset-0 z-50 flex items-end bg-[#15384f]/45 backdrop-blur-xs lg:hidden"
        role="dialog"
        aria-label={tr("Navigation menu")}
        onClick={() => setIsMobileNavOpen(false)}
      >
        <div
          className="max-h-[84dvh] w-full overflow-y-auto rounded-t-3xl border-t border-[#d8e6ea] bg-white px-4 pb-safe pt-3 shadow-2xl"
          onClick={event => event.stopPropagation()}
        >
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#cbd9df]" />
          <div className="flex items-center justify-between border-b border-[#e5edef] pb-3">
            <div className="flex items-center gap-2.5">
              <img src="/resq-logo.png" alt="Akashvani" className="h-8 w-8 rounded-lg border border-[#dce8eb] object-contain p-0.5" />
              <div>
                <p className="text-sm font-bold text-[#15384f]">Akashvani — {tr("Workspaces")}</p>
                <p className="text-[10px] text-[#6d8590]">{indiaLocation.name}</p>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setIsMobileNavOpen(false)} aria-label="Close navigation"><X className="h-4 w-4" /></Button>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => { setIsMobileNavOpen(false); void checkUserLiveGpsAlerts(true); }}
              className="flex flex-col items-center gap-1 rounded-2xl border border-[#cce3e9] bg-[#eef8fa] p-2.5 text-[11px] font-bold text-[#145e74]"
            >
              <Crosshair className="h-4 w-4" />
              <span>{tr("Live GPS")}</span>
            </button>
            <button
              type="button"
              onClick={() => { setIsMobileNavOpen(false); setIsResponderDrawerOpen(true); }}
              className="flex flex-col items-center gap-1 rounded-2xl border border-[#f2d0d7] bg-[#fff4f6] p-2.5 text-[11px] font-bold text-[#b42343]"
            >
              <Radio className="h-4 w-4" />
              <span>{tr("Dispatches")}</span>
            </button>
            <button
              type="button"
              onClick={() => { setIsMobileNavOpen(false); void triggerInstallApp(); }}
              className="flex flex-col items-center gap-1 rounded-2xl border border-[#d6e7ea] bg-[#f7fbfc] p-2.5 text-[11px] font-bold text-[#2b5466]"
            >
              <Smartphone className="h-4 w-4" />
              <span>{tr("App Info")}</span>
            </button>
          </div>

          <nav className="mt-4 space-y-4 pb-4">
            <div>
              <p className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#8a99a2]">{tr("Start here")}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {primaryNavigation.map(item => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => { selectWorkspace(item.id); setIsMobileNavOpen(false); }}
                      className={cn(
                        "flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left text-xs font-semibold",
                        workspace === item.id
                          ? "border-[#7ec0ce] bg-[#eaf5f7] text-[#17627d]"
                          : "border-[#e7eff1] bg-[#fafcfd] text-[#455e6c]"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate flex-1">{tr(item.label)}</span>
                      {item.id === "notifications" && effectiveNotificationsFeed?.alerts.length ? (
                        <span className="rounded-full bg-[#fee2e2] px-1.5 py-0.5 text-[9px] font-bold text-[#991b1b]">
                          {effectiveNotificationsFeed.alerts.length}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#8a99a2]">{tr("More workspaces")}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {secondaryNavigation.map(item => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => { selectWorkspace(item.id); setIsMobileNavOpen(false); }}
                      className={cn(
                        "flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left text-xs font-semibold",
                        workspace === item.id
                          ? "border-[#7ec0ce] bg-[#eaf5f7] text-[#17627d]"
                          : "border-[#e7eff1] bg-[#fafcfd] text-[#455e6c]"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{tr(item.label)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </nav>
        </div>
      </div>
    )}
    {isMoreOpen && <div className="fixed right-4 top-[62px] z-50 w-56 rounded-xl border border-[#dce7ea] bg-white p-2 shadow-xl"><button onClick={() => { selectWorkspace("reports"); setIsMoreOpen(false); }} className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#315a6c] hover:bg-[#f2f8f9]">{tr("Open persistent reports")}</button><button onClick={() => { setIndiaLocation(resolveIndiaLocationFromSearch("")); window.history.replaceState(null, "", window.location.pathname); setLocationNotice(null); selectWorkspace("map"); setIsMoreOpen(false); }} className="mt-1 w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#315a6c] hover:bg-[#f2f8f9]">{tr("Reset India location")}</button></div>}
    <div className="flex min-h-[calc(100vh-68px)]">
      <aside className="hidden w-[232px] shrink-0 border-r border-[#e0e8eb] bg-[#fbfcfc] p-3 lg:block"><div className="px-3 pb-3 pt-2"><p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#8a99a2]">{tr("Decision support")}</p></div><nav className="space-y-1"><p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#8a99a2]">{tr("Start here")}</p>{primaryNavigation.map(item => { const Icon = item.icon; const active = workspace === item.id; return <button key={item.id} onClick={() => selectWorkspace(item.id)} className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors", active ? "bg-[#eaf5f7] text-[#17627d]" : "text-[#526b79] hover:bg-[#f0f5f6]")}><Icon className={cn("h-[17px] w-[17px]", active && "text-[#1d7891]")} /><span className="flex-1">{tr(item.label)}</span>{item.id === "notifications" && effectiveNotificationsFeed?.alerts.length ? <span className="rounded-full bg-[#fee2e2] px-1.5 py-0.5 text-[10px] font-bold text-[#991b1b]">{effectiveNotificationsFeed.alerts.length}</span> : null}</button>; })}<div className="mt-4 border-t border-[#e5edef] pt-3"><button type="button" onClick={() => setIsWorkspaceMenuOpen(current => !current)} aria-expanded={isWorkspaceMenuOpen} className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-[#526b79] hover:bg-[#f0f5f6]"><span>{tr("More workspaces")}</span><ChevronDown className={cn("h-4 w-4 transition-transform", isWorkspaceMenuOpen && "rotate-180")} /></button>{isWorkspaceMenuOpen && <div className="mt-1 space-y-1">{secondaryNavigation.map(item => { const Icon = item.icon; const active = workspace === item.id; return <button key={item.id} onClick={() => selectWorkspace(item.id)} className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors", active ? "bg-[#eaf5f7] text-[#17627d]" : "text-[#526b79] hover:bg-[#f0f5f6]")}><Icon className={cn("h-[17px] w-[17px]", active && "text-[#1d7891]")} />{tr(item.label)}</button>; })}</div>}</div></nav><div className="mt-7 rounded-xl border border-[#e1ebed] bg-[#f3f8f8] p-3"><div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-lg bg-[#dceff0] text-[#1c7381]"><Sparkles className="h-3.5 w-3.5" /></span><div><p className="text-xs font-bold text-[#315263]">{tr("Analyst review")}</p><p className="text-[10px] text-[#718995]">{tr("AI narratives remain reviewable")}</p></div></div></div><div className="mt-auto px-3 pt-8 text-[10px] leading-relaxed text-[#84949d]">{tr("DIVA is a decision-support demonstration. It does not represent authoritative hazard information.")}</div></aside>
      <main className="min-w-0 flex-1 p-3 pb-24 sm:p-4 sm:pb-24 lg:p-5 lg:pb-6">
        <div className="mx-auto max-w-[1660px]">{locationNotice && <div role="status" className="mb-3 flex items-center gap-2 rounded-xl border border-[#ead6a3] bg-[#fff8e7] px-3 py-2 text-[11px] font-medium text-[#795c16]"><CircleAlert className="h-4 w-4 shrink-0" />{locationNotice}</div>}
          {workspace === "dashboard" && indiaContextQuery.data && (
            <section
              data-testid="mobile-live-hero"
              className="mb-3.5 rounded-3xl bg-gradient-to-br from-[#113347] via-[#15455d] to-[#1a6277] p-4 text-white shadow-[0_14px_30px_rgba(16,52,72,0.22)] lg:hidden"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9ad8e6]">
                    {indiaContextQuery.data.location.address.district ?? trCategory(indiaContextQuery.data.location.category)} · {tr(indiaContextQuery.data.location.address.state ?? "India")}
                  </p>
                  <h2 className="mt-0.5 truncate text-lg font-extrabold tracking-tight">
                    {indiaContextQuery.data.location.name}
                  </h2>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide",
                    canonicalState.hazardTier === "RED"
                      ? "bg-[#ef4444] text-white"
                      : canonicalState.hazardTier === "ORANGE"
                      ? "bg-[#f97316] text-white"
                      : canonicalState.hazardTier === "GREEN"
                      ? "bg-[#22c55e] text-white"
                      : "bg-white/20 text-white"
                  )}
                >
                  {trTier(canonicalState.hazardTier)} {canonicalDecision ? `${canonicalDecision.hazardAssessment.compositeHazardScore}/100` : ""}
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-[#dceff4]">
                <span className="rounded-lg bg-white/12 px-2 py-1 font-semibold">
                  {canonicalDecision ? trHazard(canonicalDecision.hazardAssessment.primaryHazard) : indiaContextQuery.data.screening.riskLevel}
                </span>
                <span className="rounded-lg bg-white/12 px-2 py-1">
                  {indiaContextQuery.data.environment.temperatureC != null
                    ? `${Math.round(indiaContextQuery.data.environment.temperatureC)}°C`
                    : tr("Offline weather")}
                  {indiaContextQuery.data.environment.precipitationMm != null
                    ? ` · ${indiaContextQuery.data.environment.precipitationMm.toFixed(1)} mm`
                    : ""}
                </span>
                {canonicalDecision && (
                  <span className="rounded-lg bg-white/12 px-2 py-1">
                    {tr("Priority")}: {trTier(canonicalDecision.responsePriority.priorityLevel)}
                  </span>
                )}
              </div>

              <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => void checkUserLiveGpsAlerts(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[11px] font-bold text-[#143d52] shadow-sm"
                >
                  <Crosshair className="h-3.5 w-3.5 text-[#0f6b82]" />
                  <span>{isLocatingGps ? tr("Locating…") : tr("My GPS Alert")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectWorkspace("map")}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-[11px] font-semibold text-white"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>{tr("Full Map")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectWorkspace("notifications")}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-[11px] font-semibold text-white"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>{tr("Top 20 Alerts")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectWorkspace("capacity")}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-[11px] font-semibold text-white"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  <span>{tr("Shelters")}</span>
                </button>
              </div>
            </section>
          )}
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2 lg:mb-4 lg:gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1f788d]">{tr(workspaceSectionLabel(workspace))}</p><h1 className="mt-0.5 text-lg font-bold tracking-tight text-[#15384f] sm:text-2xl">{tr(workspaceTitle(workspace))}</h1></div><div className="flex items-center gap-2"><span className="hidden rounded-lg border border-[#dce8eb] bg-white px-2.5 py-1.5 text-[10px] font-medium text-[#748792] sm:inline-flex">{tr("Updated")} {language === "hi" ? "geoBoundaries ADM2 सीमा · जनगणना 2011" : language === "te" ? "geoBoundaries ADM2 సరిహద్దు · జనాభా లెక్కలు 2011" : mapData.updatedAt}</span>{workspace === "dashboard" && <Button variant="outline" onClick={() => setIsInsightsOpen(current => !current)} className={cn("h-8 rounded-xl border-[#d5e2e5] bg-white px-2.5 text-xs font-semibold text-[#36566a] lg:h-9 lg:px-3", isInsightsOpen && "bg-[#e9f5f6] text-[#146079]")}><SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" /> {isInsightsOpen ? tr("Hide insights") : tr("Show insights")}</Button>}<Button variant="outline" onClick={() => setIsFilterOpen(!isFilterOpen)} className={cn("h-8 rounded-xl border-[#d5e2e5] bg-white px-2.5 text-xs font-semibold text-[#36566a] lg:h-9 lg:px-3", isFilterOpen && "bg-[#e9f5f6] text-[#146079]")}><Filter className="mr-1.5 h-3.5 w-3.5" /> {tr("Filter areas")}</Button></div></div>
          {isFilterOpen && (indiaContextQuery.data ? (
            <section className="mb-4 grid gap-3 rounded-2xl border border-[#d7e4e7] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.05)] md:grid-cols-[1.2fr_1fr_1fr_auto]">
              <div>
                <p className="text-xs font-bold text-[#274d62]">{tr("Location decision context")} — {indiaContextQuery.data.location.name}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(["all", "redZones", "facilities", "routes", "exposedHabitations"] as const).map(layerKey => (
                    <button
                      key={layerKey}
                      onClick={() => layerKey === "all" ? setLayers(l => ({ ...l, redZones: true, facilities: true, routes: true, exposedHabitations: true })) : setLayers(l => ({ ...l, [layerKey]: !l[layerKey] }))}
                      className={cn("rounded-lg border px-2 py-1 text-[11px] font-medium", layerKey === "all" || layers[layerKey] ? "border-[#4a96a6] bg-[#e9f6f7] text-[#17647a]" : "border-[#e0e8eb] text-[#72838d]")}
                    >
                      {layerKey === "all" ? tr("Show All Layers") : layerKey === "redZones" ? tr("Hazard Zones") : layerKey === "facilities" ? tr("Shelters & Facilities") : layerKey === "routes" ? tr("Evacuation Routes") : tr("Exposed Habitations")}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-bold text-[#274d62]">{tr("State focus districts")}</p>
                <p className="mt-2 text-[11px] text-[#5c7480]">
                  {indiaContextQuery.data.stateConfig?.focusDistricts?.slice(0, 5).join(", ") || indiaContextQuery.data.location.address.state || "India"}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold text-[#274d62]">{tr("Mapped perimeter facilities")}</p>
                <p className="mt-2 text-[11px] font-semibold text-[#17627d]">
                  {indiaContextQuery.data.decision?.capacityAssessment.totalNearbyFacilities ?? indiaContextQuery.data.infrastructure.items.length} · {indiaContextQuery.data.decision?.capacityAssessment.eligibleRelocationShelters ?? 0} {tr("Eligible Shelters")}
                </p>
              </div>
              <div className="flex items-end"><Button onClick={() => setIsFilterOpen(false)} variant="outline" className="h-8 rounded-lg text-xs">{tr("Done")}</Button></div>
            </section>
          ) : (
            <section className="mb-4 grid gap-3 rounded-2xl border border-[#d7e4e7] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.05)] md:grid-cols-[1.35fr_1fr_1fr_auto]"><div><p className="text-xs font-bold text-[#274d62]">Hazard type</p><div className="mt-2 flex flex-wrap gap-1.5">{["Flood", "River Erosion", "Extreme Rainfall", "Landslide"].map(hazard => <button key={hazard} onClick={() => toggleArray(hazard, filters.hazards, hazards => setFilters(current => ({ ...current, hazards })))} className={cn("rounded-lg border px-2 py-1 text-[11px] font-medium", filters.hazards.includes(hazard) ? "border-[#4a96a6] bg-[#e9f6f7] text-[#17647a]" : "border-[#e0e8eb] text-[#72838d]")}>{hazard}</button>)}</div></div><div><p className="text-xs font-bold text-[#274d62]">Risk level</p><div className="mt-2 flex flex-wrap gap-1.5">{(["Critical", "High", "Moderate"] as RiskLevel[]).map(level => <button key={level} onClick={() => toggleArray(level, filters.riskLevels, riskLevels => setFilters(current => ({ ...current, riskLevels })))} className={cn("rounded-lg border px-2 py-1 text-[11px] font-medium", filters.riskLevels.includes(level) ? "border-[#e3ac9d] bg-[#fff2ed] text-[#a74322]" : "border-[#e0e8eb] text-[#72838d]")}>{level}</button>)}</div></div><div><p className="text-xs font-bold text-[#274d62]">Minimum population</p><Input type="number" min={0} value={filters.minimumPopulation || ""} onChange={event => setFilters(current => ({ ...current, minimumPopulation: Number(event.target.value) || 0 }))} placeholder="e.g. 5000" className="mt-2 h-8 rounded-lg text-xs" /></div><div className="flex items-end"><Button onClick={() => setFilters({ hazards: [], riskLevels: [], priority: [], minimumPopulation: 0, capacity: [] })} variant="outline" className="h-8 rounded-lg text-xs">Reset</Button></div><p className="md:col-span-4 text-[10px] text-[#768790]">{mappedAreas.length} assessment areas match the selected filters. These results are calculated through the typed demonstration API.</p></section>
          ))}
          <section data-diva-workspace={workspace} className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_338px]">
            <div className="relative min-w-0 overflow-hidden rounded-2xl border border-[#dbe6e9] bg-white shadow-[0_18px_40px_rgba(22,55,70,0.09)]">
              <div className="absolute left-3 right-3 top-3 z-30 max-w-[420px]"><IndiaLocationSearch onSelect={location => { setIndiaLocation(location); setLocationNotice(null); window.history.replaceState(null, "", buildIndiaLocationSearch(location, workspace)); }} /></div>
              <DivaMap data={divaMapData} selectedId={selectedId} onSelect={selectArea} layers={layers} opacity={opacity} baseStyle={baseStyle} className={workspace === "dashboard" ? "h-[280px] sm:h-[500px] lg:h-[590px]" : "h-[250px] sm:h-[410px] lg:h-[470px]"} />
              <div className="absolute left-3 top-16 z-20 flex flex-col gap-2"><Button variant="outline" size="sm" onClick={() => setIsLayerOpen(!isLayerOpen)} className="h-9 rounded-xl border-white/90 bg-white/95 px-3 text-xs font-semibold text-[#2e5367] shadow-md backdrop-blur"><Layers3 className="mr-1.5 h-3.5 w-3.5 text-[#1e7890]" /> Layers <ChevronDown className={cn("ml-1 h-3.5 w-3.5 transition-transform", isLayerOpen && "rotate-180")} /></Button>{isLayerOpen && <div className="max-h-[440px] w-[268px] overflow-y-auto rounded-xl border border-white/90 bg-white/95 p-3 shadow-xl backdrop-blur"><div className="flex items-center justify-between pb-2 border-b border-[#e7edef]"><p className="text-xs font-bold text-[#284b60]">Map layers</p><span className="rounded bg-[#e9f5f7] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#1d7084]">{indiaLocation.id === "india-overview" ? "India overview" : "India context"}</span></div><IndiaOverviewLayerControls layers={layers} onChange={(id, checked) => setLayers(current => ({ ...current, [id]: checked }))} /><div className="mt-3 border-t border-[#e7edef] pt-3"><p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-[#87959d]">Base style</p><div className="grid grid-cols-2 gap-1 rounded-lg bg-[#edf4f5] p-1"><button onClick={() => setBaseStyle("muted")} className={cn("rounded-md px-2 py-1 text-[10px] font-semibold", baseStyle === "muted" ? "bg-white text-[#1c6f85] shadow-sm" : "text-[#72848f]")}>Muted</button><button onClick={() => setBaseStyle("terrain")} className={cn("rounded-md px-2 py-1 text-[10px] font-semibold", baseStyle === "terrain" ? "bg-white text-[#1c6f85] shadow-sm" : "text-[#72848f]")}>Terrain</button></div><div className="mb-2 mt-3 flex items-center justify-between text-[10px] font-medium text-[#657883]"><span>Overlay opacity</span><span>{Math.round(opacity * 100)}%</span></div><Slider value={[opacity * 100]} min={25} max={100} step={5} onValueChange={values => setOpacity((values[0] ?? 90) / 100)} aria-label="Map overlay opacity" /></div></div>}</div>
              <div className="absolute bottom-3 left-3 z-10 hidden rounded-xl border border-white/90 bg-white/95 p-2.5 shadow-lg backdrop-blur sm:block"><p className="text-[9px] font-bold tracking-[0.1em] text-[#5f737e]">{layers.redZones ? "PS191 AREA CLASSIFICATION" : "ACTIVE LEGEND"}</p>{layers.redZones ? <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[10px] font-medium text-[#5c6e78]"><span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-[#c62828]" /> RED (Critical)</span><span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-[#e65100]" /> ORANGE (Attention required)</span><span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-[#2e7d32]" /> GREEN (Lower assessed concern)</span><span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full border border-[#8da2ac] bg-transparent" /> UNAVAILABLE</span>{layers.facilities && <span className="inline-flex items-center gap-1 border-l border-[#d0dbe0] pl-2"><i className="h-2.5 w-2.5 rounded-full bg-[#15803d]" /> Facilities (OSM)</span>}</div> : <div className="mt-1.5 flex items-center gap-2.5 text-[10px] font-medium text-[#5c6e78]"><span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#31825d]" /> Low</span><span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#d3a52d]" /> Moderate</span><span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#e66e2d]" /> High</span><span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#bd3034]" /> Critical</span></div>}</div>
            </div>
              {!mapLocationContext && <aside className="rounded-2xl border border-[#dbe6e9] bg-white shadow-[0_12px_30px_rgba(28,55,70,0.05)]"><div className="flex items-start justify-between border-b border-[#e7edef] p-4"><div><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#1e7890]">Selected assessment area</p><h2 className="mt-1 text-lg font-bold tracking-tight text-[#193d53]">{area.name}</h2><p className="mt-0.5 text-xs text-[#71828c]">{area.district} · {area.state}</p></div><Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-[#71828c]" aria-label="Close assessment panel"><X className="h-4 w-4" /></Button></div><div className="grid grid-cols-3 gap-px border-b border-[#e7edef] bg-[#e7edef]"><div className="bg-white px-3 py-3"><p className="text-[9px] font-bold uppercase text-[#819099]">Population</p><p className="mt-1 text-sm font-bold text-[#274b60]">{area.population.toLocaleString()}</p></div><div className="bg-white px-3 py-3"><p className="text-[9px] font-bold uppercase text-[#819099]">Risk</p><div className="mt-1"><RiskBadge level={analysis.riskLevel} className="px-1.5 py-0.5 text-[8px]" /></div></div><div className="bg-white px-3 py-3"><p className="text-[9px] font-bold uppercase text-[#819099]">Priority</p><div className="mt-1"><RiskBadge level={analysis.relocationPriority} className="px-1.5 py-0.5 text-[8px]" /></div></div></div><div className="p-4"><div className="mb-3 flex items-center justify-between"><p className="text-xs font-bold text-[#2a4c61]">Assessment snapshot</p><span className="rounded-md bg-[#eaf5f7] px-1.5 py-0.5 text-[9px] font-bold text-[#1c7084]">KERALA CONTEXT</span></div>{effectiveEnvironment && <div className="mb-3 rounded-xl border border-[#d9e8ea] bg-[#f4faf9] p-2.5"><p className="text-[9px] font-bold uppercase tracking-[.1em] text-[#2b7585]">{effectiveEnvironment.status}</p><p className="mt-1 text-[11px] font-semibold text-[#385a67]">{effectiveEnvironment.temperatureC ?? "—"}°C · {effectiveEnvironment.precipitationMm ?? "—"} mm current precipitation · US AQI {effectiveEnvironment.usAqi ?? "—"}</p><p className="mt-1 text-[9px] leading-relaxed text-[#758b94]">{effectiveEnvironment.source}</p></div>}<div className="space-y-1"><FactorBar label="Overall risk" score={analysis.overallRisk} description={`${area.primaryHazard} · analytical model`} /><FactorBar label="Hazard exposure" score={analysis.hazardExposure} description={effectiveEnvironment?.status === "LIVE MODELLED ENVIRONMENTAL CONTEXT" ? `Live environmental context available · not a hazard forecast` : `Environmental context unavailable; analytical hazard review only`} /><FactorBar label="Carrying capacity" score={analysis.carryingCapacityScore} description={`${analysis.capacityStatus} service readiness`} /></div><Button disabled={rerunAnalysis.isPending} onClick={() => rerunAnalysis.mutate({ id: area.id })} variant="outline" className="mt-3 h-8 w-full rounded-lg border-[#d5e6e8] bg-[#f9fcfc] text-[11px] font-semibold text-[#416979]">{rerunAnalysis.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />} Re-run deterministic analysis</Button><div className="mt-3 rounded-xl border border-[#dce8eb] bg-[#f4f9fa] p-3"><div className="flex items-start gap-2"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#1d7a8e]" /><div><p className="text-[11px] font-bold text-[#2b5062]">AI/ML decision-support narrative</p><p className="mt-1 text-[10px] leading-relaxed text-[#71848e]">Grounded only in the supplied analysis results. Every output remains pending analyst review.</p></div></div>{narrative && <div className="mt-2.5 border-t border-[#d9e7e9] pt-2.5"><p className="text-[11px] font-bold text-[#315263]">{narrative.headline}</p><p className="mt-1 text-[10px] leading-relaxed text-[#667b86]">{narrative.summary}</p><p className="mt-2 text-[9px] font-bold uppercase tracking-[0.1em] text-[#17718a]">Pending analyst review</p></div>}<Button disabled={generateNarrative.isPending} onClick={() => generateNarrative.mutate({ id: area.id })} variant="outline" className="mt-3 h-8 w-full rounded-lg border-[#bcd8dc] bg-white text-[11px] font-semibold text-[#1d7187]">{generateNarrative.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Bot className="mr-1.5 h-3.5 w-3.5" />}{narrative ? "Refresh narrative" : "Generate reviewed narrative"}</Button>{generateNarrative.error && <p className="mt-2 text-[10px] text-[#b03538]">Narrative generation is temporarily unavailable. The deterministic assessment remains available.</p>}</div><div className="mt-3 flex gap-2"><Button onClick={() => generateReport.mutate({ id: area.id, narrative })} disabled={generateReport.isPending} className="h-9 flex-1 rounded-xl bg-[#173d59] text-xs font-semibold text-white hover:bg-[#0d304a]">{generateReport.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Download className="mr-1.5 h-3.5 w-3.5" />} Generate report</Button><Button onClick={() => selectWorkspace("risk")} variant="outline" size="icon" className="h-9 w-9 rounded-xl border-[#d6e3e6]" aria-label="Open full assessment"><PanelRightOpen className="h-4 w-4" /></Button></div></div></aside>}
		          {indiaContextQuery.data && (workspace === "dashboard" ? (
                <IndiaContextSidebar context={indiaContextQuery.data} onOpenKeralaAssessment={() => selectWorkspace("risk")} />
              ) : (
                <WorkspaceFocusedSidebar
                  workspace={workspace}
                  context={indiaContextQuery.data}
                  whatIfParams={whatIfParams}
                  reportCount={reportsQuery.data?.length ?? 0}
                  notificationsCount={effectiveNotificationsFeed?.alerts.length ?? 0}
                  isReportPending={generateSelectedLocationReport.isPending}
                  onNavigate={selectWorkspace}
                  onSelectLocation={loc => {
                    setIndiaLocation(loc);
                    setLocationNotice(null);
                    window.history.replaceState(null, "", buildIndiaLocationSearch(loc, workspace));
                  }}
                  onGenerateSelectedReport={() => generateSelectedLocationReport.mutate(indiaContextQuery.data!)}
                />
              ))}
	          </section>
          {workspace === "dashboard" && latestGeneratedAlert && (
            <div data-testid="active-notification-banner" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#fecaca] bg-[#fff5f5] px-4 py-3 shadow-sm">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#991b1b]">
                  {tr("Active Notification Synced to Dashboard")} · #{latestGeneratedAlert.rank} {latestGeneratedAlert.placeDetails.district}, {tr(latestGeneratedAlert.placeDetails.state)}
                </p>
                <p className="mt-0.5 text-xs font-bold text-[#15384f]">
                  {latestGeneratedAlert.placeDetails.name} · {trTier(latestGeneratedAlert.hazardTier)} ({latestGeneratedAlert.severityScore}/100) · {trHazard(latestGeneratedAlert.primaryHazard)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#6d3232]">{tr("Reason:")} {latestGeneratedAlert.reason}</p>
                <p className="mt-0.5 text-[11px] font-semibold text-[#175567]">{tr("Evacuation Plan")}: {latestGeneratedAlert.evacuationPlan.actionSummary}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => selectWorkspace("notifications")} className="h-8 border-[#fca5a5] bg-white text-xs font-semibold text-[#991b1b] hover:bg-[#fef2f2]">
                  {tr("Notification")}
                </Button>
                <Button type="button" size="icon" variant="ghost" onClick={() => setLatestGeneratedAlert(null)} className="h-8 w-8 text-[#991b1b]" aria-label="Dismiss alert banner">
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
          {workspace === "dashboard" && indiaContextQuery.data && (
            <div className="mt-3">
              <button
                type="button"
                id="location-context-toggle"
                aria-expanded={isContextOpen}
                aria-controls="location-context-panel"
                onClick={() => setIsContextOpen(prev => !prev)}
                className="flex w-full items-center justify-between rounded-xl border border-[#c9dfe5] bg-white px-4 py-3 text-left shadow-sm transition hover:bg-[#f4fafb]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#e4f3f6] text-[#1d7a8e]">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1d4f63]">
                      {tr("Location Decision Context")}
                      {(canonicalDecision || indiaContextQuery.data.redZone) && (
                        <span className={cn("ml-2 rounded-full border px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide", canonicalTierBadgeClass(canonicalState.hazardTier))}>
                          {trTier(canonicalState.hazardTier)}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-[#6e8b97]">
                      {indiaContextQuery.data.location.name} · {trCategory(indiaContextQuery.data.location.category)} · {canonicalDecision ? `${trHazard(canonicalState.primaryHazard)} · ${tr("Priority")}: ${canonicalState.priorityScoreText}` : `${tr("Risk level")}: ${indiaContextQuery.data.screening.riskLevel}`}
                    </p>
                  </div>
                </div>
                <ChevronDown className={cn("ml-3 h-4 w-4 shrink-0 text-[#5a8496] transition-transform duration-200", isContextOpen && "rotate-180")} />
              </button>
              {isContextOpen && (
                <div id="location-context-panel" className="mt-1 overflow-hidden rounded-xl border border-[#c9dfe5] shadow-sm">
                  <IndiaLocationSummaryStrip context={indiaContextQuery.data} />
                </div>
              )}
            </div>
          )}
          {workspace === "dashboard" && indiaLocation.id === "india-assam" && <><AssamStateProfile /><AssamDisasterHistory /></>}
          {indiaContextRequest.isError && !mapLocationContext && (
            <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f5c2c7] bg-[#fff5f5] p-4 text-xs text-[#842029]">
              <span>{tr("Selected-location context could not be refreshed right now.")}</span>
              <Button type="button" size="sm" variant="outline" onClick={() => indiaContextRequest.refetch()} className="h-8 border-[#f5c2c7] bg-white text-xs font-semibold text-[#842029]">
                {tr("Retry location sync")}
              </Button>
            </div>
          )}
          {workspace === "dashboard" && <section className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">{canonicalDecision ? (
            <>
              <MetricCard
                label={tr("Hazard classification")}
                value={`${trTier(canonicalDecision.hazardAssessment.tier)} (${canonicalDecision.hazardAssessment.compositeHazardScore}/100)`}
                detail={`${trHazard(canonicalDecision.hazardAssessment.primaryHazard)}`}
                icon={ShieldAlert}
                accent={canonicalDecision.hazardAssessment.tier === "RED" ? "red" : canonicalDecision.hazardAssessment.tier === "ORANGE" ? "orange" : canonicalDecision.hazardAssessment.tier === "GREEN" ? "teal" : "blue"}
              />
              <MetricCard
                label={tr("Relocation priority")}
                value={canonicalDecision.responsePriority.priorityLevel === "UNKNOWN" ? `${trTier("UNKNOWN")} (${canonicalDecision.responsePriority.priorityScore}/100)` : `${trTier(canonicalDecision.responsePriority.priorityLevel)} (${canonicalDecision.responsePriority.priorityScore}/100)`}
                detail={`${tr("Decision Confidence")}: ${canonicalDecision.confidence.level}`}
                icon={CircleAlert}
                accent={canonicalDecision.responsePriority.priorityLevel === "HIGH" ? "red" : canonicalDecision.responsePriority.priorityLevel === "MEDIUM" ? "orange" : canonicalDecision.responsePriority.priorityLevel === "LOW" ? "teal" : "blue"}
              />
              <MetricCard
                label={tr("Exposed population")}
                value={canonicalDecision.exposureAssessment.exposedPopulationEstimate != null ? canonicalDecision.exposureAssessment.exposedPopulationEstimate.toLocaleString(numLocale) : tr("Unavailable")}
                detail={`${canonicalDecision.exposureAssessment.exposedHabitationsCount} ${tr("Exposed Habitations")}`}
                icon={Users}
                accent="teal"
              />
              <MetricCard
                label={tr("Carrying capacity")}
                value={
                  canonicalDecision.capacityAssessment.capacityVerified
                    ? `${canonicalDecision.capacityAssessment.availableCapacity?.toLocaleString(numLocale)}`
                    : canonicalState.isGreenBaseline
                    ? tr("0 Required (GREEN)")
                    : `${canonicalDecision.capacityAssessment.eligibleRelocationShelters} ${tr("Eligible Shelters")}`
                }
                detail={
                  canonicalDecision.capacityAssessment.capacityVerified
                    ? `${canonicalDecision.capacityAssessment.eligibleRelocationShelters} ${tr("Eligible Shelters")}`
                    : canonicalState.isGreenBaseline
                    ? `${canonicalDecision.capacityAssessment.eligibleRelocationShelters} ${tr("Eligible Shelters")}`
                    : `${canonicalDecision.capacityAssessment.hospitalsExcludedFromShelters} ${tr("Hospitals Excluded")} · ${tr("Audit Pending")}`
                }
                icon={Building2}
              />
            </>
          ) : (
            <><MetricCard label="Assessment areas" value={effectiveDashboardData.totals.habitations.toLocaleString()} detail="Within current demonstration extent" icon={MapPin} /><MetricCard label="Critical areas" value={effectiveDashboardData.totals.Critical.toLocaleString()} detail="Highest analytical risk class" icon={ShieldAlert} accent="red" /><MetricCard label="High-priority actions" value={effectiveDashboardData.totals.immediate.toLocaleString()} detail="Immediate relocation assessment" icon={CircleAlert} accent="orange" /><MetricCard label="Population exposed" value={formatHumanPopulation(effectiveDashboardData.totals.population)} detail="Scenario population across areas" icon={Users} accent="teal" /></>
          )}</section>}
          {workspace === "dashboard" && isInsightsOpen && (
            locationInsights && indiaContextQuery.data ? (
              <section data-testid="dashboard-location-insights" className="mt-4 grid gap-4 xl:grid-cols-[1.1fr_1fr_1fr]">
                <div className="rounded-2xl border border-[#dbe6e9] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.04)]">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs font-bold text-[#284b60]">{language === "hi" ? "आपदा क्षेत्र प्रोफ़ाइल" : language === "te" ? "విపత్తు విభాగాల ప్రొఫైల్" : "Hazard domain profile"} — {indiaContextQuery.data.location.name}</p>
                      <p className="mt-1 text-[10px] text-[#7c8b93]">{tr("Assessed multi-hazard severity across 5 domains")}</p>
                    </div>
                    <SlidersHorizontal className="h-4 w-4 text-[#7c909a]" />
                  </div>
                  <div className="mt-3 h-[174px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={locationInsights.hazardDomains} dataKey="value" nameKey="name" innerRadius={43} outerRadius={66} paddingAngle={3}>
                          {locationInsights.hazardDomains.map(entry => <Cell key={entry.name} fill={entry.color} />)}
                        </Pie>
                        <Tooltip formatter={(value: number) => [`${value}/100`, tr("Hazard")]} contentStyle={{ borderRadius: 10, border: "1px solid #e0e8eb", fontSize: 11 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid grid-cols-5 gap-1 text-center">
                    {locationInsights.hazardDomains.map(item => (
                      <div key={item.name}>
                        <span className="mx-auto block h-1.5 w-1.5 rounded-full" style={{ background: item.color }} />
                        <p className="mt-1 text-[10px] font-semibold text-[#536a77]">{item.value}</p>
                        <p className="text-[9px] text-[#89969d]">{item.name}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#dbe6e9] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.04)]">
                  <div>
                    <p className="text-xs font-bold text-[#284b60]">{language === "hi" ? "प्राथमिकता कारक" : language === "te" ? "ప్రాధాన్యత కారకాలు" : "Priority drivers"} — {indiaContextQuery.data.location.name}</p>
                    <p className="mt-1 text-[10px] text-[#7c8b93]">{tr("5-component canonical decision breakdown (%)")}</p>
                  </div>
                  <div className="mt-4 h-[205px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={locationInsights.priorityDrivers} layout="vertical" margin={{ left: 0, right: 8 }}>
                        <XAxis type="number" hide domain={[0, 100]} />
                        <YAxis type="category" dataKey="name" width={78} tick={{ fontSize: 10, fill: "#6f818b" }} axisLine={false} tickLine={false} />
                        <Tooltip cursor={{ fill: "#f2f7f8" }} formatter={(value: number) => [`${value}%`, tr("Priority")]} contentStyle={{ borderRadius: 10, border: "1px solid #e0e8eb", fontSize: 11 }} />
                        <Bar dataKey="score" radius={[0, 5, 5, 0]} fill="#1d788d" barSize={13} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="rounded-2xl border border-[#dbe6e9] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.04)]">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs font-bold text-[#284b60]">{language === "hi" ? "7-दिवसीय वर्षा अनुमान" : language === "te" ? "7-రోజుల వర్షపాత అంచనా" : "7-day rain outlook"} — {indiaContextQuery.data.location.name}</p>
                      <p className="mt-1 text-[10px] text-[#7c8b93]">{tr("Precipitation probability (%) for selected coordinates")}</p>
                    </div>
                    <CloudRain className="h-4 w-4 text-[#438ea0]" />
                  </div>
                  <div className="mt-4 h-[181px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={locationInsights.forecastTrend.length ? locationInsights.forecastTrend : [{ name: "Now", risk: indiaContextQuery.data.screening.riskScore ?? 0 }]}>
                        <defs>
                          <linearGradient id="riskFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#6cb6c4" stopOpacity={0.44} />
                            <stop offset="100%" stopColor="#6cb6c4" stopOpacity={0.03} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#748791" }} />
                        <YAxis hide domain={[0, 100]} />
                        <Tooltip formatter={(value: number) => [`${value}%`, "Rain prob."]} contentStyle={{ borderRadius: 10, border: "1px solid #e0e8eb", fontSize: 11 }} />
                        <Area type="monotone" dataKey="risk" stroke="#267e93" strokeWidth={2} fill="url(#riskFill)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
            ) : (
              <section className="mt-4 grid gap-4 xl:grid-cols-[1.1fr_1fr_1fr]"><div className="rounded-2xl border border-[#dbe6e9] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.04)]"><div className="flex items-start justify-between"><div><p className="text-xs font-bold text-[#284b60]">Risk distribution</p><p className="mt-1 text-[10px] text-[#7c8b93]">Scenario classification across assessment areas</p></div><SlidersHorizontal className="h-4 w-4 text-[#7c909a]" /></div><div className="mt-3 h-[174px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={riskDistribution} dataKey="value" nameKey="name" innerRadius={43} outerRadius={66} paddingAngle={3}>{riskDistribution.map(entry => <Cell key={entry.name} fill={entry.color} />)}</Pie><Tooltip formatter={(value: number) => [`${value} areas`, "Count"]} contentStyle={{ borderRadius: 10, border: "1px solid #e0e8eb", fontSize: 11 }} /></PieChart></ResponsiveContainer></div><div className="grid grid-cols-4 gap-1 text-center">{riskDistribution.map(item => <div key={item.name}><span className="mx-auto block h-1.5 w-1.5 rounded-full" style={{ background: item.color }} /><p className="mt-1 text-[10px] font-semibold text-[#536a77]">{item.value}</p><p className="text-[9px] text-[#89969d]">{item.name}</p></div>)}</div></div><div className="rounded-2xl border border-[#dbe6e9] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.04)]"><div><p className="text-xs font-bold text-[#284b60]">Priority comparison</p><p className="mt-1 text-[10px] text-[#7c8b93]">Highest-ranked areas by relocation score</p></div><div className="mt-4 h-[205px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={effectiveDashboardData.ranked.slice(0, 5).map(item => ({ name: item.area.name.split(" ")[0], score: item.analysis.relocationScore }))} layout="vertical" margin={{ left: 0, right: 8 }}><XAxis type="number" hide domain={[0, 100]} /><YAxis type="category" dataKey="name" width={78} tick={{ fontSize: 10, fill: "#6f818b" }} axisLine={false} tickLine={false} /><Tooltip cursor={{ fill: "#f2f7f8" }} contentStyle={{ borderRadius: 10, border: "1px solid #e0e8eb", fontSize: 11 }} /><Bar dataKey="score" radius={[0, 5, 5, 0]} fill="#1d788d" barSize={13} /></BarChart></ResponsiveContainer></div></div><div className="rounded-2xl border border-[#dbe6e9] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.04)]"><div className="flex items-start justify-between"><div><p className="text-xs font-bold text-[#284b60]">Environmental context</p><p className="mt-1 text-[10px] text-[#7c8b93]">Risk trend across selected priority subset</p></div><CloudRain className="h-4 w-4 text-[#438ea0]" /></div><div className="mt-4 h-[181px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trendData}><defs><linearGradient id="riskFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6cb6c4" stopOpacity={0.44} /><stop offset="100%" stopColor="#6cb6c4" stopOpacity={0.03} /></linearGradient></defs><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#748791" }} /><YAxis hide domain={[0, 100]} /><Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e0e8eb", fontSize: 11 }} /><Area type="monotone" dataKey="risk" stroke="#267e93" strokeWidth={2} fill="url(#riskFill)" /></AreaChart></ResponsiveContainer></div></div></section>
            )
          )}
          {workspace === "dataset" && (
            <div data-testid="workspace-dataset-main" className="mt-4 space-y-4">
              {indiaContextQuery.data && <WorkspaceDatasetCoverageHeader context={indiaContextQuery.data} />}
              <HistoricalLab key="dataset" initialView="dataset" hideHeaderSwitcher selectedContext={indiaContextQuery.data} />
            </div>
          )}
          {workspace === "replay" && (
            <div data-testid="workspace-replay-main" className="mt-4 space-y-4">
              {indiaContextQuery.data && <WorkspaceHistoricalCatalogSection context={indiaContextQuery.data} />}
              <HistoricalLab key="replay" initialView="replay" hideHeaderSwitcher selectedContext={indiaContextQuery.data} />
            </div>
          )}
          {workspace === "whatif" && (
            <div data-testid="workspace-whatif-main" className="mt-4 space-y-4">
              {indiaContextQuery.data && (
                <WorkspaceScenarioStressSimulator
                  context={indiaContextQuery.data}
                  params={whatIfParams}
                  onChange={setWhatIfParams}
                  onReset={() => setWhatIfParams(DEFAULT_WHATIF_PARAMS)}
                />
              )}
              <HistoricalLab
                key="whatif"
                initialView="whatif"
                hideHeaderSwitcher
                selectedContext={indiaContextQuery.data}
                externalParameters={whatIfParams}
                onExternalParametersChange={setWhatIfParams}
              />
            </div>
          )}
          {workspace === "cases" && (
            <div data-testid="workspace-cases-main" className="mt-4 space-y-4">
              <WorkspaceCaseStudiesGallery
                activeLocation={indiaLocation}
                context={indiaContextQuery.data}
                onSelectLocation={loc => {
                  setIndiaLocation(loc);
                  setLocationNotice(null);
                  window.history.replaceState(null, "", buildIndiaLocationSearch(loc, "cases"));
                }}
              />
              <HistoricalLab key="cases" initialView="cases" hideHeaderSwitcher selectedContext={indiaContextQuery.data} />
            </div>
          )}
          {workspace === "notifications" && (
            <div data-testid="workspace-notifications-main" className="mt-4">
              <NotificationsWorkspace
                feed={effectiveNotificationsFeed}
                isLoading={!effectiveNotificationsFeed && notificationsQuery.isLoading}
                isRefreshing={refreshNotifications.isPending || isRefreshingStandaloneFeed}
                isGenerating={generateLocationNotification.isPending || isGeneratingStandaloneAlert}
                isCheckingLiveLocation={isLocatingGps || checkLiveCoordsAlert.isPending}
                isOnline={isOnline}
                canInstallApp={Boolean(installPromptEvent)}
                liveLocationAlert={liveLocationAlert}
                liveLocationError={liveLocationError}
                activeLocation={indiaLocation}
                latestGeneratedAlert={latestGeneratedAlert}
                onRefreshFeed={() => void handleRefreshNotificationsFeed()}
                onGenerateCurrentLocationAlert={() => void handleGenerateCurrentLocationAlert()}
                onCheckLiveLocation={() => void checkUserLiveGpsAlerts(true)}
                onInstallApp={() => void triggerInstallApp()}
                onSelectNotification={syncAlertToDashboard}
              />
            </div>
          )}
          {(workspace === "risk" || workspace === "capacity" || workspace === "relocation" || (workspace === "dashboard" && !indiaContextQuery.data)) && (
            <section className="mt-4 rounded-2xl border border-[#dbe6e9] bg-white shadow-[0_12px_30px_rgba(28,55,70,0.04)]"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e7edef] p-4"><div><p className="text-sm font-bold text-[#284b60]">{workspace === "capacity" ? (indiaContextQuery.data ? `Candidate site capacity — ${indiaContextQuery.data.location.name} (${indiaContextQuery.data.location.address?.state ?? "India"})` : "Candidate site capacity") : workspace === "risk" ? (indiaContextQuery.data ? `Hazard & Red-Zone Engine — ${indiaContextQuery.data.location.name}` : "Hazard & Red-Zone Engine") : workspace === "relocation" ? (indiaContextQuery.data ? `Relocation planning — ${indiaContextQuery.data.location.name}` : "Relocation recommendation queue") : "Priority assessment queue"}</p><p className="mt-0.5 text-[10px] text-[#7c8b93]">{indiaContextQuery.data ? `Data status: PS191 CANONICAL ENGINE · ${indiaContextQuery.data.evidenceCoverage?.label ?? "Live context"} · Updated: ${indiaContextQuery.data.environment.observedAt ?? "Live"}` : `Data status: DEMO DATA · Source: DIVA scenario dataset · Updated: ${effectiveDashboardData.updatedAt}`}</p></div></div>{workspace === "risk" && indiaContextQuery.data ? <SelectedLocationHazardDecisionPanel context={indiaContextQuery.data} /> : workspace === "relocation" && indiaContextQuery.data ? <SelectedLocationRelocationPanel context={indiaContextQuery.data} /> : workspace === "capacity" ? (indiaContextQuery.data ? <SelectedLocationCandidateCapacityTable context={indiaContextQuery.data} /> : <div className="divide-y divide-[#edf1f2]">{analysis.candidateSites.map((site) => <div key={site.id} className="grid gap-3 px-4 py-3.5 md:grid-cols-[1.3fr_.8fr_.8fr_.8fr_1.3fr]"><div><p className="text-sm font-semibold text-[#294c60]">{site.name}</p><p className="mt-0.5 text-[10px] text-[#7c8d96]">{site.constraints.join(" · ")}</p></div><div><p className="text-[9px] font-bold uppercase text-[#89979e]">Available capacity</p><p className="mt-0.5 text-xs font-bold text-[#365569]">{site.availableCapacity.toLocaleString()} / {site.capacity.toLocaleString()}</p></div><div><p className="text-[9px] font-bold uppercase text-[#89979e]">Service access</p><p className="mt-0.5 text-xs font-bold text-[#365569]">{site.serviceAccess}/100</p></div><div><p className="text-[9px] font-bold uppercase text-[#89979e]">Suitability</p><p className="mt-0.5 text-xs font-bold text-[#365569]">{site.suitability}/100</p></div><div className="flex items-center justify-between gap-3"><p className="text-xs text-[#657a85]">{site.recommendation}</p><span className="rounded-full bg-[#e7f3f2] px-2 py-1 text-xs font-bold text-[#207468]">{site.score}</span></div></div>)}</div>) : <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left"><thead className="bg-[#f7fafb]"><tr className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#82919b]"><th className="px-4 py-3">Assessment area</th><th className="px-4 py-3">Risk</th><th className="px-4 py-3">Population</th><th className="px-4 py-3">Primary driver</th><th className="px-4 py-3">Capacity</th><th className="px-4 py-3">Relocation</th><th className="px-4 py-3" /></tr></thead><tbody>{effectiveDashboardData.ranked.slice(0, 6).map(item => <tr key={item.area.id} className="border-t border-[#edf1f2] text-xs transition-colors hover:bg-[#f7fbfb]"><td className="px-4 py-3"><button onClick={() => selectArea(item.area.id)} className="font-semibold text-[#2c6076] hover:underline">{item.area.name}</button><p className="mt-0.5 text-[10px] text-[#7c8d96]">{item.area.district}</p></td><td className="px-4 py-3"><RiskBadge level={item.analysis.riskLevel} /></td><td className="px-4 py-3 font-semibold text-[#405d6d]">{item.area.population.toLocaleString()}</td><td className="px-4 py-3 text-[#667b86]">{item.analysis.riskFactors[0]?.label}</td><td className="px-4 py-3"><span className="font-semibold text-[#405d6d]">{item.analysis.carryingCapacityScore}</span><span className="text-[#87979e]"> / 100</span></td><td className="px-4 py-3"><RiskBadge level={item.analysis.relocationPriority} /></td><td className="px-4 py-3"><Button onClick={() => selectArea(item.area.id)} variant="ghost" size="icon" className="h-7 w-7 rounded-lg"><ChevronDown className="h-3.5 w-3.5 -rotate-90" /></Button></td></tr>)}</tbody></table></div>}</section>
          )}
        </div>
        {workspace === "reports" && indiaContextQuery.data && <div className="mx-auto mt-4 max-w-[1660px]"><SelectedLocationReportAction context={indiaContextQuery.data} isPending={generateSelectedLocationReport.isPending} onDownload={() => generateSelectedLocationReport.mutate(indiaContextQuery.data!)} /></div>}
        {workspace === "reports" && <section className="mx-auto mt-4 max-w-[1660px] rounded-2xl border border-[#dbe6e9] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.04)]"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-bold text-[#284b60]">{tr("Persistent PDF archive")}{indiaContextQuery.data ? ` — ${indiaContextQuery.data.location.name}` : ""}</p><p className="mt-0.5 text-[10px] text-[#7c8b93]">{language === "hi" ? "ऑब्जेक्ट स्टोरेज से मूल्यांकन और ऐतिहासिक PDF डाउनलोड करें।" : language === "te" ? "అంచనా మరియు చారిత్రక PDF నివేదికలను ఇక్కడ నుండి డౌన్‌లోడ్ చేయండి." : `Assessment and historical PDFs matching ${indiaContextQuery.data?.location.name ?? "the selected region"} are prioritized first.`}</p></div><div><input ref={artifactInputRef} className="hidden" type="file" accept=".geojson,.json,.csv,.zip,.pdf" onChange={event => handleArtifact(event.target.files?.[0])} /><Button onClick={() => artifactInputRef.current?.click()} disabled={uploadArtifact.isPending} variant="outline" className="h-8 rounded-lg border-[#d5e3e6] text-xs text-[#2c5d73]">{uploadArtifact.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-1.5 h-3.5 w-3.5" />} {tr("Add source artifact")}</Button></div></div><ReportArchiveList reports={[...(reportsQuery.data ?? [])].sort((a, b) => { const needle = (indiaContextQuery.data?.location.name ?? "").toLowerCase(); if (!needle) return 0; const am = a.title.toLowerCase().includes(needle) ? 1 : 0; const bm = b.title.toLowerCase().includes(needle) ? 1 : 0; return bm - am; }).map(report => ({ ...report, createdAt: report.createdAt, kind: report.kind, storageUrl: report.storageUrl, riskLevel: report.riskLevel }))} /></section>}
        {indiaContextQuery.data && workspace === "dashboard" && <div className="mx-auto mt-4 max-w-[1660px]"><SelectedLocationForecast context={indiaContextQuery.data!} /><SelectedLocationReportAction context={indiaContextQuery.data!} isPending={generateSelectedLocationReport.isPending} onDownload={() => generateSelectedLocationReport.mutate(indiaContextQuery.data!)} />{generateSelectedLocationReport.error && <p role="status" className="mt-2 text-[10px] font-medium text-[#b03538]">The selected-area PDF could not be created. The on-screen location context remains available.</p>}<button type="button" onClick={() => setIsLocationDetailsOpen(current => !current)} aria-expanded={isLocationDetailsOpen} className="mt-3 flex w-full items-center justify-between rounded-xl border border-[#d8e7e9] bg-white px-4 py-3 text-left text-xs font-semibold text-[#31596c] shadow-sm hover:bg-[#f7fbfb]"><span>{tr(locationDetailsToggleLabel(isLocationDetailsOpen))}<span className="ml-2 font-normal text-[#83939b]">{tr("Location decision context, metrics, infrastructure, and comparison row")}</span></span><ChevronDown className={cn("h-4 w-4 transition-transform", isLocationDetailsOpen && "rotate-180")} /></button>{isLocationDetailsOpen && <SelectedLocationForecastDetails context={indiaContextQuery.data!} />}</div>}
      </main>
    </div>

    {/* ResQ Emergency SOS Modal */}
    <SosModal
      isOpen={isSosOpen}
      onClose={() => setIsSosOpen(false)}
      defaultLocation={indiaLocation ? {
        latitude: indiaLocation.latitude,
        longitude: indiaLocation.longitude,
        name: indiaLocation.name,
        district: indiaLocation.address?.district ?? indiaLocation.address?.city,
        state: indiaLocation.address?.state,
      } : undefined}
    />

    {/* Responder Emergency Dispatch Log Drawer */}
    <SosResponderDrawer
      isOpen={isResponderDrawerOpen}
      onClose={() => setIsResponderDrawerOpen(false)}
    />

    {/* ResQ Grounded AI Assistant */}
    <ResqAiAssistant
      isOpen={isAiAssistantOpen}
      onClose={() => setIsAiAssistantOpen(false)}
      context={indiaContextQuery.data}
      selectedLocation={indiaLocation}
    />

    {/* Akashvani Mobile App Download / Install Modal */}
    {isInstallGuideOpen && (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      >
        <div className="w-full max-w-md rounded-2xl border border-[#cde0e4] bg-white p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <img src="/resq-logo.png" alt="Akashvani Logo" className="h-12 w-12 rounded-xl border border-[#dce8eb] object-contain p-1" />
              <div>
                <h2 className="text-base font-bold text-[#15384f]">Akashvani — Mobile App</h2>
                <p className="text-xs text-[#5d7782]">Offline-ready PWA + Android APK project</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsInstallGuideOpen(false)}
              className="rounded-lg p-1 text-[#68808a] hover:bg-[#f1f6f7]"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#334f5d]">
            <p className="rounded-xl border border-[#dcebef] bg-[#f4fafb] p-3">
              <strong>Android Chrome / Edge:</strong> Open this URL in Chrome on your phone, tap the menu (⋮) → <strong>"Install app"</strong> or <strong>"Add to Home screen"</strong>. The app installs as <strong>Akashvani</strong> with offline caching and live GPS notifications.
            </p>
            <p className="rounded-xl border border-[#dcebef] bg-[#f4fafb] p-3">
              <strong>iPhone / iPad Safari:</strong> Tap the <strong>Share</strong> icon → <strong>"Add to Home Screen"</strong> to install <strong>Akashvani</strong> directly on your home screen.
            </p>
            <p className="rounded-xl border border-[#d6ece5] bg-[#f3fbf8] p-3">
              <strong>Android APK Build:</strong> This repository also includes <code>capacitor.config.ts</code> and <code>.github/workflows/build-android-apk.yml</code> for building a downloadable <strong>Akashvani.apk</strong> automatically.
            </p>
          </div>
          <div className="mt-4 flex justify-end">
            <Button type="button" size="sm" onClick={() => setIsInstallGuideOpen(false)} className="h-8 rounded-lg bg-[#173d59] text-xs font-semibold text-white">
              Done
            </Button>
          </div>
        </div>
      </div>
    )}
    <MobileBottomNav
      activeWorkspace={workspace}
      notificationsCount={effectiveNotificationsFeed?.alerts.length ?? 0}
      tone="light"
      onSelectWorkspace={selectWorkspace}
      onOpenMore={() => setIsMobileNavOpen(true)}
    />
  </div>;
}
