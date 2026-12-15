# ResQ (Akashvani) — Remaining Gaps & Prioritized Implementation Plan

**Audit Date:** 2026-12-15  
**Source:** Post-Implementation Acceptance Audit across Phases 1–9 (`25a31a4353/Akashvani`)

---

## P0 — Critical Correctness & Consistency Bugs (Immediate Fix Required)

1. **Pass `hazardClassification` & `primaryHazardHint` into `exposureEngine.ts`**
   - **Location:** `server/diva/decision/exposureEngine.ts:45-53`
   - **Observed Bug:** `findExposedHabitations(...)` omits `hazardClassification` and `primaryHazardHint`. On every Locality query across all 13 states, `origin.hazardEvidence` reports `"Exposure classification: UNKNOWN"`, `exposedHabitationsCount: 0`, and `exposureMethod: "UNAVAILABLE"`, conflicting directly with the right-hand `EXPOSURE & HABITATIONS` accordion.
   - **Fix:** Pass canonical `hazardAssessment.hazardTier` and `hazardAssessment.primaryHazard` from `pipeline.ts` into `evaluateExposure` and forward both to `findExposedHabitations`, followed by regression assertions in `v3Validation.test.ts` / `exposureEngine.test.ts`.

2. **Eliminate Left-vs-Right Panel Score, Hazard & Priority Divergence in UI**
   - **Location:** `client/src/components/diva/MapCommandWorkspace.tsx`, `client/src/components/diva/SelectedLocationDecisionPanels.tsx`, `server/diva/india.ts` (`redZone` / `hazardProfile` vs `decision`)
   - **Observed Bug:**
     - Top-right sidebar shows `80/100` for Wayanad vs `92/100` in canonical KPI; `83/100` & `3.9 km (road)` for Puri vs `95/100` & `3.2 km (~3 min)` on map/KPI.
     - Right sidebar shows `Primary Driver: FLOOD` & `CWC River Gauge: Birdghat (Gorakhpur)` for arid Jodhpur (`GREEN 20/100`) while canonical KPI states `Primary: DROUGHT`.
     - Right sidebar maps `priorityLevel === "UNKNOWN"` to a bright `LOW PRIORITY` / `RESPONSE PRIORITY: LOW` pill even for `RED 100/100` emergencies.
   - **Fix:** Drive the right-hand `SELECTED INDIA LOCATION` and `HAZARD & RISK ASSESSMENT` cards directly from `context.decision` (replacing legacy `redZone`/`hazardProfile` overrides), render `UNKNOWN` priority explicitly when `priorityLevel === "UNKNOWN"`, and align candidate road distances with `decision.routingAssessment.distanceKm`.

3. **Prevent Chennai / Null-Habitation Population Overwrite in `india.ts:335`**
   - **Location:** `server/diva/india.ts:335`
   - **Observed Bug:** `else if (censusDistrictPop !== null && (finalLocation.population === null || finalLocation.category === "District"))` overwrites `HAB-TN-CHE-01` (`Velachery Low-Lying Sector`, Locality with deliberately `null` verified Census count) with Chennai's district population **`4,646,732`** (`District` resolution) on `context.location.population`.
   - **Fix:** Guard district-level fallback strictly to `finalLocation.category === "District"`; preserve `null` for `Locality` records lacking verified sub-locality counts.

4. **Fix `pipeline.ts` `IMD Warning Alignment: WARNING` False Positive**
   - **Location:** `server/diva/decision/pipeline.ts` (~line 279 consistency check)
   - **Observed Bug:** Checks `if (environment?.imdWarning && ...)` instead of inspecting `environment.imdWarning.warningLevel !== "NO_WARNING"`, emitting spurious `IMD Warning Alignment: WARNING` alerts in Dibrugarh, Wayanad, Sangli, Khagaria, Chennai, and Jodhpur when IMD reports `"NO_WARNING"`.
   - **Fix:** Treat `"NO_WARNING"` / `"GREEN"` warning levels as normal non-warning state.

