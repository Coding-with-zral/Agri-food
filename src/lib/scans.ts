import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { auth, getDb, handleFirestoreError, OperationType } from './firebase';
import type {
  AreaUnit,
  DiagnosisResult,
  FarmPlot,
  SavedScan,
  TaskCategory,
  ThemeMode,
  TreatmentTask,
} from '../types';
import type { SupportedLanguage } from '../data/i18n';

const LOCAL_SCANS_KEY = 'cropmind_local_scans_v1';
const LOCAL_PREF_KEY = 'cropmind_storage_pref_v1';
const LOCAL_LANG_KEY = 'cropmind_ui_lang_v1';
const LOCAL_THEME_KEY = 'cropmind_theme_mode_v1';
const LOCAL_PLOTS_KEY = 'cropmind_local_plots_v1';
const LOCAL_TASKS_KEY = 'cropmind_local_tasks_v1';

const VALID_SEVERITIES = new Set(['none', 'low', 'moderate', 'high', 'critical']);
const VALID_LANGS = new Set(['en', 'sw', 'es', 'fr', 'hi']);
const VALID_AREA_UNITS = new Set<AreaUnit>(['acres', 'hectares', 'sqm']);
const VALID_TASK_CATEGORIES = new Set<TaskCategory>(['organic', 'chemical', 'scouting', 'pruning']);

function sanitizeStr(value: string | undefined, maxLen: number, fallback = ''): string {
  const clean = (value ?? '').trim();
  if (!clean) return fallback;
  return clean.slice(0, maxLen);
}

function sanitizeList(items: string[] | undefined): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .slice(0, 10)
    .map((x) => x.trim().slice(0, 300));
}

function sanitizeScanId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || `scan_${Date.now()}`;
}

