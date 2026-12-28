import { LOCAL_PREVIEW } from '../lib/preview';
import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  Leaf,
  Printer,
  Send,
  Share2,
  ShieldCheck,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  X,
} from 'lucide-react';
import { CROP_DISEASE_LIBRARY, UNIQUE_CROPS } from '../data/cropLibrary';
import { buildScanShareText } from '../lib/export';
import type {
  CalibrationNote,
  ChatMessage,
  DiagnosisResult,
  FarmPlot,
  SavedScan,
  TaskCategory,
} from '../types';
import type { SupportedLanguage, UIStrings } from '../data/i18n';

interface FeedbackSubmission {
  predictedCrop: string;
  predictedDisease: string;
  confirmedCrop: string;
  confirmedDisease: string;
  verdict: 'accurate' | 'corrected';
  growthStage: string;
  symptomNote: string;
}

export interface ActionPlanTaskDraft {
  plotName: string;
  disease: string;
  title: string;
  category: TaskCategory;
  dueDate: string;
  notes: string;
}

interface DiagnosisReportProps {
  diagnosis: DiagnosisResult | SavedScan;
  strings: UIStrings;
  outputLanguage: SupportedLanguage;
  calibrationNotes?: CalibrationNote[];
  plots?: FarmPlot[];
  canSaveNotes?: boolean;
  onSaveNotes?: (fieldName: string, fieldNote: string) => Promise<void>;
  onSubmitFeedback?: (input: FeedbackSubmission) => Promise<void>;
  onAddTasks?: (tasks: ActionPlanTaskDraft[]) => Promise<void>;
  onClose?: () => void;
}

type TreatmentTab = 'organic' | 'chemical' | 'prevention';

const SPEECH_LOCALES: Record<SupportedLanguage, string> = {
  en: 'en-US',
  sw: 'sw-KE',
  es: 'es-ES',
  fr: 'fr-FR',
  hi: 'hi-IN',
};

