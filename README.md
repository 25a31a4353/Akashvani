# Akashvani

## Smart India Hackathon (SIH) — Problem Statement 191
**"Intelligent Identification of Hazard-Based Red Zones, Carrying Capacity Assessment, and Immediate Relocation Needs for Vulnerable Habitations"**

Akashvani (branded in the web workspace UI as **ResQ**, and packaged for mobile/desktop installation as **Akashvani**) is an evidence-driven, deterministic GIS decision-intelligence platform built for SIH Problem Statement 191. It integrates multi-hazard red-zone identification, carrying-capacity assessment (`null`/unavailable when unaudited), vulnerable habitation baselines, conditional safe-haven screening, OSRM road-network evacuation routing, daily Top-20 India alerts, live GPS weather/vulnerability notifications, and 3-language support across India.

### Core Decision Workflow
```
AUTHORITATIVE HAZARD EVIDENCE (CWC / ISRO / IMD / BIS)
        ↓
PHYSICAL HAZARD FOOTPRINT / CORRIDOR
        ↓
VULNERABLE HABITATIONS (Census 2011)
        ↓
POPULATION EXPOSURE & VULNERABILITY
        ↓
DETERMINISTIC RELOCATION PRIORITY (0–100)
        ↓
SUITABLE RELOCATION FACILITY DISCOVERY (OSM)
        ↓
VERIFIED ROAD ROUTE (OSRM Road Network)
        ↓
EXPLAINABLE RELOCATION DECISION & REASON CODES
```

> **Important:** Akashvani / ResQ is a decision-support demonstration and analytical platform. All risk scores, rankings, and priority formulas are deterministic and traceable to authoritative inputs (CWC floodplains, ISRO landslide atlas, IMD storm tracks, BIS IS 1893:2016 seismic zoning, GSI Bhukosh geology). No machine-learning or LLM outputs can alter deterministic risk calculations. See [`docs/RESQ_POST_IMPLEMENTATION_ACCEPTANCE_AUDIT.md`](docs/RESQ_POST_IMPLEMENTATION_ACCEPTANCE_AUDIT.md) for current empirical limitations and [`ResQ_Inputs_DataSources_APIKeys.pdf`](ResQ_Inputs_DataSources_APIKeys.pdf) for the complete inputs, APIs, speech script, and viva reference.

## Download App (Mobile Phone & Desktop)

Akashvani can be downloaded or installed directly on **Android**, **iPhone/iPad**, and **Windows/macOS/Linux Desktop** using the official **Akashvani** name and logo ([resq-logo.png](client/public/resq-logo.png)), with built-in Service Worker offline caching ([sw.js](client/public/sw.js)), offline SOS dispatch queueing ([offlineCache.ts](client/src/lib/offlineCache.ts)), and live GPS alerts for local weather, terrain vulnerability, hazard tier, and evacuation plans:

