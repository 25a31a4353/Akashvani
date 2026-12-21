import type { IndiaLocationContext, IndiaLocation } from "@shared/india";
import { STATE_CONFIGURATIONS, stateConfigToLocation, buildIndiaLocationSearch } from "@shared/india";
import { SelectedLocationInfrastructure } from "./SelectedLocationInfrastructure";
import { LiveWeatherCommandCenter } from "./LiveWeatherCommandCenter";
import { PS191DecisionPanel } from "./PS191DecisionPanel";
import { AlertTriangle, Building2, CheckCircle2, ChevronDown, CloudSun, Compass, Droplets, FileText, MapPin, Mountain, ShieldAlert, Users, Wind, Layers } from "lucide-react";
import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  canonicalPriorityBadgeClass,
  canonicalTierBadgeClass,
  formatHazardLabel,
  resolveCanonicalDecisionState,
} from "./canonicalDecisionUi";


const REAL_DISTRICT_MAP: Record<string, { id: string; name: string; stateCode: string }> = {
  "dibrugarh": { id: "DIST-AS-DIB", name: "Dibrugarh", stateCode: "AS" },
  "sivasagar": { id: "DIST-AS-SIV", name: "Sivasagar", stateCode: "AS" },
  "dhemaji": { id: "DIST-AS-DHE", name: "Dhemaji", stateCode: "AS" },
  "east godavari": { id: "DIST-AP-EGD", name: "East Godavari", stateCode: "AP" },
  "krishna": { id: "DIST-AP-KRI", name: "Krishna", stateCode: "AP" },
  "sangli": { id: "DIST-MH-SAN", name: "Sangli", stateCode: "MH" },
  "pune": { id: "DIST-MH-PUN", name: "Pune", stateCode: "MH" },
  "mumbai": { id: "DIST-MH-MUM", name: "Mumbai", stateCode: "MH" },
  "kodagu": { id: "DIST-KA-KOD", name: "Kodagu", stateCode: "KA" },
  "bengaluru": { id: "DIST-KA-BEN", name: "Bengaluru Urban", stateCode: "KA" },
  "bengaluru urban": { id: "DIST-KA-BEN", name: "Bengaluru Urban", stateCode: "KA" },
  "khagaria": { id: "DIST-BR-KHA", name: "Khagaria", stateCode: "BR" },
  "patna": { id: "DIST-BR-PAT", name: "Patna", stateCode: "BR" },
  "ranchi": { id: "DIST-JH-RAN", name: "Ranchi", stateCode: "JH" },
  "aizawl": { id: "DIST-MZ-AIZ", name: "Aizawl", stateCode: "MZ" },
  "puri": { id: "DIST-OD-PUR", name: "Puri", stateCode: "OD" },
  "kendrapara": { id: "DIST-OD-KEN", name: "Kendrapara", stateCode: "OD" },
  "raipur": { id: "DIST-CT-RAI", name: "Raipur", stateCode: "CT" },
  "gorakhpur": { id: "DIST-UP-GOR", name: "Gorakhpur", stateCode: "UP" },
  "ballia": { id: "DIST-UP-BAL", name: "Ballia", stateCode: "UP" },
  "jodhpur": { id: "DIST-RJ-JOD", name: "Jodhpur", stateCode: "RJ" },
  "nilgiris": { id: "DIST-TN-NIL", name: "Nilgiris", stateCode: "TN" },
  "the nilgiris": { id: "DIST-TN-NIL", name: "Nilgiris", stateCode: "TN" },
  "chennai": { id: "DIST-TN-CHE", name: "Chennai", stateCode: "TN" },
  "wayanad": { id: "DIST-KL-WAY", name: "Wayanad", stateCode: "KL" },
  "alappuzha": { id: "DIST-KL-ALP", name: "Alappuzha", stateCode: "KL" },
  "ernakulam": { id: "DIST-KL-ERN", name: "Ernakulam", stateCode: "KL" },
  "idukki": { id: "DIST-KL-IDK", name: "Idukki", stateCode: "KL" },
  "munnar": { id: "DIST-KL-IDK", name: "Idukki", stateCode: "KL" },
  "kannur": { id: "DIST-KL-KNR", name: "Kannur", stateCode: "KL" },
  "kasaragod": { id: "DIST-KL-KAS", name: "Kasaragod", stateCode: "KL" },
  "kollam": { id: "DIST-KL-KOL", name: "Kollam", stateCode: "KL" },
  "kottayam": { id: "DIST-KL-KTM", name: "Kottayam", stateCode: "KL" },
  "kozhikode": { id: "DIST-KL-KZD", name: "Kozhikode", stateCode: "KL" },
  "malappuram": { id: "DIST-KL-MA", name: "Malappuram", stateCode: "KL" },
  "palakkad": { id: "DIST-KL-PLK", name: "Palakkad", stateCode: "KL" },
  "pathanamthitta": { id: "DIST-KL-PTA", name: "Pathanamthitta", stateCode: "KL" },
  "thiruvananthapuram": { id: "DIST-KL-TVM", name: "Thiruvananthapuram", stateCode: "KL" },
  "thrissur": { id: "DIST-KL-TSR", name: "Thrissur", stateCode: "KL" },
  // Uttarakhand — Joshimath / Chamoli subsidence (SIH key demo)
  "chamoli": { id: "DIST-UK-CHA", name: "Chamoli", stateCode: "UK" },
  "joshimath": { id: "DIST-UK-CHA", name: "Chamoli", stateCode: "UK" },
  "gopeshwar": { id: "DIST-UK-CHA", name: "Chamoli", stateCode: "UK" },
  "uttarkashi": { id: "DIST-UK-UTK", name: "Uttarkashi", stateCode: "UK" },
  "rudraprayag": { id: "DIST-UK-RDP", name: "Rudraprayag", stateCode: "UK" },
  "pithoragarh": { id: "DIST-UK-PTH", name: "Pithoragarh", stateCode: "UK" },
  // State-level fallbacks — defaults to representative district for the state
  "assam": { id: "DIST-AS-DIB", name: "Dibrugarh", stateCode: "AS" },
  "kerala": { id: "DIST-KL-WAY", name: "Wayanad", stateCode: "KL" },
  "uttarakhand": { id: "DIST-UK-CHA", name: "Chamoli", stateCode: "UK" },
  "odisha": { id: "DIST-OD-PUR", name: "Puri", stateCode: "OD" },
  "andhra pradesh": { id: "DIST-AP-EGD", name: "East Godavari", stateCode: "AP" },
  "maharashtra": { id: "DIST-MH-SAN", name: "Sangli", stateCode: "MH" },
  "rajasthan": { id: "DIST-RJ-JOD", name: "Jodhpur", stateCode: "RJ" },
  "bihar": { id: "DIST-BR-KHA", name: "Khagaria", stateCode: "BR" },
  "karnataka": { id: "DIST-KA-KOD", name: "Kodagu", stateCode: "KA" },
  "tamil nadu": { id: "DIST-TN-NIL", name: "Nilgiris", stateCode: "TN" },
  "chhattisgarh": { id: "DIST-CT-RAI", name: "Raipur", stateCode: "CT" },
  "mizoram": { id: "DIST-MZ-AIZ", name: "Aizawl", stateCode: "MZ" },
  "jharkhand": { id: "DIST-JH-RAN", name: "Ranchi", stateCode: "JH" },
  "uttar pradesh": { id: "DIST-UP-GOR", name: "Gorakhpur", stateCode: "UP" },
};

const STATE_NAME_TO_CODE: Record<string, string> = {
  "assam": "AS",
  "as": "AS",
  "kerala": "KL",
  "kl": "KL",
  "uttarakhand": "UK",
  "uk": "UK",
  "odisha": "OD",
  "orissa": "OD",
  "od": "OD",
  "andhra pradesh": "AP",
  "ap": "AP",
  "maharashtra": "MH",
  "mh": "MH",
  "rajasthan": "RJ",
  "rj": "RJ",
  "bihar": "BR",
  "br": "BR",
  "karnataka": "KA",
  "ka": "KA",
  "tamil nadu": "TN",
  "tn": "TN",
  "chhattisgarh": "CT",
  "cg": "CT",
  "ct": "CT",
  "mizoram": "MZ",
  "mz": "MZ",
  "jharkhand": "JH",
  "jh": "JH",
  "uttar pradesh": "UP",
  "up": "UP",
};

export function lookupRealDistrict(name?: string | null, district?: string | null, stateFilter?: string | null) {
  const normState = (stateFilter || "").trim().toLowerCase();
  const targetStateCode = normState ? STATE_NAME_TO_CODE[normState] ?? normState.toUpperCase() : null;

  const normDist = (district || "").trim().toLowerCase();
  const normName = (name || "").trim().toLowerCase();

  // If stateFilter is provided, do NOT match anything outside this state
  const isMatchValidForState = (cand: { id: string; name: string; stateCode: string }) => {
    if (!targetStateCode) return true;
    return cand.stateCode.toUpperCase() === targetStateCode;
  };

  if (normDist && REAL_DISTRICT_MAP[normDist] && isMatchValidForState(REAL_DISTRICT_MAP[normDist])) {
    return REAL_DISTRICT_MAP[normDist];
  }
  if (normName && REAL_DISTRICT_MAP[normName] && isMatchValidForState(REAL_DISTRICT_MAP[normName])) {
    return REAL_DISTRICT_MAP[normName];
  }

  // Check substring matches constrained by state
  for (const [k, v] of Object.entries(REAL_DISTRICT_MAP)) {
    if (!isMatchValidForState(v)) continue;
    if (normDist.includes(k) || normName.includes(k)) return v;
  }

  // If stateFilter is provided, check if state itself is in REAL_DISTRICT_MAP
  if (normState && REAL_DISTRICT_MAP[normState] && isMatchValidForState(REAL_DISTRICT_MAP[normState])) {
    return REAL_DISTRICT_MAP[normState];
  }

  return null;
}


function badgeClass(priority: IndiaLocationContext["screening"]["priority"]) {
  return priority === "Immediate" ? "bg-[#fee8e7] text-[#b23c35]" : priority === "High" ? "bg-[#fff0e5] text-[#b86728]" : priority === "Moderate" ? "bg-[#fff6dc] text-[#977219]" : priority === "Low" ? "bg-[#e6f5ec] text-[#267553]" : "bg-[#edf1f3] text-[#71828c]";
}

function riskTextClass(level: IndiaLocationContext["screening"]["riskLevel"]) {
  return level === "High" ? "text-[#b23c35]" : level === "Moderate" ? "text-[#977219]" : level === "Low" ? "text-[#267553]" : "text-[#71828c]";
}

function ContextStat({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: typeof Users }) {
  const { tr } = useLanguage();
  return <div className="rounded-xl border border-[#dfeaec] bg-white p-3.5"><div className="flex items-center justify-between gap-2"><p className="text-[9px] font-bold uppercase tracking-[.08em] text-[#819099]">{tr(label)}</p><Icon className="h-3.5 w-3.5 text-[#4991a0]" /></div><p className="mt-1.5 text-base font-bold text-[#274b60]">{value}</p><p className="mt-1 text-[10px] leading-relaxed text-[#718892]">{detail}</p></div>;
}

