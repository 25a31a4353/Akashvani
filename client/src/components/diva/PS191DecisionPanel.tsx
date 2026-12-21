/**
 * PS191DecisionPanel — Phase 3.4 UI Component
 *
 * Shows the full carrying-capacity + relocation intelligence for a classified district.
 * Triggered when a redzone district polygon is clicked on the map.
 *
 * Data integrity labels (always visible):
 * - Population: CENSUS_2011 / UNAVAILABLE
 * - Exposure: HABITATION_SUM (Phase 3.4) or DISTRICT_SCREENING_ASSUMPTION (fallback) — always labeled
 * - Distance: STRAIGHT_LINE
 * - Priority model: BASELINE PS191 PRIORITY MODEL
 * - Capacity: UNAVAILABLE from OSM
 */

import React, { useState } from "react";
import { trpc } from "@/lib/trpc";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  HelpCircle,
  Home,
  MapPin,
  Ruler,
  ShieldAlert,
  Users,
  X,
  Loader2,
  Info,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";
import type {
  CarryingCapacityAssessment,
  EvacuationFacility,
  RelocationRecommendation,
} from "@shared/hazards";
import type { ResQDecisionContext } from "@shared/decisionEngine";

// ─── Sub-components ───────────────────────────────────────────────────────────

function ClassificationBadge({
  classification,
}: {
  classification: "RED" | "ORANGE" | "GREEN" | "UNKNOWN" | "UNAVAILABLE";
}) {
  const { tr } = useLanguage();
  const cfg =
    classification === "RED"
      ? { bg: "bg-[#fef2f2]", text: "text-[#b91c1c]", border: "border-[#fca5a5]", label: "RED — Critical" }
      : classification === "ORANGE"
      ? { bg: "bg-[#fff7ed]", text: "text-[#c2410c]", border: "border-[#fdba74]", label: "ORANGE — Attention required" }
      : classification === "GREEN"
      ? { bg: "bg-[#f0fdf4]", text: "text-[#15803d]", border: "border-[#86efac]", label: "GREEN — Lower assessed concern" }
      : classification === "UNKNOWN"
      ? { bg: "bg-[#f8fafc]", text: "text-[#475569]", border: "border-[#cbd5e1]", label: "UNKNOWN" }
      : { bg: "bg-[#f8fafc]", text: "text-[#64748b]", border: "border-[#cbd5e1]", label: "UNAVAILABLE" };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-bold",
        cfg.bg, cfg.text, cfg.border
      )}
    >
      {tr(cfg.label)}
    </span>
  );
}

function PriorityBadge({ level }: { level: "HIGH" | "MEDIUM" | "LOW" | "UNKNOWN" }) {
  const { tr } = useLanguage();
  const cfg =
    level === "HIGH"
      ? { bg: "bg-[#fef2f2]", text: "text-[#b91c1c]", border: "border-[#fca5a5]", label: "HIGH" }
      : level === "MEDIUM"
      ? { bg: "bg-[#fff7ed]", text: "text-[#c2410c]", border: "border-[#fdba74]", label: "MEDIUM" }
      : level === "LOW"
      ? { bg: "bg-[#f0fdf4]", text: "text-[#15803d]", border: "border-[#86efac]", label: "LOW" }
      : { bg: "bg-[#f1f5f9]", text: "text-[#334155]", border: "border-[#cbd5e1]", label: "UNKNOWN (PRELIMINARY)" };
  return (
    <span
      className={cn(
        "inline-flex rounded-lg border px-2.5 py-1 text-xs font-bold",
        cfg.bg, cfg.text, cfg.border
      )}
    >
      {tr(cfg.label)}
    </span>
  );
}

function FacilityRoleIcon({ role }: { role: string }) {
  if (role === "HOSPITAL_MEDICAL_SUPPORT") return <Building2 className="h-3.5 w-3.5 text-[#0369a1]" />;
  if (role === "EMERGENCY_SHELTER") return <ShieldAlert className="h-3.5 w-3.5 text-[#15803d]" />;
  if (role === "SCHOOL_EVACUATION_SUPPORT") return <Users className="h-3.5 w-3.5 text-[#7c3aed]" />;
  if (role === "RELIEF_CENTRE") return <CheckCircle2 className="h-3.5 w-3.5 text-[#b45309]" />;
  return <MapPin className="h-3.5 w-3.5 text-[#6b7280]" />;
}

function FacilityRoleLabel({ role }: { role: string }) {
  const { trRole } = useLanguage();
  return <span>{trRole(role)}</span>;
}

function SuitabilityTag({ suitability }: { suitability: string }) {
  const { trSuitability } = useLanguage();
  const cfg =
    suitability === "PREFERRED"
      ? { bg: "bg-[#f0fdf4]", text: "text-[#15803d]" }
      : suitability === "CONDITIONAL"
      ? { bg: "bg-[#fffbeb]", text: "text-[#b45309]" }
      : suitability === "UNSUITABLE"
      ? { bg: "bg-[#fef2f2]", text: "text-[#b91c1c]" }
      : { bg: "bg-[#f8fafc]", text: "text-[#64748b]" };
  return (
    <span className={cn("rounded px-1.5 py-0.5 text-[9px] font-bold", cfg.bg, cfg.text)}>
      {trSuitability(suitability)}
    </span>
  );
}

