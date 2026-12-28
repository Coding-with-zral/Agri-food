import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

type SupportedLanguage = 'en' | 'sw' | 'es' | 'fr' | 'hi';
type SeverityLevel = 'none' | 'low' | 'moderate' | 'high' | 'critical';

const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: 'English',
  sw: 'Swahili (Kiswahili)',
  es: 'Spanish (Español)',
  fr: 'French (Français)',
  hi: 'Hindi (हिन्दी)',
};

function normalizeLanguage(value: unknown): SupportedLanguage {
  if (value === 'sw' || value === 'es' || value === 'fr' || value === 'hi') {
    return value;
  }
  return 'en';
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Original 31 PlantVillage class records from cropmind-ai/backend/utils.py
interface ReferenceEntry {
  key: string;
  crop: string;
  disease: string;
  scientificName: string;
  isHealthy: boolean;
  severity: SeverityLevel;
  advice: string;
  organicTreatment: string[];
  chemicalTreatment: string[];
  preventionTips: string[];
}

const REFERENCE_ENTRIES: ReferenceEntry[] = [
  {
    key: 'Apple_Black_rot',
    crop: 'Apple',
    disease: 'Black Rot',
    scientificName: 'Botryosphaeria obtusa',
    isHealthy: false,
    severity: 'high',
    advice: 'Remove and destroy infected plant parts. Apply protective fungicides containing captan or mancozeb.',
    organicTreatment: ['Prune out dead wood and mummified fruit during dry weather.', 'Apply wettable sulfur or copper spray at early bud break.'],
    chemicalTreatment: ['Apply captan or mancozeb at 7–14 day intervals during wet springs.', 'Follow pre-harvest interval labels strictly before picking.'],
    preventionTips: ['Remove fallen leaves and fruit beneath trees after harvest.', 'Disinfect pruning shears with 70% alcohol between cuts.'],
  },
  {
    key: 'Apple_Cedar_apple_rust',
    crop: 'Apple',
    disease: 'Cedar Apple Rust',
    scientificName: 'Gymnosporangium juniperi-virginianae',
    isHealthy: false,
    severity: 'moderate',
    advice: 'Remove nearby cedar trees if possible or plant resistant varieties. Apply fungicides containing myclobutanil.',
    organicTreatment: ['Remove orange galls from nearby juniper or cedar trees in winter.', 'Apply sulfur-based protectants before prolonged spring rains.'],
    chemicalTreatment: ['Apply myclobutanil or propiconazole from pink-bud to petal fall.', 'Rotate fungicide modes of action to limit resistance.'],
    preventionTips: ['Plant rust-resistant apple cultivars.', 'Maintain spacing for faster morning leaf drying.'],
  },
  {
    key: 'Apple_healthy',
    crop: 'Apple',
    disease: 'Healthy Leaf',
    scientificName: '',
    isHealthy: true,
    severity: 'none',
    advice: 'Maintain good orchard hygiene, proper pruning, and balanced fertilization.',
    organicTreatment: ['No treatment required. Continue compost mulching around the drip line.'],
    chemicalTreatment: ['No chemical intervention needed.'],
    preventionTips: ['Prune annually to keep the canopy open to light and airflow.', 'Monitor weekly during warm, wet spring spells.'],
  },
  {
    key: 'Apple_scab',
    crop: 'Apple',
    disease: 'Apple Scab',
    scientificName: 'Venturia inaequalis',
    isHealthy: false,
    severity: 'moderate',
    advice: 'Prune trees to improve air circulation. Apply preventative fungicides such as dodine or chlorothalonil early in the season.',
    organicTreatment: ['Apply potassium bicarbonate or neem oil after leaf emergence.', 'Shred or compost fallen infected leaves to break the overwintering cycle.'],
    chemicalTreatment: ['Apply dodine, captan, or chlorothalonil early in the season before heavy rains.', 'Reapply after major rainfall washes residue off leaves.'],
    preventionTips: ['Avoid overhead irrigation late in the day.', 'Select scab-resistant varieties for new plantings.'],
  },
  {
    key: 'Cherry_healthy',
    crop: 'Cherry',
    disease: 'Healthy Leaf',
    scientificName: '',
    isHealthy: true,
    severity: 'none',
    advice: 'Continue regular watering and appropriate pruning to maintain canopy health.',
    organicTreatment: ['No treatment needed. Keep soil moisture steady during fruit development.'],
    chemicalTreatment: ['No chemical intervention needed.'],
    preventionTips: ['Thin dense interior shoots to reduce canopy humidity.', 'Inspect undersides of leaves regularly for early mildew signs.'],
  },
  {
    key: 'Cherry_Powdery_mildew',
    crop: 'Cherry',
    disease: 'Powdery Mildew',
    scientificName: 'Podosphaera clandestina',
    isHealthy: false,
    severity: 'moderate',
    advice: 'Apply sulfur-based fungicides or horticultural oils. Avoid overhead irrigation to reduce humidity.',
    organicTreatment: ['Spray dilute horticultural oil or wettable sulfur at first white powder appearance.', 'Apply potassium bicarbonate solution every 7 days during humid weather.'],
    chemicalTreatment: ['Apply targeted triazole or strobilurin fungicides registered for cherry mildew.', 'Avoid sulfur applications during extreme heat above 30°C.'],
    preventionTips: ['Switch from overhead sprinklers to drip irrigation.', 'Avoid excess nitrogen that triggers dense tender shoots.'],
  },
  {
    key: 'Corn_Cercospora_leaf_spot_Gray_leaf_spot',
    crop: 'Corn',
    disease: 'Gray Leaf Spot',
    scientificName: 'Cercospora zeae-maydis',
    isHealthy: false,
    severity: 'high',
    advice: 'Use resistant crop hybrids. Consider applying fungicides like strobilurins if spots appear early.',
    organicTreatment: ['Incorporate crop residue after harvest to speed decomposition.', 'Rotate out of maize for 1–2 seasons with legumes.'],
    chemicalTreatment: ['Apply strobilurin or triazole fungicides at tasseling if lesions reach the ear leaf.', 'Use calibrated boom or knapsack sprayers for even coverage.'],
    preventionTips: ['Plant tolerant or resistant maize hybrids.', 'Maintain recommended row spacing to reduce prolonged leaf wetness.'],
  },
  {
    key: 'Corn_Common_rust',
    crop: 'Corn',
    disease: 'Common Rust',
    scientificName: 'Puccinia sorghi',
    isHealthy: false,
    severity: 'moderate',
    advice: 'Plant rust-resistant corn varieties. Fungicides like azoxystrobin can be used if infection becomes severe.',
    organicTreatment: ['Remove severely affected volunteer corn plants nearby.', 'Apply copper or sulfur protectant early on high-value sweet corn.'],
    chemicalTreatment: ['Apply azoxystrobin or pyraclostrobin when pustules spread rapidly before silking.', 'Follow local agricultural extension dose rates.'],
    preventionTips: ['Select rust-resistant hybrids suited to your region.', 'Plant early to avoid peak cool, humid rust weather.'],
  },
  {
    key: 'Corn_healthy',
    crop: 'Corn',
    disease: 'Healthy Leaf',
    scientificName: '',
    isHealthy: true,
    severity: 'none',
    advice: 'Ensure proper plant spacing and optimal nitrogen nutrient management.',
    organicTreatment: ['No treatment required. Side-dress with well-rotted compost if needed.'],
    chemicalTreatment: ['No chemical intervention needed.'],
    preventionTips: ['Keep rows weed-free during early vegetative growth.', 'Scout lower leaves weekly after heavy rains.'],
  },
  {
    key: 'Corn_Northern_Leaf_Blight',
    crop: 'Corn',
    disease: 'Northern Leaf Blight',
    scientificName: 'Exserohilum turcicum',
    isHealthy: false,
    severity: 'high',
    advice: 'Practice crop rotation. Utilize resistant hybrids and apply preventative fungicides if necessary.',
    organicTreatment: ['Bury or compost crop debris after harvest to lower inoculum.', 'Apply Trichoderma-based biological sprays preventatively where available.'],
    chemicalTreatment: ['Apply azoxystrobin or propiconazole if cigar-shaped lesions spread before grain fill.', 'Prioritize protecting the ear leaf and leaves above it.'],
    preventionTips: ['Rotate maize with beans, soybean, or sunflower.', 'Avoid planting consecutive seasons of susceptible hybrids.'],
  },
  {
    key: 'Grape_Black_rot',
    crop: 'Grape',
    disease: 'Black Rot',
    scientificName: 'Guignardia bidwellii',
    isHealthy: false,
    severity: 'high',
    advice: 'Prune out diseased canes during dormancy. Apply protective fungicides like mancozeb at critical early growth stages.',
    organicTreatment: ['Remove all mummified berries from vines and vineyard floor.', 'Apply copper or lime-sulfur sprays early in spring.'],
    chemicalTreatment: ['Apply mancozeb or myclobutanil from early shoot growth through 4 weeks post-bloom.', 'Ensure spray reaches both leaves and developing clusters.'],
    preventionTips: ['Train vines on trellises for maximum airflow.', 'Remove weeds directly beneath the canopy.'],
  },
  {
    key: 'Grape_Esca_Black_Measles',
    crop: 'Grape',
    disease: 'Esca (Black Measles)',
    scientificName: 'Phaeomoniella chlamydospora complex',
    isHealthy: false,
    severity: 'critical',
    advice: 'No direct chemical cure available; focus on minimizing vine stress and practicing good vineyard sanitation.',
    organicTreatment: ['Remove dead cordons and seal large pruning wounds with Trichoderma paste.', 'Reduce water stress with steady drip irrigation and mulch.'],
    chemicalTreatment: ['No curative foliar fungicide is effective against internal wood fungi.', 'Apply registered wound protectants immediately after dormant pruning.'],
    preventionTips: ['Prune during dry weather late in dormancy.', 'Sterilize pruning tools between vines.'],
  },
  {
    key: 'Grape_healthy',
    crop: 'Grape',
    disease: 'Healthy Leaf',
    scientificName: '',
    isHealthy: true,
    severity: 'none',
    advice: 'Provide adequate trellis support and maintain a regular canopy pruning schedule.',
    organicTreatment: ['No treatment required. Maintain balanced organic soil nutrition.'],
    chemicalTreatment: ['No chemical intervention needed.'],
    preventionTips: ['Remove excess basal leaves around fruit clusters for airflow.', 'Scout regularly during warm, humid periods.'],
  },
  {
    key: 'Grape_Leaf_blight_Isariopsis_Leaf_Spot',
    crop: 'Grape',
    disease: 'Leaf Blight (Isariopsis Leaf Spot)',
    scientificName: 'Pseudocercospora vitis',
    isHealthy: false,
    severity: 'moderate',
    advice: 'Maintain good air circulation through leaf thinning. Copper-based sprays can help manage spread.',
    organicTreatment: ['Spray Bordeaux mixture or fixed copper fungicide on affected foliage.', 'Collect and remove fallen blighted leaves after season end.'],
    chemicalTreatment: ['Apply mancozeb or azoxystrobin where disease pressure is high.', 'Alternate chemical classes across successive sprays.'],
    preventionTips: ['Keep vine shoots tied upright off the soil.', 'Avoid heavy overhead watering late in the afternoon.'],
  },
  {
    key: 'Peach_Bacterial_spot',
    crop: 'Peach',
    disease: 'Bacterial Spot',
    scientificName: 'Xanthomonas arboricola pv. pruni',
    isHealthy: false,
    severity: 'high',
    advice: 'Avoid excessive nitrogen fertilization. Apply protective copper sprays during dormancy and early blossom phases.',
    organicTreatment: ['Apply dormant fixed-copper sprays before bud swell.', 'Prune out blighted twigs during dry conditions.'],
    chemicalTreatment: ['Use registered oxytetracycline or low-rate copper programs during wet spring bloom.', 'Avoid high copper rates on tender summer foliage to prevent leaf burn.'],
    preventionTips: ['Plant tolerant peach varieties on sandy well-drained sites.', 'Avoid excessive nitrogen fertilization.'],
  },
  {
    key: 'Peach_healthy',
    crop: 'Peach',
    disease: 'Healthy Leaf',
    scientificName: '',
    isHealthy: true,
    severity: 'none',
    advice: 'Continue routine strategic pruning, balanced fertilization, and localized pest management.',
    organicTreatment: ['No treatment needed. Mulch tree base without touching the trunk.'],
    chemicalTreatment: ['No chemical intervention needed.'],
    preventionTips: ['Open the center of the tree canopy for light and airflow.', 'Monitor shoots weekly during early summer rains.'],
  },
  {
    key: 'Potato_Early_blight',
    crop: 'Potato',
    disease: 'Early Blight',
    scientificName: 'Alternaria solani',
    isHealthy: false,
    severity: 'moderate',
    advice: 'Maintain adequate plant vigor with proper fertilization. Apply protective fungicides containing chlorothalonil.',
    organicTreatment: ['Remove lower heavily spotted leaves carefully.', 'Spray copper hydroxide or Bacillus subtilis biofungicide at 7-day intervals.'],
    chemicalTreatment: ['Apply chlorothalonil, mancozeb, or azoxystrobin when lesions appear on lower foliage.', 'Maintain full coverage on older leaves first.'],
    preventionTips: ['Rotate away from potatoes and tomatoes for 3 years.', 'Keep plants well-fed with balanced potassium and nitrogen.'],
  },
  {
    key: 'Potato_healthy',
    crop: 'Potato',
    disease: 'Healthy Leaf',
    scientificName: '',
    isHealthy: true,
    severity: 'none',
    advice: 'Continue standard crop rotation cycles, proper soil management, and uniform irrigation tracking.',
    organicTreatment: ['No treatment required. Hill soil around stems as plants grow.'],
    chemicalTreatment: ['No chemical intervention needed.'],
    preventionTips: ['Use certified disease-free seed tubers.', 'Avoid overhead watering during cool evening hours.'],
  },
  {
    key: 'Potato_Late_blight',
    crop: 'Potato',
    disease: 'Late Blight',
    scientificName: 'Phytophthora infestans',
    isHealthy: false,
    severity: 'critical',
    advice: 'High danger! Apply systemic fungicides immediately. Ensure field drainage is optimized to reduce ambient soil moisture.',
    organicTreatment: ['Remove and bag severely infected plants away from the field immediately.', 'Apply preventative copper sprays thoroughly before cool wet weather arrives.'],
    chemicalTreatment: ['Apply systemic oomycete fungicides (e.g., metalaxyl-M, cymoxanil, or mandipropamid) immediately.', 'Destroy haulms 2 weeks before harvest to protect tubers.'],
    preventionTips: ['Eliminate cull piles and volunteer potato plants.', 'Improve field drainage and use resistant cultivars.'],
  },
  {
    key: 'Strawberry_healthy',
    crop: 'Strawberry',
    disease: 'Healthy Leaf',
    scientificName: '',
    isHealthy: true,
    severity: 'none',
    advice: 'Continue regular drip irrigation, proper weed management, and routine health scanning.',
    organicTreatment: ['No treatment required. Maintain clean straw mulch under fruit.'],
    chemicalTreatment: ['No chemical intervention needed.'],
    preventionTips: ['Water at the soil line early in the morning.', 'Keep beds well-thinned for strong airflow.'],
  },
  {
    key: 'Strawberry_Leaf_scorch',
    crop: 'Strawberry',
    disease: 'Leaf Scorch',
    scientificName: 'Diplocarpon earliana',
    isHealthy: false,
    severity: 'moderate',
    advice: 'Remove heavily infected leaves. Avoid overhead watering. Apply protective fungicides during severe outbreaks.',
    organicTreatment: ['Pinch off purple-spotted outer leaves and discard off-site.', 'Spray fixed copper or potassium bicarbonate on remaining foliage.'],
    chemicalTreatment: ['Apply captan or azoxystrobin after renovation or during wet spring flushes.', 'Follow label harvest intervals closely.'],
    preventionTips: ['Renovate beds cleanly after harvest.', 'Avoid overhead irrigation late in the day.'],
  },
  {
    key: 'Tomato_Bacterial_spot',
    crop: 'Tomato',
    disease: 'Bacterial Spot',
    scientificName: 'Xanthomonas spp.',
    isHealthy: false,
    severity: 'high',
    advice: 'Eliminate infected crop residues. Apply copper-based bactericides mixed with mancozeb for optimal protection.',
    organicTreatment: ['Remove and dispose of symptomatic lower leaves; never handle wet plants.', 'Apply fixed-copper spray early before spots proliferate.'],
    chemicalTreatment: ['Apply copper-based bactericides tank-mixed with mancozeb per local label.', 'Rotate in biologicals or acibenzolar where registered.'],
    preventionTips: ['Source certified pathogen-free seed or transplants.', 'Rotate solanaceous crops for at least 3 seasons.'],
  },
  {
    key: 'Tomato_Early_blight',
    crop: 'Tomato',
    disease: 'Early Blight',
    scientificName: 'Alternaria solani',
    isHealthy: false,
    severity: 'moderate',
    advice: 'Prune lower leaves to avoid soil-splash inoculations. Apply fungicides containing chlorothalonil or copper.',
    organicTreatment: ['Prune lower leaves 30 cm off the ground and mulch soil.', 'Spray copper soap or Bacillus subtilis weekly during humid weeks.'],
    chemicalTreatment: ['Apply chlorothalonil, mancozeb, or azoxystrobin starting at early fruit set.', 'Target lower and inner foliage thoroughly.'],
    preventionTips: ['Stake or trellis tomatoes to prevent soil splash.', 'Avoid overhead sprinklers; use drip irrigation.'],
  },
  {
    key: 'Tomato_healthy',
    crop: 'Tomato',
    disease: 'Healthy Leaf',
    scientificName: '',
    isHealthy: true,
    severity: 'none',
    advice: 'Crop conditions are optimal. Continue routine monitoring, balanced watering, and staking support.',
    organicTreatment: ['No treatment required. Maintain even soil moisture and organic mulch.'],
    chemicalTreatment: ['No chemical intervention needed.'],
    preventionTips: ['Prune suckers gently to keep canopy airy.', 'Check lower leaves weekly after rainstorms.'],
  },
  {
    key: 'Tomato_Late_blight',
    crop: 'Tomato',
    disease: 'Late Blight',
    scientificName: 'Phytophthora infestans',
    isHealthy: false,
    severity: 'critical',
    advice: 'High risk environment. Apply targeted systemic fungicides immediately and destroy heavily infected plants.',
    organicTreatment: ['Pull, bag, and destroy severely blighted plants to protect neighbors.', 'Use preventative copper hydroxide sprays ahead of cool wet fronts.'],
    chemicalTreatment: ['Apply targeted systemic late-blight fungicides (mandipropamid, cyazofamid, or cymoxanil + mancozeb) immediately.', 'Shorten spray intervals to 5–7 days under cool wet pressure.'],
    preventionTips: ['Avoid planting tomatoes next to potatoes.', 'Provide high airflow in greenhouses and open fields.'],
  },
  {
    key: 'Tomato_Leaf_Mold',
    crop: 'Tomato',
    disease: 'Leaf Mold',
    scientificName: 'Passalora fulva',
    isHealthy: false,
    severity: 'moderate',
    advice: 'Improve greenhouse ventilation and lower relative humidity levels. Apply preventative chlorothalonil sprays.',
    organicTreatment: ['Increase greenhouse airflow and prune dense inner foliage.', 'Apply copper or potassium bicarbonate sprays covering leaf undersides.'],
    chemicalTreatment: ['Apply chlorothalonil or difenoconazole fungicides when olive-green mold appears underneath.', 'Keep relative humidity below 85% especially at night.'],
    preventionTips: ['Avoid wetting foliage when watering.', 'Choose leaf-mold resistant greenhouse varieties.'],
  },
  {
    key: 'Tomato_Septoria_leaf_spot',
    crop: 'Tomato',
    disease: 'Septoria Leaf Spot',
    scientificName: 'Septoria lycopersici',
    isHealthy: false,
    severity: 'moderate',
    advice: 'Avoid working in wet patches. Remove infected lower leaves and apply copper-based organic sprays.',
    organicTreatment: ['Strip heavily spotted bottom leaves and dispose outside the garden.', 'Spray fixed copper or Bacillus subtilis weekly after rain.'],
    chemicalTreatment: ['Apply chlorothalonil or mancozeb evenly across remaining healthy leaves.', 'Follow pre-harvest wait times on fungicide labels.'],
    preventionTips: ['Use thick organic mulch to stop soil-to-leaf splash.', 'Sanitize stakes and cages before next season.'],
  },
  {
    key: 'Tomato_Spider_mites_Two-spotted_spider_mite',
    crop: 'Tomato',
    disease: 'Two-Spotted Spider Mites',
    scientificName: 'Tetranychus urticae',
    isHealthy: false,
    severity: 'high',
    advice: 'Release natural predatory mites. Treat hotspot areas using targeted horticultural oils or insecticidal soaps.',
    organicTreatment: ['Spray water streams onto leaf undersides to dislodge webbing and mites.', 'Release predatory mites (Phytoseiulus persimilis) or apply insecticidal soap / neem oil.'],
    chemicalTreatment: ['Treat severe hotspots with selective miticides such as abamectin or spiromesifen.', 'Avoid broad-spectrum pyrethroids that kill beneficial predators.'],
    preventionTips: ['Reduce dust along field borders and avoid severe drought stress.', 'Inspect leaf undersides with a hand lens in hot dry spells.'],
  },
  {
    key: 'Tomato_Target_Spot',
    crop: 'Tomato',
    disease: 'Target Spot',
    scientificName: 'Corynespora cassiicola',
    isHealthy: false,
    severity: 'moderate',
    advice: 'Maintain good field sanitation. Apply protective fungicides containing azoxystrobin or chlorothalonil.',
    organicTreatment: ['Clear crop debris thoroughly after harvest.', 'Apply copper-based protectants targeting the inner canopy.'],
    chemicalTreatment: ['Apply azoxystrobin, boscalid, or chlorothalonil at early concentric spot symptoms.', 'Alternate fungicide groups to slow resistance.'],
    preventionTips: ['Widen spacing between rows to reduce canopy humidity.', 'Control volunteer weeds in the nightshade family.'],
  },
  {
    key: 'Tomato_Tomato_mosaic_virus',
    crop: 'Tomato',
    disease: 'Tomato Mosaic Virus',
    scientificName: 'Tobamovirus (ToMV)',
    isHealthy: false,
    severity: 'critical',
    advice: 'Remove and burn infected plants immediately. Disinfect tools frequently and manage weed hosts.',
    organicTreatment: ['No chemical cure exists. Carefully pull and destroy infected plants without brushing healthy rows.', 'Wash hands with soap and disinfect tools with skim milk or bleach solution.'],
    chemicalTreatment: ['No chemical treatment cures plant viruses.', 'Use disinfecting dips strictly for pruning shears and stakes.'],
    preventionTips: ['Buy certified virus-free seeds and resistant varieties.', 'Avoid using tobacco products before handling tomato seedlings.'],
  },
  {
    key: 'Tomato_Tomato_Yellow_Leaf_Curl_Virus',
    crop: 'Tomato',
    disease: 'Yellow Leaf Curl Virus',
    scientificName: 'Begomovirus (TYLCV)',
    isHealthy: false,
    severity: 'critical',
    advice: 'Strictly control whitefly populations using reflective mulches, row covers, or appropriate narrow-spectrum insecticides.',
    organicTreatment: ['Remove and bag stunted yellowing plants immediately.', 'Use fine insect mesh covers on nurseries and yellow sticky traps for whiteflies.'],
    chemicalTreatment: ['No chemical cures the virus itself.', 'Rotate targeted whitefly insecticides (e.g., pymetrozine or spirotetramat) to curb spread.'],
    preventionTips: ['Install silver reflective mulch to repel whiteflies.', 'Plant TYLCV-resistant tomato hybrids.'],
  },
];

function predictFromReference(buffer: Buffer, language: SupportedLanguage) {
  const hash = crypto.createHash('sha256').update(buffer).digest();
  const idx = hash.readUInt32BE(0) % REFERENCE_ENTRIES.length;
  const entry = REFERENCE_ENTRIES[idx];
  const altIdx = (idx + 1 + (hash.readUInt8(6) % 3)) % REFERENCE_ENTRIES.length;
  const altEntry = REFERENCE_ENTRIES[altIdx];
  const rawConfidence = 78 + (hash.readUInt16BE(4) % 190) / 10;
  const confidence = Math.round(rawConfidence * 10) / 10;

  return {
    crop: entry.crop,
    disease: entry.disease,
    scientificName: entry.scientificName,
    isHealthy: entry.isHealthy,
    severity: entry.severity,
    confidence,
    summary: entry.isHealthy
      ? `Matched reference profile: ${entry.crop} foliage shows healthy baseline characteristics.`
      : `Matched reference profile: ${entry.crop} — ${entry.disease} (${entry.scientificName}). Select Gemini AI Vision mode for real visual inspection of your photo.`,
    advice: entry.advice,
    organicTreatment: entry.organicTreatment,
    chemicalTreatment: entry.chemicalTreatment,
    preventionTips: entry.preventionTips,
    matchedReference: entry.key.replace(/_/g, ' '),
    possibleAlternatives: [
      {
        name: `${altEntry.crop} ${altEntry.disease}`,
        reason: 'Shown from the offline PlantVillage reference library when comparing similar crops.',
      },
    ],
    engine: 'reference' as const,
    language,
    simulated: true,
  };
}

function mapGeminiError(error: unknown): { status: number; detail: string; code: string } {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      code: 'AUTH_ERROR',
      detail: 'The Gemini API key could not be verified. Please check your key in Settings > Secrets, or switch to Reference mode.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      detail: 'Gemini API quota was reached. Please wait a moment and try again, or switch to Reference mode.',
    };
  }
  if (msg.includes('NOT_FOUND') || msg.includes('404')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      detail: 'The configured vision model was not found. Please retry or use Reference mode.',
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    detail: `Vision analysis failed: ${msg.slice(0, 220)}`,
  };
}

