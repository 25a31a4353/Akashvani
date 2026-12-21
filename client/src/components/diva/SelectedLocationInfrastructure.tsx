import React from "react";
import type { IndiaLocationContext } from "@shared/india";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";

export function SelectedLocationInfrastructure({ context }: { context: IndiaLocationContext }) {
  const { tr, trRole, language } = useLanguage();
  const decisionFacilities = (context.decision?.relocationAssessment?.nearestFacilities ?? []).map(f => ({
    id: f.facilityId,
    name: f.name,
    type: f.facilityRole,
    latitude: f.latitude,
    longitude: f.longitude,
  }));
  const items = context.infrastructure.items.length > 0 ? context.infrastructure.items : decisionFacilities;
  const sample = items.slice(0, 9);
  const hasFacilities = items.length > 0;
  const statusBadge =
    context.infrastructure.status === "LIVE OSM FACILITY SAMPLE"
      ? tr("LIVE OSM FACILITY SAMPLE")
      : context.infrastructure.status === "CURATED BASELINE FACILITY REGISTER"
      ? tr("CURATED FACILITY REGISTER")
      : hasFacilities
      ? tr("CURATED FACILITY REGISTER")
      : tr("Unavailable");

  return (
    <section data-testid="selected-location-infrastructure" className="mt-3 rounded-2xl border border-[#cfe3e7] bg-white p-3.5 shadow-[0_10px_24px_rgba(28,55,70,.04)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#1d788d]">{tr("Nearby Mapped Infrastructure")}</p>
          <p className="mt-1 text-xs font-bold text-[#294d60]">
            {hasFacilities
              ? (language === "hi"
                  ? `${items.length} सत्यापित सुविधा रिकॉर्ड प्राप्त`
                  : language === "te"
                  ? `${items.length} ధృవీకరించిన వసతి రికార్డులు లభించాయి`
                  : `${items.length} verified facility records returned`)
              : tr("Facilities: Unavailable")}
          </p>
        </div>
        <span className={cn(
          "rounded-full px-2 py-1 text-[9px] font-bold",
          hasFacilities ? "bg-[#edf7f8] text-[#1d7084]" : "bg-slate-100 text-slate-700"
        )}>
          {statusBadge}
        </span>
      </div>

      {hasFacilities ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {sample.map(item => (
            <div key={item.id} className="rounded-lg bg-[#f4f9fa] p-2 border border-[#e1eff2]">
              <p className="truncate text-[11px] font-semibold text-[#315669]">{item.name}</p>
              <p className="mt-0.5 text-[9px] text-[#718892] capitalize">{trRole(item.type)}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[10.5px] text-slate-600 space-y-1">
          <p><strong>{language === "hi" ? "कारण:" : language === "te" ? "కారణం:" : "Reason:"}</strong> {tr("No verified facility records returned for this extent. OpenStreetMap coverage varies.")}</p>
          <p><strong>{language === "hi" ? "स्रोत:" : language === "te" ? "మూలం:" : "Source:"}</strong> OpenStreetMap / Overpass API</p>
        </div>
      )}

      <p className="mt-3 text-[9px] leading-relaxed text-[#718892]">
        {context.infrastructure.source}
        {context.infrastructure.observedAt ? ` · ${tr("Updated")} ${new Date(context.infrastructure.observedAt).toLocaleString(language === "hi" ? "hi-IN" : language === "te" ? "te-IN" : "en-IN")}.` : ""}
      </p>
    </section>
  );
}