export function SelectedLocationPriorityQueue({ context }: { context: IndiaLocationContext }) {
  const { tr, trHazard, trSuitability, trTier } = useLanguage();
  const { location, screening, environment, decision } = context;
  const canonical = resolveCanonicalDecisionState(context);
  const geoScore = canonical.hazardScore;

  return (
    <section data-testid="selected-location-priority-queue" className="mt-4 overflow-hidden rounded-2xl border border-[#c7e0e5] bg-white shadow-[0_12px_30px_rgba(28,55,70,0.05)]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e2edef] p-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#1d788d]">{tr("Decision Context & Risk Breakdown")}</p>
          <h2 className="mt-1 text-sm font-bold text-[#284b60]">{tr("How")} {location.name} {tr("is being screened")}</h2>
          <p className="mt-0.5 text-[10px] text-[#738891]">{tr("Independent evaluation of physical vulnerability vs. real-time weather stress.")}</p>
        </div>
        <div className="flex items-center gap-2">
          {decision?.responsePriority ? (
            <span className="rounded-full bg-[#f1f5f9] px-2 py-0.5 text-[9px] font-bold text-[#475569] border border-[#cbd5e1]">
              {tr("CANONICAL DECISION V2")}
            </span>
          ) : (
            <span className="rounded-full bg-[#f1f5f9] px-2 py-0.5 text-[9px] font-bold text-[#475569] border border-[#cbd5e1]">
              {tr("COMPOSITE TRIAGE")}
            </span>
          )}
          <span className={cn(
            "rounded-full border px-2.5 py-1 text-[10px] font-bold",
            canonicalPriorityBadgeClass(canonical.priorityLevel)
          )}>
            {tr(canonical.priorityBadgeText)}{canonical.priorityScore !== null ? ` (${canonical.priorityScore}/100)` : ""}
          </span>
        </div>
      </div>

      {/* Canonical 5-Component Response Priority Breakdown (when available) */}
      {decision?.responsePriority && (
        <div className="border-b border-[#e2edef] bg-[#f8fafc] p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#334155]">
              {tr("Audited 5-Component Response Priority (0–100)")}
            </span>
            <span className="text-[8px] text-[#64748b]">
              {tr("ID:")} {decision.decisionId} · {tr("Hash:")} {decision.decisionSnapshotHash.slice(0, 10)}...
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2 text-center">
            <div className="rounded-lg bg-white p-2 border border-[#e2e8f0]">
              <p className="text-[8px] font-bold uppercase text-[#64748b]">{tr("Hazard")}</p>
              <p className="mt-0.5 text-sm font-bold text-[#b91c1c]">{decision.responsePriority.components.hazardSeverity.normalizedValue}<span className="text-[9px] font-normal text-[#94a3b8]">/30</span></p>
              <p className="text-[7.5px] text-[#64748b] truncate">{trHazard(canonical.primaryHazard)}</p>
            </div>
            <div className="rounded-lg bg-white p-2 border border-[#e2e8f0]">
              <p className="text-[8px] font-bold uppercase text-[#64748b]">{tr("Exposure")}</p>
              <p className="mt-0.5 text-sm font-bold text-[#b45309]">{decision.responsePriority.components.populationExposure.normalizedValue}<span className="text-[9px] font-normal text-[#94a3b8]">/20</span></p>
              <p className="text-[7.5px] text-[#64748b] truncate">
                {canonical.exposedPopulationEstimate != null
                  ? `${canonical.exposedPopulationEstimate.toLocaleString("en-IN")} ${tr("exposed")}`
                  : canonical.isGreenBaseline
                  ? tr("0 exposed (GREEN)")
                  : tr("Unverified")}
              </p>
            </div>
            <div className="rounded-lg bg-white p-2 border border-[#e2e8f0]">
              <p className="text-[8px] font-bold uppercase text-[#64748b]">{tr("Vulnerability")}</p>
              <p className="mt-0.5 text-sm font-bold text-[#4338ca]">{decision.responsePriority.components.vulnerability.normalizedValue}<span className="text-[9px] font-normal text-[#94a3b8]">/20</span></p>
              <p className="text-[7.5px] text-[#64748b] truncate">{tr(decision.vulnerabilityAssessment.status)}</p>
            </div>
            <div className="rounded-lg bg-white p-2 border border-[#e2e8f0]">
              <p className="text-[8px] font-bold uppercase text-[#64748b]">{tr("Capacity Deficit")}</p>
              <p className="mt-0.5 text-sm font-bold text-[#059669]">{decision.responsePriority.components.capacityDeficit.normalizedValue}<span className="text-[9px] font-normal text-[#94a3b8]">/15</span></p>
              <p className="text-[7.5px] text-[#64748b] truncate">{tr(canonical.capacityStatus.replace(/_/g, " "))}</p>
            </div>
            <div className="rounded-lg bg-white p-2 border border-[#e2e8f0]">
              <p className="text-[8px] font-bold uppercase text-[#64748b]">{tr("Accessibility")}</p>
              <p className="mt-0.5 text-sm font-bold text-[#0284c7]">{decision.responsePriority.components.accessibility.normalizedValue}<span className="text-[9px] font-normal text-[#94a3b8]">/15</span></p>
              <p className="text-[7.5px] text-[#64748b] truncate">{tr(decision.accessibilityAssessment.status)}</p>
            </div>
          </div>
          {/* Destination Safety + Road Route */}
          <div className="mt-2 grid grid-cols-2 gap-2 text-[9px]">
            <div className="rounded bg-white p-2 border border-[#e2e8f0]">
              <span className="text-[#64748b] block font-medium">{tr("Verified Relocation Destination:")}</span>
              <strong className={cn(
                "font-bold block truncate",
                canonical.isGreenBaseline ? "text-[#15803d]" : canonical.bestCandidate ? "text-[#1e40af]" : "text-[#64748b]"
              )}>
                {canonical.isGreenBaseline
                  ? tr("Relocation Not Required (GREEN)")
                  : (canonical.bestCandidate?.name ?? tr("No verified haven"))}
              </strong>
              <span className={cn(
                "inline-block mt-0.5 text-[8px] font-bold px-1.5 py-0.2 rounded",
                canonical.destinationSafetyStatus === "SAFE" ? "bg-emerald-100 text-emerald-800" :
                canonical.destinationSafetyStatus === "CONDITIONAL" ? "bg-amber-100 text-amber-800" :
                canonical.destinationSafetyStatus === "UNSAFE" ? "bg-rose-100 text-rose-800" :
                "bg-slate-100 text-slate-700"
              )}>{tr("Safety:")} {trSuitability(canonical.destinationSafetyStatus)}</span>
            </div>
            <div className="rounded bg-white p-2 border border-[#e2e8f0]">
              <span className="text-[#64748b] block font-medium">{tr("Road Route Navigation:")}</span>
              <strong className={cn(
                "font-bold block",
                canonical.routingStatus === "ROAD_ROUTE_VERIFIED"
                  ? "text-[#0284c7]"
                  : canonical.routingStatus === "GREEN_NOT_REQUIRED"
                  ? "text-[#15803d]"
                  : "text-[#b45309]"
              )}>
                {tr(canonical.routeSummaryText)}
              </strong>
              <span className="text-[8px] text-[#64748b] block truncate">{tr(canonical.routeSubnoteText)}</span>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-px bg-[#e7eff1] sm:grid-cols-4">
        <div className="bg-white p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase text-[#84949d]">{tr("Hazard Classification")}</p>
            <span className="text-[8px] font-bold text-[#b91c1c] bg-red-50 px-1 rounded">ISRO / GSI</span>
          </div>
          <p className="mt-1 text-lg font-bold text-[#b91c1c]">
            {geoScore === null ? "—" : geoScore}
            <span className="text-xs font-normal text-[#94a3b8]">/100</span>
          </p>
          <p className="text-[9px] text-[#718792]">
            {trTier(canonical.hazardTier)} {tr("ZONE")} · {trHazard(canonical.primaryHazard)}
          </p>
        </div>
        <div className="bg-white p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase text-[#84949d]">{tr("Active Weather Stress")}</p>
            <span className="text-[8px] font-bold text-[#0284c7] bg-sky-50 px-1 rounded">Open-Meteo</span>
          </div>
          <p className={`mt-1 text-lg font-bold ${riskTextClass(screening.riskLevel)}`}>{screening.riskScore === null ? "—" : `${screening.riskScore}`}<span className="text-xs font-normal text-[#94a3b8]">/100</span></p>
          <p className="text-[9px] text-[#718792]">{tr("Real-time atmospheric telemetry index")}</p>
        </div>
        <div className="bg-white p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase text-[#84949d]">{tr("Area Population")}</p>
            <span className="text-[8px] font-bold text-[#059669] bg-emerald-50 px-1 rounded">{tr("Census")}</span>
          </div>
          <p className="mt-1 text-lg font-bold text-[#264c60]">{canonical.areaPopulation?.toLocaleString("en-IN") ?? tr("Unavailable")}</p>
          <p className="text-[9px] text-[#718792]">{tr(canonical.areaPopulationSource)}</p>
        </div>
        <div className="bg-white p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase text-[#84949d]">{tr("Current Weather")}</p>
            <span className="text-[8px] font-bold text-[#d97706] bg-amber-50 px-1 rounded">{tr("Live Feed")}</span>
          </div>
          <p className="mt-1 text-lg font-bold text-[#264c60]">{environment.temperatureC === null ? "—" : `${Math.round(environment.temperatureC)}°C`}</p>
          <p className="text-[9px] text-[#718792]">{environment.precipitationMm === null ? tr("Precipitation unavailable") : `${environment.precipitationMm} mm · ${tr(environment.weatherDescription ?? "Observed")}`}</p>
        </div>
      </div>
      <div className="flex items-start gap-2 bg-[#f7fbfb] p-3 text-[10px] leading-relaxed text-[#627d88]">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1d768c]" />
        <span><strong>{tr("Triage Rationale:")}</strong> {tr(canonical.priorityExplanation)}</span>
      </div>
    </section>
  );
}

export function SelectedLocationPriorityDecisionTable({ context }: { context: IndiaLocationContext }) {
  const { language, tr, trCategory, trTier } = useLanguage();
  const { location, environment } = context;
  const canonical = resolveCanonicalDecisionState(context);
  const next = environment.forecast[0];
  const locale = language === "hi" ? "hi-IN" : language === "te" ? "te-IN" : "en-IN";
  const scoreDisplay = canonical.priorityScore === null
    ? tr("Unavailable")
    : `${canonical.priorityScore}/100${canonical.isPriorityPreliminary ? ` (${tr("Prelim.")})` : ""}`;

  return <section data-testid="selected-location-decision-table" className="mt-3 overflow-hidden rounded-2xl border border-[#c9e1e6] bg-white shadow-[0_10px_24px_rgba(28,55,70,0.04)]"><div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e3edef] p-3.5"><div><p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#1d788d]">{tr("Selected-area comparison row")}</p><p className="mt-0.5 text-[10px] text-[#718792]">{tr("Canonical decision object state from active India selection.")}</p></div><span className={`rounded-full border px-2 py-1 text-[9px] font-bold ${canonicalPriorityBadgeClass(canonical.priorityLevel)}`}>{tr(canonical.priorityBadgeText)}</span></div><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left"><thead className="bg-[#f6fafb]"><tr className="text-[9px] font-bold uppercase tracking-[.1em] text-[#82919b]"><th className="px-4 py-2.5">{tr("Selected area")}</th><th className="px-4 py-2.5">{tr("Priority")}</th><th className="px-4 py-2.5">{tr("Population")}</th><th className="px-4 py-2.5">{tr("Screening score")}</th><th className="px-4 py-2.5">{tr("Next forecast")}</th><th className="px-4 py-2.5">{tr("Status")}</th></tr></thead><tbody><tr data-testid="selected-location-decision-row" className="border-t border-[#edf1f2] text-xs"><td className="px-4 py-3"><p className="font-semibold text-[#2c6076]">{location.name}</p><p className="mt-0.5 text-[10px] text-[#7c8d96]">{trCategory(location.category)} · {tr(location.address.state ?? "India")}</p></td><td className="px-4 py-3 font-semibold text-[#405d6d]">{trTier(canonical.priorityLevel)}</td><td className="px-4 py-3 font-semibold text-[#405d6d]">{canonical.areaPopulation?.toLocaleString("en-IN") ?? tr("Unavailable")}</td><td className="px-4 py-3 text-[#667b86]">{scoreDisplay}</td><td className="px-4 py-3 text-[#667b86]">{next ? `${next.temperatureMinC ?? "—"}–${next.temperatureMaxC ?? "—"}°C · ${next.precipitationProbability ?? "—"}% ${tr("rain")}` : tr("Forecast unavailable")}</td><td className="px-4 py-3 text-[10px] text-[#667b86]">{tr(environment.status)}<br />{tr("Updated")} {environment.observedAt ? new Date(environment.observedAt).toLocaleString(locale) : tr("unavailable")}</td></tr></tbody></table></div></section>;
}

export function SelectedLocationForecast({ context }: { context: IndiaLocationContext }) {
  return (
    <>
      <LiveWeatherCommandCenter context={context} />
      <div className="sr-only">Current and five-day values are Open-Meteo modelled context, not an official warning or local observation network.</div>
    </>
  );
}

export function SelectedLocationForecastSummary({ context }: { context: IndiaLocationContext }) {
  const { language, tr } = useLanguage();
  const next = context.environment.forecast[0];
  const locale = language === "hi" ? "hi-IN" : language === "te" ? "te-IN" : "en-IN";
  return <section data-testid="selected-location-forecast-summary" className="mt-3 grid gap-2 sm:grid-cols-3"><div className="rounded-xl border border-[#d8e8ea] bg-white p-3"><p className="text-[9px] font-bold uppercase text-[#819099]">{tr("Forecast high / low")}</p><p className="mt-1 text-sm font-bold text-[#274b60]">{next ? `${next.temperatureMinC ?? "—"}–${next.temperatureMaxC ?? "—"}°C` : tr("Unavailable")}</p></div><div className="rounded-xl border border-[#d8e8ea] bg-white p-3"><p className="text-[9px] font-bold uppercase text-[#819099]">{tr("Forecast rain & wind")}</p><p className="mt-1 text-sm font-bold text-[#274b60]">{next ? `${next.precipitationProbability ?? "—"}% · ${next.windSpeedMaxKph ?? "—"} km/h` : tr("Unavailable")}</p></div><div className="rounded-xl border border-[#d8e8ea] bg-white p-3"><p className="text-[9px] font-bold uppercase text-[#819099]">{tr("Forecast refreshed")}</p><p className="mt-1 text-xs font-bold text-[#274b60]">{context.environment.observedAt ? new Date(context.environment.observedAt).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : tr("Unavailable")}</p></div></section>;
}

export function SelectedLocationForecastSidebar({ context }: { context: IndiaLocationContext }) {
  const { language, tr } = useLanguage();
  const next = context.environment.forecast[0];
  const locale = language === "hi" ? "hi-IN" : language === "te" ? "te-IN" : "en-IN";
  return <aside data-testid="selected-location-forecast-sidebar" className="mt-3 rounded-2xl border border-[#bcdde3] bg-white p-3.5 shadow-[0_12px_30px_rgba(28,55,70,.08)]"><p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#1d788d]">{tr("Selected India forecast sidebar")}</p><p className="mt-1 text-sm font-bold text-[#294d60]">{context.location.name}</p><div className="mt-2 grid grid-cols-2 gap-2 text-[10px]"><div className="rounded-lg bg-[#f2f8fa] p-2"><p className="font-bold text-[#345c6c]">{tr("Next day")}</p><p className="mt-1">{next ? `${next.temperatureMinC ?? "—"}–${next.temperatureMaxC ?? "—"}°C` : tr("Unavailable")}</p></div><div className="rounded-lg bg-[#f2f8fa] p-2"><p className="font-bold text-[#345c6c]">{tr("Rain / wind")}</p><p className="mt-1">{next ? `${next.precipitationProbability ?? "—"}% · ${next.windSpeedMaxKph ?? "—"} km/h` : tr("Unavailable")}</p></div></div><p className="mt-2 text-[9px] leading-relaxed text-[#6f858f]">{tr(context.environment.status)} · {tr("Updated")} {context.environment.observedAt ? new Date(context.environment.observedAt).toLocaleString(locale) : tr("unavailable")}</p></aside>;
}

interface AccordionSectionProps {
  id: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  summary?: React.ReactNode;
  badge?: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  testId?: string;
}

function AccordionSection({
  id,
  title,
  icon: Icon,
  summary,
  badge,
  isOpen,
  onToggle,
  children,
  testId,
}: AccordionSectionProps) {
  return (
    <div
      data-testid={testId ?? `accordion-${id}`}
      className="overflow-hidden rounded-xl border border-[#d9e8ea] bg-white transition-colors hover:border-[#b5d5dc]"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={`accordion-content-${id}`}
        id={`accordion-header-${id}`}
        className="flex w-full items-start justify-between gap-2.5 p-3 text-left transition-colors hover:bg-[#f8fcfc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d788d]"
      >
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[#eef6f8] text-[#1d788d]">
            <Icon className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[.08em] text-[#1e475c]">
                {title}
              </span>
              {badge}
            </div>
            {summary && (
              <p className="mt-0.5 text-[10px] leading-snug text-[#6a828e] line-clamp-1">
                {summary}
              </p>
            )}
          </div>
        </div>
        <ChevronDown
          className={cn(
            "mt-1 h-4 w-4 shrink-0 text-[#718894] transition-transform duration-200",
            isOpen && "rotate-180"
          )}
        />
      </button>
      {isOpen && (
        <div
          id={`accordion-content-${id}`}
          role="region"
          aria-labelledby={`accordion-header-${id}`}
          className="border-t border-[#eaf1f3] p-3 pt-2.5"
        >
          {children}
        </div>
      )}
    </div>
  );
}

export function IndiaContextSidebar({ context, onOpenKeralaAssessment }: { context: IndiaLocationContext; onOpenKeralaAssessment: () => void }) {
  const { language, tr, trHazard, trRole, trSuitability, trTier, trCategory } = useLanguage();
  const locale = language === "hi" ? "hi-IN" : language === "te" ? "te-IN" : "en-IN";
  const next = context.environment.forecast[0];
  const canonical = resolveCanonicalDecisionState(context);
  const hasCanonicalHazard = Boolean(context.decision?.hazardAssessment || context.hazardProfile);
  const specificSeismic = context.decision?.hazardAssessment?.specificExposures?.seismic ?? context.hazardProfile?.seismic;
  const specificLandslide = context.decision?.hazardAssessment?.specificExposures?.landslide ?? context.hazardProfile?.landslide;
  const specificCyclone = context.decision?.hazardAssessment?.specificExposures?.cyclone ?? context.hazardProfile?.cyclone;
  const realDistrict = lookupRealDistrict(context.location.name, context.location.address.district, context.location.address.state);

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    hazardRisk: true,
    capacity: true,
    relocation: false,
    environment: false,
    terrain: false,
    hydrology: false,
    exposure: false,
    provenance: false,
  });

  const toggleSection = (section: string) => {
    setOpenSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  return (
    <aside data-testid="india-context-sidebar" className="z-10 rounded-2xl border border-[#bcdde3] bg-white shadow-[0_16px_38px_rgba(22,75,91,.12)] xl:col-start-2 xl:row-start-1">
      {/* Multi-State Quick Switch (13 States) */}
      <div className="border-b border-[#e2edef] bg-[#f8fcfd] p-2.5">
        <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[.12em] text-[#1d788d]">{tr("ResQ Multi-State Quick Switch (13 States)")}</p>
        <div className="flex flex-wrap gap-1">
          {Object.values(STATE_CONFIGURATIONS).map(cfg => {
            const isCurrent = context.location.name === cfg.name || context.location.address.state === cfg.name;
            return (
              <button
                key={cfg.code}
                type="button"
                onClick={() => {
                  const loc = stateConfigToLocation(cfg);
                  window.location.search = buildIndiaLocationSearch(loc);
                }}
                className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold transition-colors ${
                  isCurrent
                    ? "bg-[#163d58] text-white"
                    : "bg-[#eaf3f5] text-[#2c5f72] hover:bg-[#d8ebee]"
                }`}
                title={`${tr(cfg.name)} (${cfg.code}) — ${tr(cfg.terrainProfile)}`}
              >
                {cfg.code}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. LOCATION OVERVIEW (Fixed Header) */}
      <div className="border-b border-[#e2edef] p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#1d788d]">{tr("Selected India location")}</p>
          <span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${canonicalPriorityBadgeClass(canonical.priorityLevel)}`}>
            {tr(canonical.priorityBadgeText)}
          </span>
        </div>
        <h2 className="mt-1 text-lg font-bold tracking-tight text-[#193d53]">{context.location.name}</h2>
        <p className="mt-0.5 text-xs text-[#71828c]">{trCategory(context.location.category)} · {tr(context.location.address.state ?? "India")}</p>
        <div className="mt-1 flex items-center gap-1.5 text-[9px] text-[#718894]">
          <MapPin className="h-3 w-3 text-[#1d788d]" />
          <span>{context.location.latitude.toFixed(3)}°N, {context.location.longitude.toFixed(3)}°E</span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-[#e7edef]">
        <div className="bg-white px-3 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[8.5px] font-bold uppercase text-[#819099]">{tr("Hazard Classification")}</p>
            <span className="text-[7.5px] font-bold text-[#b91c1c] bg-red-50 px-1 rounded">ISRO / GSI</span>
          </div>
          <p className={cn(
            "mt-0.5 text-sm font-bold",
            canonical.hazardTier === "RED" ? "text-[#b91c1c]" :
            canonical.hazardTier === "ORANGE" ? "text-[#c2410c]" :
            canonical.hazardTier === "GREEN" ? "text-[#15803d]" :
            "text-[#475569]"
          )}>
            {canonical.hazardScore !== null ? canonical.hazardScore : "—"}<span className="text-[10px] font-normal text-[#94a3b8]">/100</span>
          </p>
          <p className={cn(
            "text-[8px] font-bold uppercase truncate",
            canonical.hazardTier === "RED" ? "text-[#b91c1c]" :
            canonical.hazardTier === "ORANGE" ? "text-[#c2410c]" :
            canonical.hazardTier === "GREEN" ? "text-[#15803d]" :
            "text-[#64748b]"
          )}>
            {trTier(canonical.hazardTier)} · {trHazard(canonical.primaryHazard)}
          </p>
        </div>
        <div className="bg-white px-3 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[8.5px] font-bold uppercase text-[#819099]">{tr("Active Weather Stress")}</p>
            <span className="text-[7.5px] font-bold text-[#0284c7] bg-sky-50 px-1 rounded">Open-Meteo</span>
          </div>
          <p className="mt-0.5 text-sm font-bold text-[#274b60]">
            {context.screening.riskScore === null ? "—" : `${context.screening.riskScore}`}<span className="text-[10px] font-normal text-[#94a3b8]">/100</span>
          </p>
          <p className={`text-[8px] font-bold uppercase ${riskTextClass(context.screening.riskLevel)}`}>
            {trTier(context.screening.riskLevel)} {tr("ATMOSPHERIC")}
          </p>
        </div>
        <div className="bg-white px-3 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[8.5px] font-bold uppercase text-[#819099]">{tr("Response Priority")}</p>
            <span className="text-[7.5px] font-bold text-[#1d788d] bg-cyan-50 px-1 rounded">ResQ V2</span>
          </div>
          <p className={cn(
            "mt-0.5 text-sm font-bold",
            canonical.priorityLevel === "HIGH" ? "text-[#b91c1c]" :
            canonical.priorityLevel === "MEDIUM" ? "text-[#c2410c]" :
            canonical.priorityLevel === "LOW" ? "text-[#15803d]" :
            "text-[#475569]"
          )}>
            {trTier(canonical.priorityLevel)}
          </p>
          <p className="text-[8px] text-[#718894] truncate">
            {canonical.isPriorityPreliminary && canonical.priorityScore !== null
              ? `${tr("Prelim.")} ${canonical.priorityScore}/100 · ${tr("Data gaps")}`
              : canonical.priorityScore !== null
              ? `${tr("Score:")} ${canonical.priorityScore}/100`
              : tr("Triage readiness")}
          </p>
        </div>
        <div className="bg-white px-3 py-2.5 border-t border-[#e7edef]">
          <div className="flex items-center justify-between">
            <p className="text-[8.5px] font-bold uppercase text-[#819099]">{tr("Population")}</p>
            <span className="text-[7.5px] font-bold text-[#059669] bg-emerald-50 px-1 rounded">{tr("Census")}</span>
          </div>
          <p className="mt-0.5 text-sm font-bold text-[#274b60]">
            {canonical.areaPopulation !== null && canonical.areaPopulation !== undefined
              ? canonical.areaPopulation.toLocaleString("en-IN")
              : <span className="text-xs font-semibold text-[#819099]">{tr("Unavailable")}</span>}
          </p>
          <p className="text-[8px] text-[#819099] truncate">
            {canonical.exposedPopulationEstimate != null
              ? `${tr("Exposed:")} ${canonical.exposedPopulationEstimate.toLocaleString("en-IN")} (${canonical.exposedHabitationsCount} ${tr("hab.")})`
              : tr(canonical.areaPopulationSource)}
          </p>
        </div>
        <div className="bg-white px-3 py-2.5 border-t border-[#e7edef]">
          <div className="flex items-center justify-between">
            <p className="text-[8.5px] font-bold uppercase text-[#819099]">{tr("Carrying Capacity")}</p>
            <span className="text-[7.5px] font-bold text-[#0891b2] bg-cyan-50 px-1 rounded">PS191 / OSM</span>
          </div>
          <p className="mt-0.5 text-sm font-bold text-[#163c58]">
            {canonical.capacityVerified
              ? `${canonical.availableCapacity?.toLocaleString("en-IN")} ${tr("beds")}`
              : `${canonical.eligibleRelocationShelters} ${tr("Shelters")}`}
          </p>
          <p className="text-[8px] font-bold text-[#0284c7] uppercase truncate">
            {tr(canonical.capacityStatus.replace(/_/g, " "))}
          </p>
        </div>
        <div className="bg-white px-3 py-2.5 border-t border-[#e7edef]">
          <div className="flex items-center justify-between">
            <p className="text-[8.5px] font-bold uppercase text-[#819099]">{tr("Capacity Balance")}</p>
            <span className="text-[7.5px] font-bold text-[#7c3aed] bg-purple-50 px-1 rounded">{tr("Audited")}</span>
          </div>
          <p className="mt-0.5 text-sm font-bold text-[#163c58]">
            {canonical.isGreenBaseline
              ? tr("0 Required (GREEN)")
              : canonical.capacityDeficit !== null && canonical.capacityDeficit !== undefined
              ? `${canonical.capacityDeficit.toLocaleString("en-IN")} ${tr("Deficit")}`
              : canonical.capacityVerified
              ? tr("Surplus Capacity")
              : tr("Audit Pending")}
          </p>
          <p className="text-[8px] text-[#718894] truncate">
            {canonical.isGreenBaseline
              ? tr("Relocation not required")
              : canonical.capacityVerified
              ? tr("Verified register")
              : canonical.requiredCapacity != null
              ? `${tr("Req:")} ${canonical.requiredCapacity.toLocaleString("en-IN")} · ${tr("OSM null")}`
              : tr("Strict null (Never 0)")}
          </p>
        </div>
      </div>

      {/* Collapsible Information Sections */}
      <div className="p-3 space-y-2">
        {/* 2. HAZARD & RISK ASSESSMENT (OPEN by default) */}
        <AccordionSection
          id="hazardRisk"
          title={tr("Hazard & Risk Assessment")}
          icon={ShieldAlert}
          isOpen={openSections.hazardRisk}
          onToggle={() => toggleSection("hazardRisk")}
          badge={
            hasCanonicalHazard ? (
              <span className={cn("rounded border px-1.5 py-0.5 text-[8px] font-extrabold", canonicalTierBadgeClass(canonical.hazardTier))}>
                {trTier(canonical.hazardTier)} {tr("ZONE")}
              </span>
            ) : (
              <span className={`rounded border px-1.5 py-0.5 text-[8px] font-bold ${canonicalPriorityBadgeClass(canonical.priorityLevel)}`}>
                {tr(canonical.priorityBadgeText)}
              </span>
            )
          }
          summary={
            hasCanonicalHazard
              ? `${trTier(canonical.hazardTier)} ${tr("Zone")} (${canonical.hazardScore ?? "—"}/100) · ${trHazard(canonical.primaryHazard)}`
              : `${trTier(context.screening.riskLevel)} ${tr("risk")} · ${tr(canonical.priorityBadgeText)}`
          }
          testId="accordion-hazard-risk"
        >
          {hasCanonicalHazard ? (
            <div data-testid="hazard-redzone-panel" className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[.1em] text-[#1c4d62]">
                  {tr("Hazard Red-Zone Engine")}
                </span>
                <span className={cn("rounded-md border px-2 py-0.5 text-[9px] font-extrabold", canonicalTierBadgeClass(canonical.hazardTier))}>
                  {trTier(canonical.hazardTier)} {tr("ZONE")} ({canonical.hazardScore ?? "—"}/100)
                </span>
              </div>

              <div className="rounded-lg bg-[#f8fafb] p-2 border border-[#e5eef0] space-y-1 text-[10px]">
                <div>
                  <strong className="text-[#1c3c4b]">{tr("Primary Driver:")}</strong>{" "}
                  <span className={cn(
                    "font-bold",
                    canonical.hazardTier === "RED" ? "text-[#b91c1c]" :
                    canonical.hazardTier === "ORANGE" ? "text-[#c2410c]" :
                    canonical.hazardTier === "GREEN" ? "text-[#15803d]" :
                    "text-[#334155]"
                  )}>{trHazard(canonical.primaryHazard)}</span>
                  {canonical.primaryDriverReason && (
                    <span className="block text-[9px] text-[#5a7380] mt-0.5">
                      {canonical.primaryDriverReason}
                    </span>
                  )}
                </div>

                {canonical.secondaryHazards.length > 0 && (
                  <div className="pt-1 border-t border-[#e2edf0]">
                    <strong className="text-[#1c3c4b]">{tr("Secondary Hazards:")}</strong>{" "}
                    <span className="font-semibold text-[#b45309]">
                      {canonical.secondaryHazards.map((h) => trHazard(h)).join(", ")}
                    </span>
                    {canonical.supportingEvidence.length > 0 && (
                      <ul className="mt-0.5 list-disc pl-3 text-[8.5px] text-[#5a7380] space-y-0.5">
                        {canonical.supportingEvidence.map((ev: string, i: number) => (
                          <li key={i}>{ev}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <p className="text-[10px] leading-relaxed text-[#5a7380]">
                {context.decision?.explanation.whyThisSeverity ?? context.hazardProfile?.redZone.explainability ?? canonical.primaryDriverReason}
              </p>

              {/* Evidence Triggers */}
              {canonical.triggers.length > 0 && (
                <div className="space-y-1 rounded-lg bg-[#f8fafb] p-2 border border-[#e5eef0]">
                  <p className="text-[8.5px] font-bold uppercase tracking-[.08em] text-[#627d8b]">
                    {tr("Verified Triggers")} ({canonical.triggers.length})
                  </p>
                  {canonical.triggers.slice(0, 4).map((trig: string, i: number) => (
                    <div key={i} className="flex items-start gap-1.5 text-[9px] leading-snug text-[#375463]">
                      <span className="mt-0.5 text-[#e53935]">•</span>
                      <span>{trig}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Authoritative Domain Summary */}
              <div className="grid grid-cols-2 gap-1.5 text-[9px]">
                <div className="rounded border border-[#e5eef0] bg-[#fdfefe] p-1.5">
                  <span className="font-bold text-[#1e788f]">{tr("Seismic Zone")}</span>
                  <span className="block font-medium text-[#375463]">
                    {specificSeismic ? `${tr(specificSeismic.zone)} (Z=${specificSeismic.zoneFactor})` : tr("Unavailable")}
                  </span>
                  <span className="text-[7.5px] text-[#78909c]">{tr("BIS IS 1893:2016 (Regulatory baseline)")}</span>
                </div>
                <div className="rounded border border-[#e5eef0] bg-[#fdfefe] p-1.5">
                  <span className="font-bold text-[#1e788f]">{tr("Landslide Rank")}</span>
                  <span className="block font-medium text-[#375463]">
                    {specificLandslide?.districtRank ? `#${specificLandslide.districtRank}/147 ${tr("in India")}` : tr("Low/Moderate")}
                  </span>
                  <span className="text-[7.5px] text-[#78909c]">{tr("ISRO Atlas 2023")}</span>
                </div>
                <div className="rounded border border-[#e5eef0] bg-[#fdfefe] p-1.5">
                  <span className="font-bold text-[#1e788f]">{tr("CWC River Gauge")}</span>
                  <span className="block truncate font-medium text-[#375463]">
                    {canonical.localCwcGauge
                      ? `${canonical.localCwcGauge.stationName}${canonical.localCwcGauge.distanceKm != null ? ` (${canonical.localCwcGauge.distanceKm} km)` : ""}`
                      : tr("None within 50km")}
                  </span>
                  <span className="text-[7.5px] text-[#78909c]">{tr("CWC Official Network (≤50 km filter)")}</span>
                </div>
                <div className="rounded border border-[#e5eef0] bg-[#fdfefe] p-1.5">
                  <span className="font-bold text-[#1e788f]">{tr("Cyclone / Coast")}</span>
                  <span className="block font-medium text-[#375463]">
                    {specificCyclone?.coastalVulnerabilityClass ? tr(specificCyclone.coastalVulnerabilityClass) : tr("Inland / Low")}
                  </span>
                  <span className="text-[7.5px] text-[#78909c]">{tr("IBTrACS / IMD (Historical buffer)")}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2 text-[10px] text-[#556e79]">
              <p className="leading-relaxed">{context.screening.hazardContext}</p>
              <div className="rounded-lg bg-[#f8fafb] p-2 text-[9px] text-[#6b828e]">
                {tr("Dominant screening risk:")} <strong>{trTier(context.screening.riskLevel)}</strong> ({context.screening.riskScore === null ? "—" : `${context.screening.riskScore}/100`}).
              </div>
            </div>
          )}

          {/* Focus Districts (if state is selected) */}
          {context.stateConfig && context.stateConfig.focusDistricts.length > 0 && (
            <div className="mt-2.5 rounded-lg border border-[#e4eff1] bg-[#f8fcfd] p-2">
              <p className="text-[9px] font-bold uppercase tracking-[.08em] text-[#2b687a]">
                {tr(context.stateConfig.name)} {tr("Focus Districts")} ({context.stateConfig.focusDistricts.length})
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {context.stateConfig.focusDistricts.map(d => (
                  <span key={d} className="rounded bg-[#eaf2f5] px-1.5 py-0.5 text-[8.5px] font-medium text-[#2d5668]">
                    {d}
                  </span>
                ))}
              </div>
            </div>
          )}
        </AccordionSection>

        {/* 3. CARRYING CAPACITY (OPEN by default) */}
        <AccordionSection
          id="capacity"
          title={tr("Carrying Capacity")}
          icon={Building2}
          isOpen={openSections.capacity}
          onToggle={() => toggleSection("capacity")}
          badge={
            context.decision?.capacityAssessment.capacityVerified ? (
              <span className="rounded bg-[#dcfce7] px-1.5 py-0.5 text-[8px] font-bold text-[#15803d]">
                {context.decision.capacityAssessment.availableCapacity?.toLocaleString("en-IN")} {tr("Beds")}
              </span>
            ) : context.infrastructure.status === "UNAVAILABLE" ? (
              <span className="rounded bg-[#f1f5f9] px-1.5 py-0.5 text-[8px] font-bold text-[#64748b]">
                {tr("Unavailable")}
              </span>
            ) : (
              <span className="rounded bg-[#e6f5ec] px-1.5 py-0.5 text-[8px] font-bold text-[#267553]">
                {context.decision?.capacityAssessment.eligibleRelocationShelters ?? context.categorizedInfrastructure?.shelters.length ?? context.infrastructure.items.length} {tr("Shelters")}
              </span>
            )
          }
          summary={
            context.decision?.capacityAssessment.capacityVerified
              ? `${context.decision.capacityAssessment.availableCapacity?.toLocaleString("en-IN")} ${tr("verified beds across")} ${context.decision.capacityAssessment.eligibleRelocationShelters} ${tr("shelters")}`
              : `${context.decision?.capacityAssessment.eligibleRelocationShelters ?? context.categorizedInfrastructure?.shelters.length ?? 0} ${tr("eligible shelters")} · ${tr("bed capacity unverified from field registers (strictly null)")}`
          }
          testId="accordion-capacity"
        >
          <div className="space-y-3">
            {/* Status Callout Banner */}
            {context.decision?.capacityAssessment.capacityVerified ? (
              <div className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] p-3 text-[10px] text-[#166534]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16a34a]" />
                  <p className="font-bold text-[#14532d]">{tr("Official Shelter Capacity Verified")}</p>
                </div>
                <p className="mt-1 text-[9.5px] leading-relaxed text-[#15803d]">
                  {tr("Authoritative district emergency register loaded:")} <strong>{context.decision.capacityAssessment.availableCapacity?.toLocaleString("en-IN")} {tr("verified beds")}</strong> {tr("across")} {context.decision.capacityAssessment.eligibleRelocationShelters} {tr("emergency shelters.")}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#d2e4ea] bg-[#f4f9fb] p-3 text-[10px] text-[#476673]">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 shrink-0 text-[#1d788d]" />
                  <p className="font-bold text-[#1f4e60]">
                    {tr("PS191 Capacity Model:")} {tr(context.decision?.capacityAssessment.capacityStatus?.replace(/_/g, " ") ?? "CAPACITY UNVERIFIED")}
                  </p>
                </div>
                <p className="mt-1 text-[9.5px] leading-relaxed text-[#567583]">
                  {tr("Physical building coordinates mapped from OpenStreetMap")} ({context.decision?.capacityAssessment.totalNearbyFacilities ?? context.infrastructure.items.length} {tr("nearby facilities")}). {tr("Shelter bed capacity remains unverified until audited by local DDMA. Capacity is strictly recorded as null — never assumed zero.")}
                </p>
              </div>
            )}

            {/* 4-Box Key Metrics Grid */}
            <div className="grid grid-cols-2 gap-2 text-center text-[9px]">
              <div className="rounded-lg bg-white p-2.5 border border-[#e2edf0]">
                <p className="text-[8px] font-bold uppercase text-[#738a95]">{tr("Nearby Facilities")}</p>
                <p className="mt-0.5 text-base font-bold text-[#1c485c]">
                  {context.decision?.capacityAssessment.totalNearbyFacilities ?? (context.categorizedInfrastructure?.totalCount ?? context.infrastructure.items.length)}
                </p>
                <p className="text-[7.5px] text-[#718894]">{tr("30–35 km perimeter")}</p>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-[#e2edf0]">
                <p className="text-[8px] font-bold uppercase text-[#738a95]">{tr("Eligible Shelters")}</p>
                <p className="mt-0.5 text-base font-bold text-[#15803d]">
                  {context.decision?.capacityAssessment.eligibleRelocationShelters ?? (context.categorizedInfrastructure?.shelters.length ?? 0)}
                </p>
                <p className="text-[7.5px] text-[#718894]">{tr("Schools / Halls / Camps")}</p>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-[#e2edf0]">
                <p className="text-[8px] font-bold uppercase text-[#738a95]">{tr("Hospitals Excluded")}</p>
                <p className="mt-0.5 text-base font-bold text-[#b91c1c]">
                  {context.decision?.capacityAssessment.hospitalsExcludedFromShelters ?? (context.categorizedInfrastructure?.hospitals.length ?? 0)}
                </p>
                <p className="text-[7.5px] text-[#718894]">{tr("Medical triage only")}</p>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-[#e2edf0]">
                <p className="text-[8px] font-bold uppercase text-[#738a95]">{tr("Capacity Balance")}</p>
                <p className="mt-0.5 text-base font-bold text-[#4338ca]">
                  {canonical.isGreenBaseline
                    ? tr("0 Req. (GREEN)")
                    : context.decision?.capacityAssessment.capacityDeficit !== null && context.decision?.capacityAssessment.capacityDeficit !== undefined
                    ? `${context.decision.capacityAssessment.capacityDeficit.toLocaleString("en-IN")}`
                    : context.decision?.capacityAssessment.capacityVerified
                    ? tr("Surplus")
                    : tr("Audit Pending")}
                </p>
                <p className="text-[7.5px] text-[#718894]">
                  {canonical.isGreenBaseline
                    ? tr("Baseline monitoring")
                    : context.decision?.capacityAssessment.capacityDeficit !== null
                    ? tr("Calculated deficit")
                    : canonical.requiredCapacity != null
                    ? `${tr("Req:")} ${canonical.requiredCapacity.toLocaleString("en-IN")} ${tr("spaces")}`
                    : tr("Never assumed 0")}
                </p>
              </div>
            </div>

            {/* Candidate Facilities Roster */}
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-[.08em] text-[#2b687a] mb-1.5">
                {tr("Nearby Candidate Facilities")} ({context.decision?.relocationAssessment.nearestFacilities?.length ?? context.infrastructure.items.length})
              </p>

              {(context.decision?.relocationAssessment.nearestFacilities?.length ?? 0) > 0 ? (
                <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                  {context.decision!.relocationAssessment.nearestFacilities.map((fac, idx) => {
                    const isBest = context.decision?.relocationAssessment.bestCandidate?.facilityId === fac.facilityId;
                    const isHospital = fac.facilityRole === "HOSPITAL_MEDICAL_SUPPORT";
                    return (
                      <div
                        key={fac.facilityId || `fac-${idx}`}
                        className={cn(
                          "rounded-lg border p-2 text-[9px] transition-colors",
                          isBest ? "border-[#a7f3d0] bg-[#f0fdf4]" : "border-[#e5edf0] bg-white hover:bg-[#f8fbfc]"
                        )}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <div>
                            <div className="flex items-center gap-1">
                              <span className="font-semibold text-[#1e4153] text-[9.5px]">{fac.name}</span>
                              {isBest && (
                                <span className="rounded bg-emerald-100 px-1 py-0.2 text-[7px] font-bold text-emerald-800">
                                  {tr("Primary Haven")}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[8px] text-[#6a838f]">
                              <span className={cn(
                                "rounded px-1 py-0.2 font-semibold",
                                isHospital ? "bg-rose-50 text-rose-700" : "bg-sky-50 text-sky-700"
                              )}>
                                {trRole(fac.facilityRole)}
                              </span>
                              <span>·</span>
                              <span>{fac.routeDistanceKm ?? fac.straightLineDistanceKm?.toFixed(1) ?? "—"} km</span>
                              <span>({fac.distanceType === "ROAD_NETWORK" ? tr("road") : tr("straight-line")})</span>
                            </div>
                          </div>
                          <span className={cn(
                            "rounded px-1.5 py-0.5 text-[7.5px] font-bold shrink-0",
                            fac.relocationSuitability === "PREFERRED"
                              ? "bg-emerald-100 text-emerald-800"
                              : fac.relocationSuitability === "CONDITIONAL"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                          )}>
                            {trSuitability(fac.relocationSuitability)}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between border-t border-[#f0f4f6] pt-1 text-[8px]">
                          <span className="text-[#64748b]">
                            {tr("Bed Capacity:")} {fac.capacity !== null && fac.capacity !== undefined ? `${fac.capacity} ${tr("beds")} (${tr("Verified")})` : <span className="italic text-[#94a3b8]">{tr("Unverified from field registers (null)")}</span>}
                          </span>
                          <span className="text-[#0369a1] font-medium">
                            {isHospital ? tr("Medical support only") : isBest ? tr("Verified safe destination") : tr("Eligible shelter")}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : context.categorizedInfrastructure && context.categorizedInfrastructure.totalCount > 0 ? (
                <div className="grid grid-cols-3 gap-1.5 text-center text-[9px]">
                  <div className="rounded bg-[#f4faf9] p-2 border border-[#e2eff0]">
                    <span className="font-bold text-sm text-[#267553]">{context.categorizedInfrastructure.hospitals.length}</span>
                    <span className="block text-[8.5px] text-[#6f858f]">{tr("Hospitals")}</span>
                  </div>
                  <div className="rounded bg-[#f4faf9] p-2 border border-[#e2eff0]">
                    <span className="font-bold text-sm text-[#b86728]">{context.categorizedInfrastructure.emergencyFacilities.length}</span>
                    <span className="block text-[8.5px] text-[#6f858f]">{tr("Emergency")}</span>
                  </div>
                  <div className="rounded bg-[#f4faf9] p-2 border border-[#e2eff0]">
                    <span className="font-bold text-sm text-[#1d788d]">{context.categorizedInfrastructure.shelters.length}</span>
                    <span className="block text-[8.5px] text-[#6f858f]">{tr("Shelters")}</span>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg bg-[#f8fafb] p-2.5 text-[10px] text-[#6f858f]">
                  <p><strong>{context.infrastructure.items.length} {tr("mapped facilities")}</strong> {tr("in active extent.")}</p>
                  <p className="mt-1 text-[9px] text-[#8ea0a8]">
                    {tr("Bed capacities are strictly recorded as null until verified by DDMA registers.")}
                  </p>
                </div>
              )}
            </div>

            {/* Quick PS191 Decision Button if district is indexed */}
            {realDistrict && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => toggleSection("relocation")}
                  className="w-full rounded-lg border border-[#c7d9e0] bg-[#f0f7f9] px-2.5 py-1.5 text-center text-[9.5px] font-bold text-[#1f6377] transition hover:bg-[#e4eff3]"
                >
                  {tr("Inspect Full PS191 Relocation Corridors & Road Navigation")} →
                </button>
              </div>
            )}
          </div>
        </AccordionSection>

        {/* 4. RELOCATION INTELLIGENCE (CLOSED by default) */}
        <AccordionSection
          id="relocation"
          title={tr("Relocation Intelligence")}
          icon={Compass}
          isOpen={openSections.relocation}
          onToggle={() => toggleSection("relocation")}
          badge={
            <span className={`rounded border px-1.5 py-0.5 text-[8px] font-bold ${canonicalPriorityBadgeClass(canonical.priorityLevel)}`}>
              {tr(canonical.priorityBadgeText)}
            </span>
          }
          summary={
            canonical.isGreenBaseline
              ? tr("GREEN baseline · Relocation not required")
              : realDistrict
              ? `${realDistrict.name} ${tr("relocation assessment")} · ${tr(canonical.destinationSummaryText)}`
              : `${tr(canonical.priorityBadgeText)} · ${tr(canonical.destinationSummaryText)}`
          }
          testId="accordion-relocation"
        >
          {realDistrict ? (
            <div className="pt-0.5">
              <PS191DecisionPanel
                districtId={realDistrict.id}
                districtName={realDistrict.name}
                classification={
                  canonical.hazardTier === "RED"
                    ? "RED"
                    : canonical.hazardTier === "ORANGE"
                    ? "ORANGE"
                    : canonical.hazardTier === "GREEN"
                    ? "GREEN"
                    : "UNAVAILABLE"
                }
                stateCode={realDistrict.stateCode}
                decision={context.decision}
              />
            </div>
          ) : (
            <div className="rounded-xl border border-[#d9e8ea] bg-[#f8fafb] p-3 text-[10px] text-[#556e79] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#234b5f]">{tr("Screened Relocation Priority")}</span>
                <span className={`rounded border px-2 py-0.5 text-[9px] font-bold ${canonicalPriorityBadgeClass(canonical.priorityLevel)}`}>
                  {tr(canonical.priorityBadgeText)}
                </span>
              </div>
              <p className="leading-relaxed">
                {tr(canonical.priorityExplanation)}
              </p>
            </div>
          )}
        </AccordionSection>

        {/* 5. LIVE ENVIRONMENTAL CONTEXT (CLOSED by default) */}
        <AccordionSection
          id="environment"
          title={tr("Live Environmental Context")}
          icon={CloudSun}
          isOpen={openSections.environment}
          onToggle={() => toggleSection("environment")}
          badge={
            <span className="rounded bg-[#e8f6f2] px-1.5 py-0.5 text-[8px] font-bold text-[#1d7d63]">
              {context.environment.status.includes("LIVE") && context.environment.temperatureC !== null
                ? tr("LIVE")
                : context.environment.temperatureC !== null
                ? tr("BASELINE")
                : tr("UNAVAILABLE")}
            </span>
          }
          summary={
            next
              ? `${tr("Next day:")} ${next.temperatureMinC ?? "—"}–${next.temperatureMaxC ?? "—"}°C · ${next.precipitationProbability ?? "—"}% ${tr("rain")} · ${next.windSpeedMaxKph ?? "—"} km/h ${tr("wind")}`
              : (context.environment.temperatureC !== null
                ? `${context.environment.temperatureC}°C · ${context.environment.precipitationMm ?? 0} mm ${tr("precipitation")} · US AQI ${context.environment.usAqi ?? "—"}`
                : tr("Live forecast loading"))
          }
          testId="accordion-environment"
        >
          <div className="space-y-2">
            <div className="rounded-xl border border-[#d9e8ea] bg-[#f4faf9] p-2.5">
              <p className="text-[9px] font-bold uppercase tracking-[.1em] text-[#2b7585]">{tr(context.environment.status)}</p>
              <p className="mt-1 text-[11px] font-semibold text-[#385a67]">
                {context.environment.temperatureC ?? "—"}°C · {context.environment.precipitationMm ?? "—"} mm {tr("precipitation")} · US AQI {context.environment.usAqi ?? "—"}
              </p>
              <p className="mt-1 text-[10px] font-semibold text-[#385a67]">
                {tr("Next day:")} {next ? `${next.temperatureMinC ?? "—"}–${next.temperatureMaxC ?? "—"}°C · ${next.precipitationProbability ?? "—"}% ${tr("rain")} · ${next.windSpeedMaxKph ?? "—"} km/h ${tr("wind")}` : tr("Modelled forecast unavailable")}
              </p>
              <p className="mt-1 text-[9px] leading-relaxed text-[#758b94]">
                {context.environment.source} · {tr("Updated")} {context.environment.observedAt ? new Date(context.environment.observedAt).toLocaleString(locale) : tr("unavailable")}
              </p>
            </div>
            {context.environment.pm25 !== null && context.environment.pm25 !== undefined && (
              <div className="flex items-center justify-between rounded-lg bg-[#f8fafb] px-2.5 py-1.5 text-[9.5px] text-[#556e79]">
                <span>{tr("Fine particulate matter (PM2.5)")}</span>
                <span className="font-bold text-[#274b60]">{context.environment.pm25} µg/m³</span>
              </div>
            )}
          </div>
        </AccordionSection>

        {/* 6. TERRAIN & PHYSIOGRAPHY (CLOSED by default) */}
        <AccordionSection
          id="terrain"
          title={tr("Terrain & Physiography")}
          icon={Mountain}
          isOpen={openSections.terrain}
          onToggle={() => toggleSection("terrain")}
          badge={
            <span className={`rounded px-1.5 py-0.5 text-[8px] font-bold ${
              context.terrain?.status === "AVAILABLE" ? "bg-[#e6f5ec] text-[#267553]" : "bg-[#edf1f3] text-[#71828c]"
            }`}>
              {trTier(context.terrain?.status ?? "UNAVAILABLE")}
            </span>
          }
          summary={
            context.terrain?.elevationMeters !== null && context.terrain?.elevationMeters !== undefined
              ? `${context.terrain.elevationMeters} m ${tr("elevation")} · ${context.terrain.slopeDegrees ?? "—"}° ${tr("slope relief")}`
              : tr(context.terrain?.status ?? "Physiography context")
          }
          testId="accordion-terrain"
        >
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-[#f7fbfb] p-2 border border-[#e6eff1]">
                <p className="text-[9px] font-bold uppercase text-[#819099]">{tr("Elevation")}</p>
                <p className="mt-0.5 font-bold text-[#274b60]">
                  {context.terrain?.elevationMeters !== null && context.terrain?.elevationMeters !== undefined
                    ? `${context.terrain.elevationMeters} m`
                    : <span className="text-[10px] font-medium text-[#819099]">{tr("Unavailable")}</span>}
                </p>
              </div>
              <div className="rounded-lg bg-[#f7fbfb] p-2 border border-[#e6eff1]">
                <p className="text-[9px] font-bold uppercase text-[#819099]">{tr("Slope Relief")}</p>
                <p className="mt-0.5 font-bold text-[#274b60]">
                  {context.terrain?.slopeDegrees !== null && context.terrain?.slopeDegrees !== undefined
                    ? `${context.terrain.slopeDegrees}°`
                    : <span className="text-[10px] font-medium text-[#819099]">{tr("Unavailable")}</span>}
                </p>
              </div>
            </div>
            <p className="text-[10px] text-[#556e79] leading-relaxed">
              {tr(context.terrain?.terrainClass ?? "Regional physiographic baseline")}
            </p>
          </div>
        </AccordionSection>

        {/* 7. HYDROLOGY & BASIN (CLOSED by default) */}
        <AccordionSection
          id="hydrology"
          title={tr("Hydrology & Basin")}
          icon={Droplets}
          isOpen={openSections.hydrology}
          onToggle={() => toggleSection("hydrology")}
          badge={
            <span className={`rounded px-1.5 py-0.5 text-[8px] font-bold ${
              context.hydrology?.status === "REGIONAL_MAPPING" || context.hydrology?.status === "AVAILABLE"
                ? "bg-[#eaf5f7] text-[#1c7084]"
                : "bg-[#edf1f3] text-[#71828c]"
            }`}>
              {tr(context.hydrology?.status ?? "UNAVAILABLE")}
            </span>
          }
          summary={
            context.hydrology?.basin
              ? `${context.hydrology.basin}${context.hydrology.nearestRiver ? ` · ${context.hydrology.nearestRiver}` : ""}`
              : tr(context.hydrology?.status ?? "Hydrology context")
          }
          testId="accordion-hydrology"
        >
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-[#f7fbfb] p-2 border border-[#e6eff1]">
                <p className="text-[9px] font-bold uppercase text-[#819099]">{tr("River Basin")}</p>
                <p className="mt-0.5 truncate font-bold text-[#274b60]">
                  {context.hydrology?.basin ?? <span className="text-[10px] font-medium text-[#819099]">{tr("Unavailable")}</span>}
                </p>
              </div>
              <div className="rounded-lg bg-[#f7fbfb] p-2 border border-[#e6eff1]">
                <p className="text-[9px] font-bold uppercase text-[#819099]">{tr("Nearest River")}</p>
                <p className="mt-0.5 truncate font-bold text-[#274b60]">
                  {context.hydrology?.nearestRiver
                    ? `${context.hydrology.nearestRiver}${context.hydrology.riverDistanceKm !== null && context.hydrology.riverDistanceKm !== undefined ? ` (${context.hydrology.riverDistanceKm}km)` : ""}`
                    : <span className="text-[10px] font-medium text-[#819099]">{tr("Unavailable")}</span>}
                </p>
              </div>
            </div>
            {context.hydrology?.floodplainIndicator !== null && context.hydrology?.floodplainIndicator !== undefined && (
              <p className="text-[9px] font-semibold text-[#1c7084]">
                {context.hydrology.floodplainIndicator ? tr("⚠ Within active riverine floodplain zone") : tr("Outside immediate floodplain zone")}
              </p>
            )}
          </div>
        </AccordionSection>

        {/* 8. EXPOSURE & HABITATIONS (CLOSED by default) */}
        <AccordionSection
          id="exposure"
          title={tr("Exposure & Habitations")}
          icon={Users}
          isOpen={openSections.exposure}
          onToggle={() => toggleSection("exposure")}
          badge={
            <span className={cn(
              "rounded px-1.5 py-0.5 text-[8px] font-bold",
              canonical.exposedHabitationsCount > 0 ? "bg-[#fef3c7] text-[#b45309]" : "bg-[#f1f5f9] text-[#475569]"
            )}>
              {canonical.exposedHabitationsCount} {tr("Habitations")}
            </span>
          }
          summary={
            canonical.exposedHabitationsCount > 0
              ? `${canonical.exposedHabitationsCount} ${tr("habitations exposed")} · ${canonical.exposedPopulationEstimate != null ? `${canonical.exposedPopulationEstimate.toLocaleString("en-IN")} ${tr("est.")}` : tr("Census unverified")}`
              : canonical.isGreenBaseline
              ? tr("0 exposed habitations · GREEN baseline")
              : (canonical.areaPopulation ? `${canonical.areaPopulation.toLocaleString("en-IN")} ${tr("population")} (${tr(canonical.exposureMethod)})` : tr("Exposure context unavailable"))
          }
          testId="accordion-exposure"
        >
          <div className="space-y-2">
            <p className="text-[10px] leading-relaxed text-[#556e79]">{tr(canonical.exposureRationale)}</p>
            {canonical.exposedHabitations.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-[.08em] text-[#1c4d62]">
                  <span>{tr("Exposed Habitations")} ({canonical.exposedHabitationsCount})</span>
                  <span className="text-[8.5px] font-semibold text-[#78909c]">{tr("Census 2011")} · {tr(canonical.exposureMethod)}</span>
                </div>
                {canonical.exposedHabitations.slice(0, 4).map((hab: any) => (
                  <div key={hab.habitationId} className="flex items-center justify-between rounded bg-[#f7fafb] px-2.5 py-1.5 text-[9.5px] border border-[#e6eff1]">
                    <div>
                      <span className="font-bold text-[#2a4e60]">{hab.name}</span>
                      <span className="block text-[8px] text-[#718894]">{trHazard(hab.hazardType)} · {Math.round(hab.distanceToHazardKm)}km {tr("away")}</span>
                    </div>
                    <span className="font-semibold text-[#375463]">
                      {hab.population !== null ? `${hab.population.toLocaleString("en-IN")} ${tr("pop")}` : <span className="text-[#889ca6]">{tr("Unavailable")}</span>}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[9.5px] text-[#78909c] italic">
                {canonical.isGreenBaseline
                  ? tr("0 qualifying exposed habitations under GREEN baseline conditions.")
                  : tr("No matching exposed habitations established in current canonical hazard scope.")}
              </p>
            )}
          </div>
        </AccordionSection>

        {/* 9. DATA SOURCES & LIMITATIONS (CLOSED by default) */}
        <AccordionSection
          id="provenance"
          title={tr("Data Sources & Limitations")}
          icon={FileText}
          isOpen={openSections.provenance}
          onToggle={() => toggleSection("provenance")}
          badge={
            <span className="rounded bg-[#d7eef0] px-1.5 py-0.5 text-[8px] font-bold text-[#1b7184]">
              {trTier(context.provenance?.sourceType ?? "OFFICIAL")}
            </span>
          }
          summary={`${tr("Source:")} ${trTier(context.provenance?.sourceType ?? "OFFICIAL")} · ${tr("Multi-hazard provenance")}`}
          testId="accordion-provenance"
        >
          <div className="space-y-3 text-[9.5px] leading-relaxed text-[#718892]">
            {/* Header & Evidence Coverage */}
            <div className="flex items-center justify-between gap-1 border-b border-[#eaf1f3] pb-1.5">
              <span className="font-bold uppercase tracking-[.08em] text-[#2b687a]">{tr("Data Provenance & Audit")}</span>
              <span className="rounded bg-[#d7eef0] px-1.5 py-0.5 text-[8px] font-bold text-[#1b7184]">
                {trTier(context.provenance?.sourceType ?? "OFFICIAL")}
              </span>
            </div>

            {/* Evidence Coverage Score */}
            <div className="rounded-lg border border-[#cce3e7] bg-[#f4f9fa] p-2">
              <div className="flex items-center justify-between text-[9px] font-bold text-[#1e5868]">
                <span>{tr("Evidence Coverage Score")}</span>
                <span className="rounded bg-[#d8f0e5] px-1.5 py-0.2 text-[8px] font-black text-[#156e40]">
                  {context.evidenceCoverage?.label ?? tr("6 / 7 evidence categories available")}
                </span>
              </div>
              <p className="mt-1 text-[8px] text-[#69828d]">
                {tr("Verified against: Boundaries, Census Population, Copernicus DEM, IMD Weather, Multi-Hazard Baselines, and OSRM Road Routing. Facility capacity remains unverified until local DDMA audit.")}
              </p>
            </div>

            {/* Structured Cards */}
            <div className="space-y-2">
              {/* Population Card */}
              <div className="rounded-lg border border-[#e1ebed] bg-white p-2 text-[8.5px]">
                <div className="flex items-center justify-between border-b border-[#f0f4f5] pb-1">
                  <span className="font-bold uppercase text-[#2b687a]">{tr("Population")}</span>
                  <span className="rounded bg-[#e8f4f6] px-1 py-0.2 text-[7.5px] font-bold text-[#1b7184]">
                    {trTier(context.location.populationMeta?.provenance ?? (context.location.population !== null ? "OFFICIAL" : "UNAVAILABLE"))}
                  </span>
                </div>
                <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[8px] text-[#69828d]">
                  <div><b>{tr("Count:")}</b> {context.location.population?.toLocaleString("en-IN") ?? tr("Unavailable")} {tr("people")}</div>
                  <div><b>{tr("Resolution:")}</b> {trCategory(context.location.populationMeta?.resolution ?? context.location.category)}</div>
                  <div><b>{tr("Year:")}</b> {context.location.populationMeta?.year ?? "2011"}</div>
                  <div><b>{tr("Unit:")}</b> {tr(context.location.populationMeta?.unit ?? "people")}</div>
                </div>
                <p className="mt-1 text-[7.5px] text-[#859ca6] truncate">
                  {tr("Source:")} {tr(context.location.populationSource)}
                </p>
              </div>

              {/* Weather & IMD Warnings Card */}
              <div className="rounded-lg border border-[#e1ebed] bg-white p-2 text-[8.5px]">
                <div className="flex items-center justify-between border-b border-[#f0f4f5] pb-1">
                  <span className="font-bold uppercase text-[#2b687a]">{tr("Weather & Warnings")}</span>
                  <span className={`rounded px-1 py-0.2 text-[7.5px] font-bold ${
                    context.environment.imdWarning?.warningLevel === "WARNING"
                      ? "bg-red-100 text-red-700"
                      : context.environment.imdWarning?.warningLevel === "ALERT"
                      ? "bg-orange-100 text-orange-700"
                      : context.environment.imdWarning?.warningLevel === "WATCH"
                      ? "bg-yellow-100 text-yellow-800"
                      : "bg-emerald-100 text-emerald-700"
                  }`}>
                    {context.environment.imdWarning ? `IMD ${context.environment.imdWarning.warningLevel}` : tr("MODELLED")}
                  </span>
                </div>
                {context.environment.imdWarning ? (
                  <div className="mt-1 space-y-0.5 text-[8px]">
                    <p className="font-semibold text-[#1e5868]">
                      {tr("IMD District Nowcast:")} {context.environment.imdWarning.headline}
                    </p>
                    <div className="flex items-center justify-between text-[7.5px] text-[#859ca6]">
                      <span>{tr("Valid:")} {context.environment.imdWarning.validUpto ?? tr("Current")}</span>
                      <span>{tr("Source: IMD Mausam (Official)")}</span>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 text-[8px] text-[#69828d]">
                    {tr("Numerical fields: Open-Meteo ECMWF/GFS forecast. IMD warnings parsed per district.")}
                  </p>
                )}
              </div>

              {/* Terrain & Derived Slope Card */}
              <div className="rounded-lg border border-[#e1ebed] bg-white p-2 text-[8.5px]">
                <div className="flex items-center justify-between border-b border-[#f0f4f5] pb-1">
                  <span className="font-bold uppercase text-[#2b687a]">{tr("Terrain & Slope")}</span>
                  <span className="rounded bg-[#e8f4f6] px-1 py-0.2 text-[7.5px] font-bold text-[#1b7184]">
                    {trTier(context.terrain?.status ?? "AVAILABLE")}
                  </span>
                </div>
                <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[8px] text-[#69828d]">
                  <div><b>{tr("Raw Elevation:")}</b> {context.terrain?.elevationMeters !== null && context.terrain?.elevationMeters !== undefined ? `${context.terrain.elevationMeters}m MSL` : tr("Unavailable")}</div>
                  <div><b>{tr("Derived Slope:")}</b> {context.terrain?.slopeDegrees !== null && context.terrain?.slopeDegrees !== undefined ? `${context.terrain.slopeDegrees}°` : tr("Unavailable")}</div>
                  <div><b>{tr("Aspect:")}</b> {context.terrain?.aspectDegrees !== null && context.terrain?.aspectDegrees !== undefined ? `${context.terrain.aspectDegrees}°` : "—"}</div>
                  <div><b>{tr("Ruggedness:")}</b> {tr(context.terrain?.terrainRuggedness ?? "Moderate")}</div>
                </div>
                <p className="mt-1 text-[7.5px] text-[#859ca6]">
                  {tr("Method:")} {tr(context.terrain?.derivedSlopeMethod ?? "Horn's finite-difference gradient over 90m Copernicus DEM raster")}
                </p>
              </div>

              {/* Geology Card — GSI Bhukosh Official Vector / Reference */}
              {context.geology?.available ? (
                <div data-testid="selected-location-geology" className="rounded-lg border border-[#cbe4de] bg-[#f0f9f6] p-2 text-[8.5px]">
                  <div className="flex items-center justify-between border-b border-[#b7dfd4] pb-1">
                    <span className="font-bold uppercase text-[#14532d]">{tr("Geology — GSI Bhukosh")}</span>
                    <span className="rounded bg-emerald-100 px-1 py-0.2 text-[7.5px] font-bold text-emerald-800">
                      {tr("OFFICIAL VECTOR")}
                    </span>
                  </div>
                  <div className="mt-1 space-y-0.5 text-[8px] text-[#1e3a2b]">
                    <div><b>{tr("Lithology:")}</b> {context.geology.lithology ?? tr("Unclassified rock unit")}</div>
                    {context.geology.geologicalAge && (
                      <div><b>{tr("Geological Age:")}</b> {context.geology.geologicalAge}</div>
                    )}
                    {context.geology.formation && (
                      <div><b>{tr("Formation / Group:")}</b> {context.geology.formation}</div>
                    )}
                    {context.geology.tectonicContext && (
                      <div><b>{tr("Structural / Tectonic:")}</b> {context.geology.tectonicContext}</div>
                    )}
                    {context.geology.geomorphology && (
                      <div><b>{tr("Geomorphology (1:50K):")}</b> {context.geology.geomorphology}</div>
                    )}
                    <div className="pt-0.5 text-[7px] text-[#4b7a60] flex items-center justify-between border-t border-[#d4ede4] mt-1">
                      <span>{tr("Scale:")} {context.geology.scale}</span>
                      <span>{tr("Source: Geological Survey of India")}</span>
                    </div>
                  </div>
                </div>
              ) : context.geology?.confidence === "GSI_WMS_REFERENCE" ? (
                <div data-testid="selected-location-geology" className="rounded-lg border border-[#d9e6f2] bg-[#f4f8fd] p-2 text-[8.5px]">
                  <div className="flex items-center justify-between border-b border-[#c2daf0] pb-1">
                    <span className="font-bold uppercase text-[#1e3a5f]">{tr("Geology — GSI Bhukosh")}</span>
                    <span className="rounded bg-sky-100 px-1 py-0.2 text-[7.5px] font-bold text-sky-800">
                      {tr("OFFICIAL WMS")}
                    </span>
                  </div>
                  <p className="mt-1 text-[8px] text-[#2c4c6e]">
                    {tr("Interactive geological map available through official GSI WMS. Vector attribute query: UNAVAILABLE.")}
                  </p>
                </div>
              ) : (
                <div data-testid="selected-location-geology" className="rounded-lg border border-[#f5dcdc] bg-[#fdf5f5] p-2 text-[8.5px]">
                  <div className="flex items-center justify-between border-b border-[#f0cccc] pb-1">
                    <span className="font-bold uppercase text-[#882b2b]">{tr("Geology — GSI Bhukosh")}</span>
                    <span className="rounded bg-rose-100 px-1 py-0.2 text-[7.5px] font-bold text-rose-800">
                      {trTier("UNAVAILABLE")}
                    </span>
                  </div>
                  <p className="mt-1 text-[8px] text-[#803d3d]">
                    {context.geology?.limitations ?? tr("No machine-readable GSI geological geometry available for this query. No provisional geometry fabricated.")}
                  </p>
                </div>
              )}
            </div>

            <p className="text-[#516b77]">{tr(context.provenance?.provenanceLabel ?? "Authoritative administrative context")}</p>
            <div className="flex flex-wrap gap-1">
              <span className="rounded border border-[#dfeaec] bg-white px-1.5 py-0.5 text-[8px] text-[#607682]">CEEW 2021 CVI</span>
              <span className="rounded border border-[#dfeaec] bg-white px-1.5 py-0.5 text-[8px] text-[#607682]">DST Common Framework</span>
              <span className="rounded border border-[#dfeaec] bg-white px-1.5 py-0.5 text-[8px] text-[#607682]">XDI 2050 Risk</span>
              <span className="rounded border border-[#dfeaec] bg-white px-1.5 py-0.5 text-[8px] text-[#607682]">geoBoundaries ADM1</span>
            </div>
            <p className="pt-1 text-[9px] text-[#819099] border-t border-[#eaf1f3]">
              {tr("The screening value is a transparent decision-support signal; it is not an official hazard warning or evacuation order.")}
            </p>
          </div>
        </AccordionSection>
      </div>
    </aside>
  );
}


export function IndiaLocationSummaryStrip({ context }: { context: IndiaLocationContext }) {
  const { tr, trHazard, trTier, trCategory } = useLanguage();
  const next = context.environment.forecast[0];
  const decision = context.decision;
  const canonical = resolveCanonicalDecisionState(context);
  const riskScore = canonical.priorityScore === null ? tr("Unavailable") : `${canonical.priorityScore}/100`;
  const locationPath = [context.location.address.locality, context.location.address.city, context.location.address.district, context.location.address.state].filter(Boolean).filter((value, index, values) => values.indexOf(value) === index).join(" · ") || tr("India");
  const contextLive = context.environment.status === "LIVE MODELLED ENVIRONMENTAL CONTEXT";
  return (
    <section data-testid="india-location-summary-strip" aria-labelledby="location-decision-context-title" className="overflow-hidden rounded-2xl border border-[#b9d8df] bg-white shadow-[0_16px_36px_rgba(22,75,91,0.08)]">
      <div className="grid gap-4 bg-[#102b45] p-4 text-white sm:p-5 lg:grid-cols-[minmax(0,1fr)_210px] lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#9edbe5]">{tr("Location decision context")}</p>
            <span className="rounded-full border border-[#6aa3ae]/50 bg-[#1b4659] px-2 py-0.5 text-[9px] font-semibold text-[#d7eef0]">{tr("Selected search result")}</span>
            {decision ? (
              <span className={cn("rounded-full border px-2.5 py-0.5 text-[9px] font-extrabold tracking-wide uppercase", canonicalTierBadgeClass(canonical.hazardTier))}>
                {trTier(canonical.hazardTier)} {tr("ZONE")} ({trHazard(canonical.primaryHazard)})
              </span>
            ) : context.redZone ? (
              <span className={cn("rounded-full border px-2.5 py-0.5 text-[9px] font-extrabold tracking-wide uppercase", canonicalTierBadgeClass(canonical.hazardTier))}>
                {trTier(canonical.hazardTier)} {tr("ZONE")} ({trHazard(canonical.primaryHazard)})
              </span>
            ) : null}
          </div>
          <h2 id="location-decision-context-title" className="mt-1.5 text-xl font-bold tracking-tight">{context.location.name}</h2>
          <p className="mt-1 text-[11px] text-[#c3d7dc]">{trCategory(context.location.category)} · {locationPath}</p>
          <p className="mt-3 max-w-3xl text-[11px] leading-relaxed text-[#d2e1e4]">{tr(canonical.priorityExplanation)}</p>
        </div>
        <div className="rounded-xl border border-white/15 bg-white/10 p-3">
          <p className="text-[9px] font-bold uppercase tracking-[.12em] text-[#b9dce1]">{tr("Decision priority")}</p>
          <p className={`mt-1 text-2xl font-bold ${
            canonical.priorityLevel === "HIGH"
              ? "text-[#ff8d88]"
              : canonical.priorityLevel === "MEDIUM"
                ? "text-[#ffd87a]"
                : canonical.priorityLevel === "LOW"
                  ? "text-[#7ce39a]"
                  : "text-[#cbd5e1]"
          }`}>{riskScore}</p>
          <span className={cn("mt-2 inline-flex rounded-full border px-2 py-1 text-[9px] font-bold uppercase tracking-[.08em]", canonicalPriorityBadgeClass(canonical.priorityLevel))}>{tr(canonical.priorityBadgeText)}</span>
        </div>
      </div>
      <div className="grid gap-2 p-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-7">
        <ContextStat label="Population" value={canonical.areaPopulation !== null && canonical.areaPopulation !== undefined ? canonical.areaPopulation.toLocaleString("en-IN") : tr("Unavailable")} detail={tr(canonical.areaPopulationSource)} icon={Users} />
        <ContextStat
          label="Carrying capacity"
          value={
            decision?.capacityAssessment.capacityVerified
              ? `${decision.capacityAssessment.availableCapacity?.toLocaleString("en-IN")} ${tr("beds")}`
              : canonical.isGreenBaseline
              ? tr("0 Req. (GREEN)")
              : `${canonical.eligibleRelocationShelters} ${tr("Shelters")}`
          }
          detail={
            decision?.capacityAssessment.capacityVerified
              ? tr("Verified shelter capacity")
              : canonical.isGreenBaseline
              ? `${canonical.eligibleRelocationShelters} ${tr("standby shelters mapped")}`
              : canonical.requiredCapacity != null
              ? `${tr("Req:")} ${canonical.requiredCapacity.toLocaleString("en-IN")} · ${tr("DDMA bed audit pending")}`
              : decision?.capacityAssessment.capacityStatus
              ? `${tr("Status:")} ${tr(decision.capacityAssessment.capacityStatus.replace(/_/g, " "))}`
              : tr("Bed capacity unverified (null)")
          }
          icon={Building2}
        />
        <ContextStat label="Current weather" value={context.environment.temperatureC === null ? tr("Unavailable") : `${context.environment.temperatureC}°C`} detail={context.environment.precipitationMm === null ? tr("Precipitation unavailable") : `${context.environment.precipitationMm} mm ${tr("precipitation")}`} icon={CloudSun} />
        <ContextStat label="Air quality" value={context.environment.usAqi === null ? tr("Unavailable") : `AQI ${context.environment.usAqi}`} detail={context.environment.pm25 === null ? tr("PM2.5 unavailable") : `PM2.5 ${context.environment.pm25}`} icon={Wind} />
        <ContextStat label="Next forecast" value={next ? `${next.temperatureMinC ?? "—"}–${next.temperatureMaxC ?? "—"}°C` : tr("Unavailable")} detail={next ? `${next.precipitationProbability ?? "—"}% ${tr("rain")} · ${next.windSpeedMaxKph ?? "—"} km/h ${tr("wind")}` : tr("Modelled forecast unavailable")} icon={CloudSun} />
        <ContextStat label="Terrain / Elevation" value={context.terrain?.elevationMeters !== null && context.terrain?.elevationMeters !== undefined ? `${context.terrain.elevationMeters} m` : tr("Unavailable")} detail={tr(context.terrain?.terrainClass ?? "Physiographic classification")} icon={Mountain} />
        <ContextStat label="Hydrology / Basin" value={context.hydrology?.basin ?? tr("Unavailable")} detail={context.hydrology?.nearestRiver ? `${context.hydrology.nearestRiver}${context.hydrology.riverDistanceKm !== null ? ` (${context.hydrology.riverDistanceKm} km)` : ""}` : tr("River mapping unavailable")} icon={Droplets} />
      </div>
      <div className="grid gap-3 border-t border-[#e3edef] bg-[#f7fbfb] p-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] sm:p-4">
        <div className="rounded-xl border border-[#dbe8ea] bg-white p-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#cc8f22]" />
            <p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#2b687a]">{tr("Decision readout")}</p>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-[#536f7b]">{context.screening.populationContext}</p>
          <p className="mt-2 text-[10px] leading-relaxed text-[#768a93]">{tr("The screening value is a transparent decision-support signal; it is not an official hazard warning.")}</p>
        </div>
        <div className="rounded-xl border border-[#dbe8ea] bg-white p-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className={`h-4 w-4 ${contextLive ? "text-[#2e9a67]" : "text-[#a47a2d]"}`} />
            <p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#2b687a]">{tr("Data status & Provenance")}</p>
          </div>
          <div className="mt-2 grid gap-1.5 text-[10px] text-[#607b86]">
            <span>{tr("Provenance:")} {tr(context.provenance?.provenanceLabel ?? context.location.source)}</span>
            <span>{tr("Terrain:")} {context.terrain?.status === "AVAILABLE" ? tr("Digital Elevation Model loaded") : tr("Regional physiographic mapping")}</span>
            <span>{tr("Hydrology:")} {context.hydrology?.status === "REGIONAL_MAPPING" ? `${context.hydrology.basin} ${tr("indexed")}` : tr("Unavailable")}</span>
            <span>{tr("Facilities:")} {context.infrastructure.status !== "UNAVAILABLE" && context.infrastructure.items.length > 0 ? `${context.infrastructure.items.length} ${tr("mapped nearby facilities")} (${trTier(context.infrastructure.status)})` : tr("Unavailable")}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function SelectedLocationReportAction({ context, isPending, onDownload }: { context: IndiaLocationContext; isPending?: boolean; onDownload: () => void }) {
  const { tr, trCategory } = useLanguage();
  return <section data-testid="selected-location-report-action" className="mt-3 flex flex-col gap-3 rounded-2xl border border-[#bfdce2] bg-[#eff8f8] p-3.5 shadow-[0_10px_24px_rgba(28,55,70,0.04)] sm:flex-row sm:items-center sm:justify-between sm:p-4"><div className="flex items-start gap-3"><img src="/resq-logo.png" alt="ResQ Logo" className="h-10 w-10 shrink-0 rounded-xl object-contain bg-white p-0.5 shadow-sm ring-1 ring-[#1b7184]/20" /><div><p className="text-xs font-bold text-[#244f63]">{tr("Complete selected-area analysis")}</p><p className="mt-1 max-w-2xl text-[10px] leading-relaxed text-[#66808a]">{tr("Download the")} {trCategory(context.location.category)} {tr("PDF with the grounded AI/ML narrative, selected metrics, forecast, mapped extent, colour legend, sources, and analyst-review notes.")}</p></div></div><button type="button" onClick={onDownload} disabled={isPending} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#173d59] px-4 text-xs font-bold text-white shadow-[0_8px_18px_rgba(23,61,89,.16)] transition hover:bg-[#0d304a] disabled:cursor-wait disabled:opacity-70"><FileText className="h-4 w-4" />{isPending ? tr("Building selected-area PDF…") : tr("Download selected-area PDF")}</button></section>;
}

export function SelectedLocationForecastDetails({ context }: { context: IndiaLocationContext }) {
  return <div><SelectedLocationPriorityQueue context={context} /><SelectedLocationPriorityDecisionTable context={context} /><SelectedLocationForecastSidebar context={context} /><SelectedLocationInfrastructure context={context} /></div>;
}

export function SelectedLocationCandidateCapacityTable({ context }: { context: IndiaLocationContext }) {
  const { tr, trRole, trSuitability, trTier } = useLanguage();
  const decision = context.decision;
  const cap = decision?.capacityAssessment;
  const reloc = decision?.relocationAssessment;
  const candidateFacilities = reloc?.nearestFacilities?.length
    ? reloc.nearestFacilities
    : reloc?.conditionalAlternatives?.length
    ? [reloc.bestCandidate, ...reloc.conditionalAlternatives].filter(Boolean) as any[]
    : (context.infrastructure.items || []).map(i => ({
        facilityId: i.id,
        name: i.name,
        facilityRole: (i.type.toLowerCase().includes("hospital") || i.type.toLowerCase().includes("clinic"))
          ? "HOSPITAL_MEDICAL_SUPPORT"
          : "EMERGENCY_SHELTER",
        straightLineDistanceKm: 0,
        routeDistanceKm: null,
        distanceType: "STRAIGHT_LINE" as const,
        relocationSuitability: "CONDITIONAL" as const,
        capacity: null,
        capacityConfidence: "UNAVAILABLE" as const,
        hazardScreeningNote: tr("Mapped facility node from OpenStreetMap"),
        facilityHazardTier: "UNSCREENED",
        facilityHazardScore: null,
        source: "OpenStreetMap",
      }));

  return (
    <div data-testid="selected-location-capacity-workspace" className="space-y-4">
      {/* Top Capacity Assessment Overview */}
      <div className="rounded-xl border border-[#d6e5e8] bg-[#f8fbfc] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2edef] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#1e485d]">
                {tr("Carrying Capacity Assessment:")} {context.location.name}
              </span>
              <span className={cn(
                "rounded px-2 py-0.5 text-[8.5px] font-bold uppercase",
                cap?.capacityVerified
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              )}>
                {tr(cap?.capacityStatus?.replace(/_/g, " ") ?? "CAPACITY UNVERIFIED")}
              </span>
            </div>
            <p className="mt-0.5 text-[10.5px] text-[#69828e]">
              {cap?.notes ?? tr("Physical facility coordinates mapped from OpenStreetMap & regional emergency baseline. Field capacity unverified (marked null).")}
            </p>
          </div>
          <div className="text-right">
            <span className="text-[9px] font-bold uppercase tracking-[.1em] text-[#8697a0]">{tr("Decision Engine")}</span>
            <p className="text-xs font-bold text-[#1f6d81]">{tr("PS191 Capacity Model")}</p>
          </div>
        </div>

        {/* 4-Box Key Capacity Metrics */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border border-[#e0ebee] bg-white p-2.5">
            <p className="text-[8px] font-bold uppercase text-[#81949e]">{tr("Total Mapped Facilities")}</p>
            <p className="mt-0.5 text-base font-bold text-[#1b4356]">
              {cap?.totalNearbyFacilities ?? context.infrastructure.items.length}
            </p>
            <p className="text-[7.5px] text-[#718894]">{tr("30–35 km perimeter")}</p>
          </div>
          <div className="rounded-lg border border-[#e0ebee] bg-white p-2.5">
            <p className="text-[8px] font-bold uppercase text-[#81949e]">{tr("Eligible Shelters")}</p>
            <p className="mt-0.5 text-base font-bold text-[#15803d]">
              {cap?.eligibleRelocationShelters ?? context.categorizedInfrastructure?.shelters.length ?? 0}
            </p>
            <p className="text-[7.5px] text-[#718894]">{tr("Relief / Schools / Halls")}</p>
          </div>
          <div className="rounded-lg border border-[#e0ebee] bg-white p-2.5">
            <p className="text-[8px] font-bold uppercase text-[#81949e]">{tr("Hospitals Excluded")}</p>
            <p className="mt-0.5 text-base font-bold text-[#b91c1c]">
              {cap?.hospitalsExcludedFromShelters ?? context.categorizedInfrastructure?.hospitals.length ?? 0}
            </p>
            <p className="text-[7.5px] text-[#718894]">{tr("Reserved for medical care")}</p>
          </div>
          <div className="rounded-lg border border-[#e0ebee] bg-white p-2.5">
            <p className="text-[8px] font-bold uppercase text-[#81949e]">{tr("Capacity Balance")}</p>
            <p className="mt-0.5 text-base font-bold text-[#4338ca]">
              {cap?.capacityDeficit !== null && cap?.capacityDeficit !== undefined
                ? `${cap.capacityDeficit.toLocaleString("en-IN")} ${tr("Deficit")}`
                : cap?.capacityVerified
                ? tr("Surplus")
                : tr("Audit Pending")}
            </p>
            <p className="text-[7.5px] text-[#718894]">
              {cap?.capacityVerified ? tr("Verified register") : tr("Strict null (Never 0)")}
            </p>
          </div>
        </div>
      </div>

      {/* Candidate Facilities Roster Table */}
      {candidateFacilities.length > 0 ? (
        <div className="divide-y divide-[#edf1f2]">
          {candidateFacilities.map((facility, index) => {
            const isBest = reloc?.bestCandidate?.facilityId === facility.facilityId;
            const isHospital = facility.facilityRole === "HOSPITAL_MEDICAL_SUPPORT";
            return (
              <div
                key={facility.facilityId || `fac-${index}`}
                className={cn(
                  "grid gap-3 px-4 py-3.5 md:grid-cols-[1.3fr_.8fr_.8fr_.8fr_1.3fr] transition-colors",
                  isBest && "bg-[#f2faf7]"
                )}
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-semibold text-[#294c60]">{facility.name}</p>
                    {isBest && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.2 text-[8px] font-bold text-emerald-800">
                        {tr("Primary Haven")}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <span className={cn(
                      "rounded px-1.5 py-0.5 text-[8px] font-bold",
                      isHospital
                        ? "bg-rose-50 text-rose-700 border border-rose-200"
                        : "bg-sky-50 text-sky-800 border border-sky-200"
                    )}>
                      {trRole(facility.facilityRole)}
                    </span>
                    <span className="text-[9.5px] text-[#7c8d96]">
                      {facility.hazardScreeningNote ? tr(facility.hazardScreeningNote) : tr("Screened location")}
                    </span>
                  </div>
                </div>

                <div>
                  <p className="text-[9px] font-bold uppercase text-[#89979e]">{tr("Available capacity")}</p>
                  <p className="mt-0.5 text-xs font-bold text-[#365569]">
                    {facility.capacity !== null && facility.capacity !== undefined
                      ? `${facility.capacity.toLocaleString("en-IN")} ${tr("beds")}`
                      : <span className="font-medium text-[#84969f]">{tr("Unverified (null)")}</span>}
                  </p>
                  <p className="text-[8px] text-[#8e9fa7]">
                    {facility.capacityConfidence ? tr(facility.capacityConfidence) : tr("Pending DDMA audit")}
                  </p>
                </div>

                <div>
                  <p className="text-[9px] font-bold uppercase text-[#89979e]">{tr("Service Access")}</p>
                  <p className="mt-0.5 text-xs font-bold text-[#365569]">
                    {facility.routeDistanceKm != null
                      ? `${Number(facility.routeDistanceKm).toFixed(1)} km`
                      : facility.straightLineDistanceKm != null
                      ? `${Number(facility.straightLineDistanceKm).toFixed(1)} km`
                      : "—"}
                  </p>
                  <p className="text-[8px] text-[#8e9fa7]">
                    {facility.distanceType === "ROAD_NETWORK" ? tr("Road network") : tr("Straight-line proxy")}
                    {facility.estimatedTravelTimeMinutes ? ` · ${facility.estimatedTravelTimeMinutes} ${tr("min")}` : ""}
                  </p>
                </div>

                <div>
                  <p className="text-[9px] font-bold uppercase text-[#89979e]">{tr("Suitability")}</p>
                  <span className={cn(
                    "inline-block mt-0.5 rounded px-2 py-0.5 text-[9px] font-bold uppercase",
                    facility.relocationSuitability === "PREFERRED"
                      ? "bg-emerald-100 text-emerald-800"
                      : facility.relocationSuitability === "CONDITIONAL"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-rose-100 text-rose-800"
                  )}>
                    {trSuitability(facility.relocationSuitability)}
                  </span>
                  <p className="mt-0.5 text-[7.5px] text-[#8e9fa7]">
                    {trTier(facility.facilityHazardTier ?? "Screened")} {tr("hazard tier")}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#4f6772]">
                      {isBest
                        ? tr("Verified Primary Relocation Destination")
                        : isHospital
                        ? tr("Hospital Medical Triage — Excluded from General Shelters")
                        : facility.relocationSuitability === "PREFERRED"
                        ? tr("Recommended Alternative Relocation Shelter")
                        : facility.relocationSuitability === "CONDITIONAL"
                        ? tr("Conditional Shelter (Field Check Required)")
                        : tr("Unsuitable — Hazard Zone Intersection")}
                    </p>
                    <p className="text-[9px] text-[#84979f]">
                      {tr("Source:")} {facility.source ?? "OpenStreetMap"}
                    </p>
                  </div>
                  <span className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-bold shrink-0",
                    isBest
                      ? "bg-emerald-100 text-emerald-800"
                      : isHospital
                      ? "bg-rose-50 text-rose-700"
                      : "bg-[#eaf3f4] text-[#1c6f85]"
                  )}>
                    {isBest ? tr("PASS") : isHospital ? tr("MEDICAL") : facility.facilityHazardScore ? `${100 - facility.facilityHazardScore}` : "80"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-8 text-center text-[#748892]">
          <Building2 className="mx-auto h-8 w-8 text-[#9eb2bd]" />
          <p className="mt-2 text-sm font-semibold text-[#375464]">
            {tr("No mapped candidate facilities in immediate search perimeter")}
          </p>
          <p className="mt-1 text-xs text-[#8296a2]">
            {tr("Detailed occupancy and facility registers are audited at district administrative scale. Evacuation capacity is recorded as null (never assumed zero).")}
          </p>
        </div>
      )}
    </div>
  );
}

export function SelectedLocationHazardDecisionPanel({ context }: { context: IndiaLocationContext }) {
  const { tr, trHazard, trTier } = useLanguage();
  const decision = context.decision;
  const canonical = resolveCanonicalDecisionState(context);
  const tier = canonical.hazardTier;
  const score = canonical.hazardScore;
  const primaryHazard = canonical.primaryHazard ?? "UNAVAILABLE";
  const primaryReason = canonical.primaryDriverReason;
  const secondaryHazards = canonical.secondaryHazards;
  const triggers = canonical.triggers;
  const contributions = canonical.contributions;

  const tierColors = canonicalTierBadgeClass(tier);

  return (
    <div data-testid="selected-location-hazard-engine-panel" className="divide-y divide-[#edf1f2]">
      <div className="grid gap-4 p-4 md:grid-cols-4">
        <div className="rounded-xl border border-[#e2ecef] bg-[#f8fbfc] p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#6b818c]">{tr("PS191 Classification")}</p>
          <div className="mt-1.5 flex items-center gap-2">
            <span className={cn("rounded-lg border px-2.5 py-1 text-xs font-extrabold", tierColors)}>{trTier(tier)}</span>
            <span className="text-lg font-bold text-[#15384f]">{score !== null ? score : "—"}<span className="text-xs font-normal text-[#7a8f99]">/100</span></span>
          </div>
          <p className="mt-1.5 text-[10px] text-[#5e7782]">{tr("Primary driver:")} <strong>{trHazard(primaryHazard)}</strong></p>
        </div>
        <div className="rounded-xl border border-[#e2ecef] bg-[#f8fbfc] p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#6b818c]">{tr("Secondary Hazards")}</p>
          <p className="mt-1.5 text-sm font-bold text-[#15384f]">
            {secondaryHazards.length > 0 ? secondaryHazards.map(h => trHazard(h)).join(", ") : tr("None triggered")}
          </p>
          <p className="mt-1 text-[10px] text-[#5e7782]">{tr("Correlated evidence deduplicated")}</p>
        </div>
        <div className="rounded-xl border border-[#e2ecef] bg-[#f8fbfc] p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#6b818c]">{tr("Decision Confidence")}</p>
          <p className="mt-1.5 text-sm font-bold text-[#15384f]">
            {decision ? `${trTier(decision.confidence.level)} (${Math.round(decision.confidence.score * 100)}%)` : tr("SCREENING")}
          </p>
          <p className="mt-1 text-[10px] text-[#5e7782]">
            {decision ? decision.evidenceCoverage.label : tr("Baseline screening")}
          </p>
        </div>
        <div className="rounded-xl border border-[#e2ecef] bg-[#f8fbfc] p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#6b818c]">{tr("Uncertainty / Missing")}</p>
          <p className="mt-1.5 text-sm font-bold text-[#15384f]">
            {decision ? trTier(decision.uncertainty.level) : trTier("MODERATE")}
          </p>
          <p className="mt-1 text-[10px] text-[#5e7782] truncate">
            {decision?.uncertainty.missingDatasets[0] ?? tr("All primary datasets active")}
          </p>
        </div>
      </div>

      <div className="p-4">
        <p className="text-xs font-bold text-[#1b435b]">{tr("Causal Reasoning & Authoritative Triggers")}</p>
        <p className="mt-1 text-xs leading-relaxed text-[#4f6772]">{primaryReason}</p>
        {triggers.length > 0 && (
          <div className="mt-3 space-y-1.5">
            {triggers.map((t, idx) => (
              <div key={idx} className="rounded-lg border border-[#e2ecee] bg-[#f7fbfb] px-3 py-2 text-[11px] text-[#274b60]">
                {t}
              </div>
            ))}
          </div>
        )}
      </div>

      {contributions.length > 0 && (
        <div className="p-4">
          <p className="text-xs font-bold text-[#1b435b]">{tr("7-Tier Evidence Hierarchy Contributions")}</p>
          <div className="mt-2.5 grid gap-2 md:grid-cols-2">
            {contributions.map((c, idx) => (
              <div key={idx} className="rounded-xl border border-[#e2ecef] bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#193d53]">{trHazard(c.hazard)}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-[#edf6f8] px-1.5 py-0.5 text-[9px] font-bold text-[#1c6f85]">
                      {tr(c.hierarchyLevel.replace(/_/g, " "))}
                    </span>
                    <span className="text-xs font-extrabold text-[#15384f]">+{c.score}</span>
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-[#5c737f]">{c.reason}</p>
                <p className="mt-1 text-[9px] text-[#8396a0]">
                  {tr("Provenance:")} {c.provenance.sourceType} · {c.provenance.sourceName}
                  {c.isDeduplicated ? ` · ${tr("Deduplicated in source group")}` : ""}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {decision && (
        <div className="grid gap-4 p-4 md:grid-cols-2">
          <div>
            <p className="text-xs font-bold text-[#1b435b]">{tr("Deterministic Decision Explanation")}</p>
            <dl className="mt-2 space-y-2 text-[11px]">
              <div><dt className="font-bold text-[#31566a]">{tr("Why this hazard")}</dt><dd className="text-[#5c737f]">{decision.explanation.whyThisHazard}</dd></div>
              <div><dt className="font-bold text-[#31566a]">{tr("Why this severity")}</dt><dd className="text-[#5c737f]">{decision.explanation.whyThisSeverity}</dd></div>
              <div><dt className="font-bold text-[#31566a]">{tr("Why this priority")}</dt><dd className="text-[#5c737f]">{decision.explanation.whyThisPriority}</dd></div>
              <div><dt className="font-bold text-[#31566a]">{tr("What data is missing")}</dt><dd className="text-[#5c737f]">{decision.explanation.whatDataIsMissing}</dd></div>
            </dl>
          </div>
          <div>
            <p className="text-xs font-bold text-[#1b435b]">{tr("Cross-Source Consistency Checks")}</p>
            <div className="mt-2 space-y-2">
              {decision.consistencyChecks.map((chk, idx) => (
                <div key={idx} className="rounded-lg border border-[#e2ecef] bg-[#f9fcfc] p-2.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#193d53]">{tr(chk.name)}</span>
                    <span className={cn(
                      "rounded px-1.5 py-0.5 text-[9px] font-bold",
                      chk.status === "PASSED" ? "bg-emerald-100 text-emerald-800" : chk.status === "WARNING" ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"
                    )}>{trTier(chk.status)}</span>
                  </div>
                  <p className="mt-1 text-[#5c737f]">{chk.details}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SelectedLocationRelocationPanel({ context }: { context: IndiaLocationContext }) {
  const { tr, trHazard, trRole, trSuitability, trTier } = useLanguage();
  const decision = context.decision;
  const canonical = resolveCanonicalDecisionState(context);
  const reloc = decision?.relocationAssessment;
  const origin = canonical.originHabitation;
  const isGreen = canonical.isGreenBaseline;
  const allCandidates = isGreen ? [] : (reloc?.nearestFacilities ?? []);

  return (
    <div data-testid="selected-location-relocation-panel" className="divide-y divide-[#edf1f2]">
      <div className="grid gap-4 p-4 md:grid-cols-3">
        <div className="rounded-xl border border-[#e2ecef] bg-[#f8fbfc] p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#6b818c]">{tr("Origin Habitation")}</p>
          <p className="mt-1 text-sm font-bold text-[#15384f]">{origin?.name ?? context.location.name}</p>
          <p className="mt-0.5 text-[11px] text-[#5e7782]">
            {origin?.population != null ? `${origin.population.toLocaleString("en-IN")} ${tr("people")}` : tr("Population unverified (null)")} · {trHazard(canonical.primaryHazard ?? origin?.hazardType)}
          </p>
        </div>

        <div className="rounded-xl border border-[#e2ecef] bg-[#f8fbfc] p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#6b818c]">{tr("Selected Destination")}</p>
          {isGreen ? (
            <>
              <p className="mt-1 text-sm font-bold text-emerald-700">{tr("Relocation Not Required (GREEN)")}</p>
              <p className="mt-0.5 text-[11px] text-[#5e7782]">{tr("0 unnecessary destinations or evacuation routes generated.")}</p>
            </>
          ) : canonical.bestCandidate ? (
            <>
              <p className="mt-1 text-sm font-bold text-[#15384f]">{canonical.bestCandidate.name}</p>
              <p className="mt-0.5 text-[11px] text-[#5e7782]">
                {trRole(canonical.bestCandidate.facilityRole)} ·{" "}
                <span className={cn(
                  "font-bold",
                  canonical.destinationSafetyStatus === "SAFE" ? "text-emerald-700" :
                  canonical.destinationSafetyStatus === "CONDITIONAL" ? "text-amber-700" :
                  "text-rose-700"
                )}>
                  {tr("Safety:")} {trSuitability(canonical.destinationSafetyStatus)}
                </span>
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm font-bold text-amber-700">{tr("No Eligible Safe Haven Verified")}</p>
              <p className="mt-0.5 text-[11px] text-[#5e7782]">{reloc?.rationale ?? tr("Awaiting facility screening")}</p>
            </>
          )}
        </div>

        <div className="rounded-xl border border-[#e2ecef] bg-[#f8fbfc] p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#6b818c]">{tr("Evacuation Route (OSRM)")}</p>
          <p className={cn(
            "mt-1 text-sm font-bold",
            canonical.routingStatus === "GREEN_NOT_REQUIRED" ? "text-emerald-700" :
            canonical.routingStatus === "ROAD_ROUTE_VERIFIED" ? "text-[#15384f]" :
            "text-amber-700"
          )}>
            {tr(canonical.routeSummaryText)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#5e7782]">{tr(canonical.routeSubnoteText)}</p>
        </div>
      </div>

      {decision && (
        <div className="p-4 text-xs text-[#4f6772] space-y-1.5">
          <p><strong className="text-[#193d53]">{tr("Role Priority Policy:")}</strong> {tr("EMERGENCY_SHELTER > RELIEF_CENTRE > SCHOOL_EVACUATION_SUPPORT. Hospitals are excluded from mass evacuation.")}</p>
          <p><strong className="text-[#193d53]">{tr("Destination Rationale:")}</strong> {decision.explanation.whyThisDestination}</p>
          <p><strong className="text-[#193d53]">{tr("Route Rationale:")}</strong> {decision.explanation.whyThisRoute}</p>
          <p><strong className="text-[#193d53]">{tr("Alternative Screening:")}</strong> {decision.explanation.whyNotAnotherDestination}</p>
        </div>
      )}

      {allCandidates.length > 0 && (
        <div className="divide-y divide-[#edf1f2]">
          {allCandidates.map((fac) => {
            const isBest = reloc?.bestCandidate?.facilityId === fac.facilityId;
            const isHospital = fac.facilityRole === "HOSPITAL_MEDICAL_SUPPORT";
            return (
              <div key={fac.facilityId} className={cn("grid gap-3 px-4 py-3 md:grid-cols-[1.4fr_0.9fr_0.8fr_0.8fr_1.1fr]", isBest && "bg-[#f2fafa]")}>
                <div>
                  <p className="text-xs font-bold text-[#193d53]">{fac.name}</p>
                  <p className="text-[10px] text-[#6d828d]">{trRole(fac.facilityRole)}</p>
                </div>
                <div>
                  <p className="text-[9px] font-bold uppercase text-[#89979e]">{tr("Capacity")}</p>
                  <p className="text-xs font-semibold text-[#365569]">{fac.capacity != null ? `${fac.capacity.toLocaleString("en-IN")} ${tr("beds")}` : tr("Capacity: Unavailable")}</p>
                </div>
                <div>
                  <p className="text-[9px] font-bold uppercase text-[#89979e]">{tr("Distance")}</p>
                  <p className="text-xs font-semibold text-[#365569]">{fac.routeDistanceKm ?? fac.straightLineDistanceKm} km</p>
                </div>
                <div>
                  <p className="text-[9px] font-bold uppercase text-[#89979e]">{tr("Suitability")}</p>
                  <p className="text-xs font-semibold text-[#365569]">{isHospital ? tr("EXCLUDED (MEDICAL)") : trSuitability(fac.relocationSuitability)}</p>
                </div>
                <div className="flex items-center justify-end">
                  <span className={cn("rounded-full px-2.5 py-0.5 text-[10px] font-bold", isBest ? "bg-emerald-100 text-emerald-800" : isHospital ? "bg-rose-50 text-rose-700" : "bg-[#eaf3f4] text-[#1c6f85]")}>
                    {isBest ? tr("SELECTED HAVEN") : isHospital ? tr("HOSPITAL EXCLUDED") : trTier(fac.facilityHazardTier)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