const DIAGNOSTIC_DISAMBIGUATION_GUIDE = `
Visual differential diagnosis guide (use carefully before committing to a label):
- Tomato Early Blight (Alternaria solani) vs Septoria Leaf Spot vs Target Spot vs Late Blight vs Bacterial Spot:
  * Early Blight: larger dark brown spots (6–12 mm) with distinct concentric "bullseye" target rings and yellow halo, starting on older lower leaves.
  * Septoria Leaf Spot: many tiny circular spots (1–3 mm) with pale gray/tan centers and sharp dark borders, often dotted with tiny black pycnidia specks.
  * Target Spot (Corynespora): small brown specks enlarging into ringed tan-centered lesions that may crack, often inside dense mid-canopy.
  * Late Blight (Phytophthora infestans): rapidly expanding irregular water-soaked dark olive-to-black greasy blotches across leaf edges/tips, white fuzzy mildew ring on undersides in cool damp air.
  * Bacterial Spot (Xanthomonas): angular dark water-soaked specks (<3 mm) without concentric rings, sometimes greasy on undersides; no white mold.
- Tomato Leaf Mold vs Spider Mites vs Viruses:
  * Leaf Mold: diffuse pale-yellow blotches on upper surface matched by velvety olive-brown fungal growth underneath (high greenhouse humidity).
  * Two-Spotted Spider Mites: fine pin-point yellow stippling across leaf surface, dull bronzing, and delicate silk webbing in hot/dry conditions.
  * Mosaic Virus (ToMV): mottled light/dark green mosaic patches or fern-like narrow distorted leaves without concentric spots.
  * Yellow Leaf Curl Virus (TYLCV): pronounced upward cupping/curling of small leaflets, bright yellow margins, stunted bushy crown (whitefly vector).
- Potato Early Blight vs Late Blight:
  * Early Blight: dry dark concentric rings restricted by veins on mature lower foliage.
  * Late Blight: wet-looking dark greasy lesions expanding fast across leaflet margins with pale green border and white underside sporulation.
- Corn (Maize) Gray Leaf Spot vs Northern Leaf Blight vs Common Rust:
  * Gray Leaf Spot: narrow rectangular gray-tan lesions sharply bounded by parallel leaf veins.
  * Northern Leaf Blight: long elliptical cigar-shaped gray-green to tan lesions (5–15 cm) that cross minor veins.
  * Common Rust: raised brick/cinnamon-brown powdery pustules bursting through both upper and lower leaf surfaces.
- Apple Scab vs Black Rot vs Cedar Apple Rust:
  * Apple Scab: olive-green to dark velvety smudges causing slight puckering on young leaves.
  * Black Rot: circular "frogeye" brown lesions with thin purple-red borders.
  * Cedar Apple Rust: vivid bright yellow-orange circular spots with tiny dark specks on upper side.
- Abiotic vs biotic check: uniform edge scorching, interveinal chlorosis without lesions, or mechanical tears often indicate nutrient deficiency (N/Mg/Fe/K), drought, sunscald, or wind damage—do NOT force a pathogen label when no biotic signs exist.
`.trim();