5. **Eliminate HTTP `431` Risk on Large District Polygons in `diva.india.context`**
   - **Location:** `shared/india.ts`, `client/src/components/diva/IndiaLocationSearch.tsx`, `server/routers.ts`
   - **Observed Bug:** `searchIndiaLocations` attaches full ADM2 GeoJSON `boundary` polygons to search results (`DIST-RJ-JOD`), causing direct HTTP GET `trpc.diva.india.context?input=...` calls to fail with **`HTTP 431 Request Header Fields Too Large`** when serialized in query parameters.
   - **Fix:** Strip `boundary` from `diva.india.search` responses (fetch geometry server-side by `location.id` in `diva.india.context`) or switch `context` lookup to POST / slim `{ id, lat, lon, category, name }`.

---

## P1 — High-Priority Operational & Map UX Gaps

6. **Address `Kendrapara` (`OD`) Facility Zero-Result & `Aizawl` (`MZ`) Safe-Haven Coverage Gap**
   - `HAB-OD-KEN-01` (`Rajnagar Riverine Hamlet`) returned `0` facilities within 35 km (`NO_CANDIDATE`, `ROAD_ROUTING_UNAVAILABLE`). Add verified OSDMA/OSM cyclone shelters in Kendrapara & Rajnagar.
   - `HAB-MZ-AIZ-01` (`Melthum Sloped Settlement`, Aizawl) returned `NO_PREFERRED_CANDIDATE` because available shelters fail direct landslide hazard clearance; audit/add verified lower-slope community relief centres in Aizawl / adjacent safe ridges.

7. **Refine `priorityEngine.ts` `criticalDataMissing` Semantics**
   - Currently `!capacity.capacityVerified` forces `priorityLevel = "UNKNOWN"` on **all 100%** of locations nationwide, preventing operational differentiation between `RED 100/100` (`priorityScore: 48`) and `GREEN 20/100` (`priorityScore: 11`) priority tiers. Separate **`preliminaryHazardPriority`** (`IMMEDIATE`/`HIGH`/`MODERATE`/`LOW`) from a **`capacityVerificationBadge: "UNVERIFIED"`** rather than flattening every priority tier to `UNKNOWN`.

8. **Fix Map Overlay Overlap & Desktop Sidebar Whitespace (`MapCommandWorkspace.tsx` / `DivaMap.tsx`)**
   - Top-left `Navigate ~18 MIN ▾` control overlaps the left side of the inner search bar inside the map viewport.
   - `RESQ MAP LEGEND` overlaps southern destination marker/route labels on auto-fitted views (`Wayanad`, `Dibrugarh`).
   - Desktop viewport shows ~900 px blank white space under the `590 px` map when right-sidebar accordions are open; add independent scrolling (`max-h-[calc(...)] overflow-y-auto`) or stacked lower cards.

9. **Unify Product Naming & Retire Legacy `DIVA DEMO DATA` Table Leakage**
   - Resolve `ResQ` vs `Akashvani` branding mismatch across `client/index.html`, `Home.tsx`, `vitest.config.ts`, `DivaMap.tsx`, and `README.md`.
   - Remove or clearly segregate `getDemoAreas()` (`DIVA DEMO DATA`) from PS191 live `India Overview` / `Filter areas` drawer.

---

## P2 — Authoritative Live Feeds & External Ground-Truth Validation

10. **Integrate Authentic Live Gauge & Audited Shelter Capacity Feeds**
    - Replace static `currentLevelMeters: null` in `cwcHydrology.ts` with live CWC Flood Forecast / WRIS telemetry when accessible.
    - Replace `capacity: null` (`OSM`) with audited DDMA / SDMA cyclone-shelter and relief-camp bed capacities where official registers exist.
11. **Complete Authentic Paired Ground-Truth Validation in Dataset Lab**
    - Supply at least 2–3 real historical flood/landslide `PRE_EVENT` + `GROUND_TRUTH` polygon GeoJSON datasets to run genuine out-of-sample `IoU`, `precision`, `recall`, and `F1` via `server/diva/historical.ts` (`compareHistoricalGeometry`).
12. **Clean Up Sandbox Offline Corridor Coverage & `spatialMapAccuracy.test.ts` Assertions**
    - Add an offline corridor entry in `shared/verifiedRoadCorridors.ts` anchored at `Rohmoria Miripathar` (`27.535, 95.125` → `Dikom` `7.2 km`) alongside city-center Dibrugarh (`23.6 km`), and align `spatialMapAccuracy.test.ts` Invariant 6 with explicit offline vs live OSRM expectations.
