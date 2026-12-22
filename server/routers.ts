import { COOKIE_NAME } from "@shared/const";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { buildAssessmentAnalysis, buildAssessmentPdf, buildSelectedLocationPdf, generateGroundedNarrative, getDemoArea, getDemoAreas, getDemoMapData, getRankedAssessments } from "./diva";
import { getPersistedReport, listAllHistoricalReports, listPersistedReports, persistAnalyticalSnapshot, persistNarrative, persistReport, persistSourceArtifact, createSosDispatch, listSosDispatches, updateSosDispatchStatus } from "./db";
import { storagePut } from "./storage";
import { compareHistoricalGeometry, deriveHistoricalPrediction, validateDatasetGeometry } from "./diva/historical";
import { createHistoricalCase, listHistoricalCases, listHistoricalDatasets, persistHistoricalDataset, persistHistoricalRun, persistHistoricalReport } from "./db";
import { buildHistoricalAnalysisPdf } from "./diva/historicalReport";
import { getEnvironmentalContext } from "./diva/environment";
import { getIndiaLocationContext, searchIndiaLocations } from "./diva/india";
import { getNationwideIndiaMap } from "./diva/nationwideMap";
import { mergePersistentPdfArchive } from "./diva/reportArchive";
import { generateResqExplanation } from "./diva/assistant";
import { andhraPradeshDefault } from "../shared/india";
import {
  getAllStates,
  getStateByCode,
  getDistrictHierarchy,
  resolveStateBoundary,
  normalizeLocation,
} from "./diva/multiState";
import {
  buildMultiHazardProfile,
  findExposedHabitations,
  getHazardMapLayers,
} from "./diva/hazards/engine";
import { getClassificationLayer } from "./diva/hazards/classification";
import { buildCarryingCapacityAssessment } from "./diva/hazards/capacity";
import { discoverFacilities, discoverFacilitiesSync, fetchRoadRouteWithGeometry } from "./diva/hazards/facilityDiscovery";
import { buildRelocationRecommendation } from "./diva/hazards/relocation";
import { findRealDistrict, ALL_REAL_DISTRICTS } from "./diva/hazards/data/realDistricts";
import {
  generateNotificationForLiveCoordinates,
  generateNotificationForLocation,
  getDailyHighAlertsFeed,
} from "./diva/notifications";

const filtersSchema = z.object({
  hazards: z.array(z.string()).default([]),
  riskLevels: z.array(z.enum(["Critical", "High", "Moderate", "Low"])).default([]),
  priority: z.array(z.enum(["Immediate", "High", "Moderate", "Low"])).default([]),
  minimumPopulation: z.number().int().min(0).default(0),
  capacity: z.array(z.enum(["Adequate", "Constrained", "Insufficient"])).default([]),
});

