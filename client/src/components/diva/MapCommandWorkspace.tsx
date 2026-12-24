import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import type { AssessmentAnalysis, AssessmentArea } from "@shared/diva";
import type { IndiaLocation, IndiaLocationContext } from "@shared/india";
import { ArrowRight, Bot, Building2, Check, ChevronDown, CircleAlert, CloudSun, Crosshair, Download, Expand, Layers3, Loader2, MapPin, Menu, Minus, MoreHorizontal, PanelRightOpen, Plus, Radio, RotateCcw, ShieldAlert, Sparkles, Users, Wind, X } from "lucide-react";
import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { DivaMap, type MapData } from "./DivaMap";
import { IndiaLocationSearch } from "./IndiaLocationSearch";
import { buildLocationPlanningCorridor, buildRelocationRoute, buildSelectedLocationSummary, formatMapMetric, getRecommendedSite, mapRiskColor } from "./mapCommandUi";
import { PS191DecisionPanel } from "./PS191DecisionPanel";
import { lookupRealDistrict } from "./SelectedLocationDecisionPanels";
import { formatHazardLabel, resolveCanonicalDecisionState } from "./canonicalDecisionUi";
import { IndiaOverviewLayerControls } from "./IndiaOverviewLayerControls";
import { VERIFIED_ROAD_CORRIDORS } from "@shared/verifiedRoadCorridors";
import { LanguageSelector } from "@/components/LanguageSelector";
import { useLanguage } from "@/contexts/LanguageContext";
import { SosModal } from "./SosModal";
import { SosResponderDrawer } from "./SosResponderDrawer";
import { ResqAiAssistant } from "./ResqAiAssistant";
import type { WorkspaceId } from "@/pages/homeUi";
import { LocationConsistencyDiagnostics } from "./LocationConsistencyDiagnostics";
import { MobileBottomNav } from "./MobileBottomNav";

function PanelHeading({ icon: Icon, children }: { icon: typeof MapPin; children: string }) {
  return <div className="flex items-center gap-2 text-[12px] font-semibold text-[#f0f6f3]"><Icon className="h-4 w-4 text-[#d9e7ec]" />{children}</div>;
}

function MetricRow({ icon: Icon, label, value, tone = "neutral" }: { icon: typeof Users; label: string; value: string; tone?: "neutral" | "red" | "orange" | "green" }) {
  const colors = { neutral: "text-[#e9f2f2]", red: "text-[#ff5b63]", orange: "text-[#ff9b2f]", green: "text-[#65d378]" };
  return <div className="flex items-center justify-between gap-3 border-b border-[#1f3741] py-3 last:border-b-0"><span className="flex items-center gap-2 text-[12px] text-[#b6c8cd]"><Icon className={cn("h-4 w-4", tone === "red" ? "text-[#f2434e]" : tone === "orange" ? "text-[#e98b24]" : tone === "green" ? "text-[#5ccc70]" : "text-[#b6c8cd]")} />{label}</span><strong className={cn("text-[13px] font-semibold", colors[tone])}>{value}</strong></div>;
}

