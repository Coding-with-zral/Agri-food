import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Moon, Sun, Contrast } from 'lucide-react';
import ScannerView from './components/ScannerView';
import HistoryView from './components/HistoryView';
import PlotsAndPlanView, { type PlotInput, type TaskInput } from './components/PlotsAndPlanView';
import FieldGuideView from './components/FieldGuideView';
import DashboardView from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import type { ActionPlanTaskDraft } from './components/DiagnosisReport';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import { LOCAL_PREVIEW } from './lib/preview';
import {
  clearLocalScans,
  createLocalFeedbackRecord,
  createLocalPlotRecord,
  createLocalScanRecord,
  createLocalTaskRecord,
  deleteCloudFeedback,
  deleteCloudPlot,
  deleteCloudScan,
  deleteCloudTask,
  ensureUserProfile,
  fetchCloudFeedback,
  fetchCloudPlots,
  fetchCloudScans,
  fetchCloudTasks,
  getSavedStoragePref,
  getSavedTheme,
  getSavedUILang,
  loadLocalFeedback,
  loadLocalPlots,
  loadLocalScans,
  loadLocalTasks,
  saveCloudFeedback,
  saveCloudPlot,
  saveCloudScan,
  saveCloudTask,
  saveLocalFeedback,
  saveLocalPlots,
  saveLocalScans,
  saveLocalTasks,
  setSavedStoragePref,
  setSavedTheme,
  setSavedUILang,
  updateCloudPlot,
  updateCloudScanNotes,
  updateCloudTaskStatus,
  updateUserPreferredLanguage,
} from './lib/scans';
import {
  UI_STRINGS,
  type SupportedLanguage,
  type UILanguage,
} from './data/i18n';
import type {
  CalibrationNote,
  DetectionEngine,
  DiagnosisResult,
  FarmPlot,
  FeedbackRecord,
  SavedScan,
  StoragePreference,
  ThemeMode,
  TreatmentTask,
} from './types';

type ActiveRoute = 'scan' | 'history' | 'plots' | 'library' | 'dashboard';