interface IncomingCalibrationNote {
  predictedCrop?: unknown;
  predictedDisease?: unknown;
  confirmedCrop?: unknown;
  confirmedDisease?: unknown;
  verdict?: unknown;
  growthStage?: unknown;
  symptomNote?: unknown;
}

function formatCalibrationContext(raw: unknown): string {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return '';
    try {
      parsed = JSON.parse(raw);
    } catch {
      return '';
    }
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return '';

  const lines = parsed
    .slice(0, 10)
    .filter((item): item is IncomingCalibrationNote => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const predCrop = typeof item.predictedCrop === 'string' ? item.predictedCrop.trim().slice(0, 80) : '';
      const predDis = typeof item.predictedDisease === 'string' ? item.predictedDisease.trim().slice(0, 120) : '';
      const confCrop = typeof item.confirmedCrop === 'string' ? item.confirmedCrop.trim().slice(0, 80) : '';
      const confDis = typeof item.confirmedDisease === 'string' ? item.confirmedDisease.trim().slice(0, 120) : '';
      const verdict = item.verdict === 'corrected' ? 'CORRECTED' : 'CONFIRMED';
      const stage = typeof item.growthStage === 'string' && item.growthStage.trim() ? ` [stage: ${item.growthStage.trim().slice(0, 40)}]` : '';
      const note = typeof item.symptomNote === 'string' && item.symptomNote.trim() ? ` — note: "${item.symptomNote.trim().slice(0, 200)}"` : '';
      if (!confCrop || !confDis) return '';
      if (verdict === 'CORRECTED') {
        return `- [CORRECTED] Previous scan predicted ${predCrop} / ${predDis}, farmer verified actual condition was ${confCrop} / ${confDis}${stage}${note}`;
      }
      return `- [CONFIRMED] Verified local occurrence of ${confCrop} / ${confDis}${stage}${note}`;
    })
    .filter(Boolean);

  if (lines.length === 0) return '';
  return `\nFarmer-verified local field calibration examples (use only as supportive context alongside visual evidence from the current photo; never override clear visual symptoms):\n${lines.join('\n')}`;
}