function toMillis(ts: unknown): number {
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

export function loadLocalScans(): SavedScan[] {
  try {
    const raw = localStorage.getItem(LOCAL_SCANS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalScans(scans: SavedScan[]): void {
  try {
    localStorage.setItem(LOCAL_SCANS_KEY, JSON.stringify(scans.slice(0, 100)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearLocalScans(): void {
  try {
    localStorage.removeItem(LOCAL_SCANS_KEY);
  } catch {
    // Ignore
  }
}

export function getSavedStoragePref(): 'cloud' | 'local' | 'none' {
  try {
    const val = localStorage.getItem(LOCAL_PREF_KEY);
    if (val === 'cloud' || val === 'local' || val === 'none') return val;
  } catch {
    // Ignore
  }
  return 'local';
}

export function setSavedStoragePref(pref: 'cloud' | 'local' | 'none'): void {
  try {
    localStorage.setItem(LOCAL_PREF_KEY, pref);
  } catch {
    // Ignore
  }
}

export function getSavedUILang(): 'en' | 'sw' {
  try {
    const val = localStorage.getItem(LOCAL_LANG_KEY);
    if (val === 'en' || val === 'sw') return val;
  } catch {
    // Ignore
  }
  return 'en';
}

export function setSavedUILang(lang: 'en' | 'sw'): void {
  try {
    localStorage.setItem(LOCAL_LANG_KEY, lang);
  } catch {
    // Ignore
  }
}

export function createLocalScanRecord(
  diagnosis: DiagnosisResult,
  fieldName = '',
  fieldNote = ''
): SavedScan {
  const now = Date.now();
  const id = sanitizeScanId(`local_${now}_${Math.random().toString(36).slice(2, 8)}`);
  return {
    ...diagnosis,
    crop: sanitizeStr(diagnosis.crop, 80, 'Crop'),
    disease: sanitizeStr(diagnosis.disease, 160, 'Condition'),
    scientificName: sanitizeStr(diagnosis.scientificName, 160, ''),
    severity: VALID_SEVERITIES.has(diagnosis.severity) ? diagnosis.severity : 'moderate',
    confidence: Math.round(Math.max(0, Math.min(100, Number(diagnosis.confidence) || 0)) * 10) / 10,
    summary: sanitizeStr(diagnosis.summary, 1200, 'Diagnosis recorded.'),
    advice: sanitizeStr(diagnosis.advice, 1200, 'Continue monitoring crop health.'),
    organicTreatment: sanitizeList(diagnosis.organicTreatment),
    chemicalTreatment: sanitizeList(diagnosis.chemicalTreatment),
    preventionTips: sanitizeList(diagnosis.preventionTips),
    language: (VALID_LANGS.has(diagnosis.language) ? diagnosis.language : 'en') as SupportedLanguage,
    id,
    ownerId: 'local',
    fieldName: sanitizeStr(fieldName, 80, ''),
    fieldNote: sanitizeStr(fieldNote, 500, ''),
    createdAtMs: now,
    updatedAtMs: now,
    source: 'local',
  };
}

export async function ensureUserProfile(preferredLanguage: SupportedLanguage): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) return;

  const userRef = doc(getDb(), 'users', user.uid);
  const path = `users/${user.uid}`;

  try {
    const snap = await getDoc(userRef);
    const displayName = sanitizeStr(user.displayName || 'Farmer', 80, 'Farmer');
    const safeLang = VALID_LANGS.has(preferredLanguage) ? preferredLanguage : 'en';

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        preferredLanguage: safeLang,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferredLanguage(preferredLanguage: SupportedLanguage): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) return;

  const userRef = doc(getDb(), 'users', user.uid);
  const path = `users/${user.uid}`;
  const safeLang = VALID_LANGS.has(preferredLanguage) ? preferredLanguage : 'en';

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: sanitizeStr(user.displayName || 'Farmer', 80, 'Farmer'),
        preferredLanguage: safeLang,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        preferredLanguage: safeLang,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCloudScans(uid: string): Promise<SavedScan[]> {
  const colPath = 'scans';
  try {
    const q = query(
      collection(getDb(), colPath),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(data.ownerId ?? uid),
        crop: String(data.crop ?? 'Crop'),
        disease: String(data.disease ?? 'Unknown'),
        scientificName: String(data.scientificName ?? ''),
        isHealthy: Boolean(data.isHealthy),
        severity: VALID_SEVERITIES.has(data.severity) ? data.severity : 'moderate',
        confidence: typeof data.confidence === 'number' ? data.confidence : 0,
        summary: String(data.summary ?? ''),
        advice: String(data.advice ?? ''),
        organicTreatment: Array.isArray(data.organicTreatment) ? data.organicTreatment : [],
        chemicalTreatment: Array.isArray(data.chemicalTreatment) ? data.chemicalTreatment : [],
        preventionTips: Array.isArray(data.preventionTips) ? data.preventionTips : [],
        language: (VALID_LANGS.has(data.language) ? data.language : 'en') as SupportedLanguage,
        engine: data.engine === 'reference' ? 'reference' : 'gemini',
        fieldName: String(data.fieldName ?? ''),
        fieldNote: String(data.fieldNote ?? ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
        source: 'cloud',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveCloudScan(
  diagnosis: DiagnosisResult,
  fieldName = '',
  fieldNote = ''
): Promise<SavedScan> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Please sign in with a verified Google account to sync scans to the cloud.');
  }

  const scanId = sanitizeScanId(`scan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const scanPath = `scans/${scanId}`;

  const payload = {
    ownerId: user.uid,
    crop: sanitizeStr(diagnosis.crop, 80, 'Crop'),
    disease: sanitizeStr(diagnosis.disease, 160, 'Condition'),
    scientificName: sanitizeStr(diagnosis.scientificName, 160, ''),
    isHealthy: Boolean(diagnosis.isHealthy),
    severity: VALID_SEVERITIES.has(diagnosis.severity) ? diagnosis.severity : 'moderate',
    confidence: Math.round(Math.max(0, Math.min(100, Number(diagnosis.confidence) || 0)) * 10) / 10,
    summary: sanitizeStr(diagnosis.summary, 1200, 'Diagnosis recorded.'),
    advice: sanitizeStr(diagnosis.advice, 1200, 'Monitor crop health regularly.'),
    organicTreatment: sanitizeList(diagnosis.organicTreatment),
    chemicalTreatment: sanitizeList(diagnosis.chemicalTreatment),
    preventionTips: sanitizeList(diagnosis.preventionTips),
    language: (VALID_LANGS.has(diagnosis.language) ? diagnosis.language : 'en') as SupportedLanguage,
    engine: diagnosis.engine === 'reference' ? 'reference' : 'gemini',
    fieldName: sanitizeStr(fieldName, 80, ''),
    fieldNote: sanitizeStr(fieldNote, 500, ''),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(getDb(), 'scans', scanId), payload);
    const now = Date.now();
    return {
      ...diagnosis,
      crop: payload.crop,
      disease: payload.disease,
      scientificName: payload.scientificName,
      isHealthy: payload.isHealthy,
      severity: payload.severity as SavedScan['severity'],
      confidence: payload.confidence,
      summary: payload.summary,
      advice: payload.advice,
      organicTreatment: payload.organicTreatment,
      chemicalTreatment: payload.chemicalTreatment,
      preventionTips: payload.preventionTips,
      language: payload.language,
      engine: payload.engine as SavedScan['engine'],
      id: scanId,
      ownerId: user.uid,
      fieldName: payload.fieldName,
      fieldNote: payload.fieldNote,
      createdAtMs: now,
      updatedAtMs: now,
      source: 'cloud',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, scanPath);
  }
}

export async function updateCloudScanNotes(
  scanId: string,
  fieldName: string,
  fieldNote: string
): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) return;
  const scanPath = `scans/${scanId}`;
  try {
    await updateDoc(doc(getDb(), 'scans', scanId), {
      fieldName: sanitizeStr(fieldName, 80, ''),
      fieldNote: sanitizeStr(fieldNote, 500, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, scanPath);
  }
}

export async function deleteCloudScan(scanId: string): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) return;
  const scanPath = `scans/${scanId}`;
  try {
    await deleteDoc(doc(getDb(), 'scans', scanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, scanPath);
  }
}

// ============================================================================
// Farmer Feedback / Calibration Records (Human-in-the-Loop Grounding)
// ============================================================================
const LOCAL_FEEDBACK_KEY = 'cropmind_local_feedback_v1';

export function loadLocalFeedback(): import('../types').FeedbackRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_FEEDBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalFeedback(items: import('../types').FeedbackRecord[]): void {
  try {
    localStorage.setItem(LOCAL_FEEDBACK_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }
}

export function createLocalFeedbackRecord(input: {
  predictedCrop: string;
  predictedDisease: string;
  confirmedCrop: string;
  confirmedDisease: string;
  verdict: 'accurate' | 'corrected';
  growthStage: string;
  symptomNote: string;
}): import('../types').FeedbackRecord {
  const now = Date.now();
  return {
    id: sanitizeScanId(`fb_local_${now}_${Math.random().toString(36).slice(2, 7)}`),
    ownerId: 'local',
    predictedCrop: sanitizeStr(input.predictedCrop, 80, 'Crop'),
    predictedDisease: sanitizeStr(input.predictedDisease, 160, 'Condition'),
    confirmedCrop: sanitizeStr(input.confirmedCrop, 80, 'Crop'),
    confirmedDisease: sanitizeStr(input.confirmedDisease, 160, 'Condition'),
    verdict: input.verdict === 'corrected' ? 'corrected' : 'accurate',
    growthStage: sanitizeStr(input.growthStage, 40, ''),
    symptomNote: sanitizeStr(input.symptomNote, 400, ''),
    createdAtMs: now,
    source: 'local',
  };
}

export async function fetchCloudFeedback(uid: string): Promise<import('../types').FeedbackRecord[]> {
  const colPath = 'feedback';
  try {
    const q = query(
      collection(getDb(), colPath),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(data.ownerId ?? uid),
        predictedCrop: String(data.predictedCrop ?? ''),
        predictedDisease: String(data.predictedDisease ?? ''),
        confirmedCrop: String(data.confirmedCrop ?? ''),
        confirmedDisease: String(data.confirmedDisease ?? ''),
        verdict: data.verdict === 'corrected' ? 'corrected' : 'accurate',
        growthStage: String(data.growthStage ?? ''),
        symptomNote: String(data.symptomNote ?? ''),
        createdAtMs: toMillis(data.createdAt),
        source: 'cloud',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveCloudFeedback(input: {
  predictedCrop: string;
  predictedDisease: string;
  confirmedCrop: string;
  confirmedDisease: string;
  verdict: 'accurate' | 'corrected';
  growthStage: string;
  symptomNote: string;
}): Promise<import('../types').FeedbackRecord> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Please sign in with a verified Google account to sync feedback to the cloud.');
  }

  const feedbackId = sanitizeScanId(`fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const docPath = `feedback/${feedbackId}`;
  const payload = {
    ownerId: user.uid,
    predictedCrop: sanitizeStr(input.predictedCrop, 80, 'Crop'),
    predictedDisease: sanitizeStr(input.predictedDisease, 160, 'Condition'),
    confirmedCrop: sanitizeStr(input.confirmedCrop, 80, 'Crop'),
    confirmedDisease: sanitizeStr(input.confirmedDisease, 160, 'Condition'),
    verdict: input.verdict === 'corrected' ? 'corrected' : 'accurate',
    growthStage: sanitizeStr(input.growthStage, 40, ''),
    symptomNote: sanitizeStr(input.symptomNote, 400, ''),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(getDb(), 'feedback', feedbackId), payload);
    return {
      ...payload,
      id: feedbackId,
      verdict: payload.verdict as 'accurate' | 'corrected',
      createdAtMs: Date.now(),
      source: 'cloud',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteCloudFeedback(feedbackId: string): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) return;
  const docPath = `feedback/${feedbackId}`;
  try {
    await deleteDoc(doc(getDb(), 'feedback', feedbackId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// ============================================================================
// Theme Preference (Light / Dark / High-Contrast Sunlight)
// ============================================================================
export function getSavedTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(LOCAL_THEME_KEY);
    if (val === 'light' || val === 'dark' || val === 'sunlight') return val;
  } catch {
    // Ignore
  }
  return 'light';
}

export function setSavedTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(LOCAL_THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

// ============================================================================
// Farm Plots (Local + Cloud Firestore)
// ============================================================================
export function loadLocalPlots(): FarmPlot[] {
  try {
    const raw = localStorage.getItem(LOCAL_PLOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalPlots(plots: FarmPlot[]): void {
  try {
    localStorage.setItem(LOCAL_PLOTS_KEY, JSON.stringify(plots.slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }
}

export function createLocalPlotRecord(input: {
  name: string;
  crop: string;
  areaSize: number;
  areaUnit: AreaUnit;
  plantingDate: string;
  notes: string;
}): FarmPlot {
  const now = Date.now();
  return {
    id: sanitizeScanId(`plot_local_${now}_${Math.random().toString(36).slice(2, 7)}`),
    ownerId: 'local',
    name: sanitizeStr(input.name, 80, 'Unnamed Plot'),
    crop: sanitizeStr(input.crop, 80, 'Crop'),
    areaSize: Number.isFinite(input.areaSize) && input.areaSize >= 0 ? Math.min(100000, input.areaSize) : 0,
    areaUnit: VALID_AREA_UNITS.has(input.areaUnit) ? input.areaUnit : 'acres',
    plantingDate: sanitizeStr(input.plantingDate, 20, ''),
    notes: sanitizeStr(input.notes, 400, ''),
    createdAtMs: now,
    updatedAtMs: now,
    source: 'local',
  };
}

export async function fetchCloudPlots(uid: string): Promise<FarmPlot[]> {
  const colPath = 'plots';
  try {
    const q = query(
      collection(getDb(), colPath),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      const rawUnit = String(data.areaUnit ?? 'acres') as AreaUnit;
      return {
        id: docSnap.id,
        ownerId: String(data.ownerId ?? uid),
        name: String(data.name ?? 'Plot'),
        crop: String(data.crop ?? 'Crop'),
        areaSize: typeof data.areaSize === 'number' && Number.isFinite(data.areaSize) ? data.areaSize : 0,
        areaUnit: VALID_AREA_UNITS.has(rawUnit) ? rawUnit : 'acres',
        plantingDate: String(data.plantingDate ?? ''),
        notes: String(data.notes ?? ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
        source: 'cloud',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveCloudPlot(input: {
  name: string;
  crop: string;
  areaSize: number;
  areaUnit: AreaUnit;
  plantingDate: string;
  notes: string;
}): Promise<FarmPlot> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Please sign in with a verified Google account to sync plots to the cloud.');
  }

  const plotId = sanitizeScanId(`plot_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const docPath = `plots/${plotId}`;
  const payload = {
    ownerId: user.uid,
    name: sanitizeStr(input.name, 80, 'Unnamed Plot'),
    crop: sanitizeStr(input.crop, 80, 'Crop'),
    areaSize: Number.isFinite(input.areaSize) && input.areaSize >= 0 ? Math.min(100000, input.areaSize) : 0,
    areaUnit: VALID_AREA_UNITS.has(input.areaUnit) ? input.areaUnit : 'acres',
    plantingDate: sanitizeStr(input.plantingDate, 20, ''),
    notes: sanitizeStr(input.notes, 400, ''),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(getDb(), 'plots', plotId), payload);
    const now = Date.now();
    return {
      id: plotId,
      ownerId: user.uid,
      name: payload.name,
      crop: payload.crop,
      areaSize: payload.areaSize,
      areaUnit: payload.areaUnit,
      plantingDate: payload.plantingDate,
      notes: payload.notes,
      createdAtMs: now,
      updatedAtMs: now,
      source: 'cloud',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateCloudPlot(
  plotId: string,
  input: {
    name: string;
    crop: string;
    areaSize: number;
    areaUnit: AreaUnit;
    plantingDate: string;
    notes: string;
  }
): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) return;
  const docPath = `plots/${plotId}`;
  try {
    await updateDoc(doc(getDb(), 'plots', plotId), {
      name: sanitizeStr(input.name, 80, 'Unnamed Plot'),
      crop: sanitizeStr(input.crop, 80, 'Crop'),
      areaSize: Number.isFinite(input.areaSize) && input.areaSize >= 0 ? Math.min(100000, input.areaSize) : 0,
      areaUnit: VALID_AREA_UNITS.has(input.areaUnit) ? input.areaUnit : 'acres',
      plantingDate: sanitizeStr(input.plantingDate, 20, ''),
      notes: sanitizeStr(input.notes, 400, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteCloudPlot(plotId: string): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) return;
  const docPath = `plots/${plotId}`;
  try {
    await deleteDoc(doc(getDb(), 'plots', plotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// ============================================================================
// Treatment Tasks & Spray Schedule (Local + Cloud Firestore)
// ============================================================================
export function loadLocalTasks(): TreatmentTask[] {
  try {
    const raw = localStorage.getItem(LOCAL_TASKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalTasks(tasks: TreatmentTask[]): void {
  try {
    localStorage.setItem(LOCAL_TASKS_KEY, JSON.stringify(tasks.slice(0, 200)));
  } catch {
    // Ignore storage quota errors
  }
}

export function createLocalTaskRecord(input: {
  plotName: string;
  disease: string;
  title: string;
  category: TaskCategory;
  dueDate: string;
  status?: 'pending' | 'done';
  notes: string;
}): TreatmentTask {
  const now = Date.now();
  return {
    id: sanitizeScanId(`task_local_${now}_${Math.random().toString(36).slice(2, 7)}`),
    ownerId: 'local',
    plotName: sanitizeStr(input.plotName, 80, ''),
    disease: sanitizeStr(input.disease, 160, ''),
    title: sanitizeStr(input.title, 200, 'Follow-up task'),
    category: VALID_TASK_CATEGORIES.has(input.category) ? input.category : 'scouting',
    dueDate: sanitizeStr(input.dueDate, 20, ''),
    status: input.status === 'done' ? 'done' : 'pending',
    notes: sanitizeStr(input.notes, 400, ''),
    createdAtMs: now,
    updatedAtMs: now,
    source: 'local',
  };
}

export async function fetchCloudTasks(uid: string): Promise<TreatmentTask[]> {
  const colPath = 'tasks';
  try {
    const q = query(
      collection(getDb(), colPath),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      const rawCat = String(data.category ?? 'scouting') as TaskCategory;
      return {
        id: docSnap.id,
        ownerId: String(data.ownerId ?? uid),
        plotName: String(data.plotName ?? ''),
        disease: String(data.disease ?? ''),
        title: String(data.title ?? 'Task'),
        category: VALID_TASK_CATEGORIES.has(rawCat) ? rawCat : 'scouting',
        dueDate: String(data.dueDate ?? ''),
        status: data.status === 'done' ? 'done' : 'pending',
        notes: String(data.notes ?? ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
        source: 'cloud',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveCloudTask(input: {
  plotName: string;
  disease: string;
  title: string;
  category: TaskCategory;
  dueDate: string;
  status?: 'pending' | 'done';
  notes: string;
}): Promise<TreatmentTask> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Please sign in with a verified Google account to sync tasks to the cloud.');
  }

  const taskId = sanitizeScanId(`task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const docPath = `tasks/${taskId}`;
  const payload = {
    ownerId: user.uid,
    plotName: sanitizeStr(input.plotName, 80, ''),
    disease: sanitizeStr(input.disease, 160, ''),
    title: sanitizeStr(input.title, 200, 'Follow-up task'),
    category: VALID_TASK_CATEGORIES.has(input.category) ? input.category : 'scouting',
    dueDate: sanitizeStr(input.dueDate, 20, ''),
    status: input.status === 'done' ? 'done' : 'pending',
    notes: sanitizeStr(input.notes, 400, ''),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(getDb(), 'tasks', taskId), payload);
    const now = Date.now();
    return {
      id: taskId,
      ownerId: user.uid,
      plotName: payload.plotName,
      disease: payload.disease,
      title: payload.title,
      category: payload.category,
      dueDate: payload.dueDate,
      status: payload.status as 'pending' | 'done',
      notes: payload.notes,
      createdAtMs: now,
      updatedAtMs: now,
      source: 'cloud',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateCloudTaskStatus(
  taskId: string,
  status: 'pending' | 'done'
): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) return;
  const docPath = `tasks/${taskId}`;
  try {
    await updateDoc(doc(getDb(), 'tasks', taskId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteCloudTask(taskId: string): Promise<void> {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) return;
  const docPath = `tasks/${taskId}`;
  try {
    await deleteDoc(doc(getDb(), 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
