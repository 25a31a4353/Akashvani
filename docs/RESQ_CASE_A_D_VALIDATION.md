# ResQ (Akashvani) — Benchmark Cases A–D Validation & Route Discrepancy Analysis

**Audit Date:** 2026-12-15  
**Validation Method:** Post-fix live tRPC probes (`diva.india.context` on running `localhost:3000`) + headless Playwright Chromium visual verification (`docs/audit_screenshots/*.png`)

---

## 1. Benchmark Summary Table (Live Locality & District Runs)

| Case | Location & ID | Coords (`lat, lon`) | Primary / Secondary Hazard | Canonical Tier & Score | Selected Destination & Status | Route Status & Telemetry | Browser Visual Consistency |
|---|---|---|---|---|---|---|---|
| **A (Locality)** | `Rohmoria Miripathar` (`HAB-AS-DIB-01`) | `27.535, 95.125` | `FLOOD` / `SEISMIC` | `RED (100/100)` | `Dikom Multi-Purpose Relief Shelter` (`CONDITIONAL`, macro-RED) | `ROAD_ROUTE_VERIFIED`: **`7.2 km (~18 min)`**, `99` pts | Right card says `LOW PRIORITY` while bottom KPI says `UNKNOWN (48/100)` |
| **A (District)** | `Dibrugarh` (`DIST-AS-DIB`) | `27.3019, 95.1112` | `FLOOD` / `SEISMIC` | `RED (100/100)` | `Dikom Multi-Purpose Relief Shelter` (`CONDITIONAL`, macro-RED) | `ROAD_ROUTE_VERIFIED`: **`7.2 km (~18 min)`** (origin snaps to `Rohmoria Miripathar`) | Consistent with Locality destination |
| **B (Locality)** | `Chooralmala Hamlet` (`HAB-KL-WAY-01`) | `11.5385, 76.1825` | `LANDSLIDE` / `SEISMIC` | `RED (92/100)` | `Wayanad District Collectorate (Relief Centre)` (`CONDITIONAL`, ORANGE tier `72`) | `ROAD_ROUTE_VERIFIED`: **`19.5 km (~34 min)`**, `722` pts | **Score mismatch:** Sidebar card shows `80/100`; KPI shows `92/100`; sidebar says `LOW PRIORITY` |
| **B (District)** | `Wayanad` (`DIST-KL-WAY`) | `11.7138, 76.1021` | `LANDSLIDE` / `CYCLONE`, `SEISMIC` | `RED (84/100)` | `Wayanad District Collectorate (Relief Centre)` (`CONDITIONAL`, ORANGE tier `72`) | `ROAD_ROUTE_VERIFIED`: **`20.5 km (~35 min)`**, `743` pts (origin `Mundakkai Settlement`) | District screening switches origin to Mundakkai (`20.5 km`) |
| **C (Locality)** | `Pentakata Fishermen Village` (`HAB-OD-PUR-01`) | `19.805, 85.852` | `CYCLONE` / `FLOOD`, `SEISMIC` | `RED (95/100)` | `Puri Cyclone Shelter (official)` (`CONDITIONAL`, ORANGE tier `50`) | `ROAD_ROUTE_VERIFIED`: **`3.2 km (~3 min)`**, `83` pts | **Discrepancies:** Sidebar card shows `83/100`, `3.9 km (road)`, `LOW PRIORITY` vs KPI `95/100` & map `3.2 km (~3 min)` |
| **C (District)** | `Puri` (`DIST-OD-PUR`) | `19.9853, 85.7434` | `CYCLONE` / `FLOOD` | `ORANGE (68/100)` | `Puri Cyclone Shelter (official)` (`CONDITIONAL`, ORANGE tier `50`) | `ROAD_ROUTE_VERIFIED`: **`3.2 km (~3 min)`**, `83` pts (origin `Pentakata`) | Same route as Locality via origin snapping |
| **D (Locality)** | `Mandore Arid Cluster` (`HAB-RJ-JOD-01`) | `26.358, 73.045` | `DROUGHT` / `[]` | `GREEN (20/100)` | `Relocation Not Required` (`SAFE`) | `ROAD_ROUTING_UNAVAILABLE` (`0` pts — GREEN suppressed) | **Bug:** Sidebar `HAZARD RED-ZONE ENGINE` says **`Primary Driver: FLOOD`** + `Gorakhpur` gauge while KPI says **`Primary: DROUGHT`** |
| **D (District)** | `Jodhpur` (`DIST-RJ-JOD`) | N/A | N/A | N/A | N/A | **Direct GET probe threw `HTTP 431`** (`boundary` polygon in query URL); Chrome browser click succeeded (`mentionsJodhpurDist: true`) | Protocol risk on oversized GET payloads containing large GeoJSON polygons |