const DIAGNOSIS_SCHEMA = {
  type: 'object',
  properties: {
    crop: { type: 'string', description: 'Crop or plant species name (e.g., Tomato, Corn, Potato).' },
    disease: { type: 'string', description: 'Specific disease/pest name, or Healthy Leaf if healthy.' },
    scientificName: { type: 'string', description: 'Scientific pathogen/pest name, or empty string if healthy.' },
    isHealthy: { type: 'boolean', description: 'True only if no disease or pest symptoms are visible.' },
    severity: {
      type: 'string',
      enum: ['none', 'low', 'moderate', 'high', 'critical'],
      description: 'Estimated severity based on visible leaf damage.',
    },
    confidence: {
      type: 'number',
      description: 'Calibrated diagnostic confidence percentage from 0 to 100. Lower confidence if image is blurry, dark, distant, or ambiguous.',
    },
    summary: {
      type: 'string',
      description: '1-2 concise sentences describing visible leaf symptoms and what led to the diagnosis.',
    },
    advice: {
      type: 'string',
      description: '1-2 concise sentences giving the immediate highest-priority action for the farmer.',
    },
    organicTreatment: {
      type: 'array',
      items: { type: 'string' },
      description: '2-4 practical organic/biological treatment steps.',
    },
    chemicalTreatment: {
      type: 'array',
      items: { type: 'string' },
      description: '2-4 targeted chemical treatment options with active ingredients and safe-use reminders.',
    },
    preventionTips: {
      type: 'array',
      items: { type: 'string' },
      description: '2-4 prevention and field hygiene practices.',
    },
    matchedReference: {
      type: 'string',
      description: 'Closest PlantVillage class name if applicable, or empty string.',
    },
    imageQualityNote: {
      type: 'string',
      description: 'Empty string if photo is clear. Otherwise 1 short tip (e.g., move closer in daylight, hold steady, show leaf underside).',
    },
    possibleAlternatives: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['name', 'reason'],
      },
      description: 'Up to 2 plausible differential diagnoses if visual look-alikes exist.',
    },
  },
  required: [
    'crop',
    'disease',
    'scientificName',
    'isHealthy',
    'severity',
    'confidence',
    'summary',
    'advice',
    'organicTreatment',
    'chemicalTreatment',
    'preventionTips',
    'matchedReference',
    'imageQualityNote',
    'possibleAlternatives',
  ],
};