function addDaysISO(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export default function DiagnosisReport({
  diagnosis,
  strings,
  outputLanguage,
  calibrationNotes = [],
  plots = [],
  canSaveNotes = false,
  onSaveNotes,
  onSubmitFeedback,
  onAddTasks,
  onClose,
}: DiagnosisReportProps) {
  const [activeTab, setActiveTab] = useState<TreatmentTab>('organic');
  const [fieldName, setFieldName] = useState('fieldName' in diagnosis ? diagnosis.fieldName : '');
  const [fieldNote, setFieldNote] = useState('fieldNote' in diagnosis ? diagnosis.fieldNote : '');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);

  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [addingPlan, setAddingPlan] = useState(false);
  const [planAddedCount, setPlanAddedCount] = useState(0);

  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackDone, setFeedbackDone] = useState<'accurate' | 'corrected' | null>(null);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [confirmedCrop, setConfirmedCrop] = useState(diagnosis.crop);
  const [confirmedDisease, setConfirmedDisease] = useState('');
  const [growthStage, setGrowthStage] = useState('');
  const [symptomNote, setSymptomNote] = useState('');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const severityColor =
    diagnosis.severity === 'critical' || diagnosis.severity === 'high'
      ? 'text-[var(--crimson)]'
      : diagnosis.severity === 'moderate' || diagnosis.severity === 'low'
        ? 'text-[var(--amber)]'
        : 'text-[var(--accent)]';

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const canWebShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleToggleSpeak = () => {
    if (!canSpeak) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }

    const spokenText = [
      `${diagnosis.crop}. ${diagnosis.disease}.`,
      `Severity: ${strings.severityLabels[diagnosis.severity]}.`,
      diagnosis.summary,
      `Immediate action: ${diagnosis.advice}`,
      diagnosis.organicTreatment[0] ? `Organic option: ${diagnosis.organicTreatment[0]}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.lang = SPEECH_LOCALES[outputLanguage] ?? 'en-US';
    utterance.rate = 0.96;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleCopySummary = async () => {
    const text = buildScanShareText(diagnosis);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure quietly
    }
  };

  const handleShareSummary = async () => {
    const text = buildScanShareText(diagnosis);
    if (canWebShare) {
      try {
        await navigator.share({
          title: `CropMind AI — ${diagnosis.crop}: ${diagnosis.disease}`,
          text,
        });
        return;
      } catch {
        // User cancelled or share failed; fall back to copy
      }
    }
    await handleCopySummary();
  };

  const handleAddToActionPlan = async () => {
    if (!onAddTasks || addingPlan || planAddedCount > 0) return;
    setAddingPlan(true);
    try {
      const targetPlot = fieldName.trim();
      const drafts: ActionPlanTaskDraft[] = [];

      if (diagnosis.organicTreatment.length > 0) {
        drafts.push({
          plotName: targetPlot,
          disease: diagnosis.disease,
          title: diagnosis.organicTreatment[0].slice(0, 190),
          category: 'organic',
          dueDate: addDaysISO(0),
          notes: `From ${diagnosis.crop} diagnosis (${diagnosis.severity})`,
        });
      }
      if (!diagnosis.isHealthy && diagnosis.chemicalTreatment.length > 0) {
        drafts.push({
          plotName: targetPlot,
          disease: diagnosis.disease,
          title: diagnosis.chemicalTreatment[0].slice(0, 190),
          category: 'chemical',
          dueDate: addDaysISO(1),
          notes: 'Verify official product label rate before applying.',
        });
      }
      drafts.push({
        plotName: targetPlot,
        disease: diagnosis.disease,
        title: `Re-scout ${diagnosis.crop}${targetPlot ? ` in ${targetPlot}` : ''} for symptom spread`,
        category: 'scouting',
        dueDate: addDaysISO(diagnosis.isHealthy ? 14 : 7),
        notes: 'Compare upper and lower leaf surfaces.',
      });

      await onAddTasks(drafts);
      setPlanAddedCount(drafts.length);
    } finally {
      setAddingPlan(false);
    }
  };

  const treatmentItems =
    activeTab === 'organic'
      ? diagnosis.organicTreatment
      : activeTab === 'chemical'
        ? diagnosis.chemicalTreatment
        : diagnosis.preventionTips;

  const handleSaveNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveNotes) return;
    setSavingNote(true);
    setNoteSaved(false);
    try {
      await onSaveNotes(fieldName.trim(), fieldNote.trim());
      setNoteSaved(true);
      setTimeout(() => setNoteSaved(false), 2500);
    } finally {
      setSavingNote(false);
    }
  };

  const handleQuickConfirm = async () => {
    if (!onSubmitFeedback || feedbackBusy) return;
    setFeedbackBusy(true);
    try {
      await onSubmitFeedback({
        predictedCrop: diagnosis.crop,
        predictedDisease: diagnosis.disease,
        confirmedCrop: diagnosis.crop,
        confirmedDisease: diagnosis.disease,
        verdict: 'accurate',
        growthStage,
        symptomNote: '',
      });
      setFeedbackDone('accurate');
      setFeedbackOpen(false);
    } finally {
      setFeedbackBusy(false);
    }
  };

  const handleCorrectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitFeedback || feedbackBusy || !confirmedDisease.trim()) return;
    setFeedbackBusy(true);
    try {
      await onSubmitFeedback({
        predictedCrop: diagnosis.crop,
        predictedDisease: diagnosis.disease,
        confirmedCrop: confirmedCrop.trim() || diagnosis.crop,
        confirmedDisease: confirmedDisease.trim(),
        verdict: 'corrected',
        growthStage,
        symptomNote: symptomNote.trim(),
      });
      setFeedbackDone('corrected');
      setFeedbackOpen(false);
    } finally {
      setFeedbackBusy(false);
    }
  };

  const cropDiseaseOptions = CROP_DISEASE_LIBRARY.filter(
    (entry) => entry.crop.toLowerCase() === confirmedCrop.trim().toLowerCase()
  );

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || chatLoading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(nextMessages);
    setQuestion('');
    setChatError(null);
    setChatLoading(true);

    try {
      if (LOCAL_PREVIEW) throw new Error('Live agronomy chat is disabled in this preview.');
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: outputLanguage,
          calibrationContext: calibrationNotes.slice(0, 10),
          scanContext: {
            crop: diagnosis.crop,
            disease: diagnosis.disease,
            scientificName: diagnosis.scientificName,
            severity: diagnosis.severity,
            confidence: diagnosis.confidence,
            summary: diagnosis.summary,
            advice: diagnosis.advice,
          },
          messages: nextMessages,
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.reply) {
        setChatError(data?.detail || 'Could not retrieve an answer right now.');
        return;
      }

      setMessages([...nextMessages, { role: 'assistant', text: data.reply }]);
    } catch {
      setChatError('Unable to connect to the agronomy Q&A service.');
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="text-xs font-medium text-[var(--ink-muted)]">
            {strings.resultHeading}
            <span className="mx-2" aria-hidden="true">·</span>
            {diagnosis.crop}
            <span className="mx-2" aria-hidden="true">·</span>
            {diagnosis.engine === 'gemini' ? 'Gemini Vision AI' : 'PlantVillage Reference'}
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--ink)]">
            {diagnosis.disease}
          </h2>
          {diagnosis.scientificName && (
            <p className="mt-0.5 text-sm italic text-[var(--ink-muted)]">
              {diagnosis.scientificName}
            </p>
          )}
        </div>

        <div className="flex items-center gap-5">
          <div className="text-right">
            <div className={`flex items-center justify-end gap-1.5 text-sm font-semibold ${severityColor}`}>
              {diagnosis.isHealthy ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{strings.severityLabels[diagnosis.severity]}</span>
            </div>
            <p className="mt-0.5 font-mono text-xs text-[var(--ink-muted)] tabular-nums">
              {diagnosis.confidence.toFixed(1)}% confidence
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report"
              className="no-print rounded-lg p-2 text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Report Action Toolbar: Listen, PDF Print, Copy/Share, Add to Action Plan */}
      <div className="no-print mt-4 flex flex-wrap items-center gap-2">
        {canSpeak && (
          <button
            type="button"
            onClick={handleToggleSpeak}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
          >
            {speaking ? (
              <>
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Stop Audio
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Listen
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Print / Save PDF
        </button>

        <button
          type="button"
          onClick={() => void handleCopySummary()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy Summary
            </>
          )}
        </button>

        {canWebShare && (
          <button
            type="button"
            onClick={() => void handleShareSummary()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            Share
          </button>
        )}

        {onAddTasks && (
          <button
            type="button"
            disabled={addingPlan || planAddedCount > 0}
            onClick={() => void handleAddToActionPlan()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-75 transition-colors whitespace-nowrap"
          >
            {planAddedCount > 0 ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Added {planAddedCount} Tasks to Plan
              </>
            ) : (
              <>
                <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Add to Action Plan
              </>
            )}
          </button>
        )}
      </div>

      {/* Diagnostic summary and primary advice */}
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ink)]">Symptom Assessment</h3>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{diagnosis.summary}</p>
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-4">
          <h3 className="text-sm font-semibold text-[var(--ink)]">Immediate Action</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink)]">{diagnosis.advice}</p>
        </div>
      </div>

      {diagnosis.imageQualityNote && (
        <p className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--amber-soft)] px-3.5 py-2 text-xs text-[var(--amber)]">
          Photo tip: {diagnosis.imageQualityNote}
        </p>
      )}

      {diagnosis.engine === 'reference' && (
        <p className="mt-4 text-xs text-[var(--ink-muted)]">
          Showing an offline PlantVillage reference match. Switch to Gemini Vision AI for visual leaf analysis.
        </p>
      )}

      {/* Structured treatment plan tabs */}
      <div className="mt-8 border-t border-[var(--border)] pt-6">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--surface-muted)] p-1 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('organic')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'organic'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
            {strings.organicTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('chemical')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'chemical'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            {strings.chemicalTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('prevention')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'prevention'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {strings.preventionTab}
          </button>
        </div>

        <ul className="mt-4 space-y-2.5 text-sm text-[var(--ink)]">
          {treatmentItems.length > 0 ? (
            treatmentItems.map((step, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="mt-0.5 font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))
          ) : (
            <li className="text-[var(--ink-muted)]">No specific steps recorded for this category.</li>
          )}
        </ul>
      </div>

      {/* Possible alternatives */}
      {'possibleAlternatives' in diagnosis &&
        diagnosis.possibleAlternatives &&
        diagnosis.possibleAlternatives.length > 0 && (
          <div className="mt-6 border-t border-[var(--border)] pt-5">
            <h3 className="text-sm font-semibold text-[var(--ink)]">{strings.alternativesHeading}</h3>
            <div className="mt-2.5 space-y-2">
              {diagnosis.possibleAlternatives.map((alt, i) => (
                <div key={i} className="text-sm">
                  <span className="font-medium text-[var(--ink)]">{alt.name}</span>
                  {alt.reason && (
                    <span className="text-[var(--ink-muted)]"> — {alt.reason}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Optional field note editor for saved scans */}
      {canSaveNotes && onSaveNotes && (
        <form onSubmit={handleSaveNotes} className="no-print mt-8 border-t border-[var(--border)] pt-6">
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="field-name" className="block text-xs font-medium text-[var(--ink-muted)]">
                {strings.fieldLabel}
              </label>
              <input
                id="field-name"
                type="text"
                list="report-plot-options"
                maxLength={80}
                value={fieldName}
                onChange={(e) => setFieldName(e.target.value)}
                placeholder="e.g. North Plot B"
                className="mt-1.5 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
              <datalist id="report-plot-options">
                {plots.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="field-note" className="block text-xs font-medium text-[var(--ink-muted)]">
                {strings.noteLabel}
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="field-note"
                  type="text"
                  maxLength={500}
                  value={fieldNote}
                  onChange={(e) => setFieldNote(e.target.value)}
                  placeholder="Observed after heavy rain; spraying scheduled tomorrow morning"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingNote}
                  className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  {noteSaved ? strings.savedNotice : strings.saveNoteBtn}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Farmer Verification / Human-in-the-Loop Feedback */}
      {onSubmitFeedback && (
        <div className="no-print mt-8 border-t border-[var(--border)] pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--ink)]">
                Verify this diagnosis
              </h3>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                Confirmed results and corrections calibrate future scans and Q&amp;A for your fields.
              </p>
            </div>

            {feedbackDone ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {feedbackDone === 'accurate'
                  ? 'Confirmed accurate and saved'
                  : 'Correction saved for future scans'}
              </span>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={feedbackBusy}
                  onClick={() => void handleQuickConfirm()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Accurate
                </button>
                <button
                  type="button"
                  disabled={feedbackBusy}
                  onClick={() => {
                    setConfirmedCrop(diagnosis.crop);
                    setFeedbackOpen((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--amber)] hover:text-[var(--amber)] disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Correct Diagnosis
                </button>
              </div>
            )}
          </div>

          {feedbackOpen && !feedbackDone && (
            <form
              onSubmit={handleCorrectionSubmit}
              className="mt-4 grid gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-4 md:grid-cols-4"
            >
              <div>
                <label className="block text-xs font-medium text-[var(--ink-muted)]">
                  Confirmed Crop
                </label>
                <select
                  value={UNIQUE_CROPS.includes(confirmedCrop) ? confirmedCrop : ''}
                  onChange={(e) => {
                    if (e.target.value) setConfirmedCrop(e.target.value);
                  }}
                  className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="">Other / Custom</option>
                  {UNIQUE_CROPS.map((crop) => (
                    <option key={crop} value={crop}>
                      {crop}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ink-muted)]">
                  Actual Condition
                </label>
                <input
                  type="text"
                  list="crop-condition-options"
                  required
                  maxLength={160}
                  value={confirmedDisease}
                  onChange={(e) => setConfirmedDisease(e.target.value)}
                  placeholder="e.g. Septoria Leaf Spot"
                  className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                />
                <datalist id="crop-condition-options">
                  {cropDiseaseOptions.map((opt) => (
                    <option key={opt.id} value={opt.name} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ink-muted)]">
                  Growth Stage
                </label>
                <select
                  value={growthStage}
                  onChange={(e) => setGrowthStage(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="">Unspecified</option>
                  <option value="Seedling">Seedling</option>
                  <option value="Vegetative">Vegetative</option>
                  <option value="Flowering">Flowering</option>
                  <option value="Fruiting">Fruiting</option>
                  <option value="Harvest">Harvest</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ink-muted)]">
                  Key Clue (optional)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={symptomNote}
                  onChange={(e) => setSymptomNote(e.target.value)}
                  placeholder="Gray centers, no bullseye rings"
                  className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="md:col-span-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFeedbackOpen(false)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={feedbackBusy || !confirmedDisease.trim()}
                  className="rounded-lg bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
                >
                  Save Correction
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Follow-up Agronomy Q&A */}
      <div className="no-print mt-8 border-t border-[var(--border)] pt-6">
        <h3 className="text-sm font-semibold text-[var(--ink)]">{strings.askTitle}</h3>

        {messages.length > 0 && (
          <div className="mt-4 max-h-72 space-y-3 overflow-y-auto pr-1">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`rounded-lg px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'ml-auto max-w-[85%] bg-[var(--accent)] text-white'
                    : 'mr-auto max-w-[90%] border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--ink)]'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.text}</div>
              </div>
            ))}
            {chatLoading && (
              <div className="mr-auto w-fit rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2.5 text-xs text-[var(--ink-muted)]">
                Thinking...
              </div>
            )}
          </div>
        )}

        {chatError && (
          <p className="mt-3 text-xs text-[var(--crimson)]" role="alert">
            {chatError}
          </p>
        )}

        <form onSubmit={handleAskQuestion} className="mt-3 flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={strings.askPlaceholder}
            maxLength={1000}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={chatLoading || !question.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {strings.askSend}
          </button>
        </form>
      </div>
    </section>
  );
}
