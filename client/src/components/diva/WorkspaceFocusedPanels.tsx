import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useLanguage, type Language } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import type { IndiaLocation, IndiaLocationContext } from "@shared/india";
import type { WorkspaceId } from "@/pages/homeUi";
import {
  canonicalTierBadgeClass,
  formatHazardLabel,
  resolveCanonicalDecisionState,
} from "./canonicalDecisionUi";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  CheckCircle2,
  Compass,
  Database,
  FileText,
  FlaskConical,
  History,
  Layers3,
  MapPin,
  Navigation,
  Route,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import React from "react";

export interface WhatIfSimulationParams {
  rainfallMultiplier: number;
  populationMultiplier: number;
  shelterMultiplier: number;
  temperatureDeltaC: number;
  routeBlocked: boolean;
}

export const DEFAULT_WHATIF_PARAMS: WhatIfSimulationParams = {
  rainfallMultiplier: 1.0,
  populationMultiplier: 1.0,
  shelterMultiplier: 1.0,
  temperatureDeltaC: 0,
  routeBlocked: false,
};

export interface BenchmarkCasePreset {
  code: string;
  title: string;
  subtitle: string;
  hazardTag: string;
  expectedTier: "RED" | "ORANGE" | "GREEN";
  summary: string;
  location: IndiaLocation;
}

export const BENCHMARK_CASE_STUDIES: BenchmarkCasePreset[] = [
  {
    code: "CASE A",
    title: "Rohmoria Miripathar — Dibrugarh",
    subtitle: "Assam · Brahmaputra Floodplain & Seismic Zone V",
    hazardTag: "Flood + Riverbank Erosion",
    expectedTier: "RED",
    summary:
      "Benchmark riparian habitation along the Upper Brahmaputra bank corridor with CWC gauge monitoring and Dikom elevated-ground shelter failover.",
    location: {
      id: "benchmark-case-a-dibrugarh",
      name: "Dibrugarh",
      displayName: "Rohmoria Miripathar, Dibrugarh District, Assam, India",
      category: "Locality",
      latitude: 27.4728,
      longitude: 94.912,
      population: 1980,
      populationSource: "Census of India 2011 (Locality PCA)",
      boundingBox: [27.32, 94.75, 27.62, 95.15],
      boundary: null,
      address: { state: "Assam", district: "Dibrugarh", locality: "Rohmoria Miripathar" },
      source: "ResQ Benchmark Case A",
    },
  },
  {
    code: "CASE B",
    title: "Chooralmala Hamlet — Wayanad",
    subtitle: "Kerala · Western Ghats Steep Landslide Belt",
    hazardTag: "Landslide (ISRO/GSI Atlas)",
    expectedTier: "RED",
    summary:
      "High-relief Western Ghats landslide corridor near the 2024 Chooralmala–Mundakkai event zone, screened against Wayanad District Collectorate relief staging.",
    location: {
      id: "benchmark-case-b-wayanad",
      name: "Wayanad",
      displayName: "Chooralmala Hamlet, Wayanad District, Kerala, India",
      category: "Locality",
      latitude: 11.491,
      longitude: 76.143,
      population: 5270,
      populationSource: "Census of India 2011 (Locality PCA)",
      boundingBox: [11.42, 76.02, 11.75, 76.35],
      boundary: null,
      address: { state: "Kerala", district: "Wayanad", locality: "Chooralmala" },
      source: "ResQ Benchmark Case B",
    },
  },
  {
    code: "CASE C",
    title: "Pentakata Fishermen Village — Puri",
    subtitle: "Odisha · Bay of Bengal Cyclone Surge Zone",
    hazardTag: "Cyclone / Coastal Surge",
    expectedTier: "RED",
    summary:
      "Low-elevation shoreline settlement along the Odisha cyclone track corridor (Fani/Phailin zone), evaluated with cyclone shelter infrastructure.",
    location: {
      id: "benchmark-case-c-puri",
      name: "Puri",
      displayName: "Pentakata Fishermen Village, Puri District, Odisha, India",
      category: "Locality",
      latitude: 19.798,
      longitude: 85.838,
      population: 8140,
      populationSource: "Census of India 2011 (Locality PCA)",
      boundingBox: [19.72, 85.72, 19.95, 86.02],
      boundary: null,
      address: { state: "Odisha", district: "Puri", locality: "Pentakata Fishermen Village" },
      source: "ResQ Benchmark Case C",
    },
  },
  {
    code: "CASE D",
    title: "Mandore Arid Cluster — Jodhpur",
    subtitle: "Rajasthan · Thar Arid Plains Baseline",
    hazardTag: "Arid / Heat & Drought Baseline",
    expectedTier: "GREEN",
    summary:
      "Low-hazard GREEN control benchmark verifying zero false-positive flood triggers, routine monitoring status, and zero unnecessary evacuation routes.",
    location: {
      id: "benchmark-case-d-jodhpur",
      name: "Jodhpur",
      displayName: "Mandore Arid Cluster, Jodhpur District, Rajasthan, India",
      category: "Locality",
      latitude: 26.342,
      longitude: 73.035,
      population: 2150,
      populationSource: "Census of India 2011 (Locality PCA)",
      boundingBox: [26.15, 72.85, 26.45, 73.2],
      boundary: null,
      address: { state: "Rajasthan", district: "Jodhpur", locality: "Mandore Arid Cluster" },
      source: "ResQ Benchmark Case D",
    },
  },
  {
    code: "NATL-OD",
    title: "Kendrapara Delta Plains",
    subtitle: "Odisha · Mahanadi–Brahmani Delta Cyclone & Flood Corridor",
    hazardTag: "Flood + Coastal Cyclone",
    expectedTier: "RED",
    summary:
      "Low-lying estuarine delta district subject to dual Bay of Bengal storm surge and riverine inundation.",
    location: {
      id: "benchmark-kendrapara",
      name: "Kendrapara",
      displayName: "Kendrapara District, Odisha, India",
      category: "District",
      latitude: 20.499,
      longitude: 86.422,
      population: 1440361,
      populationSource: "Census of India 2011 (Primary Census Abstract — District)",
      boundingBox: [20.32, 86.22, 20.72, 86.78],
      boundary: null,
      address: { state: "Odisha", district: "Kendrapara" },
      source: "ResQ National Validation",
    },
  },
  {
    code: "NATL-UK",
    title: "Chamoli Himalayan Valley",
    subtitle: "Uttarakhand · Alaknanda High-Relief Landslide & Seismic Zone V",
    hazardTag: "Landslide + Seismic Zone V",
    expectedTier: "RED",
    summary:
      "High-altitude Himalayan valley settlement requiring slope-stability monitoring, seismic zoning provenance, and ITBP/district shelter staging.",
    location: {
      id: "benchmark-chamoli",
      name: "Chamoli",
      displayName: "Chamoli District, Uttarakhand, India",
      category: "District",
      latitude: 30.405,
      longitude: 79.33,
      population: 391605,
      populationSource: "Census of India 2011 (Primary Census Abstract — District)",
      boundingBox: [30.1, 79.05, 30.9, 80.0],
      boundary: null,
      address: { state: "Uttarakhand", district: "Chamoli" },
      source: "ResQ National Validation",
    },
  },
];