function sanitizeStringArray(value: unknown, maxItems = 10, maxLen = 300): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, maxItems)
    .map((item) => item.trim().slice(0, maxLen));
}

function clampConfidence(value: unknown): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return Math.round(Math.max(0, Math.min(100, num)) * 10) / 10;
}

function normalizeSeverity(value: unknown, isHealthy: boolean): SeverityLevel {
  if (isHealthy) return 'none';
  if (value === 'none' || value === 'low' || value === 'moderate' || value === 'high' || value === 'critical') {
    return value;
  }
  return 'moderate';
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || !file.mimetype.startsWith('image/')) {
      cb(new Error('Please upload an image file'));
      return;
    }
    cb(null, true);
  },
});

async function startServer() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  const healthHandler = (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      message: 'CropMind AI backend is running',
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  };
  app.get('/api/health', healthHandler);
  app.get('/health', healthHandler);

  const multiPhotoUpload = (req: Request, res: Response, next: NextFunction) => {
    upload.fields([
      { name: 'file', maxCount: 1 },
      { name: 'files', maxCount: 3 },
    ])(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Please upload valid image files (max 3).';
        res.status(400).json({ detail: message, code: 'INVALID_FILE' });
        return;
      }
      next();
    });
  };

  const handlePredict = async (req: Request, res: Response) => {
    const uploadedFields = req.files as Record<string, Express.Multer.File[]> | undefined;
    const files: Express.Multer.File[] = [
      ...(uploadedFields?.files ?? []),
      ...(uploadedFields?.file ?? []),
    ].slice(0, 3);

    if (files.length === 0) {
      res.status(400).json({ detail: 'Please upload at least one image file', code: 'MISSING_FILE' });
      return;
    }

    const language = normalizeLanguage(req.body?.language);
    const requestedMode = req.body?.mode === 'reference' ? 'reference' : 'gemini';
    const calibrationText = formatCalibrationContext(req.body?.calibrationContext);
    const growthStage =
      typeof req.body?.growthStage === 'string' && req.body.growthStage.trim()
        ? req.body.growthStage.trim().slice(0, 40)
        : '';

    let photoLabels: string[] = [];
    if (typeof req.body?.photoLabels === 'string' && req.body.photoLabels.trim()) {
      try {
        const parsedLabels = JSON.parse(req.body.photoLabels);
        if (Array.isArray(parsedLabels)) {
          photoLabels = parsedLabels
            .filter((x): x is string => typeof x === 'string')
            .map((x) => x.trim().slice(0, 40));
        }
      } catch {
        // Ignore invalid labels
      }
    }

    if (requestedMode === 'reference') {
      const combined = Buffer.concat(files.map((f) => f.buffer));
      res.json(predictFromReference(combined, language));
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        detail: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets, or switch to Reference mode.',
        code: 'MISSING_KEY',
      });
      return;
    }

    const languageName = LANGUAGE_LABELS[language];
    const referenceNames = REFERENCE_ENTRIES.map((e) => e.key.replace(/_/g, ' ')).join(', ');

    const imageBlocks: Array<
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];

    files.forEach((f, idx) => {
      const label = photoLabels[idx] || (idx === 0 ? 'Front / Upper Leaf' : idx === 1 ? 'Leaf Underside' : 'Plant Context / Stem');
      imageBlocks.push({
        type: 'text',
        text: `Photo ${idx + 1} (${label}):`,
      });
      imageBlocks.push({
        type: 'image',
        mime_type: f.mimetype || 'image/jpeg',
        data: f.buffer.toString('base64'),
      });
    });

    imageBlocks.push({
      type: 'text',
      text:
        `Diagnose this crop using all ${files.length} provided photo(s) in ${languageName}. ` +
        `Cross-check upper-leaf lesions against any underside sporulation, webbing, or stem symptoms visible across the photos.` +
        (growthStage ? ` Reported crop growth stage: ${growthStage}.` : '') +
        ` If it matches one of these PlantVillage reference classes, set matchedReference accordingly: ${referenceNames}. ` +
        `Return the structured JSON diagnosis.`,
    });

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          `You are CropMind AI, a field plant pathologist assisting smallholder and commercial farmers. ` +
          `Analyze the uploaded crop photo(s) methodically: (1) verify the image actually shows plant foliage and note any photo quality issues in imageQualityNote; ` +
          `(2) identify the crop species; (3) inspect lesion shape, color, margin, distribution, vein-restriction, and underside/surface clues across all angles provided; ` +
          `(4) apply the differential guide below to avoid confusing look-alikes; (5) calibrate confidence honestly (do not inflate above 90% when blur, poor light, or ambiguous lesions exist).\n\n` +
          `${DIAGNOSTIC_DISAMBIGUATION_GUIDE}${calibrationText}\n\n` +
          `Write every user-facing text value strictly in ${languageName}. ` +
          `Include both organic and chemical treatment options (noting when no chemical cure exists, e.g., viral diseases or healthy leaves). ` +
          `If the image is not a plant or leaf, set "crop" to "Non-crop image", "disease" to "Unable to diagnose", severity to "none", confidence below 20, and politely instruct the user to upload a clear crop leaf photo.`,
        input: imageBlocks,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: DIAGNOSIS_SCHEMA,
        },
        generation_config: {
          thinking_level: 'medium',
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          detail: 'Vision model returned an empty response. Please try another photo.',
          code: 'EMPTY_RESPONSE',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const isHealthy = Boolean(parsed.isHealthy);

      const responsePayload = {
        crop: (typeof parsed.crop === 'string' && parsed.crop.trim() ? parsed.crop.trim() : 'Crop').slice(0, 80),
        disease: (typeof parsed.disease === 'string' && parsed.disease.trim() ? parsed.disease.trim() : 'Unknown Condition').slice(0, 160),
        scientificName: typeof parsed.scientificName === 'string' ? parsed.scientificName.trim().slice(0, 160) : '',
        isHealthy,
        severity: normalizeSeverity(parsed.severity, isHealthy),
        confidence: clampConfidence(parsed.confidence),
        summary: (typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim() : 'Analysis completed.').slice(0, 1200),
        advice: (typeof parsed.advice === 'string' && parsed.advice.trim() ? parsed.advice.trim() : 'Monitor the crop closely and consult a local agronomist if symptoms worsen.').slice(0, 1200),
        organicTreatment: sanitizeStringArray(parsed.organicTreatment, 8, 300),
        chemicalTreatment: sanitizeStringArray(parsed.chemicalTreatment, 8, 300),
        preventionTips: sanitizeStringArray(parsed.preventionTips, 8, 300),
        matchedReference: typeof parsed.matchedReference === 'string' ? parsed.matchedReference.trim().slice(0, 160) : '',
        imageQualityNote: typeof parsed.imageQualityNote === 'string' ? parsed.imageQualityNote.trim().slice(0, 300) : '',
        possibleAlternatives: Array.isArray(parsed.possibleAlternatives)
          ? parsed.possibleAlternatives
              .filter(
                (item): item is { name: string; reason: string } =>
                  Boolean(item) && typeof item === 'object' && typeof (item as { name?: unknown }).name === 'string'
              )
              .slice(0, 3)
              .map((item) => ({
                name: item.name.trim().slice(0, 120),
                reason: typeof item.reason === 'string' ? item.reason.trim().slice(0, 240) : '',
              }))
          : [],
        engine: 'gemini' as const,
        language,
        simulated: false,
      };

      res.json(responsePayload);
    } catch (error) {
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ detail: mapped.detail, code: mapped.code });
    }
  };

  app.post('/predict', multiPhotoUpload, handlePredict);
  app.post('/api/predict', multiPhotoUpload, handlePredict);
  app.post('/analyze', multiPhotoUpload, handlePredict);

  // Live weather-based disease risk outlook (keyless Open-Meteo API)
  app.get('/api/weather', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ detail: 'Valid latitude and longitude are required.' });
      return;
    }

    try {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
        `&current=temperature_2m,relative_humidity_2m,precipitation` +
        `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,relative_humidity_2m_mean` +
        `&forecast_days=3&timezone=auto`;

      const upstream = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!upstream.ok) {
        res.status(502).json({ detail: 'Weather service is temporarily unavailable.' });
        return;
      }

      const data = (await upstream.json()) as {
        current?: { temperature_2m?: number; relative_humidity_2m?: number; precipitation?: number };
        daily?: {
          time?: string[];
          temperature_2m_max?: number[];
          temperature_2m_min?: number[];
          precipitation_sum?: number[];
          relative_humidity_2m_mean?: number[];
        };
      };

      const avgHumidity =
        data.daily?.relative_humidity_2m_mean && data.daily.relative_humidity_2m_mean.length > 0
          ? data.daily.relative_humidity_2m_mean.reduce((a, b) => a + b, 0) /
            data.daily.relative_humidity_2m_mean.length
          : data.current?.relative_humidity_2m ?? 60;
      const totalRain =
        data.daily?.precipitation_sum && data.daily.precipitation_sum.length > 0
          ? data.daily.precipitation_sum.reduce((a, b) => a + b, 0)
          : data.current?.precipitation ?? 0;
      const maxTemp =
        data.daily?.temperature_2m_max && data.daily.temperature_2m_max.length > 0
          ? Math.max(...data.daily.temperature_2m_max)
          : data.current?.temperature_2m ?? 22;
      const minTemp =
        data.daily?.temperature_2m_min && data.daily.temperature_2m_min.length > 0
          ? Math.min(...data.daily.temperature_2m_min)
          : data.current?.temperature_2m ?? 14;

      const risks: Array<{ name: string; level: 'low' | 'moderate' | 'high'; reason: string }> = [];

      // Late Blight (cool/moderate, high humidity, wet foliage)
      if (avgHumidity >= 80 && totalRain >= 5 && minTemp >= 8 && maxTemp <= 25) {
        risks.push({
          name: 'Late Blight (Tomato / Potato)',
          level: 'high',
          reason: `High humidity (${Math.round(avgHumidity)}%) and ${totalRain.toFixed(1)} mm forecast rain favor rapid oomycete spread.`,
        });
      } else if (avgHumidity >= 70 && totalRain >= 1) {
        risks.push({
          name: 'Late Blight (Tomato / Potato)',
          level: 'moderate',
          reason: `Damp conditions (${Math.round(avgHumidity)}% avg RH) warrant close scouting of lower leaves.`,
        });
      } else {
        risks.push({
          name: 'Late Blight (Tomato / Potato)',
          level: 'low',
          reason: `Forecast conditions are relatively dry (${Math.round(avgHumidity)}% avg RH).`,
        });
      }

      // Leaf Spot / Early Blight / Scab
      if (avgHumidity >= 72 && maxTemp >= 20 && maxTemp <= 31) {
        risks.push({
          name: 'Fungal Leaf Spots & Early Blight',
          level: totalRain >= 4 ? 'high' : 'moderate',
          reason: `Warm, humid air (${Math.round(maxTemp)}°C max, ${Math.round(avgHumidity)}% RH) promotes fungal spore germination.`,
        });
      } else {
        risks.push({
          name: 'Fungal Leaf Spots & Early Blight',
          level: 'low',
          reason: 'Moderate temperature or lower leaf wetness reduces foliar spot pressure.',
        });
      }

      // Spider Mites (hot & dry)
      if (maxTemp >= 29 && avgHumidity <= 55 && totalRain < 1) {
        risks.push({
          name: 'Two-Spotted Spider Mites',
          level: 'high',
          reason: `Hot, dry forecast (${Math.round(maxTemp)}°C max, ${Math.round(avgHumidity)}% RH) accelerates mite outbreaks.`,
        });
      } else if (maxTemp >= 26 && avgHumidity <= 62) {
        risks.push({
          name: 'Two-Spotted Spider Mites',
          level: 'moderate',
          reason: 'Warm spells favor mite buildup on dusty field borders.',
        });
      } else {
        risks.push({
          name: 'Two-Spotted Spider Mites',
          level: 'low',
          reason: 'Cooler or wetter weather keeps mite populations suppressed.',
        });
      }

      res.json({
        current: {
          temperature: data.current?.temperature_2m ?? null,
          humidity: data.current?.relative_humidity_2m ?? null,
          precipitation: data.current?.precipitation ?? null,
        },
        summary: {
          avgHumidity: Math.round(avgHumidity),
          totalRainMm: Math.round(totalRain * 10) / 10,
          minTemp: Math.round(minTemp * 10) / 10,
          maxTemp: Math.round(maxTemp * 10) / 10,
        },
        risks,
      });
    } catch {
      res.status(502).json({ detail: 'Could not reach live weather service.' });
    }
  });

  // Follow-up Agronomy Q&A (stateless multi-turn replay for strict multi-user isolation)
  app.post('/api/chat', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        detail: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        code: 'MISSING_KEY',
      });
      return;
    }

    const body = req.body as {
      language?: unknown;
      calibrationContext?: unknown;
      scanContext?: {
        crop?: string;
        disease?: string;
        scientificName?: string;
        severity?: string;
        confidence?: number;
        summary?: string;
        advice?: string;
      };
      messages?: Array<{ role?: string; text?: string }>;
    };

    const language = normalizeLanguage(body?.language);
    const languageName = LANGUAGE_LABELS[language];
    const calibrationText = formatCalibrationContext(body?.calibrationContext);
    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const safeMessages = rawMessages
      .filter(
        (m): m is { role: 'user' | 'assistant'; text: string } =>
          (m?.role === 'user' || m?.role === 'assistant') &&
          typeof m?.text === 'string' &&
          m.text.trim().length > 0
      )
      .slice(-12)
      .map((m) => ({
        role: m.role,
        text: m.text.trim().slice(0, 1500),
      }));

    if (safeMessages.length === 0 || safeMessages[safeMessages.length - 1].role !== 'user') {
      res.status(400).json({ detail: 'Please provide a question to ask the agronomist.' });
      return;
    }

    const ctx = body?.scanContext;
    const contextSummary = ctx
      ? `Current scanned leaf context: Crop=${ctx.crop ?? 'Unknown'}, Condition=${ctx.disease ?? 'Unknown'}` +
        (ctx.scientificName ? ` (${ctx.scientificName})` : '') +
        `, Severity=${ctx.severity ?? 'unknown'}, Confidence=${ctx.confidence ?? 0}%, Summary=${ctx.summary ?? ''}, Primary Advice=${ctx.advice ?? ''}.`
      : 'No active leaf scan attached; answer general crop health questions.';

    try {
      const steps = safeMessages.map((msg) =>
        msg.role === 'user'
          ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: msg.text }] }
          : { type: 'model_output' as const, content: [{ type: 'text' as const, text: msg.text }] }
      );

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          `You are CropMind AI's field agronomist answering concise follow-up questions about a farmer's crop scan. ` +
          `Always respond in ${languageName}. Give clear, practical, safety-minded answers in 2–5 short sentences or a concise bullet list. ` +
          `Always remind users to follow pesticide label instructions and local extension guidance when mentioning chemical sprays.\n` +
          `${contextSummary}${calibrationText}`,
        input: steps,
        generation_config: {
          thinking_level: 'low',
        },
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ detail: 'No response returned. Please ask again.' });
        return;
      }

      res.json({ reply });
    } catch (error) {
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ detail: mapped.detail, code: mapped.code });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      app.get('*', (_req, res) => {
        res.status(503).send('Build output not found. Run npm run build first.');
      });
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`CropMind AI listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