export default function App() {
  const [route, setRoute] = useState<ActiveRoute>('scan');
  const [uiLang, setUiLang] = useState<UILanguage>(() => getSavedUILang());
  const [outputLang, setOutputLang] = useState<SupportedLanguage>(() => getSavedUILang());
  const [engine, setEngine] = useState<DetectionEngine>(LOCAL_PREVIEW ? 'reference' : 'gemini');
  const [storagePref, setStoragePref] = useState<StoragePreference>(() => LOCAL_PREVIEW && getSavedStoragePref() === 'cloud' ? 'local' : getSavedStoragePref());
  const [theme, setTheme] = useState<ThemeMode>(() => getSavedTheme());
  const [hasGeminiKey, setHasGeminiKey] = useState(!LOCAL_PREVIEW);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [cloudScans, setCloudScans] = useState<SavedScan[]>([]);
  const [localScans, setLocalScans] = useState<SavedScan[]>(() => loadLocalScans());
  const [cloudFeedback, setCloudFeedback] = useState<FeedbackRecord[]>([]);
  const [localFeedback, setLocalFeedback] = useState<FeedbackRecord[]>(() => loadLocalFeedback());
  const [cloudPlots, setCloudPlots] = useState<FarmPlot[]>([]);
  const [localPlots, setLocalPlots] = useState<FarmPlot[]>(() => loadLocalPlots());
  const [cloudTasks, setCloudTasks] = useState<TreatmentTask[]>([]);
  const [localTasks, setLocalTasks] = useState<TreatmentTask[]>(() => loadLocalTasks());
  const [scansLoading, setScansLoading] = useState(false);

  const strings = UI_STRINGS[uiLang];

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'sunlight');
    if (theme === 'dark') root.classList.add('dark');
    else if (theme === 'sunlight') root.classList.add('sunlight');
    setSavedTheme(theme);
  }, [theme]);

  // Check server health & whether GEMINI_API_KEY is available
  useEffect(() => {
    if (LOCAL_PREVIEW) return;
    let active = true;
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        if (active && typeof data?.hasGeminiKey === 'boolean') {
          setHasGeminiKey(data.hasGeminiKey);
          if (!data.hasGeminiKey) {
            setEngine('reference');
          }
        }
      })
      .catch(() => {
        // Ignore transient health fetch error
      });
    return () => {
      active = false;
    };
  }, []);

  // Auth listener
  useEffect(() => {
    if (!auth) { setAuthReady(true); return; }
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setCloudScans([]);
        setCloudFeedback([]);
        setCloudPlots([]);
        setCloudTasks([]);
        setStoragePref((prev) => (prev === 'cloud' ? 'local' : prev));
      } else {
        setStoragePref('cloud');
        setSavedStoragePref('cloud');
      }
    });
    return unsubscribe;
  }, []);

  // Load cloud scans, feedback, plots, and tasks once authenticated
  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid) return;
    let active = true;

    setScansLoading(true);
    ensureUserProfile(outputLang)
      .then(() =>
        Promise.all([
          fetchCloudScans(uid),
          fetchCloudFeedback(uid),
          fetchCloudPlots(uid),
          fetchCloudTasks(uid),
        ])
      )
      .then(([scanItems, fbItems, plotItems, taskItems]) => {
        if (active) {
          setCloudScans(scanItems);
          setCloudFeedback(fbItems);
          setCloudPlots(plotItems);
          setCloudTasks(taskItems);
        }
      })
      .catch((err) => {
        console.error('Failed to sync cloud data:', err);
      })
      .finally(() => {
        if (active) setScansLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authReady, user?.uid]);

  const allScans = useMemo(() => {
    return [...cloudScans, ...localScans].sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [cloudScans, localScans]);

  const allFeedback = useMemo(() => {
    return [...cloudFeedback, ...localFeedback].sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [cloudFeedback, localFeedback]);

  const allPlots = useMemo(() => {
    return [...cloudPlots, ...localPlots].sort((a, b) => a.name.localeCompare(b.name));
  }, [cloudPlots, localPlots]);

  const allTasks = useMemo(() => {
    return [...cloudTasks, ...localTasks].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      return b.createdAtMs - a.createdAtMs;
    });
  }, [cloudTasks, localTasks]);

  const calibrationNotes: CalibrationNote[] = useMemo(() => {
    return allFeedback.slice(0, 10).map((f) => ({
      predictedCrop: f.predictedCrop,
      predictedDisease: f.predictedDisease,
      confirmedCrop: f.confirmedCrop,
      confirmedDisease: f.confirmedDisease,
      verdict: f.verdict,
      growthStage: f.growthStage,
      symptomNote: f.symptomNote,
    }));
  }, [allFeedback]);

  const handleChangeUILang = (lang: UILanguage) => {
    setUiLang(lang);
    setSavedUILang(lang);
    setOutputLang(lang);
    if (user?.uid) {
      void updateUserPreferredLanguage(lang).catch(() => {});
    }
  };

  const handleChangeOutputLang = (lang: SupportedLanguage) => {
    setOutputLang(lang);
    if (user?.uid) {
      void updateUserPreferredLanguage(lang).catch(() => {});
    }
  };

  const handleChangeStoragePref = (pref: StoragePreference) => {
    if (pref === 'cloud' && !user) return;
    setStoragePref(pref);
    setSavedStoragePref(pref);
  };

  const handleAuthAction = async () => {
    if (LOCAL_PREVIEW) return;
    setAuthError(null);
    try {
      if (user) {
        await signOutUser();
      } else {
        await signInWithGoogle();
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Authentication could not be completed.'
      );
    }
  };

  const handleScanComplete = async (
    diagnosis: DiagnosisResult,
    fieldName = ''
  ): Promise<SavedScan | null> => {
    if (storagePref === 'none') {
      return null;
    }

    if (storagePref === 'cloud' && user?.emailVerified) {
      try {
        const saved = await saveCloudScan(diagnosis, fieldName);
        setCloudScans((prev) => [saved, ...prev]);
        return saved;
      } catch (err) {
        console.error('Cloud save failed, saving locally instead:', err);
      }
    }

    const localRecord = createLocalScanRecord(diagnosis, fieldName);
    const updated = [localRecord, ...localScans];
    setLocalScans(updated);
    saveLocalScans(updated);
    return localRecord;
  };

  const handleUpdateScanNotes = async (
    scan: SavedScan,
    fieldName: string,
    fieldNote: string
  ) => {
    if (scan.source === 'cloud' && user?.emailVerified) {
      await updateCloudScanNotes(scan.id, fieldName, fieldNote);
      setCloudScans((prev) =>
        prev.map((s) =>
          s.id === scan.id ? { ...s, fieldName, fieldNote, updatedAtMs: Date.now() } : s
        )
      );
      return;
    }

    const updated = localScans.map((s) =>
      s.id === scan.id ? { ...s, fieldName, fieldNote, updatedAtMs: Date.now() } : s
    );
    setLocalScans(updated);
    saveLocalScans(updated);
  };

  const handleDeleteScan = async (scan: SavedScan) => {
    if (scan.source === 'cloud' && user?.emailVerified) {
      await deleteCloudScan(scan.id);
      setCloudScans((prev) => prev.filter((s) => s.id !== scan.id));
      return;
    }

    const updated = localScans.filter((s) => s.id !== scan.id);
    setLocalScans(updated);
    saveLocalScans(updated);
  };

  const handleClearLocal = () => {
    clearLocalScans();
    setLocalScans([]);
  };

  const handleSubmitFeedback = async (input: {
    predictedCrop: string;
    predictedDisease: string;
    confirmedCrop: string;
    confirmedDisease: string;
    verdict: 'accurate' | 'corrected';
    growthStage: string;
    symptomNote: string;
  }) => {
    if (storagePref === 'cloud' && user?.emailVerified) {
      try {
        const saved = await saveCloudFeedback(input);
        setCloudFeedback((prev) => [saved, ...prev]);
        return;
      } catch (err) {
        console.error('Cloud feedback save failed, storing locally:', err);
      }
    }

    const localRec = createLocalFeedbackRecord(input);
    const updated = [localRec, ...localFeedback];
    setLocalFeedback(updated);
    saveLocalFeedback(updated);
  };

  const handleDeleteFeedback = async (record: FeedbackRecord) => {
    if (record.source === 'cloud' && user?.emailVerified) {
      await deleteCloudFeedback(record.id);
      setCloudFeedback((prev) => prev.filter((f) => f.id !== record.id));
      return;
    }

    const updated = localFeedback.filter((f) => f.id !== record.id);
    setLocalFeedback(updated);
    saveLocalFeedback(updated);
  };

  // Plot CRUD
  const handleSavePlot = async (input: PlotInput, existing?: FarmPlot) => {
    if (existing) {
      if (existing.source === 'cloud' && user?.emailVerified) {
        await updateCloudPlot(existing.id, input);
        setCloudPlots((prev) =>
          prev.map((p) => (p.id === existing.id ? { ...p, ...input, updatedAtMs: Date.now() } : p))
        );
        return;
      }
      const updated = localPlots.map((p) =>
        p.id === existing.id ? { ...p, ...input, updatedAtMs: Date.now() } : p
      );
      setLocalPlots(updated);
      saveLocalPlots(updated);
      return;
    }

    if (storagePref === 'cloud' && user?.emailVerified) {
      try {
        const saved = await saveCloudPlot(input);
        setCloudPlots((prev) => [saved, ...prev]);
        return;
      } catch (err) {
        console.error('Cloud plot save failed, saving locally:', err);
      }
    }

    const localPlot = createLocalPlotRecord(input);
    const updated = [localPlot, ...localPlots];
    setLocalPlots(updated);
    saveLocalPlots(updated);
  };

  const handleDeletePlot = async (plot: FarmPlot) => {
    if (plot.source === 'cloud' && user?.emailVerified) {
      await deleteCloudPlot(plot.id);
      setCloudPlots((prev) => prev.filter((p) => p.id !== plot.id));
      return;
    }
    const updated = localPlots.filter((p) => p.id !== plot.id);
    setLocalPlots(updated);
    saveLocalPlots(updated);
  };

  // Task CRUD
  const handleAddSingleTask = async (input: TaskInput) => {
    if (storagePref === 'cloud' && user?.emailVerified) {
      try {
        const saved = await saveCloudTask(input);
        setCloudTasks((prev) => [saved, ...prev]);
        return;
      } catch (err) {
        console.error('Cloud task save failed, saving locally:', err);
      }
    }

    const localTask = createLocalTaskRecord(input);
    const updated = [localTask, ...localTasks];
    setLocalTasks(updated);
    saveLocalTasks(updated);
  };

  const handleAddTasksBatch = async (drafts: ActionPlanTaskDraft[]) => {
    for (const draft of drafts) {
      await handleAddSingleTask(draft);
    }
  };

  const handleToggleTask = async (task: TreatmentTask) => {
    const nextStatus: 'pending' | 'done' = task.status === 'done' ? 'pending' : 'done';
    if (task.source === 'cloud' && user?.emailVerified) {
      await updateCloudTaskStatus(task.id, nextStatus);
      setCloudTasks((prev) =>
        prev.map((t) =>
          t.id === task.id ? { ...t, status: nextStatus, updatedAtMs: Date.now() } : t
        )
      );
      return;
    }

    const updated = localTasks.map((t) =>
      t.id === task.id ? { ...t, status: nextStatus, updatedAtMs: Date.now() } : t
    );
    setLocalTasks(updated);
    saveLocalTasks(updated);
  };

  const handleDeleteTask = async (task: TreatmentTask) => {
    if (task.source === 'cloud' && user?.emailVerified) {
      await deleteCloudTask(task.id);
      setCloudTasks((prev) => prev.filter((t) => t.id !== task.id));
      return;
    }
    const updated = localTasks.filter((t) => t.id !== task.id);
    setLocalTasks(updated);
    saveLocalTasks(updated);
  };

  const navItems: { id: ActiveRoute; label: string }[] = [
    { id: 'scan', label: strings.navScan },
    { id: 'history', label: strings.navHistory },
    { id: 'plots', label: uiLang === 'sw' ? 'Mashamba' : 'Plots' },
    { id: 'library', label: strings.navLibrary },
    { id: 'dashboard', label: strings.navDashboard },
  ];

  return (
    <ErrorBoundary>
      <div className="flex min-h-screen flex-col bg-[var(--canvas)] text-[var(--ink)]">
        {/* Strict 3-Zone Top Bar Contract */}
        <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-4 py-3.5 md:px-6">
            <a
              href="#scan"
              onClick={(e) => {
                e.preventDefault();
                setRoute('scan');
              }}
              className="font-display text-lg font-bold tracking-tight text-[var(--ink)] whitespace-nowrap shrink-0"
            >
              CropMind AI
            </a>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--ink-muted)]">
              {navItems.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    setRoute(item.id);
                  }}
                  className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
                    route === item.id
                      ? 'border-[var(--accent)] text-[var(--ink)] font-semibold'
                      : 'border-transparent hover:text-[var(--ink)]'
                  }`}
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <button
              type="button"
              disabled={LOCAL_PREVIEW}
              onClick={() => void handleAuthAction()}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap shrink-0"
            >
              {LOCAL_PREVIEW ? "Local preview" : user ? strings.signOut : strings.signIn}
            </button>
          </div>

          {/* Mobile compact nav row */}
          <nav className="flex md:hidden items-center justify-around overflow-x-auto border-t border-[var(--border)] px-2 py-1.5 text-xs font-medium text-[var(--ink-muted)]">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                className={`rounded-md px-2.5 py-1.5 whitespace-nowrap shrink-0 ${
                  route === item.id
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : ''
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </header>

        {LOCAL_PREVIEW && <p role="note" className="border-b border-amber-300 bg-amber-50 px-4 py-3 text-center text-sm font-medium text-amber-900">Preview only • Explore the crop library and local field planning. Live diagnosis, photos, cloud sign-in and weather are disabled. Use fictional data, not real farm records.</p>}
        <OfflineIndicator />

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 md:px-6">
          {authError && (
            <div className="mb-6 rounded-lg border border-[var(--crimson)]/30 bg-[var(--crimson-soft)] px-4 py-3 text-sm text-[var(--crimson)]" role="alert">
              {authError}
            </div>
          )}

          {route === 'scan' && (
            <ScannerView
              strings={strings}
              uiLang={uiLang}
              onChangeUILang={handleChangeUILang}
              outputLang={outputLang}
              onChangeOutputLang={handleChangeOutputLang}
              engine={engine}
              onChangeEngine={setEngine}
              storagePref={storagePref}
              onChangeStoragePref={handleChangeStoragePref}
              isSignedIn={Boolean(user)}
              calibrationNotes={calibrationNotes}
              plots={allPlots}
              onScanComplete={handleScanComplete}
              onUpdateScanNotes={handleUpdateScanNotes}
              onSubmitFeedback={handleSubmitFeedback}
              onAddTasks={handleAddTasksBatch}
              hasGeminiKey={hasGeminiKey}
            />
          )}

          {route === 'history' && (
            <HistoryView
              scans={allScans}
              loading={scansLoading}
              strings={strings}
              outputLang={outputLang}
              calibrationNotes={calibrationNotes}
              plots={allPlots}
              hasLocalScans={localScans.length > 0}
              onDeleteScan={handleDeleteScan}
              onUpdateScanNotes={handleUpdateScanNotes}
              onSubmitFeedback={handleSubmitFeedback}
              onAddTasks={handleAddTasksBatch}
              onClearLocal={handleClearLocal}
              onGoToScan={() => setRoute('scan')}
            />
          )}

          {route === 'plots' && (
            <PlotsAndPlanView
              plots={allPlots}
              tasks={allTasks}
              scans={allScans}
              onSavePlot={handleSavePlot}
              onDeletePlot={handleDeletePlot}
              onAddTask={handleAddSingleTask}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
              onGoToScan={() => setRoute('scan')}
            />
          )}

          {route === 'library' && <FieldGuideView strings={strings} />}

          {route === 'dashboard' && (
            <DashboardView
              scans={allScans}
              feedbackRecords={allFeedback}
              strings={strings}
              onDeleteFeedback={handleDeleteFeedback}
              onGoToScan={() => setRoute('scan')}
              onGoToHistory={() => setRoute('history')}
            />
          )}
        </main>

        <footer className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-5 text-xs text-[var(--ink-muted)]">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 md:px-2">
            <p>{strings.footerText}</p>

            <div className="flex flex-wrap items-center gap-3">
              {/* Light / Dark / High-Contrast Sunlight Mode Switcher */}
              <div
                className="flex items-center rounded-lg bg-[var(--surface-muted)] p-1"
                role="group"
                aria-label="Display mode"
              >
                {(
                  [
                    { id: 'light', label: 'Light', icon: Sun },
                    { id: 'dark', label: 'Dark', icon: Moon },
                    { id: 'sunlight', label: 'Sunlight', icon: Contrast },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTheme(id)}
                    aria-pressed={theme === id}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      theme === id
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>

              <PWAInstallButton />
            </div>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  );
}