const geometrySchema = z.object({ type: z.literal("FeatureCollection"), features: z.array(z.object({ type: z.literal("Feature"), properties: z.record(z.string(), z.unknown()).optional(), geometry: z.object({ type: z.string(), coordinates: z.unknown() }) })).max(5_000) });
const indiaLocationSchema = z.object({ id: z.string(), name: z.string(), displayName: z.string(), category: z.enum(["State", "District", "City", "Locality", "Place"]), latitude: z.number().min(5).max(37), longitude: z.number().min(68).max(98), population: z.number().int().nonnegative().nullable(), populationSource: z.string(), boundingBox: z.tuple([z.number(), z.number(), z.number(), z.number()]).nullable(), boundary: z.object({ type: z.literal("Feature"), properties: z.record(z.string(), z.unknown()), geometry: z.object({ type: z.string(), coordinates: z.unknown() }) }).nullable(), address: z.object({ state: z.string().optional(), district: z.string().optional(), city: z.string().optional(), locality: z.string().optional() }), source: z.string() });
const indiaContextSchema = z.object({ location: indiaLocationSchema, environment: z.object({ temperatureC: z.number().nullable(), precipitationMm: z.number().nullable(), usAqi: z.number().nullable(), pm25: z.number().nullable(), observedAt: z.string().nullable(), forecast: z.array(z.object({ date: z.string(), temperatureMinC: z.number().nullable(), temperatureMaxC: z.number().nullable(), precipitationProbability: z.number().nullable(), precipitationSumMm: z.number().nullable(), windSpeedMaxKph: z.number().nullable(), windGustMaxKph: z.number().nullable(), weatherCode: z.number().nullable() })), source: z.string(), status: z.string() }), infrastructure: z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), type: z.string(), latitude: z.number(), longitude: z.number() })), source: z.string(), status: z.enum(["LIVE OSM FACILITY SAMPLE", "CURATED BASELINE FACILITY REGISTER", "UNAVAILABLE"]), observedAt: z.string().nullable() }), screening: z.object({ riskScore: z.number().nullable(), riskLevel: z.enum(["Low", "Moderate", "High", "Unavailable"]), priority: z.enum(["Immediate", "High", "Moderate", "Low", "Unavailable"]), hazardContext: z.string(), populationContext: z.string(), status: z.string() }) }).passthrough();
const simulationSchema = z.object({ rainfallMultiplier: z.number().min(0.5).max(2.5), populationMultiplier: z.number().min(0.5).max(2.5), shelterMultiplier: z.number().min(0.1).max(2), routeBlocked: z.boolean(), temperatureDeltaC: z.number().min(-5).max(8) });