function FacilityRow({ facility }: { facility: EvacuationFacility }) {
  const { tr } = useLanguage();
  const isRoad = facility.distanceType === "ROAD_NETWORK" && facility.routeDistanceKm != null;
  return (
    <div className="flex items-start gap-2 rounded-lg border border-[#e2e8f0] bg-white p-2.5">
      <FacilityRoleIcon role={facility.facilityRole} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-semibold text-[#1e3a4a]">{facility.name}</p>
        <p className="mt-0.5 text-[9px] text-[#64748b]">
          <FacilityRoleLabel role={facility.facilityRole} />
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {isRoad ? (
            <span className="flex items-center gap-1 rounded bg-[#ecfdf5] px-1.5 py-0.5 text-[9px] font-semibold text-[#065f46] border border-[#a7f3d0]">
              <Ruler className="h-2.5 w-2.5 text-[#059669]" />
              {facility.routeDistanceKm} km {tr("ROAD")}
              {facility.estimatedTravelTimeMinutes != null && (
                <span>· {facility.estimatedTravelTimeMinutes} {tr("min")}</span>
              )}
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[9px] text-[#475569]">
              <Ruler className="h-2.5 w-2.5" />
              {facility.straightLineDistanceKm.toFixed(1)} km {tr("STRAIGHT_LINE")}
            </span>
          )}
          <SuitabilityTag suitability={facility.relocationSuitability} />
        </div>
        <p className="mt-0.5 text-[9px] italic text-[#94a3b8]">
          {tr("Capacity: UNAVAILABLE (OSM does not publish evacuation capacity)")}
        </p>
      </div>
    </div>
  );
}

function ReasonCodeTag({ code }: { code: string }) {
  const { tr } = useLanguage();
  const labels: Record<string, string> = {
    RED_ZONE: "RED ZONE",
    ORANGE_ZONE: "ORANGE ZONE",
    HIGH_EXPOSURE: "HIGH EXPOSURE",
    HIGH_VULNERABILITY: "HIGH VULNERABILITY",
    POPULATION_EXPOSED: "POPULATION EXPOSED",
    CAPACITY_DEFICIT: "CAPACITY DEFICIT",
    POOR_ACCESS: "POOR ACCESS",
    FACILITY_HAZARD_CONFLICT: "FACILITY HAZARD CONFLICT",
    NO_NEARBY_CAPACITY: "NO NEARBY CAPACITY",
    DATA_LIMITATION: "DATA LIMITATION",
    LOW_HAZARD_SCORE: "LOW HAZARD SCORE",
    ADEQUATE_CAPACITY: "ADEQUATE CAPACITY",
    CAPACITY_DATA_UNAVAILABLE: "CAPACITY DATA UNAVAILABLE",
    FACILITY_CAPACITY_UNKNOWN: "FACILITY CAPACITY UNKNOWN",
  };
  const isCritical = [
    "RED_ZONE",
    "CAPACITY_DEFICIT",
    "NO_NEARBY_CAPACITY",
    "HIGH_EXPOSURE",
    "FACILITY_HAZARD_CONFLICT",
  ].includes(code);
  return (
    <span
      className={cn(
        "rounded border px-1.5 py-0.5 text-[9px] font-bold",
        isCritical
          ? "border-[#fca5a5] bg-[#fef2f2] text-[#b91c1c]"
          : "border-[#e2e8f0] bg-[#f8fafc] text-[#475569]"
      )}
    >
      {tr(labels[code] ?? code)}
    </span>
  );
}

// ─── Capacity Section (updated for Phase 3.4) ─────────────────────────────────

function ExposureMethodBadge({ method }: { method: string }) {
  const { tr } = useLanguage();
  if (method === "HABITATION_SUM" || method === "POINT_BASED_SCREENING") {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#bbf7d0] bg-[#f0fdf4] px-1.5 py-0.5 text-[8px] font-bold text-[#15803d]">
        <Home className="h-2.5 w-2.5" />
        {tr("HABITATION-LEVEL · DERIVED")}
      </span>
    );
  }
  if (method === "DISTRICT_SCREENING_ASSUMPTION") {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#fde68a] bg-[#fffbeb] px-1.5 py-0.5 text-[8px] font-bold text-[#b45309]">
        <AlertTriangle className="h-2.5 w-2.5" />
        {tr("SCREENING ASSUMPTION · FALLBACK")}
      </span>
    );
  }
  return (
    <span className="rounded border border-[#e2e8f0] bg-[#f8fafc] px-1.5 py-0.5 text-[8px] font-bold text-[#94a3b8]">
      {tr("UNAVAILABLE")}
    </span>
  );
}

