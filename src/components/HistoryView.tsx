import React, { useMemo, useState } from 'react';
import { Search, Trash2, AlertTriangle, CheckCircle2, Download } from 'lucide-react';
import DiagnosisReport, { type ActionPlanTaskDraft } from './DiagnosisReport';
import { exportScansToCSV } from '../lib/export';
import type { CalibrationNote, FarmPlot, SavedScan } from '../types';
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

interface HistoryViewProps {
  scans: SavedScan[];
  loading: boolean;
  strings: UIStrings;
  outputLang: SupportedLanguage;
  calibrationNotes: CalibrationNote[];
  plots: FarmPlot[];
  hasLocalScans: boolean;
  onDeleteScan: (scan: SavedScan) => Promise<void>;
  onUpdateScanNotes: (scan: SavedScan, fieldName: string, fieldNote: string) => Promise<void>;
  onSubmitFeedback: (input: FeedbackSubmission) => Promise<void>;
  onAddTasks: (tasks: ActionPlanTaskDraft[]) => Promise<void>;
  onClearLocal: () => void;
  onGoToScan: () => void;
}

export default function HistoryView({
  scans,
  loading,
  strings,
  outputLang,
  calibrationNotes,
  plots,
  hasLocalScans,
  onDeleteScan,
  onUpdateScanNotes,
  onSubmitFeedback,
  onAddTasks,
  onClearLocal,
  onGoToScan,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'healthy' | 'alerts'>('all');
  const [plotFilter, setPlotFilter] = useState('all');
  const [selectedScanId, setSelectedScanId] = useState<string | null>(null);

  const availablePlotNames = useMemo(() => {
    const names = new Set<string>();
    plots.forEach((p) => {
      if (p.name.trim()) names.add(p.name.trim());
    });
    scans.forEach((s) => {
      if (s.fieldName.trim()) names.add(s.fieldName.trim());
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [plots, scans]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scans.filter((scan) => {
      if (statusFilter === 'healthy' && !scan.isHealthy) return false;
      if (statusFilter === 'alerts' && scan.isHealthy) return false;
      if (
        plotFilter !== 'all' &&
        scan.fieldName.trim().toLowerCase() !== plotFilter.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        scan.crop.toLowerCase().includes(q) ||
        scan.disease.toLowerCase().includes(q) ||
        scan.fieldName.toLowerCase().includes(q) ||
        scan.fieldNote.toLowerCase().includes(q)
      );
    });
  }, [scans, search, statusFilter, plotFilter]);

  const activeScan = useMemo(
    () => scans.find((s) => s.id === selectedScanId) ?? null,
    [scans, selectedScanId]
  );

  if (loading) {
    return (
      <div className="space-y-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-20 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (scans.length === 0) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-6 py-16 text-center">
        <h2 className="text-xl font-bold text-[var(--ink)]">{strings.historyEmptyTitle}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[var(--ink-muted)]">
          {strings.historyEmptyDesc}
        </p>
        <button
          type="button"
          onClick={onGoToScan}
          className="mt-6 rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors"
        >
          {strings.firstScanCta}
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
            {strings.historyTitle}
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)] tabular-nums">
            {filtered.length} of {scans.length} saved scan{scans.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search plot, crop, disease..."
              className="w-52 rounded-lg border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          {availablePlotNames.length > 0 && (
            <select
              value={plotFilter}
              onChange={(e) => setPlotFilter(e.target.value)}
              aria-label="Filter by plot"
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="all">All Plots</option>
              {availablePlotNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center rounded-lg bg-[var(--surface-muted)] p-1">
            {(['all', 'healthy', 'alerts'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {tab === 'all' ? 'All' : tab === 'healthy' ? strings.healthyLabel : strings.issueLabel}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => exportScansToCSV(filtered)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </button>

          {hasLocalScans && (
            <button
              type="button"
              onClick={onClearLocal}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--crimson)] transition-colors whitespace-nowrap shrink-0"
            >
              {strings.clearLocalBtn}
            </button>
          )}
        </div>
      </div>

      {activeScan && (
        <DiagnosisReport
          diagnosis={activeScan}
          strings={strings}
          outputLanguage={outputLang}
          calibrationNotes={calibrationNotes}
          plots={plots}
          canSaveNotes
          onSaveNotes={(fName, fNote) => onUpdateScanNotes(activeScan, fName, fNote)}
          onSubmitFeedback={onSubmitFeedback}
          onAddTasks={onAddTasks}
          onClose={() => setSelectedScanId(null)}
        />
      )}

      <div className="no-print overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold text-[var(--ink-muted)]">
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Crop</th>
              <th className="px-4 py-3">Condition</th>
              <th className="px-4 py-3">Severity</th>
              <th className="px-4 py-3 text-right">Confidence</th>
              <th className="px-4 py-3">Plot / Storage</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((scan) => {
              const severityClass =
                scan.severity === 'critical' || scan.severity === 'high'
                  ? 'text-[var(--crimson)]'
                  : scan.severity === 'moderate' || scan.severity === 'low'
                    ? 'text-[var(--amber)]'
                    : 'text-[var(--accent)]';

              return (
                <tr
                  key={scan.id}
                  onClick={() => setSelectedScanId(scan.id)}
                  className={`cursor-pointer border-b border-[var(--border)] last:border-b-0 transition-colors hover:bg-[var(--canvas)] ${
                    selectedScanId === scan.id ? 'bg-[var(--accent-soft)]/50' : ''
                  }`}
                >
                  <td className="px-4 py-3 font-mono text-xs text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
                    {new Date(scan.createdAtMs).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </td>
                  <td className="px-4 py-3 font-medium text-[var(--ink)] whitespace-nowrap">
                    {scan.crop}
                  </td>
                  <td className="px-4 py-3 text-[var(--ink)]">{scan.disease}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${severityClass}`}>
                      {scan.isHealthy ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      {strings.severityLabels[scan.severity]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-[var(--ink)] tabular-nums whitespace-nowrap">
                    {scan.confidence.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--ink-muted)] whitespace-nowrap">
                    {scan.fieldName ? `${scan.fieldName} · ` : ''}
                    {scan.source === 'cloud' ? 'Cloud' : 'Local'}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onDeleteScan(scan);
                        if (selectedScanId === scan.id) setSelectedScanId(null);
                      }}
                      aria-label={`${strings.deleteScan} ${scan.disease}`}
                      className="inline-flex items-center gap-1 rounded-md p-1.5 text-xs text-[var(--ink-muted)] hover:bg-[var(--crimson-soft)] hover:text-[var(--crimson)] transition-colors"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-[var(--ink-muted)]">
                  No scans match your current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