---

## 2. Detailed Case-by-Case Inspection

### Case A — Dibrugarh, Assam (`Rohmoria Miripathar`)
- **Selected Origin & Coordinates:** `Rohmoria Miripathar` (`HAB-AS-DIB-01`), `27.535°N, 95.125°E` (both Locality and District select `Rohmoria Miripathar` as priority origin habitation).
- **Primary / Secondary Hazard:** `FLOOD` / `["SEISMIC"]`.
- **Supporting Evidence & Footprint Provenance:** `[HISTORICAL_FLOODPLAIN]` (CWC/ASDMA riverine flood corridor), `[SEISMIC_ZONE_V]` (`BIS IS 1893:2016`, `Z=0.36`, engineering baseline), `[GSI_TECTONIC_PROXIMITY]` (`1.7 km` to `Fault Tectonic - Neotectonic Fault`, lithology `UNDIFF.FLUVIAL / AEOLIAN / COASTA & GLACIAL SEDIMENTS`), terrain `111 m` / `1°` slope, live Open-Meteo `13.2°C`, `AQI 108`, IMD `NO_WARNING`.
- **Exposure & Population:** `Census of India 2011 & Brahmaputra Board Erosion Survey`: `1,980` (`Habitation` resolution, `2011`). **Canonical Exposure Bug:** Locality mode reports `exposedPopulationEstimate: null`, `exposureMethod: "UNAVAILABLE"`, `count: 0` because `exposureEngine.ts:45-53` calls `findExposedHabitations` without `hazardClassification`. District mode (`DIST-AS-DIB`) computes `198,951` (`15% × 1,326,338` Census 2011 District total, `DISTRICT_SCREENING_ASSUMPTION`).
- **Vulnerability & Carrying Capacity:** `vulnerabilityStatus: "UNKNOWN"`, score `15/20`. `capacityStatus: "CAPACITY_UNAVAILABLE"`, `capacityVerified: false`, `8` nearby facilities (`2` eligible shelters, `3` hospitals excluded), `availableCapacity: null`.
- **Relocation Priority Breakdown:** `priorityLevel: "UNKNOWN"`, score **`48/100`** (`hazardSeverity: 30`, `populationExposure: 0`, `vulnerability: 15`, `capacityDeficit: 0`, `accessibility: 3`; `criticalDataMissing: true`).
- **Destination & Safety:** `Dikom Multi-Purpose Relief Shelter` (`OSM-AS-DIB-R1`, `27.4985°N, 95.082°E`, `EMERGENCY_SHELTER`, `capacity: null`). Post Phase-5 fix: `destinationSafetyStatus: "CONDITIONAL"`, `destinationHazardTier: "RED"`, `Destination Hazard Separation: PASSED`.
- **Route & Map Consistency:** `ROAD_ROUTE_VERIFIED`, OSRM `7.2 km (~18 min)`, `99` polyline vertices. Visual map renders origin, corridor, and `CONDITIONAL` shelter cleanly ([`case_a_dibrugarh.png`](file:///C:/Users/SHANMUKHESWAR/OneDrive/Desktop/SIH191/Akashvani/docs/audit_screenshots/case_a_dibrugarh.png)).

### Case B — Wayanad, Kerala (`Chooralmala Hamlet`)
- **Selected Origin & Coordinates:** `Chooralmala Hamlet` (`HAB-KL-WAY-01`), `11.5385°N, 76.1825°E` (District query `DIST-KL-WAY` selects `Mundakkai Settlement` `11.552°N, 76.195°E`).
- **Primary / Secondary Hazard:** `LANDSLIDE` / `["SEISMIC"]`.
- **Supporting Evidence:** `[CRITICAL_LANDSLIDE]` steep slope (`9.9°`) in `ISRO Rank #13/147` hill tract, `[GSI_TECTONIC_PROXIMITY]` (`4.5 km` to minor lineament, `PENINSULAR GNEISSIC COMPLEX-I`), terrain `840 m`.
- **Population, Vulnerability, Capacity, Priority:** `3,450` (`KSDMA Official Incident Register & Census 2011`, `Habitation`), canonical `exposureMethod: "UNAVAILABLE"` on Locality (`122,613` `DISTRICT_SCREENING_ASSUMPTION` on District), `vulnerability: 14` (`UNKNOWN`), `capacity: CAPACITY_UNAVAILABLE` (`4` nearby, `1` eligible, `2` hospitals excluded), priority `UNKNOWN` **`45/100`** (`28 + 0 + 14 + 0 + 3`).
- **Destination & Route:** `Wayanad District Collectorate (Relief Centre)` (`OSM-KL-WAY-R1`, `11.6122°N, 76.0854°E`, `RELIEF_CENTRE`, `ORANGE 72/100`, `CONDITIONAL`). Live OSRM route: **`19.5 km (~34 min)`**, `722` pts (`20.5 km / 35 min` from Mundakkai on District query).
- **UI Discrepancy:** Right card shows `80/100` & `LOW PRIORITY`, bottom KPI shows `RED (92/100)` & `UNKNOWN (45/100)` ([`case_b_wayanad.png`](file:///C:/Users/SHANMUKHESWAR/OneDrive/Desktop/SIH191/Akashvani/docs/audit_screenshots/case_b_wayanad.png)).

### Case C — Puri, Odisha (`Pentakata Fishermen Village`)
- **Selected Origin & Coordinates:** `Pentakata Fishermen Village` (`HAB-OD-PUR-01`), `19.805°N, 85.852°E`.
- **Primary / Secondary Hazard:** `CYCLONE` / `["FLOOD", "SEISMIC"]`.
- **Supporting Evidence:** `[CYCLONE_COASTAL_SURGE]` low shoreline (`7 m`) within 50 km of IBTrACS Cyclone Fani (2019) track, `[FLOOD_BUFFER]`, `[GSI_TECTONIC_PROXIMITY]` (`4.1 km`).
- **Population, Vulnerability, Capacity, Priority:** `9,450` (`Census 2011 & OSDMA`, `Habitation`), canonical `exposureMethod: "UNAVAILABLE"` on Locality (`254,810` on District), `vulnerability: 14` (`UNKNOWN`), `capacity: CAPACITY_UNAVAILABLE` (`3` facilities, `1` eligible shelter, `1` hospital excluded), priority `UNKNOWN` **`46/100`** (`29 + 0 + 14 + 0 + 3`).
- **Destination & Route:** `Puri Cyclone Shelter (official)` (`OSM-OD-PUR-C1`, `19.7902°N, 85.8274°E`, `EMERGENCY_SHELTER`, `ORANGE 50/100`, `CONDITIONAL`). Live OSRM route: **`3.2 km (~3 min)`**, `83` pts (`IMD Warning Alignment: PASSED`).
- **Discrepancy vs README:** README lists **`3.9 km, ~4 min`** (matching the candidate distance field rendered inside the legacy `NEARBY CANDIDATE FACILITIES` sidebar card in [`case_c_puri.png`](file:///C:/Users/SHANMUKHESWAR/OneDrive/Desktop/SIH191/Akashvani/docs/audit_screenshots/case_c_puri.png)), whereas live OSRM geometry returned `3.2 km (~3 min)`. Sidebar score (`83/100`) also differs from canonical (`95/100`).

### Case D — Jodhpur, Rajasthan (`Mandore Arid Cluster`)
- **Selected Origin & Coordinates:** `Mandore Arid Cluster` (`HAB-RJ-JOD-01`), `26.358°N, 73.045°E`.
- **Primary / Secondary Hazard:** `DROUGHT` / `[]` (`GREEN`, `20/100`, 0 active triggers).
- **Population, Vulnerability, Capacity, Priority:** `16,400` (`Census 2011 & Rajasthan SDMA Heat Action Plan`), `vulnerability: 5` (`UNKNOWN`), `3` facilities (`0` eligible emergency shelters, `2` hospitals excluded), priority `UNKNOWN` **`11/100`** (`6 + 0 + 5 + 0 + 0`).
- **Destination & Route:** `relocationAssessment.status: "NO_CANDIDATE"`, `destinationSafetyStatus: "SAFE"` (`"GREEN classification — baseline monitoring only; relocation is not required."`), `routingAssessment.status: "ROAD_ROUTING_UNAVAILABLE"`, `0` route coordinates.
- **UI & Protocol Bugs:** Right sidebar (`HAZARD RED-ZONE ENGINE`) erroneously labels Jodhpur **`Primary Driver: FLOOD`** with **`CWC River Gauge: Birdghat (Gorakhpur)`** while canonical KPI labels **`Primary: DROUGHT`** ([`case_d_jodhpur.png`](file:///C:/Users/SHANMUKHESWAR/OneDrive/Desktop/SIH191/Akashvani/docs/audit_screenshots/case_d_jodhpur.png)). Direct GET requests passing full `DIST-RJ-JOD` `boundary` GeoJSON in query parameters trigger **`HTTP 431`**.

---

## 3. Root-Cause Resolution: The Dibrugarh Route Discrepancy

The prompt highlights three conflicting Dibrugarh route figures across README, prior audit notes, and spatial tests. Direct code and API inspection explains all four values in circulation:

| Value | Exact Origin → Destination | Source / Mechanism | Status in Current Production |
|---|---|---|---|
| **`7.2 km / ~18 min`** (`99` pts) | `Rohmoria Miripathar` (`27.535, 95.125`) → `Dikom Multi-Purpose Relief Shelter` (`27.4985, 95.082`) | **Live OSRM public router** when selecting Case A (`Dibrugarh` / `Rohmoria Miripathar`) via `india.ts` + `routingEngine.ts` | **CURRENT PRODUCTION TRUTH** for both `HAB-AS-DIB-01` and `DIST-AS-DIB` (which snaps to `Rohmoria Miripathar` origin). Verified in Node probe + Playwright screenshot. |
| **`23.6 km / ~22 min`** | Dibrugarh city / Maijan (`27.4728, 94.912`) → `Dikom Multi-Purpose Relief Shelter` (`27.4985, 95.082`) | `shared/verifiedRoadCorridors.ts:3585` (`key: "dibrugarh"`) offline corridor cache (`DivaMap.test.ts` + `zoneNavigationEngine.ts`) | Offline/legacy fallback anchor matching Dibrugarh city centroid (`~17 km` geodesic / `23.6 km` road), NOT the `Rohmoria Miripathar` (`17.535, 95.125`) erosion cluster. |
| **`ROAD_ROUTING_UNAVAILABLE`** | `CAL-AS-DIB` (`27.47, 94.91`) or offline sandbox without matching `verifiedRoadCorridors` | Observed in `docs/resq-v3.1-validation-audit.md:70` & `spatialMapAccuracy.test.ts:211` comment (`"// Dibrugarh calibration set has road routing unavailable"`) | **Historical artifact:** Prior to Phase 5 (`safeHavenEngine.ts` fix) and with offline/mocked OSRM, `Dikom` inside macro-`RED` Dibrugarh was rejected or failed OSRM lookup; in live mode `spatialMapAccuracy.test.ts:212` only passed because `if (!decision.routingAssessment.isRoadRoute)` was skipped once OSRM succeeded! (In sandboxed offline tests on 2026-12-15, it returned `DIRECT_DISTANCE_FALLBACK` and failed line 213.) |
| **`14.2 km / ~26 min`** | Intermediate origin / earlier Chabua or Maijan candidate pairing from earlier pre-`4d8188f` runs | Historical audit report before origin snapping settled on `Rohmoria Miripathar` → `Dikom` | **Stale / superseded** — not reproducible by any current endpoint or corridor table. |

**Conclusion:** `README.md` must explicitly state **`7.2 km, ~18 min`** for **`Rohmoria Miripathar → Dikom Multi-Purpose Relief Shelter`**, while noting `23.6 km` in `verifiedRoadCorridors.ts` applies strictly to Dibrugarh town (`Maijan` / centroid fallback).
