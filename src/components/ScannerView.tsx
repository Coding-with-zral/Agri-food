import { LOCAL_PREVIEW } from '../lib/preview';
import React, { useEffect, useRef, useState } from 'react';
import { Camera, Upload, RotateCcw, Plus, X } from 'lucide-react';
import heroFarmImg from '../assets/images/cropmind_hero_leaves_1798447314492.jpg';
import DiagnosisReport, { type ActionPlanTaskDraft } from './DiagnosisReport';
import {
  DIAGNOSIS_LANGUAGES,
  type SupportedLanguage,
  type UILanguage,
  type UIStrings,
} from '../data/i18n';
import type {
  CalibrationNote,
  DetectionEngine,
  DiagnosisResult,
  FarmPlot,
  SavedScan,
  StoragePreference,
} from '../types';

interface FeedbackSubmission {
  predictedCrop: string;
  predictedDisease: string;
  confirmedCrop: string;
  confirmedDisease: string;
  verdict: 'accurate' | 'corrected';
  growthStage: string;
  symptomNote: string;
}

interface PhotoSlot {
  file: File;
  previewUrl: string;
  label: string;
}

const DEFAULT_SLOT_LABELS = [
  'Front / Upper Leaf',
  'Leaf Underside',
  'Context / Stem',
];

interface ScannerViewProps {
  strings: UIStrings;
  uiLang: UILanguage;
  onChangeUILang: (lang: UILanguage) => void;
  outputLang: SupportedLanguage;
  onChangeOutputLang: (lang: SupportedLanguage) => void;
  engine: DetectionEngine;
  onChangeEngine: (engine: DetectionEngine) => void;
  storagePref: StoragePreference;
  onChangeStoragePref: (pref: StoragePreference) => void;
  isSignedIn: boolean;
  calibrationNotes: CalibrationNote[];
  plots: FarmPlot[];
  onScanComplete: (diagnosis: DiagnosisResult, fieldName: string) => Promise<SavedScan | null>;
  onUpdateScanNotes: (scan: SavedScan, fieldName: string, fieldNote: string) => Promise<void>;
  onSubmitFeedback: (input: FeedbackSubmission) => Promise<void>;
  onAddTasks: (tasks: ActionPlanTaskDraft[]) => Promise<void>;
  hasGeminiKey: boolean;
}