export function MapCommandWorkspace({ data, selectedId, area, analysis, indiaLocation, indiaContext, locationNotice, layers, opacity, baseStyle, isReportPending, onSelectArea, onSelectLocation, onLayerChange, onOpacityChange, onBaseStyleChange, onOpenDashboard, onOpenRelocation, onGenerateReport, onSelectWorkspace }: { data: MapData; selectedId: string; area: AssessmentArea; analysis: AssessmentAnalysis; indiaLocation: IndiaLocation; indiaContext?: IndiaLocationContext; locationNotice?: string | null; layers: Record<string, boolean>; opacity: number; baseStyle: "muted" | "terrain"; isReportPending?: boolean; onSelectArea: (id: string) => void; onSelectLocation: (location: IndiaLocation) => void; onLayerChange: (id: string, enabled: boolean) => void; onOpacityChange: (value: number) => void; onBaseStyleChange: (value: "muted" | "terrain") => void; onOpenDashboard: () => void; onOpenRelocation: () => void; onGenerateReport: () => void; onSelectWorkspace?: (workspace: WorkspaceId) => void }) {
  const { t, tr, trHazard, trRole, trSuitability, trTier, trCategory } = useLanguage();
  const [isLegendOpen, setIsLegendOpen] = useState(false);
  const [isLayersOpen, setIsLayersOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSosOpen, setIsSosOpen] = useState(false);
  const [isResponderDrawerOpen, setIsResponderDrawerOpen] = useState(false);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);

  const selectedContext = indiaContext;
  const canonicalState = resolveCanonicalDecisionState(selectedContext);
  const selectedLocation = selectedContext?.location ?? indiaLocation;
  const selectedSummary = selectedContext ? buildSelectedLocationSummary(selectedContext) : null;
  const isSearchContext = Boolean(selectedContext);
  const recommendedSite = getRecommendedSite(analysis);
  const canonicalDecision = selectedContext?.decision;
  const hasCanonical = Boolean(canonicalDecision?.hazardAssessment);
  const risk = hasCanonical ? (canonicalState.hazardScore ?? 0) : (selectedContext?.screening.riskScore ?? analysis.overallRisk);
  const riskLabel = hasCanonical
    ? (canonicalState.hazardTier === "RED" ? "Critical" : canonicalState.hazardTier === "ORANGE" ? "High" : canonicalState.hazardTier === "GREEN" ? "Low" : "Moderate")
    : (selectedContext?.screening.riskLevel ?? analysis.riskLevel);
  const stateLabel = selectedLocation?.address.state ?? indiaLocation.address?.state ?? area.state.split(",")[0];
  const districtLabel = (selectedLocation.category === "State" || selectedLocation.category === "Place")
    ? `${selectedLocation.category} extent`
    : selectedLocation.address.district ?? selectedLocation.address.city ?? selectedLocation.address.locality ?? `${selectedLocation.category} extent`;
  const panelLocationName = selectedContext ? selectedLocation.name : indiaLocation.name;
  const panelDistrict = selectedContext ? districtLabel : (indiaLocation.address?.district ?? indiaLocation.address?.city ?? districtLabel);
  const panelState = stateLabel;
  const panelLocationKind = selectedLocation.category;
  const priorityLabel = hasCanonical ? canonicalState.priorityScoreText : (selectedContext?.screening.priority ?? analysis.relocationPriority);
  const actionLabel = hasCanonical ? canonicalState.primaryDriverReason : (selectedContext?.screening.hazardContext ?? analysis.recommendedAction);

  const stateFilter = selectedLocation?.address?.state ?? selectedContext?.location?.address?.state ?? null;
  const realDistrict = lookupRealDistrict(
    selectedLocation?.name,
    selectedLocation?.address?.district ?? selectedLocation?.address?.city,
    stateFilter
  );

  // Canonical ResQ Decision references (Phase 2 & 16 Invariant)
  const isGreenBaseline = canonicalDecision?.hazardAssessment?.tier === "GREEN";
  const canonicalOriginMarker = canonicalDecision?.mapState?.originMarker;
  const canonicalDestinationMarker = canonicalDecision?.mapState?.destinationMarker;
  const canonicalRouteData = canonicalDecision?.mapState?.route;

  const mapDestSuitability = (status?: string) =>
    status === "SAFE" ? "PREFERRED" : status === "CONDITIONAL" ? "CONDITIONAL" : status === "UNSAFE" ? "UNSUITABLE" : "UNKNOWN";

  const canonicalOrigin = selectedContext?.decision?.exposureAssessment?.selectedOriginHabitation ? {
    name: selectedContext.decision.exposureAssessment.selectedOriginHabitation.name,
    latitude: selectedContext.decision.exposureAssessment.selectedOriginHabitation.latitude,
    longitude: selectedContext.decision.exposureAssessment.selectedOriginHabitation.longitude,
    exposureLevel: selectedContext.decision.exposureAssessment.selectedOriginHabitation.exposureLevel ?? canonicalState.hazardTier,
    population: selectedContext.decision.exposureAssessment.selectedOriginHabitation.population,
    hazardType: selectedContext.decision.exposureAssessment.selectedOriginHabitation.hazardType ?? selectedContext.decision.hazardAssessment.primaryHazard,
    insideHazardZone: selectedContext.decision.exposureAssessment.selectedOriginHabitation.insideHazardZone,
  } : (canonicalOriginMarker ? {
    name: canonicalOriginMarker.label,
    latitude: canonicalOriginMarker.coordinates[1],
    longitude: canonicalOriginMarker.coordinates[0],
    exposureLevel: canonicalOriginMarker.exposureLevel ?? canonicalState.hazardTier,
    population: canonicalOriginMarker.population,
    hazardType: canonicalDecision?.mapState?.primaryHazard ?? "Multi-Hazard Screening",
    insideHazardZone: !isGreenBaseline,
  } : null);

  const canonicalDestination = selectedContext?.decision?.relocationAssessment?.bestCandidate ? {
    name: selectedContext.decision.relocationAssessment.bestCandidate.name,
    facilityRole: selectedContext.decision.relocationAssessment.bestCandidate.facilityRole,
    relocationSuitability: mapDestSuitability(selectedContext.decision.relocationAssessment.destinationSafety?.destinationSafetyStatus),
    latitude: selectedContext.decision.relocationAssessment.bestCandidate.latitude,
    longitude: selectedContext.decision.relocationAssessment.bestCandidate.longitude,
    capacity: selectedContext.decision.relocationAssessment.bestCandidate.capacity,
  } : (canonicalDestinationMarker ? {
    name: canonicalDestinationMarker.label,
    facilityRole: canonicalDestinationMarker.role,
    relocationSuitability: mapDestSuitability(canonicalDestinationMarker.safetyStatus),
    latitude: canonicalDestinationMarker.coordinates[1],
    longitude: canonicalDestinationMarker.coordinates[0],
    capacity: canonicalDestinationMarker.capacity,
  } : null);

  const canonicalRoute = canonicalRouteData && canonicalRouteData.coordinates && canonicalRouteData.coordinates.length > 0 && canonicalRouteData.isRoadRoute ? {
    coordinates: canonicalRouteData.coordinates,
    destinationLabel: canonicalDestination?.name ?? "Safe Relocation Haven",
    originLabel: canonicalOrigin?.name ?? "Vulnerable Origin",
    distanceKm: canonicalRouteData.distanceKm,
    travelTimeMinutes: canonicalRouteData.durationMinutes,
    isRoadRoute: canonicalRouteData.isRoadRoute,
    sourceNote: canonicalRouteData.displayBadge,
  } : undefined;

  // Habitations query for the selected district/coords (only when canonical decision absent)
  const habitationsQuery = trpc.diva.hazards.habitations.useQuery(
    {
      latitude: selectedLocation.latitude,
      longitude: selectedLocation.longitude,
      district: realDistrict?.name,
      stateCode: realDistrict?.stateCode,
      radiusKm: 35,
    },
    { enabled: Boolean(!hasCanonical && selectedLocation && realDistrict), staleTime: 10 * 60 * 1000 }
  );

  // Relocation recommendation query for the selected district (only when canonical decision absent)
  const relocationQuery = trpc.diva.hazards.relocation.useQuery(
    {
      districtId: realDistrict?.id || "",
      stateCode: realDistrict?.stateCode,
      radiusKm: 35,
    },
    { enabled: Boolean(!hasCanonical && realDistrict?.id), staleTime: 10 * 60 * 1000 }
  );

  // Identify highest priority exposed habitation with valid coordinates
  const habitationsList = habitationsQuery.data ?? [];
  const exposedHabitations = habitationsList.filter((h: any) => h.insideHazardZone && h.latitude != null && h.longitude != null);
  const selectedVulnerableHabitation = canonicalOrigin ?? exposedHabitations[0] ?? habitationsList.find((h: any) => h.latitude != null && h.longitude != null) ?? (selectedLocation ? {
    name: `${selectedLocation.name} (Screened Origin)`,
    latitude: selectedLocation.latitude,
    longitude: selectedLocation.longitude,
    exposureLevel: canonicalState.hazardTier,
    population: selectedContext?.decision?.exposureAssessment?.populationValue ?? selectedLocation.population ?? null,
    hazardType: selectedContext?.decision?.hazardAssessment?.primaryHazard ?? (selectedLocation.category ? `${selectedLocation.category} Hazard Exposure` : "Multi-Hazard Screening"),
    insideHazardZone: !isGreenBaseline,
  } : null);

  const origLat = selectedVulnerableHabitation?.latitude ?? 0;
  const origLon = selectedVulnerableHabitation?.longitude ?? 0;

  // Only match pre-verified corridors when canonical decision is absent
  const matchedCorridor = !hasCanonical && selectedVulnerableHabitation && realDistrict
    ? VERIFIED_ROAD_CORRIDORS.find(c => {
        const d = Math.hypot((c.matchLat - origLat) * 111, (c.matchLon - origLon) * 111 * Math.cos((origLat * Math.PI) / 180));
        return d <= c.toleranceKm;
      })
    : null;

  // Identify recommended relocation destination facility (canonical decision is strictly authoritative when present)
  const relRec = (relocationQuery.data && realDistrict && relocationQuery.data.sourceAreaId?.toLowerCase() === realDistrict.id.toLowerCase())
    ? relocationQuery.data
    : null;

  const destinationCandidate = isGreenBaseline
    ? null
    : hasCanonical
    ? canonicalDestination
    : (relRec?.bestCandidate ?? (relRec?.conditionalAlternatives ?? []).find((f: any) => f.latitude != null && f.longitude != null) ?? (relRec?.nearestFacilities ?? []).find((f: any) => f.relocationSuitability !== "UNSUITABLE" && f.facilityRole !== "HOSPITAL_MEDICAL_SUPPORT" && f.latitude != null && f.longitude != null) ?? (matchedCorridor ? {
        name: matchedCorridor.destName,
        facilityRole: "RELIEF_CENTRE",
        relocationSuitability: "PREFERRED",
        latitude: matchedCorridor.coordinates[matchedCorridor.coordinates.length - 1][1],
        longitude: matchedCorridor.coordinates[matchedCorridor.coordinates.length - 1][0],
        capacity: null,
      } : null));

  const dstLat = destinationCandidate?.latitude ?? 0;
  const dstLon = destinationCandidate?.longitude ?? 0;
  const straightDistKm = Math.hypot((dstLat - origLat) * 111, (dstLon - origLon) * 111 * Math.cos((origLat * Math.PI) / 180));
  const calcDistKm = Math.round(Math.max(2.5, straightDistKm * 1.28) * 10) / 10;
  const calcMinutes = Math.max(6, Math.round((calcDistKm / 35) * 60));

  // Destination must be in proximity (< 150 km) to prevent cross-state routing leakage
  const isCandidateNearby = selectedVulnerableHabitation && destinationCandidate &&
    destinationCandidate.latitude != null && destinationCandidate.longitude != null &&
    straightDistKm <= 150;

  // Fetch verified OSRM evacuation road route only when canonical decision is absent
  const routeQuery = trpc.diva.hazards.evacuationRoute.useQuery(
    {
      originLat: selectedVulnerableHabitation?.latitude ?? 0,
      originLon: selectedVulnerableHabitation?.longitude ?? 0,
      destinationLat: destinationCandidate?.latitude ?? 0,
      destinationLon: destinationCandidate?.longitude ?? 0,
      originName: selectedVulnerableHabitation?.name,
      destinationName: destinationCandidate?.name,
    },
    {
      enabled: Boolean(
        !hasCanonical &&
        !isGreenBaseline &&
        !canonicalRoute &&
        isCandidateNearby &&
        selectedVulnerableHabitation &&
        destinationCandidate &&
        selectedVulnerableHabitation.latitude != null &&
        selectedVulnerableHabitation.longitude != null &&
        destinationCandidate.latitude != null &&
        destinationCandidate.longitude != null
      ),
      staleTime: 15 * 60 * 1000,
    }
  );

  const verifiedRoadRoute = hasCanonical
    ? canonicalRoute
    : (
        routeQuery.data && routeQuery.data.status === "OK" && routeQuery.data.coordinates.length > 0 ? {
          coordinates: routeQuery.data.coordinates,
          destinationLabel: destinationCandidate?.name ?? "Green Zone Safe Haven",
          originLabel: selectedVulnerableHabitation?.name ?? "Red Zone Origin",
          distanceKm: routeQuery.data.routeDistanceKm ?? calcDistKm,
          travelTimeMinutes: routeQuery.data.travelTimeMinutes ?? calcMinutes,
          isRoadRoute: true,
          sourceNote: routeQuery.data.note,
        } : (matchedCorridor ? {
          coordinates: matchedCorridor.coordinates,
          destinationLabel: destinationCandidate?.name ?? matchedCorridor.destName,
          originLabel: selectedVulnerableHabitation?.name ?? "Vulnerable Habitation",
          distanceKm: matchedCorridor.distanceKm,
          travelTimeMinutes: matchedCorridor.travelTimeMinutes,
          isRoadRoute: true,
          sourceNote: `Verified turn-by-turn road route (${matchedCorridor.districtName}): ${matchedCorridor.distanceKm} km (~${matchedCorridor.travelTimeMinutes} min). Roadway network geometry.`,
        } : undefined)
      );

  const relocationOrigin = selectedVulnerableHabitation ? {
    latitude: selectedVulnerableHabitation.latitude,
    longitude: selectedVulnerableHabitation.longitude,
    name: selectedVulnerableHabitation.name,
    exposureLevel: selectedVulnerableHabitation.exposureLevel,
    population: selectedVulnerableHabitation.population,
    hazardType: selectedVulnerableHabitation.hazardType,
  } : undefined;

  const relocationDestination = destinationCandidate && isCandidateNearby ? {
    latitude: destinationCandidate.latitude,
    longitude: destinationCandidate.longitude,
    name: destinationCandidate.name,
    role: destinationCandidate.facilityRole,
    suitability: destinationCandidate.relocationSuitability,
    capacityNote: destinationCandidate.capacity ? `${destinationCandidate.capacity} capacity` : "Capacity unavailable from open mapping sources",
  } : undefined;

  const commandLayers: Record<string, boolean> = { ...layers, routes: true, redZones: true, liveRadar: Boolean(layers.liveRadar) };

  // Direct geometric planning corridor fallback ONLY when canonical decision is absent
  const planningCorridorFallback = !hasCanonical && !isGreenBaseline && !verifiedRoadRoute && isCandidateNearby && selectedVulnerableHabitation && destinationCandidate &&
    selectedVulnerableHabitation.latitude != null && destinationCandidate.latitude != null ? {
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
      sourceNote: `Direct geometric distance (${Math.round(straightDistKm * 10) / 10} km). Roadway routing unavailable from OSRM.`,
    } : undefined;

  const commandData: MapData = {
    ...data,
    center: [selectedLocation.longitude, selectedLocation.latitude],
    activeLocation: selectedContext ?? data.activeLocation,
    nationwide: data.nationwide, // Preserve nationwide classification polygons
    relocationOrigin,
    relocationDestination,
    relocationRoute: verifiedRoadRoute ?? planningCorridorFallback ?? (selectedContext
      ? undefined
      : buildRelocationRoute(area, data, recommendedSite?.name)),
  };

  return <div data-testid="map-command-workspace" className="map-command-workspace min-h-screen overflow-hidden bg-[#06121a] text-[#edf7f3]">{locationNotice && <div role="status" className="absolute left-4 right-4 top-4 z-50 rounded-xl border border-[#8c6b26] bg-[#3a2c0d]/95 px-3 py-2 text-[11px] font-medium text-[#f6dfa1] shadow-2xl backdrop-blur-md lg:left-[206px] lg:right-[302px]"><span className="font-bold">{tr("Location fallback:")}</span> {locationNotice}</div>}
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[190px_minmax(0,1fr)_286px]">
      <aside className="relative z-30 hidden border-r border-[#203742] bg-[#071722] lg:flex lg:flex-col">
        <div className="flex items-center gap-2.5 border-b border-[#203742] px-4 py-3.5">
          <img
            src="/resq-logo.png"
            alt="ResQ Logo"
            className="h-8 w-8 rounded-lg object-contain bg-white/95 p-0.5 shadow-sm ring-1 ring-white/10"
          />
          <div>
            <p className="text-[13px] font-bold leading-tight text-white">ResQ</p>
            <p className="text-[9px] font-medium text-[#8eaab0]">{tr("Command Center")}</p>
          </div>
        </div>
        <div className="space-y-5 overflow-y-auto p-3.5">
          <section><PanelHeading icon={MapPin}>{tr("Selected location")}</PanelHeading><div className="mt-3 rounded-lg border border-[#2c4855] bg-[#0d202a] px-3 py-2.5"><p className="text-[13px] font-semibold text-white">{panelLocationName}</p><p className="mt-1 text-[10px] text-[#9bb1b6]">{trCategory(panelLocationKind)} · {panelDistrict} · {tr(panelState)}</p><p className="mt-2 text-[9px] leading-relaxed text-[#78939b]">{tr("Use the search box above to change the location.")}</p></div></section>
          <div className="h-px bg-[#203742]" />

          <section><PanelHeading icon={ShieldAlert}>{tr("Risk level")}</PanelHeading><div className="mt-3 space-y-2.5">{["High", "Medium", "Low"].map((label, index) => <div key={label} className="flex items-center gap-2 text-[12px] text-[#c8d7db]"><span className="h-3.5 w-3.5 rounded-full" style={{ background: index === 0 ? "#ff3339" : index === 1 ? "#ff8b17" : "#36c64c" }} />{tr(label)}</div>)}</div></section>
          <div className="h-px bg-[#203742]" />
          <section><div className="space-y-3 text-[10px] text-[#aac0c5]"><div className="flex items-center gap-2"><span className="text-[#ea580c]">📍</span> {tr("Vulnerable habitations")}</div><div className="flex items-center gap-2"><span className="text-[#38bdf8]">══</span> {tr("Road evacuation route")}</div><div className="flex items-center gap-2"><span className="text-[#16a34a]">🟢</span> {tr("Safe relocation zones")}</div><div className="flex items-center gap-2"><CircleAlert className="h-3.5 w-3.5 text-[#ff4b54]" /> {tr("Emergency facilities")}</div></div></section>
          {onSelectWorkspace && (
            <>
              <div className="h-px bg-[#203742]" />
              <section>
                <PanelHeading icon={Layers3}>{tr("Workspaces")}</PanelHeading>
                <div className="mt-2.5 grid gap-1">
                  {(
                    [
                      ["dashboard", "Dashboard"],
                      ["risk", "Risk assessment"],
                      ["capacity", "Site capacity"],
                      ["notifications", "Notification"],
                      ["relocation", "Relocation"],
                      ["whatif", "What-if simulation"],
                      ["reports", "Reports"],
                    ] as Array<[WorkspaceId, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectWorkspace(id)}
                      className="flex items-center justify-between rounded-lg border border-[#1d3642] bg-[#0b1f29] px-2.5 py-1.5 text-left text-[11px] font-medium text-[#b9d0d6] transition hover:border-[#376374] hover:bg-[#12303e] hover:text-white"
                    >
                      <span>{tr(label)}</span>
                      <ArrowRight className="h-3 w-3 opacity-60" />
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
        <div className="mt-auto border-t border-[#203742] px-3.5 py-3 text-[9px] leading-relaxed text-[#718a92]">{tr("DIVA decision-support demonstration. Not an authoritative warning system.")}</div>
      </aside>

      <main className="relative h-[54dvh] min-h-[340px] min-w-0 bg-[#0a1a20] lg:h-auto lg:min-h-[720px]">
        <div className="absolute inset-0"><DivaMap data={commandData} selectedId={selectedId} onSelect={onSelectArea} layers={commandLayers} opacity={opacity} baseStyle={baseStyle} className="h-full w-full" zoomOverride={isSearchContext ? undefined : 10.2} /></div>
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-2.5 pt-safe sm:gap-2.5 sm:p-4">
          <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2">
            <div className="w-full max-w-[280px]">
              <IndiaLocationSearch tone="dark" onSelect={onSelectLocation} />
            </div>
            <div className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#3b5561] bg-[#091b24]/90 px-3 py-2 text-[11px] font-semibold text-[#c8dce0] shadow-xl backdrop-blur-md">
              <Crosshair className="h-3.5 w-3.5 text-[#5eead4]" />
              <span className="truncate max-w-[140px]">{indiaLocation.name}</span>
              <span className="text-[9px] text-[#7d99a2]">({trCategory(indiaLocation.category)})</span>
            </div>
          </div>
          <div className="pointer-events-auto flex items-center gap-1.5">
            <LanguageSelector tone="dark" />

            <Button
              data-testid="map-ai-assistant-btn"
              variant="outline"
              size="sm"
              onClick={() => setIsAiAssistantOpen(true)}
              className="h-9 gap-1.5 rounded-xl border-[#3a5866] bg-[#091b26]/95 text-xs font-bold text-cyan-300 hover:bg-[#123142] hover:text-white shadow-xl backdrop-blur-md"
              title="Ask ResQ AI Assistant"
            >
              <Bot className="h-4 w-4 text-cyan-400" />
              <span className="hidden sm:inline">{tr("ResQ AI")}</span>
            </Button>

            <Button
              data-testid="map-responder-log-btn"
              variant="outline"
              size="sm"
              onClick={() => setIsResponderDrawerOpen(true)}
              className="h-9 gap-1.5 rounded-xl border-[#3a5866] bg-[#091b26]/95 text-xs font-semibold text-[#94a3b8] hover:bg-[#123142] hover:text-white shadow-xl backdrop-blur-md"
              title="View SOS Dispatches"
            >
              <Radio className="h-3.5 w-3.5 text-rose-400" />
              <span className="hidden md:inline">{tr("Dispatches")}</span>
            </Button>

            <Button
              data-testid="map-sos-btn"
              size="sm"
              onClick={() => setIsSosOpen(true)}
              className="h-9 gap-1.5 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-700 hover:to-rose-800 text-white font-black text-xs shadow-xl animate-pulse"
              title="Trigger Emergency SOS"
            >
              <span className="h-2 w-2 rounded-full bg-white" />
              {t.sosButton}
            </Button>

            <Button variant="ghost" size="icon" onClick={onOpenDashboard} className="h-9 w-9 rounded-xl border border-[#405a63] bg-[#0b1e27]/90 text-[#d7e5e8] shadow-xl backdrop-blur-md hover:bg-[#173541]" aria-label="Open dashboard"><MoreHorizontal className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" onClick={() => setIsMobileMenuOpen(true)} className="h-9 w-9 rounded-xl border border-[#405a63] bg-[#0b1e27]/90 text-[#d7e5e8] shadow-xl backdrop-blur-md hover:bg-[#173541] lg:hidden" aria-label="Open map menu"><Menu className="h-4 w-4" /></Button>
          </div>
        </div>
        <div className="absolute left-1/2 top-[68px] z-20 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-[#3e5d67] bg-[#091a23]/92 px-1.5 py-1 shadow-2xl backdrop-blur-md">
          <Button variant="ghost" size="sm" onClick={() => setIsLayersOpen(value => !value)} className={cn("h-7 rounded-lg px-2.5 text-[11px] font-semibold text-[#e1ecee] hover:bg-[#1b3c46]", isLayersOpen && "bg-[#193d45] text-[#8be090]")}>
            <Layers3 className="mr-1.5 h-3.5 w-3.5" />{tr("Layers")}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setIsLegendOpen(value => !value)} className={cn("h-7 rounded-lg px-2.5 text-[11px] font-semibold text-[#e1ecee] hover:bg-[#1b3c46]", isLegendOpen && "bg-[#193d45] text-[#8be090]")}>
            <span className="mr-1.5 grid grid-cols-2 gap-0.5"><span className="h-1.5 w-1.5 bg-[#7fc58e]" /><span className="h-1.5 w-1.5 bg-[#f2be55]" /></span>{tr("Legend")}
          </Button>
          <Button variant="ghost" size="icon" onClick={() => document.querySelector<HTMLElement>('[data-testid="india-gis-map"]')?.requestFullscreen()} className="h-7 w-7 rounded-lg text-[#e1ecee] hover:bg-[#1b3c46]" aria-label="Toggle fullscreen map">
            <Expand className="h-3.5 w-3.5" />
          </Button>
        </div>
        {isLayersOpen && <div className="absolute left-1/2 top-[124px] z-30 w-[268px] max-h-[460px] overflow-y-auto -translate-x-1/2 rounded-xl border border-[#3e5c65] bg-[#0b1d26]/96 p-3 shadow-2xl backdrop-blur-md"><div className="flex items-center justify-between"><p className="text-[11px] font-bold text-[#e6f3ef]">{tr("Map layers")}</p><span className="rounded bg-[#173d3d] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#84d58d]">{tr("Live view")}</span></div><div className="mt-2 [&_label]:text-[#bdd0d4] [&_label:hover]:text-white [&_div]:text-[#6c8c96]"><IndiaOverviewLayerControls layers={commandLayers} onChange={(id, enabled) => onLayerChange(id, enabled)} /></div><div className="mt-2 border-t border-[#25404a] pt-2"><div className="grid grid-cols-2 gap-1 rounded-md bg-[#102832] p-1"><button onClick={() => onBaseStyleChange("muted")} className={cn("rounded px-2 py-1 text-[9px] font-semibold", baseStyle === "muted" ? "bg-[#315159] text-white" : "text-[#8fa9af]")}>{tr("Muted")}</button><button onClick={() => onBaseStyleChange("terrain")} className={cn("rounded px-2 py-1 text-[9px] font-semibold", baseStyle === "terrain" ? "bg-[#315159] text-white" : "text-[#8fa9af]")}>{tr("Terrain")}</button></div><div className="mt-2 flex items-center justify-between text-[9px] text-[#8fa9af]"><span>{tr("Overlay opacity")}</span><span>{Math.round(opacity * 100)}%</span></div><Slider value={[opacity * 100]} min={25} max={100} step={5} onValueChange={values => onOpacityChange((values[0] ?? 90) / 100)} className="mt-2" aria-label="Map overlay opacity" /></div></div>}
        {isLegendOpen && <div className="absolute left-1/2 top-[124px] z-30 w-[228px] -translate-x-1/2 rounded-xl border border-[#3e5c65] bg-[#0b1d26]/96 p-3 shadow-2xl backdrop-blur-md"><p className="text-[11px] font-bold text-[#e6f3ef]">{tr("Active legend")}</p><div className="mt-2 space-y-2 text-[10px] text-[#bdd0d4]"><div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#c62828]" />{tr("RED (Critical red zone)")}</div><div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#e65100]" />{tr("ORANGE (Attention required)")}</div><div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#2e7d32]" />{tr("GREEN (Low assessed risk)")}</div><div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#ea580c]" />📍 {tr("Vulnerable habitation")}</div><div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#16a34a]" />🟢 {tr("Safe destination")}</div></div></div>}
        <div className="pointer-events-none absolute bottom-4 left-4 z-20 hidden rounded-lg border border-[#405a63] bg-[#0b1e27]/88 px-2.5 py-2 text-[10px] text-[#c9d9dc] shadow-xl backdrop-blur-md sm:block"><div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: hasCanonical ? (canonicalState.hazardTier === "RED" ? "#ff3d43" : canonicalState.hazardTier === "ORANGE" ? "#ff8a20" : canonicalState.hazardTier === "GREEN" ? "#43c95b" : "#94a3b8") : "#ff3d43" }} />{isSearchContext ? (hasCanonical ? `${tr("Hazard tier")} (${trHazard(canonicalState.primaryHazard)})` : tr("Screening risk")) : `${trTier(riskLabel)} ${tr("analytical risk")}`} <strong className="text-white">{selectedSummary?.risk ?? `${risk}/100`}</strong></div><div className="mt-1 text-[9px] text-[#8da6ad]">{isSearchContext ? `${trCategory(selectedLocation.category)} · ${selectedLocation.population == null ? tr("Population unavailable") : `${formatMapMetric(selectedLocation.population)} ${tr("population reported")}`}` : `${area.primaryHazard} · ${formatMapMetric(area.population)} ${tr("people in assessment extent")}`}</div></div>
      </main>

      <aside className="relative z-30 -mt-3 rounded-t-3xl border-t border-[#203742] bg-[#071722] pb-24 shadow-[0_-10px_30px_rgba(0,0,0,0.45)] lg:mt-0 lg:min-h-screen lg:rounded-none lg:border-l lg:border-t-0 lg:pb-0 lg:shadow-none overflow-y-auto">
        <div className="flex h-full flex-col"><div className="border-b border-[#203742] p-4 sm:p-5"><div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#2e4d5a] lg:hidden" /><div className="flex items-start gap-2.5"><div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#352873] text-[#c6b9ff]"><Bot className="h-4 w-4" /></div><div><p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#b8a8ff]">{isSearchContext ? tr("Location summary") : tr("Relocation plan")}</p></div></div><h1 className="mt-4 text-[20px] font-semibold tracking-tight text-white lg:mt-6 lg:text-[21px]">{selectedSummary?.title ?? `${tr("Village:")} ${area.name}`}</h1><p className="mt-1 text-[11px] text-[#8ea8af]">{selectedSummary?.subtitle ?? `${panelDistrict} · ${tr(panelState)} · DIVA-${selectedId}`}</p></div>
          <div className="p-4 sm:p-5"><div className="rounded-lg border border-[#1f3741] bg-[#091b25] px-3"><MetricRow icon={ShieldAlert} label={isSearchContext ? (hasCanonical ? tr("Hazard tier") : tr("Screening risk")) : tr("Risk")} value={selectedSummary?.risk ?? `${risk}/100`} tone={hasCanonical ? (canonicalState.hazardTier === "RED" ? "red" : canonicalState.hazardTier === "ORANGE" ? "orange" : canonicalState.hazardTier === "GREEN" ? "green" : "neutral") : (risk >= 70 ? "red" : risk >= 50 ? "orange" : "green")} />{isSearchContext ? <><MetricRow icon={Users} label={tr("Population")} value={selectedSummary?.population ?? formatMapMetric(area.population)} /><MetricRow icon={CloudSun} label={tr("Current weather")} value={selectedSummary?.temperature ?? tr("Unavailable")} /><MetricRow icon={Sparkles} label={tr("Air quality")} value={selectedSummary?.airQuality ?? tr("Unavailable")} /></> : <><MetricRow icon={Users} label={tr("Population")} value={formatMapMetric(area.population)} /><MetricRow icon={Users} label={tr("Vulnerable")} value={formatMapMetric(area.vulnerablePopulation)} tone="orange" /></>}</div>
            {isSearchContext ? <div className="mt-4 rounded-lg border border-[#1f3741] bg-[#091b25] px-3"><MetricRow icon={MapPin} label={tr("Selected place")} value={trCategory(selectedLocation.category)} /><MetricRow icon={CloudSun} label={tr("Current precipitation")} value={selectedSummary?.precipitation ?? tr("Unavailable")} /><MetricRow icon={Wind} label={tr("Next-day forecast")} value={selectedSummary?.nextForecast ?? tr("Unavailable")} /><MetricRow icon={Building2} label={tr("Mapped facilities")} value={selectedSummary?.facilityCount ?? tr("Unavailable")} /></div> : <div className="mt-4 rounded-lg border border-[#1f3741] bg-[#091b25] px-3"><MetricRow icon={MapPin} label={tr("Recommended site")} value={recommendedSite?.name ?? tr("Pending")} tone="green" /><MetricRow icon={Building2} label={tr("Available capacity")} value={recommendedSite ? formatMapMetric(recommendedSite.availableCapacity) : "—"} /><MetricRow icon={ArrowRight} label={tr("Service access")} value={recommendedSite ? `${recommendedSite.serviceAccess}/100` : "—"} /><MetricRow icon={Check} label={tr("Suitability")} value={recommendedSite ? `${recommendedSite.suitability}%` : "—"} tone="green" /></div>}
            
            {/* Visual Evacuation Decision Flow Card */}
            <div className="mt-4 rounded-lg border border-[#1f3741] bg-[#091b25] p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#38bdf8]">
                {tr("PS191 Evacuation Decision Flow")}
              </p>
              <div className="mt-2.5 space-y-2 text-xs">
                <div className="flex items-start gap-2">
                  <span className="text-[#ea580c]">📍</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-white truncate">
                      {selectedVulnerableHabitation?.name ?? tr("Vulnerable Habitation")}
                    </p>
                    <p className="text-[10px] text-[#8ea8af]">
                      {selectedVulnerableHabitation?.population != null
                        ? `${tr("Census 2011:")} ${selectedVulnerableHabitation.population.toLocaleString("en-IN")} ${tr("people")}`
                        : tr("Census population unverified")} · {trTier(selectedVulnerableHabitation?.exposureLevel ?? canonicalState.hazardTier)}
                    </p>
                  </div>
                </div>
                <div className="ml-2 pl-2 border-l border-[#203742] py-0.5 text-[10px] text-[#6d8a94]">
                  {tr("Assessed Risk Zone:")}{" "}
                  <strong className={cn(
                    canonicalState.hazardTier === "RED" ? "text-[#f87171]" :
                    canonicalState.hazardTier === "ORANGE" ? "text-[#fb923c]" :
                    canonicalState.hazardTier === "GREEN" ? "text-[#4ade80]" :
                    "text-[#94a3b8]"
                  )}>
                    {trTier(canonicalState.hazardTier)} ({canonicalState.hazardScore ?? "—"}/100) · {trHazard(canonicalState.primaryHazard)}
                  </strong>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-[#16a34a]">{isGreenBaseline ? "✅" : canonicalState.destinationSafetyStatus === "CONDITIONAL" ? "🟠" : "🟢"}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-white truncate">
                      {isGreenBaseline
                        ? tr("Relocation Not Required (GREEN)")
                        : (destinationCandidate?.name ?? (relRec?.candidateStatus === "NO_CANDIDATE" ? tr("No verified candidate") : tr("No verified shelter")))}
                    </p>
                    <p className="text-[10px] text-[#8ea8af]">
                      {isGreenBaseline
                        ? tr("Routine baseline monitoring only")
                        : destinationCandidate
                        ? `${trRole(destinationCandidate.facilityRole)} · ${tr("Safety:")} ${trSuitability(canonicalState.destinationSafetyStatus)}`
                        : tr("No verified safe shelter in range")}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-3 border-t border-[#1f3741] pt-2.5">
                {isGreenBaseline ? (
                  <p className="text-[9.5px] font-medium text-[#4ade80]">
                    {tr("0 Active Routes — Relocation not required under GREEN baseline conditions.")}
                  </p>
                ) : routeQuery.isLoading && !hasCanonical ? (
                  <div className="flex items-center gap-2 text-[10px] text-[#94a3b8]">
                    <Loader2 className="h-3 w-3 animate-spin text-[#38bdf8]" />
                    {tr("Calculating OSRM road route…")}
                  </div>
                ) : verifiedRoadRoute?.isRoadRoute ? (
                  <div className="rounded-md bg-[#0c2a38] p-2 border border-[#164e63]">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#38bdf8]">
                      <span>🛣️ {tr("Road-Network Route")}</span>
                      <span>{verifiedRoadRoute.distanceKm} km</span>
                    </div>
                    <p className="mt-1 text-[10px] text-[#7dd3fc]">
                      {tr("Est. travel time:")} ~{verifiedRoadRoute.travelTimeMinutes} {tr("mins driving via OSRM")}
                    </p>
                  </div>
                ) : canonicalState.routingStatus === "DIRECT_DISTANCE_FALLBACK" && canonicalState.routeDistanceKm != null ? (
                  <div className="rounded-md bg-[#1e293b]/70 p-2 border border-[#475569]/60">
                    <p className="text-[10px] font-semibold text-[#fbbf24]">
                      {canonicalState.routeDistanceKm} km {tr("DIRECT DISTANCE (Not a road route)")}
                    </p>
                    <p className="mt-0.5 text-[9px] text-[#94a3b8]">
                      {tr("OSRM road-network route unavailable — travel time not fabricated.")}
                    </p>
                  </div>
                ) : (
                  <p className="text-[9px] text-[#78939b]">
                    {destinationCandidate ? tr("Road-network routing unavailable — travel time not fabricated.") : tr("No safe candidate available for road routing.")}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-[#1f3741] bg-[#091b25] px-3 py-3"><div className="flex items-center justify-between"><span className="text-[11px] text-[#b6c8cd]">{tr("Relocation priority")}</span><span className={cn("rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-[0.08em]", canonicalState.priorityLevel === "HIGH" ? "bg-[#54242a] text-[#ff7b7d]" : canonicalState.priorityLevel === "MEDIUM" ? "bg-[#514321] text-[#ffd36a]" : canonicalState.priorityLevel === "LOW" ? "bg-[#183d2e] text-[#65d378]" : "bg-[#1e293b] text-[#cbd5e1]")}>{tr(selectedSummary?.priority ?? priorityLabel)}</span></div><div className="mt-3 flex items-center gap-2 text-[10px] text-[#8ea8af]"><span className="h-2 w-2 rounded-full" style={{ background: hasCanonical ? (canonicalState.hazardTier === "RED" ? "#ff4a4f" : canonicalState.hazardTier === "ORANGE" ? "#ff8a20" : canonicalState.hazardTier === "GREEN" ? "#43c95b" : "#94a3b8") : mapRiskColor(riskLabel) }} />{tr(selectedSummary?.action ?? actionLabel)}</div><p className="mt-3 border-t border-[#1f3741] pt-3 text-[9px] leading-relaxed text-[#78939b]">{hasCanonical ? tr(canonicalState.routeSubnoteText) : commandData.relocationRoute?.sourceNote}</p></div>
            {(realDistrict || selectedContext?.decision) && (
              <div className="mt-4">
                <PS191DecisionPanel
                  districtId={realDistrict?.id ?? selectedLocation.id}
                  districtName={realDistrict?.name ?? selectedLocation.name}
                  classification={canonicalState.hazardTier === "RED" ? "RED" : canonicalState.hazardTier === "ORANGE" ? "ORANGE" : canonicalState.hazardTier === "GREEN" ? "GREEN" : "UNAVAILABLE"}
                  stateCode={realDistrict?.stateCode ?? selectedContext?.stateConfig?.code ?? "IN"}
                  decision={selectedContext?.decision}
                />
              </div>
            )}
          </div><div className="mt-auto border-t border-[#203742] p-4 sm:p-5">{<><Button onClick={onOpenRelocation} className="h-10 w-full rounded-md bg-[#5424d6] text-[12px] font-semibold text-white shadow-[0_8px_20px_rgba(84,36,214,0.22)] hover:bg-[#6939e3]"><ArrowRight className="mr-2 h-4 w-4" />{tr("View detailed route")}</Button>{onSelectWorkspace && <div className="mt-2 grid grid-cols-2 gap-2"><Button onClick={() => onSelectWorkspace("risk")} variant="outline" className="h-9 rounded-md border-[#304a55] bg-transparent text-[11px] font-semibold text-[#c6d7da] hover:bg-[#102a34] hover:text-white">{tr("Risk details")}</Button><Button onClick={() => onSelectWorkspace("capacity")} variant="outline" className="h-9 rounded-md border-[#304a55] bg-transparent text-[11px] font-semibold text-[#c6d7da] hover:bg-[#102a34] hover:text-white">{tr("Site capacity")}</Button></div>}<Button onClick={onGenerateReport} disabled={isReportPending} variant="outline" className="mt-2 h-10 w-full rounded-md border-[#304a55] bg-transparent text-[12px] font-semibold text-[#c6d7da] hover:bg-[#102a34] hover:text-white"><Download className="mr-2 h-4 w-4" />{isReportPending ? tr("Generating report…") : tr("Download report")}</Button></>}<button onClick={() => setIsMobileMenuOpen(false)} className="mt-3 hidden w-full text-center text-[10px] text-[#8099a1] lg:block">{tr("Map command view · analyst review required")}</button></div></div>
      </aside>
    </div>
    {isMobileMenuOpen && (
      <div
        className="fixed inset-0 z-50 flex items-end bg-[#02090d]/80 backdrop-blur-xs lg:hidden"
        onClick={() => setIsMobileMenuOpen(false)}
      >
        <div
          className="max-h-[80dvh] w-full overflow-y-auto rounded-t-3xl border-t border-[#294450] bg-[#071722] px-4 pb-safe pt-3 shadow-2xl"
          onClick={event => event.stopPropagation()}
        >
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#2e4d5a]" />
          <div className="flex items-center justify-between border-b border-[#203742] pb-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#9ddbb0]" />
              <span className="text-sm font-semibold text-white">{tr("Map controls & Workspaces")}</span>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setIsMobileMenuOpen(false)} className="h-8 w-8 text-[#c8d7db]" aria-label="Close map controls">
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 pb-4">
            {(
              [
                ["dashboard", "Dashboard"],
                ["risk", "Risk assessment"],
                ["capacity", "Site capacity"],
                ["notifications", "Notification"],
                ["relocation", "Relocation"],
                ["whatif", "What-if simulation"],
                ["reports", "Reports"],
              ] as Array<[WorkspaceId, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  if (onSelectWorkspace) onSelectWorkspace(id);
                  else if (id === "dashboard") onOpenDashboard();
                  else if (id === "relocation") onOpenRelocation();
                }}
                className="flex items-center justify-between rounded-xl border border-[#1d3642] bg-[#0b1f29] px-3 py-2.5 text-left text-xs font-semibold text-[#d7e5e8]"
              >
                <span className="truncate">{tr(label)}</span>
                <ArrowRight className="h-3.5 w-3.5 opacity-60" />
              </button>
            ))}
          </div>
        </div>
      </div>
    )}

    <MobileBottomNav
      activeWorkspace="map"
      tone="dark"
      onSelectWorkspace={next => {
        if (onSelectWorkspace) onSelectWorkspace(next);
        else if (next === "dashboard") onOpenDashboard();
        else if (next === "relocation") onOpenRelocation();
      }}
      onOpenMore={() => setIsMobileMenuOpen(true)}
    />

    {/* ResQ Emergency SOS Modal */}
    <SosModal
      isOpen={isSosOpen}
      onClose={() => setIsSosOpen(false)}
      defaultLocation={selectedLocation ? {
        latitude: selectedLocation.latitude,
        longitude: selectedLocation.longitude,
        name: selectedLocation.name,
        district: selectedLocation.address?.district ?? selectedLocation.address?.city,
        state: selectedLocation.address?.state,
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
      context={selectedContext}
      selectedLocation={selectedLocation}
    />

    {/* Location Consistency & Provenance Diagnostics (Phase 15) */}
    <LocationConsistencyDiagnostics
      context={selectedContext}
      selectedLocation={selectedLocation}
    />
  </div>;
}