| Platform | Direct Download / Install Action | Details |
| :--- | :--- | :--- |
| **Android Phone (Direct `.apk`)** | **[Download Akashvani-debug.apk (Latest Release)](https://github.com/25a31a4353/Akashvani/releases/latest/download/Akashvani-debug.apk)** | Verified Capacitor `7.4.4` Android APK (~9.8 MB, `in.akashvani.resq`) auto-published to [Release `apk-latest`](https://github.com/25a31a4353/Akashvani/releases/tag/apk-latest) via [GitHub Actions APK Builder](https://github.com/25a31a4353/Akashvani/actions/workflows/build-android-apk.yml). |
| **Desktop (Windows / macOS / Linux)** | **Chrome / Edge → Click `Mobile App` button in top bar (or address-bar `Install Akashvani`)** | Installs as a standalone desktop window directly from [manifest.json](client/public/manifest.json) when running locally (`http://localhost:3000/`) or over HTTPS deployment. |
| **iPhone / iPad & Android Browser (PWA)** | **Open App URL in Safari / Chrome → Share / Menu (`⋮`) → `Add to Home Screen` / `Install app`** | Works without app stores; caches app shell, viewed Esri/OSM map tiles (up to 350 tiles), last daily Top-20 alerts, visited location contexts, and queued SOS dispatches offline. |

## Primary Demonstration Cases

| Case | Location | Hazard Type | Key Capabilities Demonstrated |
| :--- | :--- | :--- | :--- |
| **Case A** | **Dibrugarh, Assam** | **Flood + Seismic** | Brahmaputra riverine corridor footprint, `Rohmoria Miripathar` Census 2011 origin, Zone V regulatory baseline, elevated `CONDITIONAL` shelter (`Dikom Multi-Purpose Relief Shelter`), live OSRM road route (**7.2 km, ~18 min**; `23.6 km` city-center fallback in `verifiedRoadCorridors.ts`). |
| **Case B** | **Wayanad, Kerala** | **Landslide** | ISRO Landslide Atlas Rank #13/147, `Chooralmala Hamlet` vulnerable origin, `Wayanad District Collectorate (Relief Centre)` (`CONDITIONAL`), live OSRM road route (**19.5 km, ~34 min**). |
| **Case C** | **Puri, Odisha** | **Cyclone / Coastal** | IMD/IBTrACS Cyclone Fani (2019) coastal storm-track proximity, `Pentakata Fishermen Village` origin, `Puri Cyclone Shelter (official)` (`CONDITIONAL`), live OSRM road route (**3.2 km, ~3 min**; legacy candidate summary lists `3.9 km`). |
| **Case D** | **Jodhpur, Rajasthan** | **Low / Baseline** | Genuine GREEN classification (`20/100`, `DROUGHT` baseline at `Mandore Arid Cluster`), relocation not required, 0 evacuation routes, 0 unnecessary shelter destinations, synchronized across canonical UI panels (`FLOOD` legacy leakage fixed in P0 Fix 2). |

## 13 Target States
The platform maintains a unified search, GeoBoundaries/SDM district, Open-Meteo/IMD, GSI Bhukosh, and OSM/OSRM pipeline across 13 target Indian states:
**Assam (AS), Andhra Pradesh (AP), Maharashtra (MH), Karnataka (KA), Bihar (BR), Jharkhand (JH), Mizoram (MZ), Odisha (OD), Chhattisgarh (CT), Uttar Pradesh (UP), Rajasthan (RJ), Tamil Nadu (TN), and Kerala (KL)**.

**Current Operational Status & Provenance Caveats:** Every state provides partial operational or reference coverage rather than full field-audited readiness. Specifically, OSM facilities currently lack audited shelter capacities (`availableCapacity: null` / `CAPACITY_UNAVAILABLE` across all 13 states), CWC river gauge water levels remain static (`null`) pending live WRIS telemetry, Kendrapara (`OD`) returns 0 facilities within 35 km, and Aizawl (`MZ`) currently resolves no eligible non-hazardous shelter (`ROAD_ROUTING_UNAVAILABLE`). See [`docs/RESQ_13_STATE_COVERAGE_MATRIX.md`](docs/RESQ_13_STATE_COVERAGE_MATRIX.md) for the state-by-state inventory.

## Workspaces & Capabilities

All UI panels, maps, notifications, AI explanations, and PDF exports bind to one canonical backend object (`computeCanonicalDecision()` in `server/diva/decision/pipeline.ts`), and support full location-reactive switching as well as **3-language localization (`EN` / `हिन्दी` / `తెలుగు`)**.

| Workspace | Group | What it provides |
| :--- | :--- | :--- |
| **Dashboard (`Overview`)** | Start here | Synchronized canonical KPIs, 7-day modelled weather forecast, terrain & hydrology context, synced notification banner, and executive location summary. |
| **Map** | Start here | Interactive MapLibre GL satellite/muted GIS with Esri World Imagery, ADM2 boundaries, hazard footprints, Census 2011 habitations, OSM facilities, OSRM road evacuation routes, and 13 layer toggles. |
| **Risk assessment** | Start here | Deterministic multi-hazard evaluation (`FLOOD`, `LANDSLIDE`, `CYCLONE`, `SEISMIC`, `RIVERBANK_EROSION`, `EXTREME_RAINFALL`, `DROUGHT`, `HEATWAVE`) with causal triggers & BIS/CWC/ISRO/GSI provenance. |
| **Site capacity** | Start here | Strict carrying-capacity vetting (`EMERGENCY_SHELTER` > `RELIEF_CENTRE` > `SCHOOL_EVACUATION_SUPPORT`; hospitals excluded from mass evacuation; displays `Capacity: Unavailable` when unverified). |
| **Notification (`Live Alerts & GPS`)** | Start here | Daily IST **Top 20 High Alerts Across India** (IMD Mausam + official baselines) with place details, reason & evacuation plan; one click syncs the entire Dashboard, plus **Live GPS Location Alerts** covering current weather, terrain vulnerability (`/20`), and hazard status. |
| **Relocation** | More workspaces | Origin-to-shelter `SAFE` / `CONDITIONAL` / `UNSAFE` vetting (allowing elevated conditional shelters in macro-RED zones) and verified OSRM driving corridors. |
| **Dataset Lab / Historical Replay / What-if / Case studies** | More workspaces | Upload GeoJSON/CSV/XLSX/Shapefile datasets (`PRE_EVENT` vs `GROUND_TRUTH`), IoU/Precision/Recall/F1 validation, stress sliders (rainfall, population, shelter, blocked routes, temp delta), and benchmark comparisons. |
| **Reports** | More workspaces | Generates and archives **8-page Selected-Location Decision PDFs** (`selectedLocationReport.ts`) plus historical validation PDFs (`historicalReport.ts`). |
| **Header Utilities (`SOS`, `Dispatches`, `ResQ AI`, `Mobile App`)** | Global | GPS SOS modal with offline dispatch queueing, Responder Dispatch Drawer, grounded read-only AI explanations (deterministic offline fallback), and 1-click PWA install. |

## Technical architecture

Akashvani is a full-stack TypeScript application using React 19 and Vite on the client, Express and tRPC 11 on the server, Drizzle ORM with MySQL/TiDB-compatible persistence, and MapLibre GL for interactive GIS rendering. Shared TypeScript contracts under `shared/` keep location, assessment, historical, and API vocabulary consistent between client and server.

```text
.github/workflows/      CI pipeline (build-android-apk.yml -> compiles & releases Akashvani-debug.apk)
capacitor.config.ts     Capacitor Android app configuration (appId: in.akashvani.resq, appName: Akashvani)
client/                 React 19 UI, MapLibre GIS workspace, Notifications, Offline cache & PWA shell
  public/               manifest.json, sw.js (offline Service Worker), and resq-logo.png
  src/lib/offlineCache.ts Persistent localStorage snapshots & offline SOS queue
  src/pages/Home.tsx    Main dashboard, workspace orchestration, install prompt & GPS alert sync
  src/contexts/         LanguageContext + uiTranslations.ts (EN / हिन्दी / తెలుగు)
  src/components/diva/  Map, NotificationsWorkspace, Decision panels, Weather, SOS, AI Assistant & Lab
server/                 Express/tRPC 11 procedures, storage & deterministic engines
  routers.ts            Typed tRPC API (diva.india.*, diva.notifications.*, diva.hazards.*, diva.sos.*, etc.)
  diva/decision/        Canonical V2 pipeline (hazardEngineV2, exposureEngine, vulnerabilityEngine, capacityEngine, safeHavenEngine, routingEngine, priorityEngine)
  diva/notifications.ts Daily IST Top-20 alert scheduler (IMD + Open-Meteo) & live-GPS alert generator
  diva/hazards/data/    Authoritative district, habitation, CWC, ISRO landslide, IBTrACS, BIS seismic & corridor baselines
drizzle/                MySQL / TiDB schema and migrations (with in-memory dev store fallback in server/db.ts)
shared/                 Cross-layer TypeScript contracts, 7-tier sourceRegistry.ts & notification schemas
docs/                   Acceptance audits, 13-state matrix, Case A–D validation & provenance reports
ResQ_Inputs_DataSources_APIKeys.pdf   10-page Inputs, APIs, Speech Script & Jury Viva Reference PDF
ResQ_College_Project_Presentation.pdf Academic SIH 2026 PS191 project presentation
```

### Persistence and storage

Structured records such as assessment areas, report metadata, source-artifact metadata, parsed geometry, historical case studies, and SOS dispatches use Drizzle ORM when `DATABASE_URL` is set, and fall back seamlessly to an in-memory development store (`server/db.ts`) when unconfigured. File bytes (uploaded artifacts & generated PDFs) upload to S3 via Forge when configured or save locally under `./uploads` (`/local-storage/...` in `server/storage.ts`). Environment secrets must never be committed to the repository.

### Authentication and API conventions

Authentication state is resolved by Express session/OAuth context (`OAUTH_SERVER_URL`), while core analytical/notification routes run as typed `publicProcedure` endpoints under `/api/trpc`. All external geospatial, weather, IMD, geocoding, facility, and routing feeds operate **keyless over public HTTPS endpoints** with explicit timeouts and caches. Do not commit `.env` or local credentials.

## Local development

### Requirements

Install Node.js 22 (with `npm` or `pnpm`). `DATABASE_URL`, `OPENAI_API_KEY`, and Forge keys are optional — all core GIS, hazard, notification, PDF export, and deterministic AI features run out of the box on localhost.

### Install and run

```bash
npm install   # or pnpm install
npm run dev   # starts Express + Vite server (default http://localhost:3000/)
```

### Validation commands

```bash
npm run check   # TypeScript validation (tsc --noEmit)
npm test        # Full Vitest test suite
npm run build   # Production Vite + esbuild bundle (dist/public + dist/index.js)
npm start       # Start the generated production server
```

## Environment configuration

Core weather, warning, geology, geocoding, facility, and routing APIs require **no API keys**. Optional environment variables (documented in `.env.example` and `ResQ_Inputs_DataSources_APIKeys.pdf`) include:
- **Runtime & Map**: `PORT`, `NODE_ENV`, `ALLOWED_ORIGIN`, `VITE_TRPC_URL`, `VITE_APP_TITLE`, `VITE_MAP_TILE_URL`, `VITE_MAP_LABEL_URL`
- **Optional AI / Storage / DB / Auth**: `OPENAI_API_KEY` (or `BUILT_IN_FORGE_API_KEY` + `BUILT_IN_FORGE_API_URL`), `DATABASE_URL`, `JWT_SECRET`, `OAUTH_SERVER_URL`, `VITE_APP_ID`, `OWNER_OPEN_ID`

Do not commit `.env`, `.env.local`, provider tokens, database credentials, or OAuth secrets.

## Testing status

The current validated repository includes unit, integration, DOM, live-API, and Chromium MapLibre verification covering the canonical V2 decision pipeline, locality-level hazard exposure (`exposureEngine.test.ts`), canonical UI synchronization, daily Top 20 & live GPS alerts (`notifications.test.ts`), offline cache & SOS queue (`offlineCache.test.ts`), 3-language UI rendering (`languageSwitching.test.ts`), safe-haven `CONDITIONAL` separation, multi-state coverage, spatial map invariants, Dataset Lab parsing/replay, and historical reports. Offline suite verification recorded **45 offline/hybrid Vitest files and 321 passing tests**, a passing TypeScript check (`tsc --noEmit`), and a passing production Vite/esbuild build (`dist/public` + `dist/index.js`). Live OSRM-dependent test suites (`spatialMapAccuracy.test.ts` and `decisionValidation.test.ts`) depend on external public OSRM reachability (with 3 route-availability assertions sensitive to upstream OSRM timeouts during live runs).

The internal decision validation benchmark (`decisionValidation.test.ts` and `v3Validation.test.ts`) achieves `10/10` calibration and `10/10` holdout hazard/tier agreement (`RED` precision `0.71`, recall `1.0`, F1 `0.83` on the internal 10-case benchmark). Because those cohorts are curated internal reference cases rather than external ground-truth survey datasets, they verify deterministic rule consistency and do not claim `99%`–`100%` real-world field accuracy. The map regression checks that the MapLibre canvas renders live Esri/OSM tiles without invalid zoom requests and clears stale location state across switches.

## Authentic-data validation boundary

The Dataset Lab and historical replay implementation supports uploaded source data, but the final end-to-end evidence path using paired `PRE_EVENT` and `GROUND_TRUTH` vector files remains deferred until authentic files are supplied. The application does not fabricate ground truth, reviews, ratings, validation scores, or customer data. Once the paired files are available, the intended validation sequence is:

1. Upload and map both datasets in Dataset Lab.
2. Validate geometry, coordinates, duplicates, missing values, and phase separation.
3. Persist and reload the case study.
4. Run replay, predicted-versus-actual comparison, timeline, and what-if analysis.
5. Verify IoU, precision, recall, F1, area overlap, population variance, infrastructure metrics, and the historical PDF archive/download path.

## Demonstration routes and workflows

The main route opens the India-wide dashboard (`/`). Use the top search bar or 13-state bar to switch to any Indian state, district, or habitation, inspect **Map** layers, **Risk assessment**, **Site capacity**, or **Relocation**, switch languages (`EN` / `हिन्दी` / `తెలుగు`), or open **Notification** to inspect the Top 20 High Alerts across India, trigger **Enable Live GPS Alerts** for your current location, sync any alert directly to the full dashboard, test the **SOS** dispatch modal (with offline queueing), or download an **8-page Selected-Location PDF** from **Reports** / Dashboard.

## Responsible use

Akashvani supports analyst review and scenario planning. It should not be used as the sole basis for evacuation, emergency response, land acquisition, compensation, infrastructure safety certification, or public warning decisions. Analysts should review source provenance, timestamps, boundary currency, modelled-data status, local conditions, and current official advisories before acting.

## License

This project declares the MIT license in `package.json`. Review organizational, government-data, map-provider, and upstream-service terms before redistributing deployments or data-derived outputs.

## References

[1]: https://www.geoboundaries.org/ "geoBoundaries"
[2]: https://www.geoboundaries.org/api/current/gbOpen/IND/ADM2/ "geoBoundaries India ADM2 API"
[3]: https://www.openstreetmap.org/ "OpenStreetMap"
[4]: https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer "Esri World Imagery"
[5]: https://worldpop.arcgis.com/ "WorldPop population density"
[6]: https://utility.arcgis.com/usrsvcs/servers/6ff9b2ff0b2940c3bd5febf68a643a50/rest/services/WorldElevation/Terrain/ImageServer "ArcGIS World Elevation Terrain"
[7]: https://open-meteo.com/en/docs "Open-Meteo forecast API"
[8]: https://open-meteo.com/en/docs/air-quality-api "Open-Meteo air-quality API"
[9]: https://nominatim.openstreetmap.org/ "Nominatim"
[10]: https://overpass-api.de/ "Overpass API"
[11]: https://mausam.imd.gov.in/ "India Meteorological Department (IMD Mausam)"
[12]: https://project-osrm.org/ "OSRM Open Source Routing Machine"
[13]: https://bhuvan.nrsc.gov.in/ "ISRO / NRSC Bhuvan"
[14]: https://livingatlas.esri.in/ "GSI / Esri Living Atlas India"
[15]: https://www.ncei.noaa.gov/products/international-best-track-archive "NOAA IBTrACS"
[16]: https://www.services.bis.gov.in/ "Bureau of Indian Standards (BIS IS 1893:2016)"
[17]: https://des.assam.gov.in/information-services/state-profile-of-assam "Directorate of Economics and Statistics, Assam state profile"
[18]: https://assam.gov.in/about-us/393 "Government of Assam State Portal"
[19]: https://asdma.assam.gov.in/documents/reports-0 "Assam State Disaster Management Authority reports"
[20]: https://waterresources.assam.gov.in/portlets/flood-erosion-problems "Assam Water Resources Department flood and erosion context"