export default function ScannerView({
  strings,
  uiLang,
  onChangeUILang,
  outputLang,
  onChangeOutputLang,
  engine,
  onChangeEngine,
  storagePref,
  onChangeStoragePref,
  isSignedIn,
  calibrationNotes,
  plots,
  onScanComplete,
  onUpdateScanNotes,
  onSubmitFeedback,
  onAddTasks,
  hasGeminiKey,
}: ScannerViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const pendingSlotRef = useRef<number | null>(null);

  const [photos, setPhotos] = useState<(PhotoSlot | null)[]>([null, null, null]);
  const [dragActive, setDragActive] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentResult, setCurrentResult] = useState<DiagnosisResult | SavedScan | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [growthStage, setGrowthStage] = useState('');
  const [plotName, setPlotName] = useState('');

  const attachedPhotos = photos.filter((p): p is PhotoSlot => p !== null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const assignFileToSlot = (file: File | undefined, slotIndex?: number) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload an image file (JPEG, PNG, or WebP).');
      return;
    }
    stopCamera();
    setError(null);
    setCurrentResult(null);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const dataUrl = reader.result;
      setPhotos((prev) => {
        const next = [...prev];
        let targetIdx = slotIndex;
        if (targetIdx === undefined || targetIdx < 0 || targetIdx > 2) {
          const firstEmpty = next.findIndex((p) => p === null);
          targetIdx = firstEmpty >= 0 ? firstEmpty : 0;
        }
        next[targetIdx] = {
          file,
          previewUrl: dataUrl,
          label: DEFAULT_SLOT_LABELS[targetIdx] ?? `Angle ${targetIdx + 1}`,
        };
        return next;
      });
    };
    reader.readAsDataURL(file);
  };

  const removeSlot = (idx: number) => {
    setPhotos((prev) => {
      const next = [...prev];
      next[idx] = null;
      return next;
    });
  };

  const triggerFilePickerForSlot = (idx: number) => {
    pendingSlotRef.current = idx;
    fileInputRef.current?.click();
  };

  const openCamera = async (slotIdx?: number) => {
    setError(null);
    pendingSlotRef.current = slotIdx ?? null;
    if (!navigator.mediaDevices?.getUserMedia) {
      fileInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setError(
        'Camera access was unavailable. You can still upload or capture a photo with the file picker.'
      );
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const capturedFile = new File([blob], `crop-capture-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        assignFileToSlot(capturedFile, pendingSlotRef.current ?? undefined);
        pendingSlotRef.current = null;
      },
      'image/jpeg',
      0.92
    );
  };

  const analyzeImage = async (overrideMode?: DetectionEngine) => {
    if (LOCAL_PREVIEW) { setError("Photo diagnosis is not available in this preview. Explore the crop library instead."); return; }
    if (attachedPhotos.length === 0) {
      setError('Please choose at least one crop leaf photo first.');
      return;
    }

    const activeMode = overrideMode ?? engine;
    if (overrideMode) {
      onChangeEngine(overrideMode);
    }

    setLoading(true);
    setError(null);

    try {
      const formData = new FormData();
      attachedPhotos.forEach((slot) => {
        formData.append('files', slot.file);
      });
      formData.append('photoLabels', JSON.stringify(attachedPhotos.map((p) => p.label)));
      formData.append('language', outputLang);
      formData.append('mode', activeMode);
      if (growthStage) {
        formData.append('growthStage', growthStage);
      }
      if (calibrationNotes.length > 0) {
        formData.append('calibrationContext', JSON.stringify(calibrationNotes.slice(0, 10)));
      }

      const response = await fetch('/predict', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.detail || 'Failed to analyze the crop photo. Please try again.');
        return;
      }

      const saved = await onScanComplete(data as DiagnosisResult, plotName.trim());
      setCurrentResult(saved ?? (data as DiagnosisResult));

      requestAnimationFrame(() => {
        resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } catch {
      setError('Unable to reach the prediction server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const isSavedScan = (r: DiagnosisResult | SavedScan): r is SavedScan =>
    'id' in r && typeof r.id === 'string';

  return (
    <div className="space-y-8">
      {/* 2-Column Hero & Scanner Split */}
      <section className="no-print grid gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 relative overflow-hidden rounded-xl border border-[var(--border)] bg-[#142217] min-h-[260px]">
          {!heroImgFailed ? (
            <img
              src={heroFarmImg}
              alt="Sunlit green tomato and maize rows in a highland farm"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#1b4332] to-[#081c15]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/15" />
          <div className="relative flex h-full flex-col justify-end p-6 md:p-8 text-white">
            <p className="text-xs font-medium text-white/80">
              Smart Agriculture · 31 Reference Conditions
            </p>
            <h1 className="mt-2 text-2xl font-bold leading-tight md:text-3xl">
              {strings.heroTitle}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-white/85">
              {strings.heroSubtitle}
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
          {/* Workspace Controls Toolbar (kept out of header) */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
            <div className="flex flex-wrap items-center gap-3">
              {/* Detection Engine Segmented Control */}
              <div className="flex items-center rounded-lg bg-[var(--surface-muted)] p-1">
                <button
                  type="button"
                  onClick={() => onChangeEngine('gemini')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    engine === 'gemini'
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {strings.modeGemini}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeEngine('reference')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    engine === 'reference'
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {strings.modeReference}
                </button>
              </div>

              {/* UI Language Toggle */}
              <div className="flex items-center rounded-lg bg-[var(--surface-muted)] p-1">
                <button
                  type="button"
                  onClick={() => onChangeUILang('en')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    uiLang === 'en'
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => onChangeUILang('sw')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    uiLang === 'sw'
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  SW
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                <span className="whitespace-nowrap">{strings.diagnosisLangLabel}:</span>
                <select
                  value={outputLang}
                  onChange={(e) => onChangeOutputLang(e.target.value as SupportedLanguage)}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-medium text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                >
                  {DIAGNOSIS_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.native}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                <span className="whitespace-nowrap">{strings.storageLabel}:</span>
                <select
                  value={storagePref}
                  onChange={(e) => onChangeStoragePref(e.target.value as StoragePreference)}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-medium text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="cloud" disabled={!isSignedIn}>
                    {strings.storageCloud}{!isSignedIn ? ' (sign in)' : ''}
                  </option>
                  <option value="local">{strings.storageLocal}</option>
                  <option value="none">{strings.storageNone}</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                <span className="whitespace-nowrap">Stage:</span>
                <select
                  value={growthStage}
                  onChange={(e) => setGrowthStage(e.target.value)}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-medium text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="">Any</option>
                  <option value="Seedling">Seedling</option>
                  <option value="Vegetative">Vegetative</option>
                  <option value="Flowering">Flowering</option>
                  <option value="Fruiting">Fruiting</option>
                  <option value="Harvest">Harvest</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                <span className="whitespace-nowrap">Plot:</span>
                <input
                  type="text"
                  list="scanner-plot-list"
                  maxLength={80}
                  value={plotName}
                  onChange={(e) => setPlotName(e.target.value)}
                  placeholder="Optional"
                  className="w-28 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-medium text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                />
                <datalist id="scanner-plot-list">
                  {plots.map((p) => (
                    <option key={p.id} value={p.name} />
                  ))}
                </datalist>
              </label>
            </div>
          </div>

          {calibrationNotes.length > 0 && engine === 'gemini' && (
            <p className="mb-3 text-xs text-[var(--ink-muted)] tabular-nums">
              Calibrated with {calibrationNotes.length} field verification{calibrationNotes.length === 1 ? '' : 's'}
            </p>
          )}

          {!hasGeminiKey && engine === 'gemini' && (
            <p className="mb-4 rounded-lg border border-[var(--border)] bg-[var(--amber-soft)] px-3.5 py-2 text-xs text-[var(--amber)]">
              Live Gemini Vision requires a configured server. Reference examples are educational and are not a diagnosis.
            </p>
          )}

          {/* Camera Feed or Multi-Photo Slots / Dropzone */}
          {LOCAL_PREVIEW ? (
            <div role="note" className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-10 text-center">
              <p className="text-lg font-semibold text-[var(--ink)]">Photo diagnosis is disabled in this preview</p>
              <p className="mt-2 text-sm text-[var(--ink-muted)]">Use the crop reference library for educational examples. No photo is uploaded or classified. Consult an agronomist before treating crops.</p>
            </div>
          ) : cameraOpen ? (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={captureFromCamera}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  {strings.capturePhoto}
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors"
                >
                  {strings.cancelCamera}
                </button>
              </div>
            </div>
          ) : attachedPhotos.length > 0 ? (
            <div className="space-y-5">
              {/* 3-slot Multi-Photo Angle Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {DEFAULT_SLOT_LABELS.map((label, idx) => {
                  const slot = photos[idx];
                  return (
                    <div
                      key={label}
                      className="flex flex-col rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-2"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-1 px-0.5">
                        <span className="text-[11px] font-semibold text-[var(--ink-muted)] truncate">
                          {label}
                        </span>
                        {slot && (
                          <button
                            type="button"
                            onClick={() => removeSlot(idx)}
                            aria-label={`Remove ${label} photo`}
                            className="rounded p-0.5 text-[var(--ink-muted)] hover:bg-[var(--crimson-soft)] hover:text-[var(--crimson)]"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      {slot ? (
                        <button
                          type="button"
                          onClick={() => triggerFilePickerForSlot(idx)}
                          className="group relative aspect-[4/3] w-full overflow-hidden rounded-md bg-[var(--surface-muted)]"
                        >
                          <img
                            src={slot.previewUrl}
                            alt={`${label} preview`}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                            Replace
                          </span>
                        </button>
                      ) : (
                        <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-[var(--border)] bg-[var(--surface)] px-2 text-center">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => triggerFilePickerForSlot(idx)}
                              aria-label={`Upload ${label}`}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--accent)]"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              Add
                            </button>
                            <button
                              type="button"
                              onClick={() => void openCamera(idx)}
                              aria-label={`Capture ${label} with camera`}
                              className="inline-flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--canvas)] p-1.5 text-[var(--ink)] hover:border-[var(--accent)]"
                            >
                              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          <span className="text-[11px] text-[var(--ink-muted)]">Optional angle</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <p className="text-center text-xs text-[var(--ink-muted)]">
                {attachedPhotos.length} of 3 angles attached · Adding the leaf underside helps spot mildew, rust, and spider mites.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void analyzeImage()}
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-65 transition-colors whitespace-nowrap"
                >
                  {loading && (
                    <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin-smooth" />
                  )}
                  {loading ? strings.analyzingBtn : strings.analyzeBtn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhotos([null, null, null]);
                    setCurrentResult(null);
                  }}
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Clear Photos
                </button>
              </div>
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setDragActive(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const files = Array.from(e.dataTransfer.files || []).slice(0, 3);
                files.forEach((f, i) => assignFileToSlot(f, i));
              }}
              className={`flex flex-1 flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 text-center transition-colors ${
                dragActive
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] bg-[var(--canvas)]'
              }`}
            >
              <Upload className="h-8 w-8 text-[var(--accent)]" aria-hidden="true" />
              <p className="mt-3 text-base font-semibold text-[var(--ink)]">
                {strings.uploadPrompt}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                Attach up to 3 angles: upper leaf, underside, and stem or field context.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => triggerFilePickerForSlot(0)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Browse Files
                </button>
                <button
                  type="button"
                  onClick={() => void openCamera(0)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors whitespace-nowrap"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  {strings.openCamera}
                </button>
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              assignFileToSlot(e.target.files?.[0], pendingSlotRef.current ?? undefined);
              pendingSlotRef.current = null;
              e.target.value = '';
            }}
          />

          {error && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--crimson)]/30 bg-[var(--crimson-soft)] px-4 py-3 text-sm text-[var(--crimson)]" role="alert">
              <span>{error}</span>
              {attachedPhotos.length > 0 && engine === 'gemini' && (
                <button
                  type="button"
                  onClick={() => void analyzeImage('reference')}
                  className="rounded-md bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] border border-[var(--border)] hover:bg-[var(--surface-muted)] whitespace-nowrap shrink-0"
                >
                  {strings.switchReferenceBtn}
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Diagnostic Report Output */}
      {currentResult && (
        <div ref={resultRef}>
          <DiagnosisReport
            diagnosis={currentResult}
            strings={strings}
            outputLanguage={outputLang}
            calibrationNotes={calibrationNotes}
            plots={plots}
            canSaveNotes={isSavedScan(currentResult)}
            onSubmitFeedback={onSubmitFeedback}
            onAddTasks={onAddTasks}
            onSaveNotes={
              isSavedScan(currentResult)
                ? async (fName, fNote) => {
                    await onUpdateScanNotes(currentResult, fName, fNote);
                    setCurrentResult({ ...currentResult, fieldName: fName, fieldNote: fNote });
                  }
                : undefined
            }
          />
        </div>
      )}
    </div>
  );
}