function computeSimulatedStress(
  context: IndiaLocationContext | undefined,
  params: WhatIfSimulationParams
) {
  const canonical = resolveCanonicalDecisionState(context);
  const decision = context?.decision;
  const baseHazardScore = canonical.hazardScore ?? 32;
  const baseExposed =
    canonical.exposedPopulationEstimate ??
    (canonical.isGreenBaseline ? 0 : canonical.areaPopulation ? Math.round(canonical.areaPopulation * 0.02) : null);
  const eligibleShelters = decision?.capacityAssessment?.eligibleRelocationShelters ?? 0;
  const verifiedCap = decision?.capacityAssessment?.availableCapacity ?? null;
  const basePrecip = context?.environment?.precipitationMm ?? 0;

  const rainDelta = Math.round((params.rainfallMultiplier - 1) * 26);
  const tempDelta = Math.round(Math.max(0, params.temperatureDeltaC) * 1.8);
  const routePenalty = params.routeBlocked && !canonical.isGreenBaseline ? 11 : 0;
  const simulatedHazardScore = Math.max(
    0,
    Math.min(100, baseHazardScore + rainDelta + tempDelta + routePenalty)
  );
  const simulatedTier =
    simulatedHazardScore >= 75
      ? "RED"
      : simulatedHazardScore >= 45
      ? "ORANGE"
      : "GREEN";

  const simulatedExposed =
    baseExposed !== null ? Math.round(baseExposed * params.populationMultiplier) : null;
  const effectiveShelters = Math.max(
    0,
    Math.round(eligibleShelters * params.shelterMultiplier) - (params.routeBlocked && eligibleShelters > 1 ? 1 : 0)
  );
  const simulatedVerifiedCap =
    verifiedCap !== null ? Math.round(verifiedCap * params.shelterMultiplier) : null;
  const alternateHaven =
    params.routeBlocked
      ? decision?.relocationAssessment?.conditionalAlternatives?.[0] ?? null
      : decision?.relocationAssessment?.bestCandidate ?? null;

  return {
    canonical,
    baseHazardScore,
    simulatedHazardScore,
    simulatedTier,
    baseExposed,
    simulatedExposed,
    eligibleShelters,
    effectiveShelters,
    simulatedVerifiedCap,
    simulatedPrecipMm: Number(((basePrecip + 0.5) * params.rainfallMultiplier).toFixed(1)),
    alternateHaven,
  };
}

/**
 * Tailored right-side map companion panel matching the active decision-support workspace.
 */
