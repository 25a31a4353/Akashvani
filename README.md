# Akashvani

## Smart India Hackathon (SIH) — Problem Statement 191
**"Intelligent Identification of Hazard-Based Red Zones, Carrying Capacity Assessment, and Immediate Relocation Needs for Vulnerable Habitations"**

Akashvani (branded in the UI as **ResQ**) is an evidence-driven, deterministic GIS decision-intelligence platform built for SIH Problem Statement 191. It integrates multi-hazard red-zone identification, carrying-capacity assessment (`null`/unavailable when unaudited), vulnerable habitation baselines, conditional safe-haven screening, and OSRM road-network evacuation routing across India.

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

Akashvani can be installed directly on **Android**, **iPhone/iPad**, and **Windows/macOS/Linux Desktop** using the official **Akashvani** app name and logo (`resq-logo.png`), with built-in offline caching (`client/public/sw.js`) and live GPS weather, vulnerability, and evacuation alerts:

| Platform | Direct Download / Install Link | Notes |
| :--- | :--- | :--- |
| **Android Phone (`.apk`)** | **[Download Akashvani APK (Latest Release)](https://github.com/25a31a4353/Akashvani/releases/latest/download/Akashvani-debug.apk)** | Direct APK built automatically from `capacitor.config.ts` via [GitHub Actions APK Builder](https://github.com/25a31a4353/Akashvani/actions/workflows/build-android-apk.yml). |
| **Desktop (Windows / macOS / Linux)** | **Chrome / Edge → Click `Mobile App` button (or address-bar `Install Akashvani`)** | Installs as a standalone desktop app from `manifest.json` when running locally (`http://localhost:3000/`) or over HTTPS deployment. |
| **iPhone / iPad & Mobile Browser (PWA)** | **Open App URL in Safari/Chrome → Share / Menu (`⋮`) → `Add to Home Screen` / `Install app`** | Works without Play Store/App Store, supports offline cached alerts/maps, offline SOS queuing, and live GPS alerts. |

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

| Workspace | What it provides |
| :--- | :--- |
| **Decision Map (PS191)** | Real MapLibre satellite GIS with Esri World Imagery, administrative ADM2 boundaries, physical hazard footprints, Census 2011 habitations, safe facilities, OSRM evacuation routes, and compact data provenance. |
| **Hazard & Red-Zone Engine** | Deterministic multi-hazard evaluation identifying Primary Hazard Driver, Causal Reasoning, Secondary Hazards, and Authoritative Verified Triggers. |
| **Carrying Capacity** | Strict capacity semantics: displays verified capacity when known, displays `Capacity: Unavailable` when absent; rejects fake occupancy estimates. |
| **Notification (Live Alerts & GPS)** | Daily IST Top 20 High Alerts across India (IMD Mausam + official CWC/ISRO/GSI/Open-Meteo baselines) with place details, reason & evacuation plan; one click syncs the entire dashboard, plus **Live GPS Location Alerts** covering weather, terrain vulnerability, and offline SOS queueing. |
| **Relocation Planning** | Proximity-aware candidate screening: `EMERGENCY_SHELTER` > `RELIEF_CENTRE` > `SCHOOL_EVACUATION_SUPPORT`. Hospitals excluded from mass evacuation. |
| **Multilingual & Offline Support** | Full UI localization in **English, हिन्दी (Hindi), and తెలుగు (Telugu)** plus Service Worker offline caching (`sw.js`) and Capacitor Android build configuration (`capacitor.config.ts`). |
| **Data Provenance** | Clear 7-tier classification: `OFFICIAL`, `OBSERVED`, `LIVE_API`, `MODELLED`, `DERIVED`, `FIXTURE`, `UNAVAILABLE`. |

## Technical architecture

Akashvani is a full-stack TypeScript application using React 19 and Vite on the client, Express and tRPC 11 on the server, Drizzle ORM with MySQL/TiDB-compatible persistence, and MapLibre GL for interactive GIS rendering. Shared TypeScript contracts under `shared/` keep location, assessment, historical, and API vocabulary consistent between client and server.

```text
client/                 React pages, dashboard, GIS workspace, Dataset Lab, reports, and UI components
  src/pages/Home.tsx    Main dashboard and workspace orchestration
  src/components/diva/  Map, location search, Assam panels, historical lab, reports, and decision panels
server/                 Express/tRPC procedures and domain services
  routers.ts            Typed API router composition
  diva/                 Analysis, India context, environment, history, narratives, reports, and map data
drizzle/                Database schema, relations, and migration metadata
shared/                 Cross-layer TypeScript contracts and domain types
scripts/                Browser-level verification and diagnostic scripts
```

### Persistence and storage

Structured records such as assessment areas, report metadata, source-artifact metadata, parsed geometry, and historical case-study state are persisted through the database layer. File bytes are handled through object storage references rather than database BLOB columns. Environment secrets are injected by the hosting environment and must not be committed to the repository.

### Authentication and API conventions

The application template includes Manus OAuth integration. Authentication state is resolved by the server context, protected procedures receive the authenticated user, and frontend data access uses typed tRPC hooks under `/api/trpc`. Do not add client-side cookie handling or commit local environment files.

## Local development

### Requirements

Install Node.js 22 or a compatible current Node.js release, pnpm, and access to the configured database and hosting environment variables. The repository uses pnpm as its package manager.

### Install and run

```bash
pnpm install
pnpm dev
```

The development server starts the Vite/Express application using the port supplied by the runtime environment. Do not hardcode a production port.

### Validation commands

```bash
pnpm check   # TypeScript validation
pnpm test    # Vitest unit and integration suite
pnpm build   # Production client and server build
pnpm start   # Start the generated production server
```

Database schema generation and migration are project-managed. When database changes are required, update `drizzle/schema.ts`, generate the migration, review it, and apply it through the project’s managed database workflow rather than issuing destructive ad hoc SQL.

## Environment configuration

The managed environment provides the application’s database, authentication, storage, and built-in API configuration. Common variables include `DATABASE_URL`, `JWT_SECRET`, `VITE_APP_ID`, `OAUTH_SERVER_URL`, `VITE_OAUTH_PORTAL_URL`, `OWNER_OPEN_ID`, `OWNER_NAME`, `BUILT_IN_FORGE_API_URL`, `BUILT_IN_FORGE_API_KEY`, `VITE_FRONTEND_FORGE_API_URL`, and `VITE_FRONTEND_FORGE_API_KEY`. Optional map configuration may use `VITE_MAP_TILE_URL` for an approved imagery provider.

Do not commit `.env`, `.env.local`, provider tokens, database credentials, OAuth secrets, or object-storage credentials. Use the hosting project’s secret-management flow for both development and production values.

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

The main route opens the India-wide dashboard with Assam selected as the current test case. The search field accepts Indian states, districts, cities, and localities. The map workspace exposes the interactive GIS controls, while the dashboard, risk assessment, site capacity, relocation, Dataset Lab, historical replay, analyst review, and Reports workspaces preserve the broader DIVA workflow.

For a fast smoke test, open the dashboard, confirm the Assam location context and live weather cards, switch to **Map**, open **Layers**, toggle a hazard or nationwide layer, use the search field to select another Indian location, and verify that the map framing and decision context update. Reports generated by the application are available through the Reports workspace when the corresponding workflow has produced a persisted record.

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
[11]: https://des.assam.gov.in/information-services/state-profile-of-assam "Directorate of Economics and Statistics, Assam state profile"
[12]: https://assam.gov.in/about-us/393 "Government of Assam State Portal"
[13]: https://asdma.assam.gov.in/documents/reports-0 "Assam State Disaster Management Authority reports"
[14]: https://waterresources.assam.gov.in/portlets/flood-erosion-problems "Assam Water Resources Department flood and erosion context"