function CapacitySection({ assessment }: { assessment: CarryingCapacityAssessment }) {
  const { tr } = useLanguage();
  const isCapacityUnavailable =
    assessment.capacityStatus === "CAPACITY_UNAVAILABLE" ||
    assessment.availableCapacity === null;
  const isScreeningFallback = assessment.exposureMethod === "DISTRICT_SCREENING_ASSUMPTION";

  return (
    <div className="mt-3 space-y-2">
      <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#94a3b8]">
        {tr("Carrying capacity assessment")}
      </p>
      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        {/* District Population */}
        <div className="rounded-lg border border-[#e2e8f0] bg-white p-2">
          <p className="text-[8px] font-bold uppercase text-[#94a3b8]">{tr("District Population")}</p>
          <p className="mt-0.5 font-bold text-[#1e3a4a]">
            {assessment.population !== null
              ? assessment.population.toLocaleString("en-IN")
              : tr("UNAVAILABLE")}
          </p>
          <p className="text-[8px] text-[#64748b]">
            {tr("Source:")} {assessment.populationStatus === "POPULATION_OBSERVED" ? tr("Census 2011 · OFFICIAL") : tr("UNAVAILABLE")}
          </p>
        </div>

        {/* Exposed Population */}
        <div className="rounded-lg border border-[#e2e8f0] bg-white p-2">
          <p className="text-[8px] font-bold uppercase text-[#94a3b8]">{tr("Exposed Population")}</p>
          <p className="mt-0.5 font-bold text-[#1e3a4a]">
            {assessment.exposedPopulationEstimate !== null
              ? assessment.exposedPopulationEstimate.toLocaleString("en-IN")
              : tr("UNAVAILABLE")}
          </p>
          <div className="mt-0.5">
            <ExposureMethodBadge method={assessment.exposureMethod} />
          </div>
          {assessment.exposureAssumption && (
            <p className="mt-0.5 text-[8px] italic text-[#94a3b8]">
              {assessment.exposureAssumption.split(".")[0]}
            </p>
          )}
        </div>

        {/* Available Capacity */}
        <div className="rounded-lg border border-[#e2e8f0] bg-white p-2">
          <p className="text-[8px] font-bold uppercase text-[#94a3b8]">{tr("Verified Capacity")}</p>
          <p className="mt-0.5 font-bold text-[#1e3a4a]">
            {assessment.availableCapacity !== null
              ? assessment.availableCapacity.toLocaleString("en-IN")
              : tr("UNAVAILABLE")}
          </p>
          <p className="text-[8px] text-[#64748b]">
            {assessment.nearbyFacilities.length} {tr("nearby support facilities")}
          </p>
        </div>

        {/* Capacity Deficit */}
        <div className="rounded-lg border border-[#e2e8f0] bg-white p-2">
          <p className="text-[8px] font-bold uppercase text-[#94a3b8]">{tr("Capacity Deficit")}</p>
          <p
            className={cn(
              "mt-0.5 font-bold",
              assessment.capacityDeficit !== null && assessment.capacityDeficit > 0
                ? "text-[#b91c1c]"
                : "text-[#64748b]"
            )}
          >
            {isCapacityUnavailable
              ? tr("UNAVAILABLE")
              : assessment.capacityDeficit !== null && assessment.capacityDeficit > 0
              ? `${assessment.capacityDeficit.toLocaleString("en-IN")} ${tr("persons")}`
              : tr("No confirmed deficit")}
          </p>
          <p className="text-[8px] text-[#94a3b8]">
            {tr("Status:")} {tr(assessment.capacityStatus.replace(/_/g, " "))}
          </p>
        </div>
      </div>

      {/* Screening fallback warning */}
      {isScreeningFallback && (
        <div className="rounded-lg border border-[#fde68a] bg-[#fffbeb] p-2 text-[9px] text-[#92400e]">
          <p className="font-semibold text-[#b45309]">{tr("⚠ Screening Assumption — Spatial Data Unavailable")}</p>
          <p className="mt-0.5">
            {tr("Habitation-level population data is not available for this district. A district-level screening rate has been applied as a planning fallback. This is DERIVED, not measured. Population exposure may be significantly over- or under-estimated.")}
          </p>
        </div>
      )}

      {isCapacityUnavailable && (
        <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-2 text-[9px] text-[#64748b]">
          <p className="font-semibold text-[#475569]">{tr("Capacity Assessment Note:")}</p>
          <p className="mt-0.5">
            {tr("Facility locations are known, but verified evacuation capacity data is not available from the current source. Missing capacity is treated as uncertainty, not as a confirmed deficit.")}
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Habitations Section (Phase 3.4 New) ─────────────────────────────────────

function HabitationsSection({ assessment }: { assessment: CarryingCapacityAssessment }) {
  const { tr } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const summary = assessment.habitationSummary;
  if (!summary || summary.totalHabitations === 0) return null;

  const hasExposed = summary.exposedHabitations > 0;

  return (
    <div className="rounded-xl border border-[#e0e7ff] bg-white p-3">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-2">
          <Home className="h-3.5 w-3.5 text-[#4338ca]" />
          <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#4338ca]">
            {tr("Habitation-Level Exposure")}
          </p>
          <span className={cn(
            "rounded px-1.5 py-0.5 text-[8px] font-bold",
            hasExposed ? "bg-[#fef2f2] text-[#b91c1c]" : "bg-[#f8fafc] text-[#64748b]"
          )}>
            {summary.exposedHabitations} {tr("exposed")}
          </span>
        </div>
        <ChevronDown className={cn("h-3 w-3 text-[#94a3b8] transition-transform", expanded && "rotate-180")} />
      </button>

      <div className="mt-2 grid grid-cols-4 gap-1 text-center">
        {([
          { label: "Total", val: summary.totalHabitations, color: "text-[#1e3a4a]" },
          { label: "Exposed", val: summary.exposedHabitations, color: hasExposed ? "text-[#b91c1c]" : "text-[#64748b]" },
          { label: "Partial", val: summary.partiallyExposedHabitations, color: "text-[#b45309]" },
          { label: "Unknown", val: summary.unknownHabitations, color: "text-[#64748b]" },
        ] as const).map(({ label, val, color }) => (
          <div key={label} className="rounded bg-[#f8fafc] p-1.5">
            <p className="text-[8px] text-[#94a3b8]">{tr(label)}</p>
            <p className={cn("text-xs font-bold", color)}>{val}</p>
          </div>
        ))}
      </div>

      {summary.summedExposedPopulation !== null ? (
        <div className="mt-2 rounded-lg border border-[#c7d2fe] bg-[#f5f3ff] p-2">
          <p className="text-[8px] font-bold uppercase text-[#4338ca]">{tr("Habitation Sum Exposed Population")}</p>
          <p className="mt-0.5 text-sm font-bold text-[#312e81]">
            {summary.summedExposedPopulation.toLocaleString("en-IN")}
            <span className="ml-1 text-[9px] font-normal text-[#6366f1]">{tr("persons")}</span>
          </p>
          <p className="mt-0.5 text-[8px] italic text-[#6366f1]">
            {summary.unknownPopulationCount > 0
              ? `${tr("Lower bound")} — ${summary.unknownPopulationCount} ${tr("settlement(s) have unverified population (excluded)")}`
              : tr("All exposed settlements have verified Census 2011 population")}
          </p>
        </div>
      ) : hasExposed ? (
        <div className="mt-2 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-2 text-[9px] text-[#64748b]">
          {tr("Exposed settlements identified but none have verified Census population. Population exposure confirmed; magnitude unknown.")}
        </div>
      ) : null}

      {expanded && summary.habitationDetails.filter(d => d.exposureStatus !== "NOT_EXPOSED").length > 0 && (
        <div className="mt-2 space-y-1">
          {summary.habitationDetails
            .filter(d => d.exposureStatus !== "NOT_EXPOSED")
            .map((d) => (
              <div key={d.id} className="flex items-start justify-between rounded border border-[#e2e8f0] bg-white px-2 py-1.5 text-[9px]">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[#1e3a4a]">{d.name}</p>
                  <p className="text-[8px] text-[#64748b]">{d.district}</p>
                </div>
                <div className="ml-2 flex flex-col items-end gap-0.5">
                  <span className={cn(
                    "rounded px-1 py-0.5 text-[8px] font-bold",
                    d.exposureStatus === "EXPOSED"
                      ? "bg-[#fef2f2] text-[#b91c1c]"
                      : d.exposureStatus === "PARTIALLY_EXPOSED"
                      ? "bg-[#fffbeb] text-[#b45309]"
                      : "bg-[#f8fafc] text-[#94a3b8]"
                  )}>
                    {tr(d.exposureStatus.replace(/_/g, " "))}
                  </span>
                  <span className="text-[8px] text-[#64748b]">
                    {d.population !== null ? `${d.population.toLocaleString("en-IN")} ${tr("persons")}` : tr("pop: null")}
                  </span>
                </div>
              </div>
            ))}
        </div>
      )}

      <p className="mt-2 text-[8px] italic text-[#94a3b8]">
        {summary.dataAvailabilityNote}
      </p>
    </div>
  );
}

// ─── Main Panel ───────────────────────────────────────────────────────────────

export interface PS191DecisionPanelProps {
  districtId: string;
  districtName: string;
  classification: "RED" | "ORANGE" | "GREEN" | "UNKNOWN" | "UNAVAILABLE";
  stateCode?: string;
  onClose?: () => void;
  decision?: ResQDecisionContext;
}

function deriveAssessmentFromDecision(decision: ResQDecisionContext, districtId: string, districtName: string): CarryingCapacityAssessment {
  const cap = decision.capacityAssessment;
  const exp = decision.exposureAssessment;
  const exposedHabs = exp.exposedHabitations ?? [];
  const unknownPopCount = exposedHabs.filter(h => h.population === null).length;
  const tier = decision.hazardAssessment.tier;
  const hazardClassification: "RED" | "ORANGE" | "GREEN" | "UNAVAILABLE" =
    tier === "RED" || tier === "ORANGE" || tier === "GREEN" ? tier : "UNAVAILABLE";
  const redZoneTier = tier === "GREEN" ? "LOW" : tier === "UNKNOWN" ? "ORANGE" : tier;
  const exposureConfidence =
    decision.confidence.level === "INSUFFICIENT" ? "UNAVAILABLE" : decision.confidence.level;

  return {
    areaId: districtId,
    areaName: decision.location.name || districtName,
    district: decision.location.address?.district ?? districtName,
    state: decision.location.address?.state ?? "India",
    stateCode: "",
    geographicResolution: decision.location.category === "Locality" ? "HABITATION" : "DISTRICT",
    population: exp.populationValue,
    populationStatus: exp.populationValue !== null ? "POPULATION_OBSERVED" : "POPULATION_UNAVAILABLE",
    populationSource: exp.populationSource,
    populationYear: exp.populationYear,
    hazardClassification,
    redZoneTier,
    hazardScore: decision.hazardAssessment.compositeHazardScore,
    exposedPopulationEstimate: exp.exposedPopulationEstimate,
    exposureMethod: exp.exposureMethod,
    exposureProvenance: exp.populationSource,
    exposureConfidence,
    exposureAssumption: exp.exposureRationale,
    exposureRationale: exp.exposureRationale,
    nearbyFacilities: decision.relocationAssessment.nearestFacilities ?? [],
    searchRadiusKm: 35,
    facilitySource: cap.capacitySource,
    requiredCapacity: cap.requiredCapacity,
    availableCapacity: cap.availableCapacity,
    capacityDeficit: cap.capacityDeficit,
    capacitySurplus: null,
    capacityStatus: cap.capacityStatus,
    capacityAssessmentStatus: cap.capacityVerified ? "ASSESSED" : "CAPACITY_ASSESSMENT_UNAVAILABLE",
    confidence: exposureConfidence,
    limitations: decision.hazardAssessment.limitations,
    provenance: decision.hazardAssessment.provenance.provenanceLabel,
    calculatedAt: decision.decisionTimestamp,
    habitationSummary: {
      totalHabitations: exposedHabs.length,
      exposedHabitations: exp.exposedHabitationsCount,
      partiallyExposedHabitations: 0,
      notExposedHabitations: 0,
      unknownHabitations: 0,
      summedExposedPopulation: exp.exposedPopulationEstimate,
      unknownPopulationCount: unknownPopCount,
      exposureMethod: exp.exposureMethod,
      exposureProvenance: exp.populationSource,
      exposureConfidence,
      habitationDetails: exposedHabs.map(h => ({
        id: h.habitationId,
        name: h.name,
        district: h.district,
        population: h.population,
        exposureStatus: h.insideHazardZone ? "EXPOSED" : "UNKNOWN",
        primaryExposures: [h.hazardType],
      })),
      dataAvailabilityNote: exp.exposureRationale,
    },
  };
}

function deriveRecommendationFromDecision(decision: ResQDecisionContext, districtId: string): RelocationRecommendation {
  const reloc = decision.relocationAssessment;
  const routing = decision.routingAssessment;
  const isGreen = decision.hazardAssessment.tier === "GREEN";
  const best = isGreen ? null : reloc.bestCandidate;
  const tier = decision.hazardAssessment.tier;
  const sourceHazardLevel: "RED" | "ORANGE" | "GREEN" | "UNAVAILABLE" =
    tier === "RED" || tier === "ORANGE" || tier === "GREEN" ? tier : "UNAVAILABLE";
  const confidence = decision.confidence.level === "INSUFFICIENT" ? "UNAVAILABLE" : decision.confidence.level;

  const reasonCodes: string[] = [];
  if (decision.hazardAssessment.tier === "RED") reasonCodes.push("RED_ZONE");
  if (decision.hazardAssessment.tier === "ORANGE") reasonCodes.push("ORANGE_ZONE");
  if (decision.exposureAssessment.exposedHabitationsCount > 0) reasonCodes.push("POPULATION_EXPOSED");
  if (!decision.capacityAssessment.capacityVerified) reasonCodes.push("CAPACITY_DATA_UNAVAILABLE");
  if (reloc.facilitiesWithHazardConflict.length > 0) reasonCodes.push("FACILITY_HAZARD_CONFLICT");
  if (decision.responsePriority.criticalDataMissing) reasonCodes.push("DATA_LIMITATION");

  return {
    recommendationId: `REC-${decision.decisionId}`,
    sourceAreaId: districtId,
    sourceAreaName: decision.location.name,
    sourceHazardLevel,
    sourcePopulation: decision.exposureAssessment.populationValue,
    exposedPopulation: decision.exposureAssessment.exposedPopulationEstimate,
    exposureMethod: decision.exposureAssessment.exposureMethod,
    exposureAssumption: decision.exposureAssessment.exposureRationale,
    vulnerabilityScore: decision.vulnerabilityAssessment.vulnerabilityScore,
    capacityRequired: decision.capacityAssessment.requiredCapacity,
    capacityAvailable: decision.capacityAssessment.availableCapacity,
    capacityDeficit: decision.capacityAssessment.capacityDeficit,
    capacityStatus: decision.capacityAssessment.capacityStatus,
    nearestFacilities: isGreen ? [] : reloc.nearestFacilities,
    candidateStatus: isGreen ? "NO_CANDIDATE" : reloc.candidateStatus,
    bestCandidate: best,
    candidateDestination: best?.name ?? null,
    candidateDestinationType: best?.facilityRole ?? null,
    candidateLatitude: best?.latitude ?? null,
    candidateLongitude: best?.longitude ?? null,
    destinationCapacity: best?.capacity ?? null,
    destinationHazardStatus: isGreen
      ? "PREFERRED"
      : reloc.destinationSafety.destinationSafetyStatus === "SAFE"
      ? "PREFERRED"
      : reloc.destinationSafety.destinationSafetyStatus === "CONDITIONAL"
      ? "CONDITIONAL"
      : reloc.destinationSafety.destinationSafetyStatus === "UNSAFE"
      ? "UNSUITABLE"
      : "UNKNOWN",
    conditionalAlternatives: isGreen ? [] : reloc.conditionalAlternatives,
    facilitiesWithHazardConflict: isGreen ? [] : reloc.facilitiesWithHazardConflict,
    distanceKm: isGreen ? null : (routing.distanceKm ?? best?.straightLineDistanceKm ?? null),
    routeDistanceKm: isGreen ? null : routing.distanceKm,
    distanceType: routing.isRoadRoute ? "ROAD_NETWORK" : "STRAIGHT_LINE",
    accessibilityEvidence: decision.accessibilityAssessment.evidence,
    travelTimeMinutes: isGreen ? null : routing.durationMinutes,
    accessibilityStatus: decision.accessibilityAssessment.status === "CONSTRAINED"
      ? "DIFFICULT"
      : decision.accessibilityAssessment.status === "ACCESSIBLE"
      ? "ACCESSIBLE"
      : "UNKNOWN",
    priorityLevel: decision.responsePriority.priorityLevel,
    priorityScore: decision.responsePriority.priorityScore,
    priorityConfidence: confidence,
    explanation: decision.explanation.whyThisPriority,
    reasonCodes: reasonCodes as RelocationRecommendation["reasonCodes"],
    scoreBreakdown: decision.responsePriority.scoreBreakdown,
    modelLabel: "BASELINE PS191 PRIORITY MODEL",
    provenance: decision.provenance.provenanceLabel,
    confidence,
    limitations: decision.hazardAssessment.limitations,
    timestamp: decision.decisionTimestamp,
  };
}

export function PS191DecisionPanel({
  districtId,
  districtName,
  classification,
  stateCode,
  onClose,
  decision,
}: PS191DecisionPanelProps) {
  const { tr, trHazard, trSuitability, trTier } = useLanguage();
  const [showLimitations, setShowLimitations] = useState(false);
  const [showFacilities, setShowFacilities] = useState(true);

  const hasFullDecision = Boolean(decision?.hazardAssessment && decision?.responsePriority && decision?.capacityAssessment && decision?.relocationAssessment);

  const capacityQuery = trpc.diva.hazards.capacity.useQuery(
    { districtId, stateCode, radiusKm: 30 },
    { enabled: !hasFullDecision, staleTime: 5 * 60_000, retry: 1 }
  );

  const relocationQuery = trpc.diva.hazards.relocation.useQuery(
    { districtId, stateCode, radiusKm: 30 },
    { enabled: !hasFullDecision, staleTime: 5 * 60_000, retry: 1 }
  );

  const validAssessment = (capacityQuery.data && capacityQuery.data.areaId.toLowerCase() === districtId.toLowerCase()) ? capacityQuery.data : null;
  const validRecommendation = (relocationQuery.data && relocationQuery.data.sourceAreaId.toLowerCase() === districtId.toLowerCase()) ? relocationQuery.data : null;
  const isLoading = !hasFullDecision && (
    capacityQuery.isLoading ||
    relocationQuery.isLoading ||
    (!validAssessment && capacityQuery.isFetching) ||
    (!validRecommendation && relocationQuery.isFetching)
  );
  const assessment = hasFullDecision && decision
    ? deriveAssessmentFromDecision(decision, districtId, districtName)
    : validAssessment;
  const recommendation = hasFullDecision && decision
    ? deriveRecommendationFromDecision(decision, districtId)
    : validRecommendation;
  const effectiveClassification: "RED" | "ORANGE" | "GREEN" | "UNKNOWN" | "UNAVAILABLE" =
    hasFullDecision && decision ? decision.hazardAssessment.tier : classification;

  return (
    <div
      data-testid="ps191-decision-panel"
      className="overflow-hidden rounded-2xl border border-[#c7d2fe] bg-[#f8f9ff] shadow-[0_16px_38px_rgba(22,55,120,0.1)]"
    >
      {/* Header */}
      <div className="flex items-start justify-between border-b border-[#e0e7ff] bg-white p-3.5">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#4338ca]">
            {tr("PS191 CARRYING CAPACITY + RELOCATION")}
          </p>
          <h3 className="mt-0.5 text-sm font-bold text-[#1e1b4b]">{districtName}</h3>
          <div className="mt-1.5 flex items-center gap-2">
            <ClassificationBadge classification={effectiveClassification} />
            {recommendation && (
              <PriorityBadge level={recommendation.priorityLevel} />
            )}
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            aria-label="Close PS191 panel"
            className="rounded-lg p-1.5 text-[#64748b] hover:bg-[#f1f5f9]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="p-3.5 space-y-3">
            {/* Canonical Decision V2 (Single Source of Truth) */}
            {decision && (
              <div className="rounded-xl border border-[#c7d2fe] bg-white p-3 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#4338ca]">
                    {tr("Canonical ResQ Decision V2 (Single Truth)")}
                  </span>
                  <span className={cn(
                    "rounded px-2 py-0.5 text-[9px] font-black",
                    decision.hazardAssessment.tier === "RED" ? "bg-red-100 text-red-800 border border-red-200" :
                    decision.hazardAssessment.tier === "ORANGE" ? "bg-orange-100 text-orange-800 border border-orange-200" :
                    decision.hazardAssessment.tier === "GREEN" ? "bg-emerald-100 text-emerald-800 border border-emerald-200" :
                    "bg-slate-100 text-slate-700 border border-slate-200"
                  )}>
                    {trTier(decision.hazardAssessment.tier)} {tr("TIER")} · {decision.hazardAssessment.compositeHazardScore}/100
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[9px]">
                  <div className="rounded bg-[#f8f9ff] p-1.5 border border-[#e0e7ff]">
                    <span className="text-[#64748b] block">{tr("Primary Hazard:")}</span>
                    <strong className="text-[#1e1b4b] font-bold">{trHazard(decision.hazardAssessment.primaryHazard)}</strong>
                  </div>
                  <div className="rounded bg-[#f8f9ff] p-1.5 border border-[#e0e7ff]">
                    <span className="text-[#64748b] block">{tr("Safe Destination:")}</span>
                    <strong className={cn(
                      "font-bold truncate block",
                      decision.hazardAssessment.tier === "GREEN" ? "text-[#15803d]" : decision.relocationAssessment.bestCandidate ? "text-[#1e1b4b]" : "text-[#64748b]"
                    )}>
                      {decision.hazardAssessment.tier === "GREEN"
                        ? tr("Not Required (GREEN)")
                        : (decision.relocationAssessment.bestCandidate?.name ?? tr("None"))}
                    </strong>
                  </div>
                  <div className="rounded bg-[#f8f9ff] p-1.5 border border-[#e0e7ff]">
                    <span className="text-[#64748b] block">{tr("Destination Safety:")}</span>
                    <strong className={cn(
                      "font-bold",
                      decision.relocationAssessment.destinationSafety.destinationSafetyStatus === "SAFE" ? "text-emerald-700" :
                      decision.relocationAssessment.destinationSafety.destinationSafetyStatus === "CONDITIONAL" ? "text-amber-700" : "text-rose-700"
                    )}>{trSuitability(decision.relocationAssessment.destinationSafety.destinationSafetyStatus)}</strong>
                  </div>
                  <div className="rounded bg-[#f8f9ff] p-1.5 border border-[#e0e7ff]">
                    <span className="text-[#64748b] block">{tr("Road Evacuation:")}</span>
                    <strong className="text-[#0284c7] font-bold">
                      {decision.hazardAssessment.tier === "GREEN"
                        ? tr("0 Routes (GREEN)")
                        : decision.routingAssessment.isRoadRoute && decision.routingAssessment.distanceKm != null
                        ? `${decision.routingAssessment.distanceKm.toFixed(1)} km${decision.routingAssessment.durationMinutes != null ? ` (${Math.round(decision.routingAssessment.durationMinutes)}${tr("m")})` : ""}`
                        : decision.routingAssessment.status === "DIRECT_DISTANCE_FALLBACK" && decision.routingAssessment.distanceKm != null
                        ? `${decision.routingAssessment.distanceKm.toFixed(1)} km (${tr("Direct")})`
                        : tr("Unavailable")}
                    </strong>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[8px] text-[#64748b] pt-1 border-t border-[#f1f5f9]">
                  <span>{tr("ID:")} {decision.decisionId}</span>
                  <span>{tr("Hash:")} {decision.decisionSnapshotHash.slice(0, 14)}...</span>
                </div>
              </div>
            )}
        {/* Loading state */}
        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-6 text-[11px] text-[#64748b]">
            <Loader2 className="h-4 w-4 animate-spin text-[#4338ca]" />
            {tr("Discovering facilities and computing capacity for")} {districtName}…
          </div>
        )}

        {/* Error */}
        {(capacityQuery.isError || relocationQuery.isError) && !isLoading && (
          <div className="flex items-center gap-2 rounded-xl border border-[#fca5a5] bg-[#fef2f2] p-3 text-[11px] text-[#b91c1c]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {tr("Capacity assessment temporarily unavailable. Hazard classification above remains valid.")}
          </div>
        )}

        {/* Main content */}
        {assessment && recommendation && (
          <>
            {/* Capacity section */}
            <CapacitySection assessment={assessment} />

            {/* Habitations section (Phase 3.4) */}
            <HabitationsSection assessment={assessment} />

            {/* Facilities */}
            <div>
              <button
                onClick={() => setShowFacilities((v) => !v)}
                className="flex w-full items-center justify-between text-[9px] font-bold uppercase tracking-[0.1em] text-[#94a3b8]"
                aria-expanded={showFacilities}
              >
                <span>
                  {tr("Nearby facilities")} ({assessment.nearbyFacilities.length})
                  {" · "}
                  <span className="font-normal normal-case">
                    {assessment.searchRadiusKm} {tr("km radius · capacity = null (OSM)")}
                  </span>
                </span>
                <ChevronDown
                  className={cn("h-3 w-3 transition-transform", showFacilities && "rotate-180")}
                />
              </button>

              {showFacilities && (
                <div className="mt-2 space-y-1.5">
                  {assessment.nearbyFacilities.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[#e2e8f0] bg-white p-3 text-center text-[10px] text-[#94a3b8]">
                      {tr("No facilities discovered within")} {assessment.searchRadiusKm} km.{" "}
                      {tr("OSM coverage varies significantly across states.")}
                    </div>
                  ) : (
                    assessment.nearbyFacilities.slice(0, 5).map((f) => (
                      <FacilityRow key={f.facilityId} facility={f} />
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Candidate destination */}
            {effectiveClassification === "GREEN" ? (
              <div className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] p-3">
                <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#15803d]">
                  {tr("Relocation Not Required (GREEN Baseline)")}
                </p>
                <p className="mt-1 text-[11px] text-[#166534]">
                  {tr("Routine monitoring only — 0 unnecessary evacuation shelters or road routes generated.")}
                </p>
              </div>
            ) : (recommendation.candidateStatus === "PREFERRED_CANDIDATE" || recommendation.candidateStatus === "CONDITIONAL_FALLBACK") && recommendation.candidateDestination ? (
              <div className={cn(
                "rounded-xl border p-3",
                recommendation.candidateStatus === "PREFERRED_CANDIDATE"
                  ? "border-[#bbf7d0] bg-[#f0fdf4]"
                  : "border-[#fde68a] bg-[#fffbeb]"
              )}>
                <p className={cn(
                  "text-[9px] font-bold uppercase tracking-[0.1em]",
                  recommendation.candidateStatus === "PREFERRED_CANDIDATE" ? "text-[#15803d]" : "text-[#b45309]"
                )}>
                  {recommendation.candidateStatus === "PREFERRED_CANDIDATE"
                    ? tr("Best screened candidate")
                    : tr("Conditional destination (Field verification required)")}
                </p>
                <p className={cn(
                  "mt-1 text-xs font-bold",
                  recommendation.candidateStatus === "PREFERRED_CANDIDATE" ? "text-[#14532d]" : "text-[#78350f]"
                )}>
                  {recommendation.candidateDestination}
                </p>
                <div className={cn(
                  "mt-1.5 flex flex-wrap items-center gap-2 text-[9px]",
                  recommendation.candidateStatus === "PREFERRED_CANDIDATE" ? "text-[#166534]" : "text-[#92400e]"
                )}>
                  {recommendation.distanceKm !== null && (
                    <span className="flex items-center gap-1 font-semibold">
                      <Ruler className="h-2.5 w-2.5" />
                      {recommendation.distanceType === "ROAD_NETWORK"
                        ? `${recommendation.distanceKm} km (${tr("ROAD_NETWORK")}${recommendation.travelTimeMinutes != null ? ` · ~${recommendation.travelTimeMinutes} ${tr("min")}` : ""})`
                        : `${recommendation.distanceKm.toFixed(1)} km (${tr("STRAIGHT_LINE_PROXY — NOT road distance")})`}
                    </span>
                  )}
                  {recommendation.destinationHazardStatus && (
                    <SuitabilityTag
                      suitability={
                        decision?.relocationAssessment?.destinationSafety?.destinationSafetyStatus === "CONDITIONAL"
                          ? "CONDITIONAL"
                          : decision?.relocationAssessment?.destinationSafety?.destinationSafetyStatus === "SAFE"
                          ? "SAFE"
                          : recommendation.destinationHazardStatus
                      }
                    />
                  )}
                </div>
                <p className={cn(
                  "mt-1 text-[9px] italic",
                  recommendation.candidateStatus === "PREFERRED_CANDIDATE" ? "text-[#15803d]" : "text-[#b45309]"
                )}>
                  {decision?.capacityAssessment.capacityVerified
                    ? `${tr("Verified district capacity:")} ${decision.capacityAssessment.availableCapacity?.toLocaleString("en-IN")} ${tr("beds")}`
                    : tr("Destination capacity: UNAVAILABLE · Subject to field verification")}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#fed7aa] bg-[#fffaf5] p-3">
                <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#c2410c]">
                  {tr("No eligible safe haven identified")}
                </p>
                <p className="mt-1 text-[11px] text-[#7c2d12]">
                  {tr("No eligible safe relocation candidate was verified within the current search radius.")}
                </p>
              </div>
            )}

            {/* Conditional alternatives */}
            {recommendation.conditionalAlternatives && recommendation.conditionalAlternatives.length > 0 && (
              <div className="rounded-xl border border-[#fde68a] bg-[#fffbeb] p-3">
                <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#b45309]">
                  {tr("Conditional alternatives (Field verification required)")}
                </p>
                <div className="mt-2 space-y-1.5">
                  {recommendation.conditionalAlternatives.slice(0, 3).map((f) => (
                    <FacilityRow key={f.facilityId} facility={f} />
                  ))}
                </div>
              </div>
            )}

            {/* Facilities with hazard conflict */}
            {recommendation.facilitiesWithHazardConflict && recommendation.facilitiesWithHazardConflict.length > 0 && (
              <div className="rounded-xl border border-[#fecaca] bg-[#fef2f2] p-3">
                <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#b91c1c]">
                  {tr("Facilities with hazard conflict (Unsuitable)")}
                </p>
                <p className="mt-0.5 text-[9px] text-[#991b1b]">
                  {tr("Located in high-risk zones. Shown for situational awareness only; not recommended as relocation destinations.")}
                </p>
                <div className="mt-2 space-y-1.5">
                  {recommendation.facilitiesWithHazardConflict.slice(0, 3).map((f) => (
                    <FacilityRow key={f.facilityId} facility={f} />
                  ))}
                </div>
              </div>
            )}

            {/* Priority + reason codes */}
            <div className="rounded-xl border border-[#e0e7ff] bg-white p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#4338ca]">
                    {tr("Relocation priority")}
                  </p>
                  <p className="text-[8px] text-[#64748b]">
                    {tr("Confidence:")} <span className="font-semibold">{trTier(recommendation.priorityConfidence)}</span>
                  </p>
                </div>
                <PriorityBadge level={recommendation.priorityLevel} />
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-[#334155]">
                {recommendation.explanation}
              </p>
              <div className="mt-2 flex flex-wrap gap-1">
                {recommendation.reasonCodes.map((code) => (
                  <ReasonCodeTag key={code} code={code} />
                ))}
              </div>
              <div className="mt-2.5 rounded-lg bg-[#f8fafc] p-2 text-[9px] text-[#475569]">
                <div className="flex items-center justify-between font-bold text-[#1e3a4a]">
                  <span>{tr("Deterministic Score Breakdown:")}</span>
                  <span>{tr("Total:")} {recommendation.scoreBreakdown.total}/100</span>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-1 text-[9px]">
                  <div>{tr("Hazard severity:")} <span className="font-semibold">{recommendation.scoreBreakdown.hazardSeverity}</span>/30</div>
                  <div>{tr("Population exposure:")} <span className="font-semibold">{recommendation.scoreBreakdown.populationExposure}</span>/20</div>
                  <div>{tr("Vulnerability:")} <span className="font-semibold">{recommendation.scoreBreakdown.vulnerability}</span>/20</div>
                  <div>{tr("Capacity deficit:")} <span className="font-semibold">{recommendation.scoreBreakdown.capacityDeficit}</span>/15</div>
                  <div>{tr("Accessibility:")} <span className="font-semibold">{recommendation.scoreBreakdown.accessibility}</span>/15</div>
                </div>
                <p className="mt-1.5 border-t border-[#e2e8f0] pt-1 italic text-[#94a3b8]">
                  {tr("Model:")} {recommendation.modelLabel} · {tr("Not AI prediction. Weights are transparent baseline defaults.")}
                </p>
              </div>
            </div>

            {/* Data quality */}
            <div className="rounded-lg border border-[#e2e8f0] bg-white p-2.5">
              <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase text-[#64748b]">
                <Info className="h-3 w-3" />
                {tr("Data quality:")} {trTier(assessment.confidence)}
              </div>
              <button
                onClick={() => setShowLimitations((v) => !v)}
                className="mt-1 flex w-full items-center justify-between text-[9px] text-[#94a3b8] hover:text-[#64748b]"
                aria-expanded={showLimitations}
              >
                <span>{tr("View limitations")} ({assessment.limitations.length})</span>
                <ChevronDown
                  className={cn("h-3 w-3 transition-transform", showLimitations && "rotate-180")}
                />
              </button>
              {showLimitations && (
                <ul className="mt-1.5 list-disc space-y-1 pl-3.5 text-[9px] leading-relaxed text-[#64748b]">
                  {assessment.limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* Provenance */}
            <p className="text-[8px] leading-relaxed text-[#94a3b8]">
              {assessment.provenance}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Compact inline version for map popup ────────────────────────────────────

export function PS191CapacityInline({
  districtId,
  stateCode,
}: {
  districtId: string;
  stateCode?: string;
}) {
  const { tr, trTier } = useLanguage();
  const capacityQuery = trpc.diva.hazards.capacity.useQuery(
    { districtId, stateCode, radiusKm: 30 },
    { staleTime: 5 * 60_000, retry: 0 }
  );
  const relocationQuery = trpc.diva.hazards.relocation.useQuery(
    { districtId, stateCode, radiusKm: 30 },
    { staleTime: 5 * 60_000, retry: 0 }
  );

  if (capacityQuery.isLoading || relocationQuery.isLoading) {
    return (
      <div className="flex items-center gap-1 text-[10px] text-[#64748b]">
        <Loader2 className="h-3 w-3 animate-spin" /> {tr("Computing capacity…")}
      </div>
    );
  }

  const assessment = capacityQuery.data;
  const recommendation = relocationQuery.data;
  if (!assessment || !recommendation) return null;

  return (
    <div data-testid="ps191-capacity-inline" className="mt-2 space-y-1.5 text-[10px]">
      <div className="grid grid-cols-2 gap-1">
        <div className="rounded bg-[#f8fafc] p-1.5">
          <p className="text-[8px] font-bold uppercase text-[#94a3b8]">{tr("Population")}</p>
          <p className="font-bold text-[#1e293b]">
            {assessment.population?.toLocaleString("en-IN") ?? tr("UNAVAILABLE")}
          </p>
        </div>
        <div className="rounded bg-[#f8fafc] p-1.5">
          <p className="text-[8px] font-bold uppercase text-[#94a3b8]">{tr("Relocation priority")}</p>
          <p className={cn("font-bold", recommendation.priorityLevel === "HIGH" ? "text-[#b91c1c]" : recommendation.priorityLevel === "MEDIUM" ? "text-[#c2410c]" : "text-[#15803d]")}>
            {trTier(recommendation.priorityLevel)}
          </p>
        </div>
      </div>
      <div className="rounded bg-[#f8fafc] p-1.5">
        <p className="text-[8px] font-bold uppercase text-[#94a3b8]">{tr("Nearest facility")}</p>
        <p className="font-semibold text-[#1e293b]">
          {assessment.nearbyFacilities[0]?.name ?? tr("None discovered")}
          {assessment.nearbyFacilities[0] && (
            <span className="ml-1 font-normal text-[#64748b]">
              ({assessment.nearbyFacilities[0].straightLineDistanceKm.toFixed(1)} km {tr("STRAIGHT_LINE")})
            </span>
          )}
        </p>
      </div>
      <p className="text-[8px] italic text-[#94a3b8]">
        {tr("BASELINE PS191 PRIORITY MODEL")} · {tr("Score")} {recommendation.priorityScore}/100 · {tr("Not AI")}
      </p>
    </div>
  );
}
