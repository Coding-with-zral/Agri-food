export type SupportedLanguage = 'en' | 'sw' | 'es' | 'fr' | 'hi';
export type UILanguage = 'en' | 'sw';

export const DIAGNOSIS_LANGUAGES: Array<{ code: SupportedLanguage; label: string; native: string }> = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'sw', label: 'Swahili', native: 'Kiswahili' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
];

export interface UIStrings {
  navScan: string;
  navHistory: string;
  navLibrary: string;
  navDashboard: string;
  signIn: string;
  signOut: string;
  heroTitle: string;
  heroSubtitle: string;
  uploadPrompt: string;
  uploadSub: string;
  openCamera: string;
  capturePhoto: string;
  cancelCamera: string;
  analyzeBtn: string;
  analyzingBtn: string;
  changePhoto: string;
  modeLabel: string;
  modeGemini: string;
  modeReference: string;
  storageLabel: string;
  storageCloud: string;
  storageLocal: string;
  storageNone: string;
  diagnosisLangLabel: string;
  resultHeading: string;
  organicTab: string;
  chemicalTab: string;
  preventionTab: string;
  alternativesHeading: string;
  askTitle: string;
  askPlaceholder: string;
  askSend: string;
  saveNoteBtn: string;
  savedNotice: string;
  fieldLabel: string;
  noteLabel: string;
  historyTitle: string;
  historyEmptyTitle: string;
  historyEmptyDesc: string;
  firstScanCta: string;
  clearLocalBtn: string;
  libraryTitle: string;
  librarySubtitle: string;
  searchPlaceholder: string;
  allCrops: string;
  dashboardTitle: string;
  dashboardSubtitle: string;
  totalScans: string;
  healthyRate: string;
  highRiskCount: string;
  cropsMonitored: string;
  severityLabels: {
    none: string;
    low: string;
    moderate: string;
    high: string;
    critical: string;
  };
  healthyLabel: string;
  issueLabel: string;
  switchReferenceBtn: string;
  deleteScan: string;
  viewDetails: string;
  footerText: string;
}

const EN: UIStrings = {
  navScan: 'Scan Leaf',
  navHistory: 'History',
  navLibrary: 'Field Guide',
  navDashboard: 'Dashboard',
  signIn: 'Sign in',
  signOut: 'Sign out',
  heroTitle: 'Inspect crops before disease spreads',
  heroSubtitle: 'Upload a leaf photo or use your field camera for structured diagnosis, organic and chemical treatment options, and follow-up agronomy Q&A.',
  uploadPrompt: 'Drop a crop photo here or browse files',
  uploadSub: 'Supports JPEG, PNG, and WebP images up to 10 MB',
  openCamera: 'Use Camera',
  capturePhoto: 'Capture Leaf',
  cancelCamera: 'Cancel',
  analyzeBtn: 'Analyze Crop Health',
  analyzingBtn: 'Analyzing leaf...',
  changePhoto: 'Choose Another',
  modeLabel: 'Detection Engine',
  modeGemini: 'Gemini Vision AI',
  modeReference: 'Offline Reference',
  storageLabel: 'Save Scans',
  storageCloud: 'Cloud Sync',
  storageLocal: 'Local Browser',
  storageNone: 'Do Not Save',
  diagnosisLangLabel: 'Output Language',
  resultHeading: 'Diagnostic Report',
  organicTab: 'Organic',
  chemicalTab: 'Chemical',
  preventionTab: 'Prevention',
  alternativesHeading: 'Other possible matches',
  askTitle: 'Ask follow-up agronomy questions',
  askPlaceholder: 'Ask about spray timing, dosage safety, weather risk, or spread...',
  askSend: 'Send',
  saveNoteBtn: 'Save Note',
  savedNotice: 'Saved',
  fieldLabel: 'Plot or field name',
  noteLabel: 'Field observation note',
  historyTitle: 'Scan History',
  historyEmptyTitle: 'No saved scans yet',
  historyEmptyDesc: 'Scan a crop leaf to start tracking plant health across plots over time.',
  firstScanCta: 'Scan First Leaf',
  clearLocalBtn: 'Clear Local',
  libraryTitle: 'Crop Disease Field Guide',
  librarySubtitle: 'Browse all 31 PlantVillage crop conditions with symptoms, organic and chemical treatments, and prevention tips.',
  searchPlaceholder: 'Search disease, crop, or pathogen...',
  allCrops: 'All Crops',
  dashboardTitle: 'Farm Health Dashboard',
  dashboardSubtitle: 'Monitor scan trends, crop distribution, and high-priority field alerts from your saved logs.',
  totalScans: 'Total Scans',
  healthyRate: 'Healthy Rate',
  highRiskCount: 'High / Critical Alerts',
  cropsMonitored: 'Crops Monitored',
  severityLabels: {
    none: 'Healthy',
    low: 'Low Severity',
    moderate: 'Moderate Severity',
    high: 'High Severity',
    critical: 'Critical Alert',
  },
  healthyLabel: 'Healthy',
  issueLabel: 'Attention Needed',
  switchReferenceBtn: 'Run Offline Reference Match',
  deleteScan: 'Delete',
  viewDetails: 'View Report',
  footerText: '© 2026 CropMind AI · Empowering Farmers with Intelligence',
};

