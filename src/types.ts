import type { SeverityLevel } from './data/cropLibrary';
import type { SupportedLanguage } from './data/i18n';

export type DetectionEngine = 'gemini' | 'reference';
export type StoragePreference = 'cloud' | 'local' | 'none';

export interface PossibleAlternative {
  name: string;
  reason: string;
}

export interface DiagnosisResult {
  crop: string;
  disease: string;
  scientificName: string;
  isHealthy: boolean;
  severity: SeverityLevel;
  confidence: number;
  summary: string;
  advice: string;
  organicTreatment: string[];
  chemicalTreatment: string[];
  preventionTips: string[];
  matchedReference?: string;
  possibleAlternatives?: PossibleAlternative[];
  imageQualityNote?: string;
  engine: DetectionEngine;
  language: SupportedLanguage;
  simulated?: boolean;
}

export interface SavedScan extends DiagnosisResult {
  id: string;
  ownerId: string;
  fieldName: string;
  fieldNote: string;
  createdAtMs: number;
  updatedAtMs: number;
  source: 'cloud' | 'local';
}

export interface FeedbackRecord {
  id: string;
  ownerId: string;
  predictedCrop: string;
  predictedDisease: string;
  confirmedCrop: string;
  confirmedDisease: string;
  verdict: 'accurate' | 'corrected';
  growthStage: string;
  symptomNote: string;
  createdAtMs: number;
  source: 'cloud' | 'local';
}

export interface CalibrationNote {
  predictedCrop: string;
  predictedDisease: string;
  confirmedCrop: string;
  confirmedDisease: string;
  verdict: 'accurate' | 'corrected';
  growthStage: string;
  symptomNote: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export type ThemeMode = 'light' | 'dark' | 'sunlight';
export type AreaUnit = 'acres' | 'hectares' | 'sqm';
export type TaskCategory = 'organic' | 'chemical' | 'scouting' | 'pruning';

export interface FarmPlot {
  id: string;
  ownerId: string;
  name: string;
  crop: string;
  areaSize: number;
  areaUnit: AreaUnit;
  plantingDate: string;
  notes: string;
  createdAtMs: number;
  updatedAtMs: number;
  source: 'cloud' | 'local';
}

export interface TreatmentTask {
  id: string;
  ownerId: string;
  plotName: string;
  disease: string;
  title: string;
  category: TaskCategory;
  dueDate: string;
  status: 'pending' | 'done';
  notes: string;
  createdAtMs: number;
  updatedAtMs: number;
  source: 'cloud' | 'local';
}

export interface WeatherRisk {
  name: string;
  level: 'low' | 'moderate' | 'high';
  reason: string;
}

export interface WeatherOutlook {
  current: {
    temperature: number | null;
    humidity: number | null;
    precipitation: number | null;
  };
  summary: {
    avgHumidity: number;
    totalRainMm: number;
    minTemp: number;
    maxTemp: number;
  };
  risks: WeatherRisk[];
}