export function WorkspaceFocusedSidebar({
  workspace,
  context,
  whatIfParams,
  reportCount,
  notificationsCount = 0,
  isReportPending,
  onNavigate,
  onSelectLocation,
  onGenerateSelectedReport,
}: {
  workspace: WorkspaceId;
  context: IndiaLocationContext;
  whatIfParams: WhatIfSimulationParams;
  reportCount: number;
  notificationsCount?: number;
  isReportPending?: boolean;
  onNavigate: (workspace: WorkspaceId) => void;
  onSelectLocation: (loc: IndiaLocation) => void;
  onGenerateSelectedReport: () => void;
}) {
  const { language, tr, trHazard, trRole, trSuitability, trTier, trCategory } = useLanguage();
  const canonical = resolveCanonicalDecisionState(context);
  const decision = context.decision;
  const tier = canonical.hazardTier;
  const stress = computeSimulatedStress(context, whatIfParams);
  const hp = context.hazardProfile;

  return (
    <aside
      data-testid={`workspace-sidebar-${workspace}`}
      className="flex flex-col rounded-2xl border border-[#dbe6e9] bg-white shadow-[0_12px_30px_rgba(28,55,70,0.05)]"
    >
      <div className="border-b border-[#e7edef] p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-md bg-[#eaf5f7] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-[#17627d]">
            {tr(`${workspace.toUpperCase()} VIEW`)} · {tr("MAP SYNCED")}
          </span>
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-[9px] font-extrabold uppercase",
              canonicalTierBadgeClass(tier)
            )}
          >
            {trTier(tier)} {tr("ZONE")}
          </span>
        </div>
        <h2 className="mt-2 text-base font-bold tracking-tight text-[#15384f]">
          {context.location.name}
        </h2>
        <p className="text-[11px] text-[#6d838e]">
          {trCategory(context.location.category)} · {tr(context.location.address.state ?? "India")}
        </p>
      </div>

      {workspace === "risk" && (
        <div className="flex flex-1 flex-col gap-3 p-4 text-xs">
          <div className="rounded-xl border border-[#e3ecee] bg-[#f8fbfc] p-3">
            <p className="text-[9px] font-bold uppercase tracking-wider text-[#7c9099]">
              {tr("Primary & Composite Hazard")}
            </p>
            <p className="mt-1 text-lg font-extrabold text-[#15384f]">
              {trHazard(canonical.primaryHazard)} · {canonical.hazardScore ?? "—"}/100
            </p>
            <p className="mt-1 text-[10px] text-[#5c7480]">
              {tr("Secondary:")}{" "}
              {canonical.secondaryHazards.length
                ? canonical.secondaryHazards.map((h) => trHazard(h)).join(", ")
                : tr("None triggered")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-[#e6eef0] p-2.5">
              <p className="text-[8.5px] font-bold uppercase text-[#7f929b]">{tr("Seismic Zone")}</p>
              <p className="mt-0.5 font-bold text-[#173d59]">{tr(hp?.seismic?.zone ?? "Zone II–III")}</p>
            </div>
            <div className="rounded-lg border border-[#e6eef0] p-2.5">
              <p className="text-[8.5px] font-bold uppercase text-[#7f929b]">{tr("Evidence Base")}</p>
              <p className="mt-0.5 font-bold text-[#173d59]">
                {canonical.contributions.length} {tr("active inputs")}
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-[#e6eef0] bg-white p-3">
            <p className="text-[9px] font-bold uppercase text-[#7f929b]">
              {tr("Authoritative Geology & Basin")}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-[#294c60]">
              {context.hydrology?.basin ?? tr("Regional Basin")} ({context.hydrology?.nearestRiver ?? tr("Monitored")})
            </p>
            <p className="mt-1 text-[10px] text-[#6d838e]">
              {hp?.geology?.available
                ? `${hp.geology.lithology || tr("Lithology mapped")}`
                : tr("GSI 1:2M polygon screening noted below")}
            </p>
          </div>
          <Button
            onClick={() => onNavigate("capacity")}
            variant="outline"
            className="mt-auto h-9 w-full justify-between rounded-xl border-[#c7dfe4] text-xs font-semibold text-[#17627d]"
          >
            <span>{tr("Inspect Site Capacity")}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {workspace === "capacity" && (
        <div className="flex flex-1 flex-col gap-3 p-4 text-xs">
          <div className="rounded-xl border border-[#e3ecee] bg-[#f8fbfc] p-3">
            <p className="text-[9px] font-bold uppercase tracking-wider text-[#7c9099]">
              {tr("Shelter & Hospital Separation")}
            </p>
            <p className="mt-1 text-lg font-extrabold text-[#15384f]">
              {decision?.capacityAssessment?.eligibleRelocationShelters ?? 0} {tr("Eligible Shelters")}
            </p>
            <p className="mt-1 text-[10px] text-[#b91c1c] font-semibold">
              {decision?.capacityAssessment?.hospitalsExcludedFromShelters ?? 0}{" "}
              {tr("hospital(s) excluded for medical triage")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-[#e6eef0] p-2.5">
              <p className="text-[8.5px] font-bold uppercase text-[#7f929b]">{tr("Required Intake")}</p>
              <p className="mt-0.5 font-bold text-[#173d59]">
                {decision?.capacityAssessment?.requiredCapacity != null
                  ? decision.capacityAssessment.requiredCapacity.toLocaleString("en-IN")
                  : tr("Unverified")}
              </p>
            </div>
            <div className="rounded-lg border border-[#e6eef0] p-2.5">
              <p className="text-[8.5px] font-bold uppercase text-[#7f929b]">{tr("Capacity Audit")}</p>
              <p className="mt-0.5 font-bold text-[#9a6613]">
                {decision?.capacityAssessment?.capacityVerified
                  ? `${decision.capacityAssessment.availableCapacity} ${tr("verified")}`
                  : canonical.isGreenBaseline
                  ? tr("0 Req (GREEN)")
                  : tr("Audit Pending")}
              </p>
            </div>
          </div>
          {canonical.bestCandidate && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <p className="text-[9px] font-bold uppercase text-emerald-800">{tr("Top Candidate Haven")}</p>
              <p className="mt-1 font-bold text-[#15384f]">{canonical.bestCandidate.name}</p>
              <p className="mt-0.5 text-[10px] text-[#4e6b76]">
                {trRole(canonical.bestCandidate.facilityRole)} · {tr("Safety:")}{" "}
                {trSuitability(canonical.destinationSafetyStatus)}
              </p>
            </div>
          )}
          <Button
            onClick={() => onNavigate("relocation")}
            variant="outline"
            className="mt-auto h-9 w-full justify-between rounded-xl border-[#c7dfe4] text-xs font-semibold text-[#17627d]"
          >
            <span>{tr("Open Relocation Corridor")}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {workspace === "relocation" && (
        <div className="flex flex-1 flex-col gap-3 p-4 text-xs">
          <div className="rounded-xl border border-[#e3ecee] bg-[#f8fbfc] p-3">
            <p className="text-[9px] font-bold uppercase tracking-wider text-[#7c9099]">
              {tr("Origin → Safe Haven Corridor")}
            </p>
            <p className="mt-1 font-bold text-[#15384f]">
              {canonical.originHabitation?.name ?? context.location.name}
            </p>
            <p className="my-1 text-[10px] text-[#1d788d] font-bold">↓ {tr("Evacuation Route")} ↓</p>
            <p className="font-bold text-[#15803d]">
              {canonical.isGreenBaseline
                ? tr("Relocation Not Required (GREEN)")
                : canonical.bestCandidate?.name ?? tr("No Eligible Haven Verified")}
            </p>
          </div>
          <div className="rounded-xl border border-[#e6eef0] p-3">
            <p className="text-[9px] font-bold uppercase text-[#7f929b]">{tr("Routing Status (OSRM)")}</p>
            <p className="mt-1 font-bold text-[#15384f]">{tr(canonical.routeSummaryText)}</p>
            <p className="mt-1 text-[10px] text-[#6d838e]">{tr(canonical.routeSubnoteText)}</p>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-[10px] text-amber-900">
            {tr("Destination suitability")} ({trSuitability(canonical.destinationSafetyStatus)}) {tr("and road route availability are assessed separately.")}
          </div>
          <Button
            onClick={() => onNavigate("map")}
            className="mt-auto h-9 w-full justify-between rounded-xl bg-[#173d59] text-xs font-semibold text-white hover:bg-[#0d304a]"
          >
            <span>{tr("Open Tactical Command Map")}</span>
            <Navigation className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {workspace === "dataset" && (
        <div className="flex flex-1 flex-col gap-3 p-4 text-xs">
          <div className="rounded-xl border border-[#e3ecee] bg-[#f8fbfc] p-3">
            <p className="text-[9px] font-bold uppercase tracking-wider text-[#7c9099]">
              {tr("Active Map Boundary & CRS")}
            </p>
            <p className="mt-1 font-bold text-[#15384f]">EPSG:4326 (WGS84)</p>
            <p className="mt-0.5 text-[10px] text-[#5c7480]">
              {tr("Boundary:")}{" "}
              {context.location.boundary
                ? `${context.location.boundary.geometry.type} ${tr("geometry loaded")}`
                : tr("Centroid point scope")}
            </p>
          </div>
          <div className="rounded-xl border border-[#e6eef0] p-3">
            <div className="flex items-center justify-between">
              <p className="text-[9px] font-bold uppercase text-[#7f929b]">{tr("Evidence Readiness")}</p>
              <span className="font-bold text-[#1d788d]">
                {context.evidenceCoverage?.availableCount ?? 0}/{context.evidenceCoverage?.totalCount ?? 8}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e6eef0]">
              <div
                className="h-full rounded-full bg-[#1d788d]"
                style={{
                  width: `${Math.round((context.evidenceCoverage?.coverageRatio ?? 0.5) * 100)}%`,
                }}
              />
            </div>
            <p className="mt-2 text-[10px] text-[#6d838e]">
              {tr("Upload pre-event inputs & ground-truth polygons below while inspecting live coordinates on the map.")}
            </p>
          </div>
          <Button
            onClick={() => onNavigate("replay")}
            variant="outline"
            className="mt-auto h-9 w-full justify-between rounded-xl border-[#c7dfe4] text-xs font-semibold text-[#17627d]"
          >
            <span>{tr("Proceed to Historical Replay")}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {workspace === "replay" && (
        <div className="flex flex-1 flex-col gap-3 p-4 text-xs">
          <div className="rounded-xl border border-[#e3ecee] bg-[#f8fbfc] p-3">
            <p className="text-[9px] font-bold uppercase tracking-wider text-[#7c9099]">
              {tr("Authoritative Historical Footprint")}
            </p>
            <p className="mt-1 font-bold text-[#15384f]">
              {hp?.flood?.insideHistoricalFloodExtent
                ? tr("Inside NRSC/CWC Flood Corridor")
                : hp?.landslide?.nearestEvent
                ? `${hp.landslide.nearestEvent.name} (${hp.landslide.nearestEvent.distanceKm} km)`
                : hp?.cyclone?.status && hp.cyclone.status !== "LOW"
                ? `${tr("Cyclone Track Exposure")} (${hp.cyclone.nearestTrack?.name ?? trTier(hp.cyclone.status)})`
                : tr("Regional Historical Screening Active")}
            </p>
            <p className="mt-1 text-[10px] text-[#5c7480]">
              {tr("Map overlays show historical landslide events, flood corridors, erosion belts, and cyclone tracks.")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-[#e6eef0] p-2.5">
              <p className="text-[8.5px] font-bold uppercase text-[#7f929b]">{tr("Erosion Risk")}</p>
              <p className="mt-0.5 font-bold text-[#173d59]">{trTier(hp?.erosion?.status ?? "LOW")}</p>
            </div>
            <div className="rounded-lg border border-[#e6eef0] p-2.5">
              <p className="text-[8.5px] font-bold uppercase text-[#7f929b]">{tr("Atlas Rank")}</p>
              <p className="mt-0.5 font-bold text-[#173d59]">
                {hp?.landslide?.districtRank ? `#${hp.landslide.districtRank}/147` : tr("Unranked")}
              </p>
            </div>
          </div>
          <Button
            onClick={() => onNavigate("whatif")}
            variant="outline"
            className="mt-auto h-9 w-full justify-between rounded-xl border-[#c7dfe4] text-xs font-semibold text-[#17627d]"
          >
            <span>{tr("Open What-If Stress Test")}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {workspace === "whatif" && (
        <div className="flex flex-1 flex-col gap-3 p-4 text-xs">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-[10px] font-semibold text-amber-900">
            {tr("Live Sensitivity Mode")} ({whatIfParams.rainfallMultiplier.toFixed(1)}× {tr("rain")} ·{" "}
            {whatIfParams.populationMultiplier.toFixed(1)}× {tr("pop")} ·{" "}
            {whatIfParams.routeBlocked ? tr("Route Blocked") : tr("Route Open")})
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-[#e6eef0] p-2.5">
              <p className="text-[8.5px] font-bold uppercase text-[#7f929b]">{tr("Baseline Hazard")}</p>
              <p className="mt-0.5 text-base font-bold text-[#15384f]">{stress.baseHazardScore}/100</p>
              <p className="text-[9px] text-[#6d838e]">{trTier(canonical.hazardTier)}</p>
            </div>
            <div className="rounded-xl border border-[#f5c7b8] bg-[#fff7f4] p-2.5">
              <p className="text-[8.5px] font-bold uppercase text-[#b45309]">{tr("Simulated Stress")}</p>
              <p className="mt-0.5 text-base font-bold text-[#b91c1c]">{stress.simulatedHazardScore}/100</p>
              <p className="text-[9px] text-[#b45309]">{trTier(stress.simulatedTier)}</p>
            </div>
          </div>
          <div className="rounded-xl border border-[#e6eef0] p-3">
            <p className="text-[9px] font-bold uppercase text-[#7f929b]">{tr("Projected Shelter Pressure")}</p>
            <p className="mt-1 font-bold text-[#15384f]">
              {stress.simulatedExposed !== null
                ? `${stress.simulatedExposed.toLocaleString("en-IN")} ${tr("exposed")}`
                : tr("Exposure unverified")}
            </p>
            <p className="mt-0.5 text-[10px] text-[#5c7480]">
              {tr("Effective shelters under stress:")} {stress.effectiveShelters} ({tr("baseline")} {stress.eligibleShelters})
            </p>
          </div>
          <Button
            onClick={() => onNavigate("relocation")}
            variant="outline"
            className="mt-auto h-9 w-full justify-between rounded-xl border-[#c7dfe4] text-xs font-semibold text-[#17627d]"
          >
            <span>{tr("Inspect Alternate Routes")}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {workspace === "cases" && (
        <div className="flex flex-1 flex-col gap-2.5 p-4 text-xs">
          <p className="text-[9px] font-bold uppercase tracking-wider text-[#7c9099]">
            {tr("Quick Fly-To Benchmark Cases")}
          </p>
          <div className="space-y-1.5">
            {BENCHMARK_CASE_STUDIES.slice(0, 4).map((preset) => {
              const isCurrent =
                context.location.name.toLowerCase() === preset.location.name.toLowerCase();
              return (
                <button
                  key={preset.code}
                  type="button"
                  onClick={() => onSelectLocation(preset.location)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left transition",
                    isCurrent
                      ? "border-[#1d788d] bg-[#eaf5f7]"
                      : "border-[#e3ecee] hover:bg-[#f6fbfb]"
                  )}
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-[11px] font-bold text-[#15384f]">
                      {tr(preset.code)}: {preset.location.name}
                    </p>
                    <p className="truncate text-[9px] text-[#6d838e]">{tr(preset.hazardTag)}</p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded px-1.5 py-0.5 text-[8.5px] font-extrabold",
                      preset.expectedTier === "RED"
                        ? "bg-rose-100 text-rose-800"
                        : "bg-emerald-100 text-emerald-800"
                    )}
                  >
                    {trTier(preset.expectedTier)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {workspace === "reports" && (
        <div className="flex flex-1 flex-col gap-3 p-4 text-xs">
          <div className="rounded-xl border border-[#e3ecee] bg-[#f8fbfc] p-3">
            <p className="text-[9px] font-bold uppercase tracking-wider text-[#7c9099]">
              {tr("Canonical Decision Snapshot")}
            </p>
            <p className="mt-1 font-mono text-[11px] font-bold text-[#15384f]">
              {decision?.decisionId ?? `SCR-${context.location.name.slice(0, 6).toUpperCase()}`}
            </p>
            <p className="mt-0.5 font-mono text-[9px] text-[#6d838e]">
              {tr("Hash:")}{" "}
              {decision?.decisionSnapshotHash ? decision.decisionSnapshotHash.slice(0, 14) : tr("Live-Snapshot")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-[#e6eef0] p-2.5">
              <p className="text-[8.5px] font-bold uppercase text-[#7f929b]">{tr("Archived PDFs")}</p>
              <p className="mt-0.5 font-bold text-[#173d59]">{reportCount}</p>
            </div>
            <div className="rounded-lg border border-[#e6eef0] p-2.5">
              <p className="text-[8.5px] font-bold uppercase text-[#7f929b]">{tr("Evidence Ready")}</p>
              <p className="mt-0.5 font-bold text-[#173d59]">
                {context.evidenceCoverage?.availableCount ?? 0}/{context.evidenceCoverage?.totalCount ?? 8}
              </p>
            </div>
          </div>
          <Button
            onClick={onGenerateSelectedReport}
            disabled={isReportPending}
            className="mt-auto h-9 w-full rounded-xl bg-[#173d59] text-xs font-bold text-white hover:bg-[#0d304a]"
          >
            <FileText className="mr-1.5 h-3.5 w-3.5" />
            {isReportPending ? tr("Generating 8-Page PDF…") : tr("Download Location PDF")}
          </Button>
        </div>
      )}

      {workspace === "notifications" && (
        <div className="flex flex-1 flex-col gap-3 p-4 text-xs">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#b91c1c]" />
            <p className="text-xs font-bold text-[#193d53]">{tr("Daily Alert Dispatch")}</p>
          </div>
          <div className="rounded-xl border border-[#fecaca] bg-[#fff5f5] p-3">
            <p className="text-[10px] font-bold uppercase text-[#991b1b]">{tr("Top 20 High Alerts Across India")}</p>
            <p className="mt-1 text-xl font-bold text-[#b91c1c]">{notificationsCount}</p>
            <p className="mt-0.5 text-[10px] text-[#7f1d1d]">{tr("Daily 24h Refresh (IST)")}</p>
          </div>
          <div className="rounded-xl border border-[#e3ecee] bg-[#f8fbfc] p-3 text-[11px] leading-relaxed text-[#4f6d7a]">
            <p className="font-bold text-[#193d53]">{tr("Active Notification Synced to Dashboard")}</p>
            <p className="mt-1">{context.location.name} ({trTier(tier)}) — {trHazard(canonical.primaryHazard)}.</p>
          </div>
          <Button onClick={() => onNavigate("dashboard")} className="mt-auto h-9 w-full rounded-xl bg-[#173d59] text-xs font-semibold text-white hover:bg-[#0d304a]">
            {tr("Open Full Dashboard")}
          </Button>
          <Button onClick={() => onNavigate("relocation")} variant="outline" className="h-8 w-full rounded-lg text-xs">
            {tr("Evacuation Plan")}
          </Button>
        </div>
      )}
    </aside>
  );
}

/**
 * Interactive What-If scenario stress simulator bound to the currently selected India location.
 */
export function WorkspaceScenarioStressSimulator({
  context,
  params,
  onChange,
  onReset,
}: {
  context: IndiaLocationContext;
  params: WhatIfSimulationParams;
  onChange: (next: WhatIfSimulationParams) => void;
  onReset: () => void;
}) {
  const { tr, trHazard, trTier } = useLanguage();
  const stress = computeSimulatedStress(context, params);

  return (
    <section
      data-testid="workspace-whatif-live-simulator"
      className="rounded-2xl border border-[#d6e4e7] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.04)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e7edef] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-[#c2410c]" />
            <h2 className="text-sm font-bold text-[#15384f]">
              {tr("Live Scenario Stress-Test")} — {context.location.name}
            </h2>
            <span className="rounded bg-amber-100 px-2 py-0.5 text-[9px] font-bold uppercase text-amber-900">
              {tr("ILLUSTRATIVE STRESS SIMULATION")}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#69808a]">
            {tr("Stress-test rainfall escalation, population surge, shelter degradation, or primary road closure against the canonical baseline without modifying audited scores.")}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onReset} className="h-8 rounded-lg text-xs">
          {tr("Reset Baseline (1.0×)")}
        </Button>
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[1.05fr_1fr]">
        <div className="space-y-4 rounded-xl border border-[#e3ecef] bg-[#f9fcfc] p-4">
          <label className="block text-xs font-bold text-[#2f5162]">
            {tr("Rainfall Intensity Multiplier")}
            <span className="float-right text-[#c2410c]">{params.rainfallMultiplier.toFixed(2)}×</span>
            <Slider
              className="mt-2"
              value={[params.rainfallMultiplier * 100]}
              min={50}
              max={250}
              step={5}
              onValueChange={(v) =>
                onChange({ ...params, rainfallMultiplier: (v[0] ?? 100) / 100 })
              }
            />
          </label>

          <label className="block text-xs font-bold text-[#2f5162]">
            {tr("Exposed Population Surge")}
            <span className="float-right text-[#c2410c]">{params.populationMultiplier.toFixed(2)}×</span>
            <Slider
              className="mt-2"
              value={[params.populationMultiplier * 100]}
              min={50}
              max={250}
              step={5}
              onValueChange={(v) =>
                onChange({ ...params, populationMultiplier: (v[0] ?? 100) / 100 })
              }
            />
          </label>

          <label className="block text-xs font-bold text-[#2f5162]">
            {tr("Shelter Readiness Availability")}
            <span className="float-right text-[#c2410c]">{params.shelterMultiplier.toFixed(2)}×</span>
            <Slider
              className="mt-2"
              value={[params.shelterMultiplier * 100]}
              min={10}
              max={200}
              step={5}
              onValueChange={(v) =>
                onChange({ ...params, shelterMultiplier: (v[0] ?? 100) / 100 })
              }
            />
          </label>

          <label className="block text-xs font-bold text-[#2f5162]">
            {tr("Temperature Anomaly Delta")}
            <span className="float-right text-[#c2410c]">
              {params.temperatureDeltaC > 0 ? `+${params.temperatureDeltaC}` : params.temperatureDeltaC}°C
            </span>
            <Slider
              className="mt-2"
              value={[params.temperatureDeltaC]}
              min={-5}
              max={8}
              step={1}
              onValueChange={(v) => onChange({ ...params, temperatureDeltaC: v[0] ?? 0 })}
            />
          </label>

          <button
            type="button"
            onClick={() => onChange({ ...params, routeBlocked: !params.routeBlocked })}
            className={cn(
              "flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-bold transition",
              params.routeBlocked
                ? "border-rose-300 bg-rose-50 text-rose-800"
                : "border-[#d7e5e7] bg-white text-[#416171]"
            )}
          >
            <span>{tr("Primary Evacuation Corridor Blocked")}</span>
            <span>{params.routeBlocked ? tr("BLOCKED (FAILOVER ACTIVE)") : tr("OPEN")}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 self-start">
          <div className="rounded-xl border border-[#e0ebee] bg-white p-3.5">
            <p className="text-[9px] font-bold uppercase text-[#7d919b]">{tr("Canonical Baseline")}</p>
            <p className="mt-1 text-xl font-bold text-[#173d59]">
              {stress.baseHazardScore}/100 ({trTier(stress.canonical.hazardTier)})
            </p>
            <p className="mt-1 text-[10px] text-[#6d838e]">
              {trHazard(stress.canonical.primaryHazard)} · {tr("Audited engine output")}
            </p>
          </div>
          <div className="rounded-xl border border-[#f2cfc4] bg-[#fff8f6] p-3.5">
            <p className="text-[9px] font-bold uppercase text-[#b45309]">{tr("Simulated Hazard Stress")}</p>
            <p className="mt-1 text-xl font-bold text-[#b91c1c]">
              {stress.simulatedHazardScore}/100 ({trTier(stress.simulatedTier)})
            </p>
            <p className="mt-1 text-[10px] text-[#9a4d2c]">
              {tr("Simulated rainfall proxy:")} {stress.simulatedPrecipMm} mm
            </p>
          </div>

          <div className="rounded-xl border border-[#e0ebee] bg-white p-3.5">
            <p className="text-[9px] font-bold uppercase text-[#7d919b]">{tr("Projected Exposure")}</p>
            <p className="mt-1 text-xl font-bold text-[#173d59]">
              {stress.simulatedExposed !== null
                ? stress.simulatedExposed.toLocaleString("en-IN")
                : tr("Unverified")}
            </p>
            <p className="mt-1 text-[10px] text-[#6d838e]">
              {tr("Baseline:")}{" "}
              {stress.baseExposed !== null ? stress.baseExposed.toLocaleString("en-IN") : tr("Null")}
            </p>
          </div>

          <div className="rounded-xl border border-[#e0ebee] bg-white p-3.5">
            <p className="text-[9px] font-bold uppercase text-[#7d919b]">{tr("Active Haven Failover")}</p>
            <p className="mt-1 text-sm font-bold text-[#173d59] truncate">
              {stress.canonical.isGreenBaseline
                ? tr("Routine Baseline (GREEN)")
                : stress.alternateHaven?.name ?? tr("No alternate shelter in perimeter")}
            </p>
            <p className="mt-1 text-[10px] text-[#6d838e]">
              {stress.effectiveShelters} {tr("usable shelters")} ·{" "}
              {stress.simulatedVerifiedCap !== null
                ? `${stress.simulatedVerifiedCap} ${tr("verified beds")}`
                : tr("OSM bed audit pending")}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Displays authoritative regional historical hazard context for the Historical Replay workspace.
 */
export function WorkspaceHistoricalCatalogSection({
  context,
}: {
  context: IndiaLocationContext;
}) {
  const { tr, trTier } = useLanguage();
  const hp = context.hazardProfile;
  return (
    <section
      data-testid="workspace-historical-catalog"
      className="rounded-2xl border border-[#d6e4e7] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e7edef] pb-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#1d788d]">
            {tr("Authoritative Historical Event Context")}
          </p>
          <h2 className="mt-0.5 text-sm font-bold text-[#15384f]">
            {tr("Verified Historical Footprints & Past Incidents")} — {context.location.name}
          </h2>
        </div>
        <span className="rounded-full bg-[#eaf5f7] px-2.5 py-1 text-[10px] font-bold text-[#17627d]">
          CWC · ISRO/GSI · IBTrACS · NCS
        </span>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#e3ecee] bg-[#f8fbfc] p-3">
          <p className="text-[9px] font-bold uppercase text-[#7c9099]">{tr("NRSC Flood History")}</p>
          <p className="mt-1 text-sm font-bold text-[#15384f]">
            {hp?.flood?.insideHistoricalFloodExtent ? tr("Inside Flood Footprint") : tr("Outside Flood Polygon")}
          </p>
          <p className="mt-1 text-[10px] text-[#5e7782]">
            {hp?.flood?.nearestCwcGauge?.stationName
              ? `${tr("Nearest gauge:")} ${hp.flood.nearestCwcGauge.stationName}`
              : hp?.flood?.nearestRiver ?? tr("Basin hydrology baseline")}
          </p>
        </div>

        <div className="rounded-xl border border-[#e3ecee] bg-[#f8fbfc] p-3">
          <p className="text-[9px] font-bold uppercase text-[#7c9099]">{tr("ISRO/GSI Landslide")}</p>
          <p className="mt-1 text-sm font-bold text-[#15384f]">
            {hp?.landslide?.nearestEvent?.name ?? (hp?.landslide?.status ? trTier(hp.landslide.status) : tr("LOW Susceptibility"))}
          </p>
          <p className="mt-1 text-[10px] text-[#5e7782]">
            {hp?.landslide?.nearestEvent
              ? `${tr("Ground zero:")} ${hp.landslide.nearestEvent.distanceKm} km ${tr("away")}`
              : `${tr("Atlas rank:")} ${hp?.landslide?.districtRank ? `#${hp.landslide.districtRank}/147` : tr("Unranked")}`}
          </p>
        </div>

        <div className="rounded-xl border border-[#e3ecee] bg-[#f8fbfc] p-3">
          <p className="text-[9px] font-bold uppercase text-[#7c9099]">{tr("IBTrACS Cyclones")}</p>
          <p className="mt-1 text-sm font-bold text-[#15384f]">
            {trTier(hp?.cyclone?.status ?? "LOW")} {tr("Track Zone")}
          </p>
          <p className="mt-1 text-[10px] text-[#5e7782]">
            {hp?.cyclone?.distanceToCoastKm != null
              ? `${hp.cyclone.distanceToCoastKm} km ${tr("from shoreline")}`
              : tr("Inland continental extent")}
          </p>
        </div>

        <div className="rounded-xl border border-[#e3ecee] bg-[#f8fbfc] p-3">
          <p className="text-[9px] font-bold uppercase text-[#7c9099]">{tr("Shoreline & Seismic")}</p>
          <p className="mt-1 text-sm font-bold text-[#15384f]">
            {tr(hp?.seismic?.zone ?? "Zone II")} · {tr("Erosion")} {trTier(hp?.erosion?.status ?? "LOW")}
          </p>
          <p className="mt-1 text-[10px] text-[#5e7782]">{tr("BIS IS 1893:2016 regulatory baseline")}</p>
        </div>
      </div>
    </section>
  );
}

function hazardStatusScore(status?: string): number {
  if (status === "CRITICAL") return 92;
  if (status === "HIGH") return 74;
  if (status === "MODERATE") return 48;
  if (status === "LOW") return 18;
  return 10;
}

/**
 * Derives chart datasets for Dashboard analytics strictly from the selected IndiaLocationContext.
 */
export function computeLocationInsightsCharts(
  context: IndiaLocationContext,
  language: Language = "en"
) {
  const canonical = resolveCanonicalDecisionState(context);
  const hp = context.hazardProfile;
  const comps = context.decision?.responsePriority?.components;

  const domainLabels: Record<Language, Record<string, string>> = {
    en: {
      Flood: "Flood",
      Landslide: "Landslide",
      Cyclone: "Cyclone",
      Seismic: "Seismic",
      Erosion: "Erosion",
      Hazard: "Hazard",
      Exposure: "Exposure",
      Vulnerab: "Vulnerab.",
      Capacity: "Capacity",
      Access: "Access",
      Composite: "Composite",
      Weather: "Weather",
    },
    hi: {
      Flood: "बाढ़",
      Landslide: "भूस्खलन",
      Cyclone: "चक्रवात",
      Seismic: "भूकंप",
      Erosion: "कटाव",
      Hazard: "आपदा",
      Exposure: "प्रभाव",
      Vulnerab: "संवेदनशीलता",
      Capacity: "क्षमता",
      Access: "पहुँच",
      Composite: "समग्र",
      Weather: "मौसम",
    },
    te: {
      Flood: "వరద",
      Landslide: "కొండచరియ",
      Cyclone: "తుఫాను",
      Seismic: "భూకంపం",
      Erosion: "కోత",
      Hazard: "విపత్తు",
      Exposure: "ప్రభావం",
      Vulnerab: "బలహీనత",
      Capacity: "సామర్థ్యం",
      Access: "రవాణా",
      Composite: "సమగ్ర",
      Weather: "వాతావరణం",
    },
  };
  const dl = domainLabels[language] ?? domainLabels.en;

  const hazardDomains = [
    { name: dl.Flood, value: hazardStatusScore(hp?.flood?.status), color: "#0284c7" },
    { name: dl.Landslide, value: hazardStatusScore(hp?.landslide?.status), color: "#d97706" },
    { name: dl.Cyclone, value: hazardStatusScore(hp?.cyclone?.status), color: "#e11d48" },
    { name: dl.Seismic, value: hazardStatusScore(hp?.seismic?.status), color: "#7c3aed" },
    { name: dl.Erosion, value: hazardStatusScore(hp?.erosion?.status), color: "#0d9488" },
  ];

  const priorityDrivers = comps
    ? [
        { name: dl.Hazard, score: Math.round((comps.hazardSeverity.normalizedValue / 30) * 100) },
        { name: dl.Exposure, score: Math.round((comps.populationExposure.normalizedValue / 20) * 100) },
        { name: dl.Vulnerab, score: Math.round((comps.vulnerability.normalizedValue / 20) * 100) },
        { name: dl.Capacity, score: Math.round((comps.capacityDeficit.normalizedValue / 15) * 100) },
        { name: dl.Access, score: Math.round((comps.accessibility.normalizedValue / 15) * 100) },
      ]
    : [
        { name: dl.Composite, score: canonical.hazardScore ?? 0 },
        { name: dl.Weather, score: context.screening.riskScore ?? 0 },
      ];

  const dayPrefix = language === "hi" ? "दि+" : language === "te" ? "రో+" : "D+";
  const forecastTrend = (context.environment.forecast ?? []).slice(0, 7).map((day, idx) => ({
    name: day.date ? day.date.slice(5) : `${dayPrefix}${idx + 1}`,
    risk: day.precipitationProbability ?? Math.min(100, Math.round((day.temperatureMaxC ?? 25) * 2)),
    temp: day.temperatureMaxC ?? null,
  }));

  return { hazardDomains, priorityDrivers, forecastTrend };
}

/**
 * Interactive benchmark & validation case study gallery that switches the map location directly.
 */
export function WorkspaceCaseStudiesGallery({
  activeLocation,
  context,
  onSelectLocation,
}: {
  activeLocation: IndiaLocation;
  context?: IndiaLocationContext;
  onSelectLocation: (loc: IndiaLocation) => void;
}) {
  const { tr, trHazard, trTier, trCategory } = useLanguage();
  const canonical = resolveCanonicalDecisionState(context);
  return (
    <section
      data-testid="workspace-case-studies-gallery"
      className="rounded-2xl border border-[#d6e4e7] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.04)]"
    >
      {context && (
        <div
          data-testid="active-location-case-profile"
          className="mb-4 rounded-xl border border-[#b9dce2] bg-[#f3fafb] p-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#17627d]">
                {tr("Active Selected Area Case Profile")}
              </p>
              <h3 className="mt-0.5 text-sm font-bold text-[#15384f]">
                {context.location.name} ({trCategory(context.location.category)} · {tr(context.location.address.state ?? "India")})
              </h3>
            </div>
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[9.5px] font-extrabold uppercase",
                canonicalTierBadgeClass(canonical.hazardTier)
              )}
            >
              {trTier(canonical.hazardTier)} · {trHazard(canonical.primaryHazard)}
            </span>
          </div>
          <div className="mt-2.5 grid gap-2 text-[10.5px] sm:grid-cols-4">
            <div className="rounded-lg bg-white px-2.5 py-1.5 border border-[#dcebed]">
              <span className="text-[#718894] block text-[9px] font-bold uppercase">{tr("Coordinates")}</span>
              <strong className="text-[#15384f]">
                {context.location.latitude.toFixed(3)}°N, {context.location.longitude.toFixed(3)}°E
              </strong>
            </div>
            <div className="rounded-lg bg-white px-2.5 py-1.5 border border-[#dcebed]">
              <span className="text-[#718894] block text-[9px] font-bold uppercase">{tr("Census Population")}</span>
              <strong className="text-[#15384f]">
                {canonical.areaPopulation != null ? canonical.areaPopulation.toLocaleString("en-IN") : tr("Unavailable")}
              </strong>
            </div>
            <div className="rounded-lg bg-white px-2.5 py-1.5 border border-[#dcebed]">
              <span className="text-[#718894] block text-[9px] font-bold uppercase">{tr("Exposed Habitations")}</span>
              <strong className="text-[#15384f]">
                {canonical.exposedHabitationsCount} ({canonical.exposedPopulationEstimate?.toLocaleString("en-IN") ?? tr("0 / Unverified")})
              </strong>
            </div>
            <div className="rounded-lg bg-white px-2.5 py-1.5 border border-[#dcebed]">
              <span className="text-[#718894] block text-[9px] font-bold uppercase">{tr("Primary Haven")}</span>
              <strong className="text-[#15384f] truncate block">
                {canonical.isGreenBaseline ? tr("None req. (GREEN)") : canonical.bestCandidate?.name ?? tr("Screening pending")}
              </strong>
            </div>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e7edef] pb-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#1d788d]">
            {tr("Pan-India Benchmark & Acceptance Registry")}
          </p>
          <h2 className="mt-0.5 text-sm font-bold text-[#15384f]">
            {tr("Interactive Validation Case Studies (Click to Load on Live Map)")}
          </h2>
        </div>
        <span className="rounded-full bg-[#eaf5f7] px-2.5 py-1 text-[10px] font-bold text-[#17627d]">
          {tr("Cases A–D + National Holdouts")}
        </span>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {BENCHMARK_CASE_STUDIES.map((preset) => {
          const isCurrent =
            activeLocation.name.toLowerCase() === preset.location.name.toLowerCase();
          return (
            <div
              key={preset.code}
              className={cn(
                "flex flex-col justify-between rounded-xl border p-3.5 transition",
                isCurrent
                  ? "border-[#1d788d] bg-[#f1f9fa] shadow-sm"
                  : "border-[#dce7ea] bg-white hover:border-[#8bbdc7]"
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-[#e6f3f6] px-2 py-0.5 text-[9px] font-extrabold text-[#17627d]">
                    {tr(preset.code)} · {tr(preset.hazardTag)}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[9px] font-extrabold",
                      preset.expectedTier === "RED"
                        ? "bg-rose-100 text-rose-800"
                        : "bg-emerald-100 text-emerald-800"
                    )}
                  >
                    {trTier(preset.expectedTier)}
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-bold text-[#15384f]">{tr(preset.title)}</h3>
                <p className="text-[10px] font-medium text-[#6c8490]">{tr(preset.subtitle)}</p>
                <p className="mt-2 text-[11px] leading-relaxed text-[#526c79]">
                  {tr(preset.summary)}
                </p>
              </div>
              <Button
                type="button"
                onClick={() => onSelectLocation(preset.location)}
                variant={isCurrent ? "default" : "outline"}
                size="sm"
                className={cn(
                  "mt-3 h-8 w-full rounded-lg text-xs font-semibold",
                  isCurrent && "bg-[#17627d] hover:bg-[#124d63]"
                )}
              >
                <MapPin className="mr-1.5 h-3.5 w-3.5" />
                {isCurrent ? tr("Active on Map") : tr("Load Case on Map")}
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Spatial dataset coverage banner for the Dataset Lab workspace.
 */
export function WorkspaceDatasetCoverageHeader({
  context,
}: {
  context: IndiaLocationContext;
}) {
  const { tr } = useLanguage();
  const categories = context.evidenceCoverage?.categories ?? [];
  return (
    <section
      data-testid="workspace-dataset-coverage"
      className="rounded-2xl border border-[#d6e4e7] bg-white p-4 shadow-[0_12px_30px_rgba(28,55,70,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e7edef] pb-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#1d788d]">
            {tr("Active Location Data Inventory")}
          </p>
          <h2 className="mt-0.5 text-sm font-bold text-[#15384f]">
            {context.location.name} — {tr("Authoritative Source Coverage")} ({tr(context.evidenceCoverage?.label ?? "Active")})
          </h2>
        </div>
        <span className="rounded-full bg-[#eaf5f7] px-2.5 py-1 text-[10px] font-bold text-[#17627d]">
          CRS: EPSG:4326
        </span>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map((cat) => (
          <div
            key={cat.id}
            className="rounded-xl border border-[#e3ecef] bg-[#f8fbfc] p-2.5 text-[10px]"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-[#274b60] truncate">{tr(cat.name)}</span>
              <span
                className={cn(
                  "shrink-0 rounded px-1.5 py-0.5 text-[8px] font-bold uppercase",
                  cat.available
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                )}
              >
                {tr(cat.status)}
              </span>
            </div>
            <p className="mt-1 truncate text-[#667d89]">{tr(cat.details ?? "")}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