const SW: UIStrings = {
  navScan: 'Changanua Jani',
  navHistory: 'Historia',
  navLibrary: 'Mwongozo',
  navDashboard: 'Dashibodi',
  signIn: 'Ingia',
  signOut: 'Toka',
  heroTitle: 'Kagua mazao kabla ugonjwa haujasambaa',
  heroSubtitle: 'Pakia picha ya jani au tumia kamera ya shamba kupata uchunguzi, tiba za asili na kemikali, na maswali ya ufuatiliaji.',
  uploadPrompt: 'Weka picha ya mmea hapa au chagua faili',
  uploadSub: 'Inakubali JPEG, PNG, na WebP hadi MB 10',
  openCamera: 'Tumia Kamera',
  capturePhoto: 'Piga Picha',
  cancelCamera: 'Ghairi',
  analyzeBtn: 'Chunguza Afya ya Zao',
  analyzingBtn: 'Inachunguza jani...',
  changePhoto: 'Chagua Nyingine',
  modeLabel: 'Injini ya Uchunguzi',
  modeGemini: 'Gemini Vision AI',
  modeReference: 'Marejeleo (Nje ya Mtandao)',
  storageLabel: 'Hifadhi Uchunguzi',
  storageCloud: 'Wingu (Cloud)',
  storageLocal: 'Kivinjari',
  storageNone: 'Usihifadhi',
  diagnosisLangLabel: 'Lugha ya Ripoti',
  resultHeading: 'Ripoti ya Uchunguzi',
  organicTab: 'Tiba Asili',
  chemicalTab: 'Kemikali',
  preventionTab: 'Kinga',
  alternativesHeading: 'Uwezekano mwingine',
  askTitle: 'Uliza maswali ya kilimo ya ufuatiliaji',
  askPlaceholder: 'Uliza kuhusu muda wa kunyunyizia, usalama, au hali ya hewa...',
  askSend: 'Tuma',
  saveNoteBtn: 'Hifadhi Dokezo',
  savedNotice: 'Imehifadhiwa',
  fieldLabel: 'Jina la shamba au kipande',
  noteLabel: 'Dokezo la uangalizi',
  historyTitle: 'Historia ya Uchunguzi',
  historyEmptyTitle: 'Hakuna uchunguzi uliohifadhiwa',
  historyEmptyDesc: 'Changanua jani la zao ili kuanza kufuatilia afya ya mazao yako.',
  firstScanCta: 'Changanua Jani la Kwanza',
  clearLocalBtn: 'Futa za Kivinjari',
  libraryTitle: 'Mwongozo wa Magonjwa ya Mazao',
  librarySubtitle: 'Vinjari hali zote 31 za PlantVillage pamoja na dalili, tiba za asili na kemikali, na mbinu za kinga.',
  searchPlaceholder: 'Tafuta ugonjwa, zao, au kimelea...',
  allCrops: 'Mazao Yote',
  dashboardTitle: 'Dashibodi ya Afya ya Shamba',
  dashboardSubtitle: 'Fuatilia mwenendo wa uchunguzi, aina za mazao, na tahadhari muhimu.',
  totalScans: 'Jumla ya Uchunguzi',
  healthyRate: 'Kiwango cha Afya',
  highRiskCount: 'Tahadhari Kuu',
  cropsMonitored: 'Mazao Yanayofuatiliwa',
  severityLabels: {
    none: 'Mzima',
    low: 'Hatari Ndogo',
    moderate: 'Hatari ya Wastani',
    high: 'Hatari Kubwa',
    critical: 'Hatari Sana',
  },
  healthyLabel: 'Mzima',
  issueLabel: 'Inahitaji Uangalizi',
  switchReferenceBtn: 'Tumia Marejeleo ya Nje ya Mtandao',
  deleteScan: 'Futa',
  viewDetails: 'Fungua Ripoti',
  footerText: '© 2026 CropMind AI · Kuwawezesha Wakulima kwa Maarifa',
};

export const UI_STRINGS: Record<UILanguage, UIStrings> = {
  en: EN,
  sw: SW,
};
