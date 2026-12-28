import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
import type { FeedbackRecord, SavedScan } from '../types';
import type { UIStrings } from '../data/i18n';

interface DashboardViewProps {
  scans: SavedScan[];
  feedbackRecords: FeedbackRecord[];
  strings: UIStrings;
  onDeleteFeedback: (record: FeedbackRecord) => Promise<void>;
  onGoToScan: () => void;
  onGoToHistory: () => void;
}

const SEVERITY_COLORS: Record<string, string> = {
  none: '#1e6b34',
  low: '#65a30d',
  moderate: '#d97706',
  high: '#ea580c',
  critical: '#b91c1c',
};

export default function DashboardView({
  scans,
  feedbackRecords,
  strings,
  onDeleteFeedback,
  onGoToScan,
  onGoToHistory,
}: DashboardViewProps) {
  const accurateCount = feedbackRecords.filter((f) => f.verdict === 'accurate').length;
  const correctedCount = feedbackRecords.filter((f) => f.verdict === 'corrected').length;
  const stats = useMemo(() => {
    const total = scans.length;
    const healthy = scans.filter((s) => s.isHealthy).length;
    const highRisk = scans.filter((s) => s.severity === 'high' || s.severity === 'critical').length;
    const crops = new Set(scans.map((s) => s.crop)).size;
    const healthyRate = total > 0 ? Math.round((healthy / total) * 100) : 0;

    const cropMap = new Map<string, { crop: string; healthy: number; issues: number }>();
    scans.forEach((s) => {
      const existing = cropMap.get(s.crop) ?? { crop: s.crop, healthy: 0, issues: 0 };
      if (s.isHealthy) existing.healthy += 1;
      else existing.issues += 1;
      cropMap.set(s.crop, existing);
    });
    const byCrop = Array.from(cropMap.values()).sort(
      (a, b) => b.healthy + b.issues - (a.healthy + a.issues)
    );

    const severityCounts = new Map<string, number>();
    scans.forEach((s) => {
      severityCounts.set(s.severity, (severityCounts.get(s.severity) ?? 0) + 1);
    });
    const severityData = (['none', 'low', 'moderate', 'high', 'critical'] as const)
      .filter((sev) => (severityCounts.get(sev) ?? 0) > 0)
      .map((sev) => ({
        name: strings.severityLabels[sev],
        key: sev,
        value: severityCounts.get(sev) ?? 0,
      }));

    const alerts = scans
      .filter((s) => s.severity === 'high' || s.severity === 'critical')
      .slice(0, 6);

    return { total, healthy, highRisk, crops, healthyRate, byCrop, severityData, alerts };
  }, [scans, strings]);

  if (scans.length === 0) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-[var(--ink)]">{strings.dashboardTitle}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[var(--ink-muted)]">
          Complete your first crop leaf scan to unlock farm health metrics, severity breakdowns, and alert history.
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
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
            {strings.dashboardTitle}
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">{strings.dashboardSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={onGoToScan}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap"
        >
          New Scan
        </button>
      </div>

      {/* 4-column full-width KPI strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-medium text-[var(--ink-muted)]">{strings.totalScans}</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[var(--ink)] tabular-nums">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-medium text-[var(--ink-muted)]">{strings.healthyRate}</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[var(--accent)] tabular-nums">
            {stats.healthyRate}%
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-medium text-[var(--ink-muted)]">{strings.highRiskCount}</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[var(--crimson)] tabular-nums">
            {stats.highRisk}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-medium text-[var(--ink-muted)]">{strings.cropsMonitored}</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[var(--ink)] tabular-nums">
            {stats.crops}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="text-base font-bold text-[var(--ink)]">Scans by Crop</h2>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            Healthy leaves vs detected issues across monitored crops
          </p>
          <div className="mt-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.byCrop} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <XAxis dataKey="crop" tick={{ fontSize: 12, fill: 'var(--chart-tick)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: 'var(--chart-tick)' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
                <Bar dataKey="healthy" name="Healthy" stackId="a" fill="#1e6b34" radius={[0, 0, 0, 0]} />
                <Bar dataKey="issues" name="Issues" stackId="a" fill="#d97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="text-base font-bold text-[var(--ink)]">Severity Distribution</h2>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            Share of saved scans by severity classification
          </p>
          <div className="mt-5 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats.severityData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={2}
                >
                  {stats.severityData.map((entry) => (
                    <Cell
                      key={entry.key}
                      fill={SEVERITY_COLORS[entry.key] || '#4b5d4e'}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-[var(--ink-muted)]">
            {stats.severityData.map((entry) => (
              <span key={entry.key} className="inline-flex items-center gap-1.5 tabular-nums">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: SEVERITY_COLORS[entry.key] }}
                />
                {entry.name} ({entry.value})
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* High Priority Alerts Table */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-bold text-[var(--ink)]">High-Priority Field Alerts</h2>
          <button
            type="button"
            onClick={onGoToHistory}
            className="text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
          >
            View All Scans
          </button>
        </div>

        {stats.alerts.length === 0 ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-[var(--accent)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>No high or critical alerts in your saved scans.</span>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs font-semibold text-[var(--ink-muted)]">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Crop</th>
                  <th className="py-2.5 pr-4">Disease</th>
                  <th className="py-2.5 pr-4">Severity</th>
                  <th className="py-2.5 text-right">Confidence</th>
                </tr>
              </thead>
              <tbody>
                {stats.alerts.map((alert) => (
                  <tr
                    key={alert.id}
                    className="border-b border-[var(--border)] last:border-b-0"
                  >
                    <td className="py-2.5 pr-4 font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                      {new Date(alert.createdAtMs).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-[var(--ink)]">{alert.crop}</td>
                    <td className="py-2.5 pr-4 text-[var(--ink)]">{alert.disease}</td>
                    <td className="py-2.5 pr-4">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--crimson)]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {strings.severityLabels[alert.severity]}
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums">
                      {alert.confidence.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