function detailFor(id: string) {
  const area = getDemoArea(id);
  if (!area) throw new Error("Assessment area was not found in the DIVA demonstration dataset.");
  return { area, analysis: buildAssessmentAnalysis(area) };
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      ctx.res.clearCookie(COOKIE_NAME, { ...getSessionCookieOptions(ctx.req), maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  diva: router({
    dashboard: publicProcedure.query(() => {
      const ranked = getRankedAssessments(getDemoAreas());
      const totals = ranked.reduce((acc, item) => {
        acc.habitations += 1;
        acc.population += item.area.population;
        acc[item.analysis.riskLevel] += 1;
        if (item.analysis.relocationPriority === "Immediate") acc.immediate += 1;
        return acc;
      }, { habitations: 0, population: 0, Critical: 0, High: 0, Moderate: 0, Low: 0, immediate: 0 });
      return { totals, ranked: ranked.slice(0, 8), dataStatus: "DEMO DATA" as const, source: "DIVA scenario dataset", updatedAt: "23 Aug 2026, 18:00 IST" };
    }),
    mapData: publicProcedure.query(() => getDemoMapData()),
    areas: publicProcedure.input(filtersSchema.optional()).query(({ input }) => {
      const filters = input ?? { hazards: [], riskLevels: [], priority: [], minimumPopulation: 0, capacity: [] };
      return getRankedAssessments(getDemoAreas()).filter(({ area, analysis }) =>
        (!filters.hazards.length || filters.hazards.includes(area.primaryHazard)) &&
        (!filters.riskLevels.length || filters.riskLevels.includes(analysis.riskLevel)) &&
        (!filters.priority.length || filters.priority.includes(analysis.relocationPriority)) &&
        area.population >= filters.minimumPopulation &&
        (!filters.capacity.length || filters.capacity.includes(analysis.capacityStatus))
      );
    }),
    search: publicProcedure.input(z.object({ query: z.string().trim().min(1).max(120) })).query(({ input }) => {
      const query = input.query.toLowerCase();
      return getDemoAreas().filter(area => [area.id, area.name, area.district, area.state].some(value => value.toLowerCase().includes(query))).slice(0, 8);
    }),
    assessment: publicProcedure.input(z.object({ id: z.string().min(1) })).query(({ input }) => detailFor(input.id)),
    environment: publicProcedure.input(z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) })).query(({ input }) => getEnvironmentalContext(input.latitude, input.longitude)),
    india: router({
      defaultLocation: publicProcedure.query(() => andhraPradeshDefault),
      search: publicProcedure.input(z.object({ query: z.string().trim().min(2).max(120) })).query(({ input }) => searchIndiaLocations(input.query)),
      context: publicProcedure.input(indiaLocationSchema).query(({ input }) => getIndiaLocationContext(input)),
      decision: publicProcedure.input(indiaLocationSchema).query(async ({ input }) => (await getIndiaLocationContext(input)).decision),
      nationwideMap: publicProcedure.query(() => getNationwideIndiaMap()),
      states: publicProcedure.query(() => getAllStates()),
      state: publicProcedure.input(z.object({ code: z.string().min(2).max(10) })).query(async ({ input }) => {
        const config = getStateByCode(input.code);
        if (!config) throw new Error(`State with code ${input.code} was not found in Akashvani multi-state directory.`);
        const boundary = await resolveStateBoundary(input.code);
        return { config, boundary };
      }),
      districts: publicProcedure.input(z.object({ stateCode: z.string().min(2).max(10) })).query(({ input }) => {
        return getDistrictHierarchy(input.stateCode);
      }),
      normalize: publicProcedure.input(z.object({ location: indiaLocationSchema, stateCode: z.string().optional() })).query(async ({ input }) => {
        return normalizeLocation(input.location, input.stateCode);
      }),
    }),
    notifications: router({
      list: publicProcedure
        .input(z.object({ forceRefresh: z.boolean().optional() }).optional())
        .query(({ input }) => getDailyHighAlertsFeed({ forceRefresh: input?.forceRefresh })),
      refresh: publicProcedure.mutation(() =>
        getDailyHighAlertsFeed({ forceRefresh: true })
      ),
      generateForLocation: publicProcedure
        .input(indiaLocationSchema)
        .mutation(({ input }) => generateNotificationForLocation(input)),
      forLiveCoordinates: publicProcedure
        .input(
          z.object({
            latitude: z.number().min(5).max(38),
            longitude: z.number().min(68).max(98),
            accuracyMeters: z.number().nullable().optional(),
          })
        )
        .mutation(({ input }) => generateNotificationForLiveCoordinates(input)),
    }),
    hazards: router({
      profile: publicProcedure.input(z.object({
        locationName: z.string(),
        latitude: z.number().min(5).max(38),
        longitude: z.number().min(68).max(98),
        stateCode: z.string().optional(),
        stateName: z.string().optional(),
        district: z.string().optional(),
        slopeDegrees: z.number().nullable().optional(),
        elevationMeters: z.number().nullable().optional(),
        currentRainfallMm: z.number().nullable().optional(),
        forecastMaxMm: z.number().nullable().optional(),
        currentTemperatureC: z.number().nullable().optional(),
        isCoastalState: z.boolean().optional(),
      })).query(({ input }) => {
        return buildMultiHazardProfile(input);
      }),
      habitations: publicProcedure.input(z.object({
        latitude: z.number().min(5).max(38),
        longitude: z.number().min(68).max(98),
        radiusKm: z.number().min(5).max(200).default(50),
        stateCode: z.string().optional(),
        district: z.string().optional(),
        hazardClassification: z.enum(["RED", "ORANGE", "GREEN", "UNAVAILABLE"]).optional(),
        primaryHazardHint: z.string().optional(),
      })).query(({ input }) => {
        return findExposedHabitations(
          input.latitude,
          input.longitude,
          input.radiusKm,
          input.stateCode,
          input.district,
          input.hazardClassification,
          input.primaryHazardHint
        );
      }),
      layers: publicProcedure.query(() => {
        return getHazardMapLayers();
      }),
      classification: publicProcedure.query(() => {
        return getClassificationLayer();
      }),
      capacity: publicProcedure.input(z.object({
        districtId: z.string().min(1),
        stateCode: z.string().min(2).max(10).optional(),
        radiusKm: z.number().min(5).max(100).default(30),
      })).query(async ({ input }) => {
        const normId = input.districtId.trim().toLowerCase();
        const district = ALL_REAL_DISTRICTS.find(
          (d) =>
            d.id.toLowerCase() === normId ||
            (normId === "dist-kl-way" && d.id === "KER-WAY") ||
            d.district.toLowerCase() === normId
        );
        if (!district) {
          throw new Error(`District '${input.districtId}' not found. Use a valid realDistricts id (e.g. DIST-AS-DIB).`);
        }
        // Use async facility discovery (OSM + cache + fallback)
        const { facilities, source } = await discoverFacilities(
          district.latitude,
          district.longitude,
          input.radiusKm,
          district.stateCode
        );
        const assessment = buildCarryingCapacityAssessment(district.id, facilities, input.radiusKm);
        return { ...assessment, facilitySource: source };
      }),
      relocation: publicProcedure.input(z.object({
        districtId: z.string().min(1),
        stateCode: z.string().min(2).max(10).optional(),
        radiusKm: z.number().min(5).max(100).default(30),
        originLat: z.number().min(5).max(38).optional(),
        originLon: z.number().min(68).max(98).optional(),
      })).query(async ({ input }) => {
        const normId = input.districtId.trim().toLowerCase();
        const district = ALL_REAL_DISTRICTS.find(
          (d) =>
            d.id.toLowerCase() === normId ||
            (normId === "dist-kl-way" && d.id === "KER-WAY") ||
            d.district.toLowerCase() === normId
        );
        if (!district) {
          throw new Error(`District '${input.districtId}' not found. Use a valid realDistricts id (e.g. DIST-AS-DIB).`);
        }
        const centerLat = (input.originLat !== undefined && !isNaN(input.originLat)) ? input.originLat : district.latitude;
        const centerLon = (input.originLon !== undefined && !isNaN(input.originLon)) ? input.originLon : district.longitude;
        const { facilities } = await discoverFacilities(
          centerLat,
          centerLon,
          input.radiusKm,
          district.stateCode
        );
        const assessment = buildCarryingCapacityAssessment(district.id, facilities, input.radiusKm);
        return buildRelocationRecommendation(assessment);
      }),
      facilities: publicProcedure.input(z.object({
        latitude: z.number().min(5).max(38),
        longitude: z.number().min(68).max(98),
        radiusKm: z.number().min(5).max(100).default(30),
        stateCode: z.string().min(2).max(10).optional(),
      })).query(async ({ input }) => {
        const { facilities, source, fromCache } = await discoverFacilities(
          input.latitude,
          input.longitude,
          input.radiusKm,
          input.stateCode
        );
        return { facilities, source, fromCache, count: facilities.length };
      }),
      evacuationRoute: publicProcedure.input(z.object({
        originLat: z.number().min(5).max(38),
        originLon: z.number().min(68).max(98),
        destinationLat: z.number().min(5).max(38),
        destinationLon: z.number().min(68).max(98),
        originName: z.string().optional(),
        destinationName: z.string().optional(),
      })).query(async ({ input }) => {
        return fetchRoadRouteWithGeometry(
          input.originLat,
          input.originLon,
          input.destinationLat,
          input.destinationLon,
          input.originName,
          input.destinationName
        );
      }),
    }),
    sos: router({
      create: publicProcedure.input(z.object({
        category: z.string().min(1),
        latitude: z.number().nullable().optional(),
        longitude: z.number().nullable().optional(),
        locationSource: z.string().default("GPS / DEVICE"),
        isSimulated: z.boolean().default(false),
        notes: z.string().optional(),
      })).mutation(async ({ input }) => {
        const id = `SOS-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        const record = await createSosDispatch({
          id,
          category: input.category,
          latitude: input.latitude !== undefined && input.latitude !== null ? input.latitude.toString() : null,
          longitude: input.longitude !== undefined && input.longitude !== null ? input.longitude.toString() : null,
          locationSource: input.locationSource,
          status: "SENT",
          isSimulated: input.isSimulated ? "true" : "false",
          notes: input.notes ?? null,
        });
        return record;
      }),
      list: publicProcedure.query(async () => {
        return listSosDispatches();
      }),
      updateStatus: publicProcedure.input(z.object({
        id: z.string().min(1),
        status: z.enum(["SENT", "ACKNOWLEDGED", "RESOLVED", "FAILED"]),
        isSimulated: z.boolean().optional(),
      })).mutation(async ({ input }) => {
        const updated = await updateSosDispatchStatus(input.id, input.status, { isSimulated: input.isSimulated });
        if (!updated) throw new Error(`SOS dispatch with ID ${input.id} not found.`);
        return updated;
      }),
    }),
    assistant: router({
      explain: publicProcedure.input(z.object({
        locationName: z.string(),
        category: z.string().optional(),
        district: z.string().optional(),
        state: z.string().optional(),
        latitude: z.number(),
        longitude: z.number(),
        primaryHazard: z.string().optional(),
        secondaryHazards: z.array(z.string()).optional(),
        classificationZone: z.string().optional(),
        classificationScore: z.number().nullable().optional(),
        classificationReasons: z.array(z.string()).optional(),
        exposedHabitations: z.array(z.object({
          name: z.string(),
          population: z.number().nullable().optional(),
          exposureLevel: z.string().optional(),
          hazardType: z.string().optional(),
          distanceKm: z.number().optional(),
        })).optional(),
        relocationPriority: z.string().optional(),
        facilitiesAvailable: z.number().optional(),
        facilityBreakdown: z.object({
          hospitals: z.number(),
          shelters: z.number(),
          emergency: z.number(),
        }).optional(),
        facilityCapacityVerified: z.boolean().default(false),
        facilityCapacityNote: z.string().optional(),
        selectedDestination: z.object({
          name: z.string(),
          role: z.string().optional(),
          suitability: z.string().optional(),
          distanceKm: z.number().nullable().optional(),
        }).nullable().optional(),
        evacuationRoute: z.object({
          isRoadRoute: z.boolean(),
          distanceKm: z.number().nullable().optional(),
          travelTimeMinutes: z.number().nullable().optional(),
          sourceNote: z.string().optional(),
        }).nullable().optional(),
        weatherConditions: z.object({
          temperatureC: z.number().nullable().optional(),
          precipitationMm: z.number().nullable().optional(),
          airQualityAqi: z.number().nullable().optional(),
          status: z.string().optional(),
        }).optional(),
        unavailableData: z.array(z.string()).optional(),
      })).mutation(async ({ input }) => {
        return generateResqExplanation(input);
      }),
    }),
    riskAnalyze: publicProcedure.input(z.object({ id: z.string().min(1) })).mutation(async ({ input }) => {
      const { area, analysis } = detailFor(input.id);
      const persisted = await persistAnalyticalSnapshot({
        assessmentId: area.id,
        overallRisk: analysis.overallRisk,
        riskLevel: analysis.riskLevel,
        riskFactors: { values: analysis.riskFactors },
        methodologyVersion: analysis.methodologyVersion,
        carryingCapacityScore: analysis.carryingCapacityScore,
        capacityStatus: analysis.capacityStatus,
        capacityFactors: { values: analysis.capacityFactors },
        relocationScore: analysis.relocationScore,
        relocationPriority: analysis.relocationPriority,
        recommendedAction: analysis.recommendedAction,
        candidateSites: { values: analysis.candidateSites },
      });
      return { area, analysis, persisted };
    }),
    generateNarrative: publicProcedure.input(z.object({ id: z.string().min(1) })).mutation(async ({ input }) => {
      const { area, analysis } = detailFor(input.id);
      const narrative = await generateGroundedNarrative(area, analysis);
      const persisted = await persistNarrative({ id: narrative.id, assessmentId: narrative.assessmentId, model: narrative.model, label: narrative.label, grounding: narrative.grounding, content: { headline: narrative.headline, summary: narrative.summary, drivers: narrative.drivers, cautions: narrative.cautions }, reviewStatus: narrative.reviewStatus });
      return { narrative, persisted };
    }),
    generateReport: publicProcedure.input(z.object({ id: z.string().min(1), narrative: z.object({ id: z.string(), assessmentId: z.string(), label: z.literal("AI/ML DECISION-SUPPORT NARRATIVE"), headline: z.string(), summary: z.string(), drivers: z.array(z.string()), cautions: z.array(z.string()), model: z.string(), grounding: z.literal("SUPPLIED ANALYSIS RESULTS ONLY"), createdAt: z.string(), reviewStatus: z.enum(["Pending analyst review", "Reviewed"]) }).nullable().optional() })).mutation(async ({ input }) => {
      const { area, analysis } = detailFor(input.id);
      const pdf = await buildAssessmentPdf(area, analysis, input.narrative);
      const reportId = `RPT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const stored = await storagePut(`reports/${area.id}/${reportId}.pdf`, pdf, "application/pdf");
      const persisted = await persistReport({ id: reportId, assessmentId: area.id, title: `DIVA assessment — ${area.name}`, riskLevel: analysis.riskLevel, storageKey: stored.key, storageUrl: stored.url });
      return { id: reportId, url: stored.url, title: `DIVA assessment — ${area.name}`, riskLevel: analysis.riskLevel, persisted, createdAt: new Date().toISOString() };
    }),
    generateSelectedLocationReport: publicProcedure.input(indiaContextSchema).mutation(async ({ input }) => {
      const pdf = await buildSelectedLocationPdf(input);
      const reportId = `LOC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const stored = await storagePut(`reports/selected-locations/${input.location.id}/${reportId}.pdf`, pdf, "application/pdf");
      const persisted = await persistReport({ id: reportId, assessmentId: input.location.id, title: `DIVA selected-location analysis — ${input.location.name}`, riskLevel: input.screening.riskLevel, storageKey: stored.key, storageUrl: stored.url });
      return { id: reportId, url: stored.url, title: `DIVA selected-location analysis — ${input.location.name}`, riskLevel: input.screening.riskLevel, persisted, createdAt: new Date().toISOString() };
    }),
    reports: publicProcedure.query(async () => {
      const [assessmentReports, historicalReportRecords] = await Promise.all([listPersistedReports(), listAllHistoricalReports()]);
      return mergePersistentPdfArchive(assessmentReports, historicalReportRecords);
    }),
    report: publicProcedure.input(z.object({ id: z.string().min(1) })).query(async ({ input }) => {
      const report = await getPersistedReport(input.id);
      if (!report) throw new Error("Report was not found or has not been persisted yet.");
      return report;
    }),
    uploadArtifact: publicProcedure.input(z.object({ fileName: z.string().min(1).max(255), mimeType: z.string().min(1).max(128), base64: z.string().min(1).max(12_000_000) })).mutation(async ({ input, ctx }) => {
      const cleanName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
      const buffer = Buffer.from(input.base64, "base64");
      const stored = await storagePut(`source-artifacts/${cleanName}`, buffer, input.mimeType);
      const artifactId = `SRC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const persisted = await persistSourceArtifact({ id: artifactId, fileName: input.fileName, mimeType: input.mimeType, storageKey: stored.key, storageUrl: stored.url, uploadedBy: ctx.user?.id });
      return { id: artifactId, url: stored.url, persisted };
    }),
    historical: router({
      cases: publicProcedure.query(() => listHistoricalCases()),
      createCase: publicProcedure.input(z.object({ name: z.string().min(3).max(255), location: z.string().min(2).max(255), hazardType: z.string().min(2).max(96), eventDate: z.string().min(8).max(32), description: z.string().max(2000).default("") })).mutation(async ({ input, ctx }) => {
        const id = `CASE-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        const persisted = await createHistoricalCase({ id, ...input, createdBy: ctx.user?.id });
        return { id, ...input, createdAt: new Date().toISOString(), persisted };
      }),
      datasets: publicProcedure.input(z.object({ caseStudyId: z.string().min(1) })).query(({ input }) => listHistoricalDatasets(input.caseStudyId)),
      uploadDataset: publicProcedure.input(z.object({ caseStudyId: z.string().min(1), fileName: z.string().min(1).max(255), mimeType: z.string().min(1).max(128), base64: z.string().min(1).max(12_000_000), version: z.number().int().min(1), phase: z.enum(["PRE_EVENT", "GROUND_TRUTH"]), format: z.enum(["CSV", "XLSX", "GEOJSON", "SHP_ZIP", "GEOTIFF", "KML", "KMZ", "OTHER"]), sourceType: z.enum(["Government Dataset", "Satellite Dataset", "Research Dataset", "User Generated", "Simulation", "Other"]), sourceUrl: z.string().url().optional().or(z.literal("")), description: z.string().max(2000).optional(), license: z.string().max(512).optional(), dateAcquired: z.string().max(32).optional(), spatialCoverage: z.string().max(255).optional(), timeRange: z.string().max(255).optional(), schema: z.array(z.string()).max(500), mapping: z.record(z.string(), z.string().nullable()), geometry: geometrySchema.optional(), validation: z.object({ status: z.string(), featureCount: z.number(), geometryTypes: z.array(z.string()), crs: z.string(), validCoordinateRate: z.number().nullable(), missingCoordinates: z.number(), duplicateRecords: z.number(), emptyGeometries: z.number(), invalidGeometries: z.number(), warnings: z.array(z.string()), notes: z.array(z.string()) }) })).mutation(async ({ input }) => {
        const cleanName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
        const stored = await storagePut(`historical-datasets/${input.caseStudyId}/${cleanName}`, Buffer.from(input.base64, "base64"), input.mimeType);
        const id = `DS-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        const persisted = await persistHistoricalDataset({ id, caseStudyId: input.caseStudyId, fileName: input.fileName, version: input.version, phase: input.phase, format: input.format, sourceType: input.sourceType, sourceUrl: input.sourceUrl || undefined, description: input.description, license: input.license, dateAcquired: input.dateAcquired, storageKey: stored.key, storageUrl: stored.url, spatialCoverage: input.spatialCoverage, timeRange: input.timeRange, schema: { fields: input.schema }, mapping: input.mapping, validation: input.validation, geometry: input.geometry as unknown as Record<string, unknown> | undefined });
        return { id, storageUrl: stored.url, persisted };
      }),
      validate: publicProcedure.input(z.object({ data: geometrySchema, schema: z.array(z.string()).max(500), mapping: z.record(z.string(), z.string().nullable()) })).mutation(({ input }) => validateDatasetGeometry(input.data, input.schema, input.mapping)),
      replay: publicProcedure.input(z.object({ caseStudyId: z.string().min(1), preEvent: geometrySchema, parameters: simulationSchema })).mutation(async ({ input }) => {
        const run = deriveHistoricalPrediction(input.caseStudyId, input.preEvent, input.parameters);
        const persisted = await persistHistoricalRun({ id: run.id, caseStudyId: run.caseStudyId, parameters: run.parameters, prediction: run.prediction as unknown as Record<string, unknown> });
        return { ...run, persisted };
      }),
      compare: publicProcedure.input(z.object({ prediction: geometrySchema, observed: geometrySchema, predictedPopulation: z.number().int().nonnegative().optional(), actualPopulation: z.number().int().nonnegative().optional(), predictedInfrastructureAffected: z.number().int().nonnegative().optional(), actualInfrastructureAffected: z.number().int().nonnegative().optional(), correctlyDetectedInfrastructure: z.number().int().nonnegative().optional() })).mutation(({ input }) => compareHistoricalGeometry(input.prediction, input.observed, { predicted: input.predictedPopulation, actual: input.actualPopulation }, { predicted: input.predictedInfrastructureAffected, actual: input.actualInfrastructureAffected, correctlyDetected: input.correctlyDetectedInfrastructure })),
      generateReport: publicProcedure.input(z.object({ caseStudy: z.object({ id: z.string(), name: z.string(), location: z.string(), hazardType: z.string(), eventDate: z.string(), description: z.string(), createdAt: z.string() }), datasets: z.array(z.object({ id: z.string(), caseStudyId: z.string(), fileName: z.string(), version: z.number(), phase: z.enum(["PRE_EVENT", "GROUND_TRUTH"]), format: z.enum(["CSV", "XLSX", "GEOJSON", "SHP_ZIP", "GEOTIFF", "KML", "KMZ", "OTHER"]), sourceType: z.enum(["Government Dataset", "Satellite Dataset", "Research Dataset", "User Generated", "Simulation", "Other"]), storageUrl: z.string(), schema: z.array(z.string()), mapping: z.record(z.string(), z.string().nullable()), validation: z.object({ status: z.enum(["VALID", "WARNING", "INVALID"]), featureCount: z.number(), geometryTypes: z.array(z.string()), crs: z.string(), validCoordinateRate: z.number().nullable(), missingCoordinates: z.number(), duplicateRecords: z.number(), emptyGeometries: z.number(), invalidGeometries: z.number(), warnings: z.array(z.string()), notes: z.array(z.string()) }), createdAt: z.string(), sourceUrl: z.string().optional(), description: z.string().optional(), license: z.string().optional(), dateAcquired: z.string().optional(), spatialCoverage: z.string().optional(), timeRange: z.string().optional() })), run: z.object({ id: z.string(), caseStudyId: z.string(), generatedAt: z.string(), prediction: geometrySchema, methodology: z.string(), baseline: z.object({ risk: z.number(), populationExposure: z.number(), carryingCapacity: z.number(), relocationPriority: z.number() }), simulated: z.object({ risk: z.number(), populationExposure: z.number(), carryingCapacity: z.number(), relocationPriority: z.number() }), parameters: simulationSchema, dataStatus: z.literal("DATASET-DERIVED PREDICTION") }), metrics: z.object({ available: z.boolean(), predictedAreaKm2: z.number().optional(), actualAreaKm2: z.number().optional(), overlapAreaKm2: z.number().optional(), iou: z.number().optional(), precision: z.number().optional(), recall: z.number().optional(), f1: z.number().optional(), overlapPercent: z.number().optional(), falsePositiveAreaKm2: z.number().optional(), falseNegativeAreaKm2: z.number().optional(), predictedPopulation: z.number().optional(), actualPopulation: z.number().optional(), populationDifference: z.number().optional(), populationErrorPercent: z.number().optional(), predictedInfrastructureAffected: z.number().optional(), actualInfrastructureAffected: z.number().optional(), correctlyDetectedInfrastructure: z.number().optional(), infrastructureDetectionRate: z.number().optional(), limitations: z.array(z.string()) }).nullable() })).mutation(async ({ input }) => {
        const pdf = await buildHistoricalAnalysisPdf(input.caseStudy, input.datasets, input.run, input.metrics);
        const id = `HREP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        const stored = await storagePut(`historical-reports/${input.caseStudy.id}/${id}.pdf`, pdf, "application/pdf");
        const persisted = await persistHistoricalReport({ id, caseStudyId: input.caseStudy.id, title: `Historical validation — ${input.caseStudy.name}`, storageKey: stored.key, storageUrl: stored.url });
        return { id, url: stored.url, persisted };
      }),
    }),
  }),
});

export type AppRouter = typeof appRouter;
