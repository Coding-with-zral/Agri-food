import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Edit3,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import FieldUtilities from './FieldUtilities';
import { UNIQUE_CROPS } from '../data/cropLibrary';
import type { AreaUnit, FarmPlot, SavedScan, TaskCategory, TreatmentTask } from '../types';

export interface PlotInput {
  name: string;
  crop: string;
  areaSize: number;
  areaUnit: AreaUnit;
  plantingDate: string;
  notes: string;
}

export interface TaskInput {
  plotName: string;
  disease: string;
  title: string;
  category: TaskCategory;
  dueDate: string;
  notes: string;
}

interface PlotsAndPlanViewProps {
  plots: FarmPlot[];
  tasks: TreatmentTask[];
  scans: SavedScan[];
  onSavePlot: (input: PlotInput, existing?: FarmPlot) => Promise<void>;
  onDeletePlot: (plot: FarmPlot) => Promise<void>;
  onAddTask: (input: TaskInput) => Promise<void>;
  onToggleTask: (task: TreatmentTask) => Promise<void>;
  onDeleteTask: (task: TreatmentTask) => Promise<void>;
  onGoToScan: () => void;
}

const CATEGORY_LABELS: Record<TaskCategory, string> = {
  organic: 'Organic',
  chemical: 'Chemical',
  scouting: 'Scouting',
  pruning: 'Pruning',
};

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function PlotsAndPlanView({
  plots,
  tasks,
  scans,
  onSavePlot,
  onDeletePlot,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onGoToScan,
}: PlotsAndPlanViewProps) {
  // Plot form state
  const [editingPlot, setEditingPlot] = useState<FarmPlot | null>(null);
  const [plotFormOpen, setPlotFormOpen] = useState(false);
  const [plotName, setPlotName] = useState('');
  const [plotCrop, setPlotCrop] = useState(UNIQUE_CROPS[0] || 'Tomato');
  const [plotArea, setPlotArea] = useState('1');
  const [plotUnit, setPlotUnit] = useState<AreaUnit>('acres');
  const [plotDate, setPlotDate] = useState('');
  const [plotNotes, setPlotNotes] = useState('');
  const [plotSaving, setPlotSaving] = useState(false);
  const [selectedPlotName, setSelectedPlotName] = useState<string | null>(null);

  // Task form state
  const [taskFilter, setTaskFilter] = useState<'pending' | 'overdue' | 'done' | 'all'>('pending');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPlot, setTaskPlot] = useState('');
  const [taskDisease, setTaskDisease] = useState('');
  const [taskCategory, setTaskCategory] = useState<TaskCategory>('scouting');
  const [taskDue, setTaskDue] = useState(todayISO());
  const [taskNotes, setTaskNotes] = useState('');
  const [taskSaving, setTaskSaving] = useState(false);

  const today = todayISO();

  const openNewPlotForm = () => {
    setEditingPlot(null);
    setPlotName('');
    setPlotCrop(UNIQUE_CROPS[0] || 'Tomato');
    setPlotArea('1');
    setPlotUnit('acres');
    setPlotDate('');
    setPlotNotes('');
    setPlotFormOpen(true);
  };

  const openEditPlotForm = (plot: FarmPlot) => {
    setEditingPlot(plot);
    setPlotName(plot.name);
    setPlotCrop(plot.crop);
    setPlotArea(String(plot.areaSize || ''));
    setPlotUnit(plot.areaUnit);
    setPlotDate(plot.plantingDate);
    setPlotNotes(plot.notes);
    setPlotFormOpen(true);
  };

  const handlePlotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plotName.trim() || plotSaving) return;
    setPlotSaving(true);
    try {
      await onSavePlot(
        {
          name: plotName.trim(),
          crop: plotCrop.trim() || 'Crop',
          areaSize: Math.max(0, Number(plotArea) || 0),
          areaUnit: plotUnit,
          plantingDate: plotDate,
          notes: plotNotes.trim(),
        },
        editingPlot ?? undefined
      );
      setPlotFormOpen(false);
      setEditingPlot(null);
      setSelectedPlotName(plotName.trim());
    } finally {
      setPlotSaving(false);
    }
  };

  const handleTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || taskSaving) return;
    setTaskSaving(true);
    try {
      await onAddTask({
        plotName: taskPlot.trim(),
        disease: taskDisease.trim(),
        title: taskTitle.trim(),
        category: taskCategory,
        dueDate: taskDue,
        notes: taskNotes.trim(),
      });
      setTaskTitle('');
      setTaskDisease('');
      setTaskNotes('');
    } finally {
      setTaskSaving(false);
    }
  };

  const scansByPlot = useMemo(() => {
    const map = new Map<string, SavedScan[]>();
    scans.forEach((scan) => {
      const key = scan.fieldName.trim().toLowerCase();
      if (!key) return;
      const list = map.get(key) ?? [];
      list.push(scan);
      map.set(key, list);
    });
    return map;
  }, [scans]);

  const selectedTimelineScans = useMemo(() => {
    if (!selectedPlotName) return [];
    return scansByPlot.get(selectedPlotName.trim().toLowerCase()) ?? [];
  }, [scansByPlot, selectedPlotName]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const isOverdue = task.status === 'pending' && task.dueDate !== '' && task.dueDate < today;
      if (taskFilter === 'pending') return task.status === 'pending';
      if (taskFilter === 'overdue') return isOverdue;
      if (taskFilter === 'done') return task.status === 'done';
      return true;
    });
  }, [tasks, taskFilter, today]);

  const overdueCount = tasks.filter(
    (t) => t.status === 'pending' && t.dueDate !== '' && t.dueDate < today
  ).length;
  const pendingCount = tasks.filter((t) => t.status === 'pending').length;

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
            Plots &amp; Action Plan
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Organize farm plots, track per-field health timelines, schedule sprays, and plan tank mixes.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewPlotForm}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Plot
        </button>
      </div>

      {/* Add / Edit Plot Form */}
      {plotFormOpen && (
        <form
          onSubmit={handlePlotSubmit}
          className="grid gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 md:grid-cols-3"
        >
          <div className="md:col-span-3 flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h2 className="text-base font-bold text-[var(--ink)]">
              {editingPlot ? `Edit Plot: ${editingPlot.name}` : 'Create Farm Plot'}
            </h2>
            <button
              type="button"
              onClick={() => setPlotFormOpen(false)}
              className="text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              Cancel
            </button>
          </div>

          <label className="block text-xs">
            <span className="font-medium text-[var(--ink-muted)]">Plot Name</span>
            <input
              type="text"
              required
              maxLength={80}
              value={plotName}
              onChange={(e) => setPlotName(e.target.value)}
              placeholder="e.g. North Plot B"
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-[var(--ink-muted)]">Primary Crop</span>
            <input
              type="text"
              required
              list="plot-crop-list"
              maxLength={80}
              value={plotCrop}
              onChange={(e) => setPlotCrop(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
            <datalist id="plot-crop-list">
              {UNIQUE_CROPS.map((crop) => (
                <option key={crop} value={crop} />
              ))}
            </datalist>
          </label>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="block">
              <span className="font-medium text-[var(--ink-muted)]">Area</span>
              <input
                type="number"
                min="0"
                step="0.1"
                value={plotArea}
                onChange={(e) => setPlotArea(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] tabular-nums focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[var(--ink-muted)]">Unit</span>
              <select
                value={plotUnit}
                onChange={(e) => setPlotUnit(e.target.value as AreaUnit)}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="acres">Acres</option>
                <option value="hectares">Hectares</option>
                <option value="sqm">sq m</option>
              </select>
            </label>
          </div>

          <label className="block text-xs">
            <span className="font-medium text-[var(--ink-muted)]">Planting Date</span>
            <input
              type="date"
              value={plotDate}
              onChange={(e) => setPlotDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block text-xs md:col-span-2">
            <span className="font-medium text-[var(--ink-muted)]">Notes (variety, irrigation, soil)</span>
            <input
              type="text"
              maxLength={400}
              value={plotNotes}
              onChange={(e) => setPlotNotes(e.target.value)}
              placeholder="Drip-irrigated Roma tomatoes, raised beds"
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <div className="md:col-span-3 flex justify-end gap-2">
            <button
              type="submit"
              disabled={plotSaving || !plotName.trim()}
              className="rounded-lg bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {editingPlot ? 'Update Plot' : 'Save Plot'}
            </button>
          </div>
        </form>
      )}

      {/* Plot Cards + Health Timeline */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[var(--ink)]">Saved Farm Plots</h2>
          </div>
          <span className="text-xs text-[var(--ink-muted)] tabular-nums">
            {plots.length} plot{plots.length === 1 ? '' : 's'}
          </span>
        </div>

        {plots.length === 0 ? (
          <div className="mt-5 rounded-lg border border-dashed border-[var(--border)] bg-[var(--canvas)] px-4 py-8 text-center">
            <p className="text-sm font-medium text-[var(--ink)]">No plots added yet</p>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              Create your first plot (for example, North Block or Greenhouse 1) to track scan history per field.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plots.map((plot) => {
              const plotScans = scansByPlot.get(plot.name.trim().toLowerCase()) ?? [];
              const alertCount = plotScans.filter((s) => !s.isHealthy).length;
              const isSelected = selectedPlotName === plot.name;

              return (
                <div
                  key={plot.id}
                  onClick={() => setSelectedPlotName(isSelected ? null : plot.name)}
                  className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                      : 'border-[var(--border)] bg-[var(--canvas)] hover:border-[var(--accent)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[var(--ink)]">{plot.name}</h3>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {plot.crop}
                        {plot.areaSize > 0 ? ` · ${plot.areaSize} ${plot.areaUnit}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openEditPlotForm(plot)}
                        aria-label={`Edit ${plot.name}`}
                        className="rounded-md p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onDeletePlot(plot);
                          if (selectedPlotName === plot.name) setSelectedPlotName(null);
                        }}
                        aria-label={`Delete ${plot.name}`}
                        className="rounded-md p-1.5 text-[var(--ink-muted)] hover:bg-[var(--crimson-soft)] hover:text-[var(--crimson)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {plot.notes && (
                    <p className="mt-2 line-clamp-2 text-xs text-[var(--ink-muted)]">{plot.notes}</p>
                  )}

                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-xs tabular-nums">
                    <span className="text-[var(--ink-muted)]">
                      {plotScans.length} scan{plotScans.length === 1 ? '' : 's'}
                    </span>
                    <span className={alertCount > 0 ? 'font-semibold text-[var(--amber)]' : 'text-[var(--accent)]'}>
                      {alertCount > 0 ? `${alertCount} issue${alertCount === 1 ? '' : 's'} logged` : 'All healthy'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Per-Plot Scan Timeline */}
        {selectedPlotName && (
          <div className="mt-6 border-t border-[var(--border)] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--ink)]">
                Health Timeline — {selectedPlotName}
              </h3>
              <button
                type="button"
                onClick={onGoToScan}
                className="text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                Scan Leaf for This Plot
              </button>
            </div>

            {selectedTimelineScans.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--ink-muted)]">
                No scans linked to “{selectedPlotName}” yet. Choose this plot when saving your next scan.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {selectedTimelineScans.map((scan) => (
                  <li
                    key={scan.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
                        {new Date(scan.createdAtMs).toLocaleDateString()}
                      </span>
                      <span className="font-semibold text-[var(--ink)]">{scan.disease}</span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        scan.isHealthy
                          ? 'text-[var(--accent)]'
                          : scan.severity === 'high' || scan.severity === 'critical'
                            ? 'text-[var(--crimson)]'
                            : 'text-[var(--amber)]'
                      }`}
                    >
                      {scan.isHealthy ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {scan.severity} · {scan.confidence.toFixed(0)}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Treatment Checklist & Spray Schedule Tracker */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-[var(--ink)]">Treatment Checklist &amp; Spray Schedule</h2>
              <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                {pendingCount} pending{overdueCount > 0 ? ` · ${overdueCount} overdue` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center rounded-lg bg-[var(--surface-muted)] p-1 text-xs font-semibold">
            {(['pending', 'overdue', 'done', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setTaskFilter(tab)}
                className={`rounded-md px-3 py-1.5 capitalize transition-colors whitespace-nowrap shrink-0 ${
                  taskFilter === tab
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {tab === 'overdue' && overdueCount > 0 ? `Overdue (${overdueCount})` : tab}
              </button>
            ))}
          </div>
        </div>

        {/* Add Task Inline Form */}
        <form onSubmit={handleTaskSubmit} className="mt-5 grid gap-3 md:grid-cols-12">
          <input
            type="text"
            required
            maxLength={200}
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Task e.g. Apply neem oil spray, prune lower infected leaves..."
            className="md:col-span-5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          />
          <select
            value={taskCategory}
            onChange={(e) => setTaskCategory(e.target.value as TaskCategory)}
            aria-label="Task category"
            className="md:col-span-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="scouting">Scouting</option>
            <option value="organic">Organic</option>
            <option value="chemical">Chemical</option>
            <option value="pruning">Pruning</option>
          </select>
          <input
            type="text"
            list="task-plot-options"
            maxLength={80}
            value={taskPlot}
            onChange={(e) => setTaskPlot(e.target.value)}
            placeholder="Plot (optional)"
            className="md:col-span-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          />
          <datalist id="task-plot-options">
            {plots.map((p) => (
              <option key={p.id} value={p.name} />
            ))}
          </datalist>
          <input
            type="date"
            value={taskDue}
            onChange={(e) => setTaskDue(e.target.value)}
            aria-label="Due date"
            className="md:col-span-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={taskSaving || !taskTitle.trim()}
            className="md:col-span-1 inline-flex items-center justify-center rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap"
          >
            Add
          </button>
        </form>

        {/* Task List */}
        {filteredTasks.length === 0 ? (
          <p className="mt-6 text-center text-xs text-[var(--ink-muted)] py-6">
            No {taskFilter === 'all' ? '' : `${taskFilter} `}tasks yet. Add a treatment step above or use “Add to Action Plan” on any diagnosis report.
          </p>
        ) : (
          <ul className="mt-5 divide-y divide-[var(--border)]">
            {filteredTasks.map((task) => {
              const isOverdue =
                task.status === 'pending' && task.dueDate !== '' && task.dueDate < today;

              return (
                <li
                  key={task.id}
                  className="flex items-start justify-between gap-4 py-3.5"
                >
                  <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={task.status === 'done'}
                      onChange={() => void onToggleTask(task)}
                      className="mt-1 h-4 w-4 rounded accent-[var(--accent)] shrink-0"
                    />
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          task.status === 'done'
                            ? 'line-through text-[var(--ink-muted)]'
                            : 'text-[var(--ink)]'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--ink-muted)]">
                        <span>{CATEGORY_LABELS[task.category]}</span>
                        {task.plotName && <span>· {task.plotName}</span>}
                        {task.disease && <span>· {task.disease}</span>}
                        {task.dueDate && (
                          <span
                            className={`inline-flex items-center gap-1 tabular-nums ${
                              isOverdue ? 'font-semibold text-[var(--crimson)]' : ''
                            }`}
                          >
                            · <Calendar className="h-3 w-3" aria-hidden="true" />
                            {task.dueDate}
                            {isOverdue ? ' (Overdue)' : ''}
                          </span>
                        )}
                      </p>
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={() => void onDeleteTask(task)}
                    aria-label={`Delete task ${task.title}`}
                    className="rounded-md p-1.5 text-[var(--ink-muted)] hover:bg-[var(--crimson-soft)] hover:text-[var(--crimson)] shrink-0"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Field Utilities: Tank-Mix Calculator + Live Weather Risk Outlook */}
      <FieldUtilities />
    </div>
  );
}
