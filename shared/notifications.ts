import type { IndiaLocation } from "./india";
import type { ImdWarningContext } from "./multiState";

export type AlertSourceTag =
  | "OFFICIAL_IMD_NOWCAST"
  | "OFFICIAL_CWC_ISRO_GSI"
  | "LIVE_WEATHER_PLUS_BASELINE";

export interface AlertPlaceDetails {
  name: string;
  district: string;
  state: string;
  stateCode: string;
  category: IndiaLocation["category"];
  latitude: number;
  longitude: number;
  population: number | null;
  populationFormatted: string;
}

export interface AlertEvacuationPlan {
  priorityLevel: "HIGH" | "MEDIUM" | "LOW" | "UNKNOWN";
  priorityScore: number | null;
  originName: string;
  exposedHabitationsCount: number;
  exposedPopulation: number | null;
  destinationName: string | null;
  destinationRole: string | null;
  destinationSuitability: "SAFE" | "CONDITIONAL" | "UNSAFE" | "PREFERRED" | "UNSUITABLE" | "UNKNOWN" | "UNAVAILABLE";
  eligibleSheltersCount: number;
  capacityStatus: string;
  routeSummary: string;
  actionSummary: string;
  steps: string[];
}

export interface IndiaHighAlertNotification {
  id: string;
  rank: number;
  location: IndiaLocation;
  placeDetails: AlertPlaceDetails;
  severityScore: number;
  hazardTier: "RED" | "ORANGE" | "GREEN" | "UNKNOWN";
  primaryHazard: string;
  secondaryHazards: string[];
  sourceTag: AlertSourceTag;
  sourceLabel: string;
  imdWarning: ImdWarningContext | null;
  reason: string;
  triggers: string[];
  evacuationPlan: AlertEvacuationPlan;
  generatedAt: string;
  alertDate: string;
}

export interface DailyAlertFeedSnapshot {
  dateKey: string;
  lastUpdatedAt: string;
  nextScheduledRefreshAt: string;
  refreshSchedule: "DAILY_24H_IST";
  imdLiveConnected: boolean;
  imdActiveDistrictCount: number;
  officialSourcesPolled: string[];
  totalEvaluatedLocations: number;
  alerts: IndiaHighAlertNotification[];
}
