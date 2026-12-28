import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Leaf,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import tomatoImg from '../assets/images/crop_ref_tomato_1798447316244.jpg';
import cornImg from '../assets/images/crop_ref_corn_1798447315787.jpg';
import potatoImg from '../assets/images/crop_ref_potato_1798447315423.jpg';
import orchardImg from '../assets/images/crop_ref_apple_grape_1798447315050.jpg';
import {
  CROP_DISEASE_LIBRARY,
  UNIQUE_CROPS,
  type ConditionCategory,
  type CropDiseaseRecord,
} from '../data/cropLibrary';
import type { UIStrings } from '../data/i18n';

const GROUP_IMAGES: Record<CropDiseaseRecord['imageGroup'], string> = {
  tomato: tomatoImg,
  corn: cornImg,
  potato: potatoImg,
  orchard: orchardImg,
};

interface FieldGuideViewProps {
  strings: UIStrings;
}

export default function FieldGuideView({ strings }: FieldGuideViewProps) {
  const [search, setSearch] = useState('');
  const [cropFilter, setCropFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ConditionCategory>('all');
  const [selected, setSelected] = useState<CropDiseaseRecord | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CROP_DISEASE_LIBRARY.filter((entry) => {
      if (cropFilter !== 'all' && entry.crop !== cropFilter) return false;
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.crop.toLowerCase().includes(q) ||
        entry.scientificName.toLowerCase().includes(q) ||
        entry.symptoms.toLowerCase().includes(q)
      );
    });
  }, [search, cropFilter, categoryFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
          {strings.libraryTitle}
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[var(--ink-muted)]">
          {strings.librarySubtitle}
        </p>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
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
              placeholder={strings.searchPlaceholder}
              className="w-64 rounded-lg border border-[var(--border)] bg-[var(--canvas)] py-2 pl-9 pr-3 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <select
            value={cropFilter}
            onChange={(e) => setCropFilter(e.target.value)}
            aria-label="Filter by crop"
            className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="all">{strings.allCrops}</option>
            {UNIQUE_CROPS.map((crop) => (
              <option key={crop} value={crop}>
                {crop}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center rounded-lg bg-[var(--surface-muted)] p-1">
          {(['all', 'Fungal', 'Bacterial', 'Viral', 'Pest', 'Healthy'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {cat === 'all' ? 'All' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Selected Detail Panel */}
      {selected && (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8">
          <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div>
              <p className="text-xs font-medium text-[var(--ink-muted)]">
                {selected.crop}
                <span className="mx-2" aria-hidden="true">·</span>
                {selected.category}
                <span className="mx-2" aria-hidden="true">·</span>
                {strings.severityLabels[selected.severity]}
              </p>
              <h2 className="mt-1 text-2xl font-bold text-[var(--ink)]">{selected.name}</h2>
              {selected.scientificName && (
                <p className="mt-0.5 text-sm italic text-[var(--ink-muted)]">
                  {selected.scientificName}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Close disease guide"
              className="rounded-lg p-2 text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-5 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--ink)]">Key Symptoms</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                {selected.symptoms}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-4">
              <h3 className="text-sm font-semibold text-[var(--ink)]">Primary Guidance</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink)]">{selected.advice}</p>
            </div>
          </div>

          <div className="mt-6 grid gap-6 border-t border-[var(--border)] pt-6 md:grid-cols-3">
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
                <Leaf className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                {strings.organicTab}
              </h4>
              <ul className="mt-2.5 space-y-2 text-sm text-[var(--ink-muted)]">
                {selected.organicTreatment.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
                <FlaskConical className="h-4 w-4 text-[var(--amber)]" aria-hidden="true" />
                {strings.chemicalTab}
              </h4>
              <ul className="mt-2.5 space-y-2 text-sm text-[var(--ink-muted)]">
                {selected.chemicalTreatment.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
                <ShieldCheck className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                {strings.preventionTab}
              </h4>
              <ul className="mt-2.5 space-y-2 text-sm text-[var(--ink-muted)]">
                {selected.preventionTips.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Disease Cards Grid */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((entry) => {
          const isAlert = entry.severity === 'critical' || entry.severity === 'high';
          const isMod = entry.severity === 'moderate' || entry.severity === 'low';
          const severityClass = isAlert
            ? 'text-[var(--crimson)]'
            : isMod
              ? 'text-[var(--amber)]'
              : 'text-[var(--accent)]';

          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => setSelected(entry)}
              className="group flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] text-left transition-colors hover:border-[var(--accent)]"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--surface-muted)]">
                {!failedImages[entry.imageGroup] ? (
                  <img
                    src={GROUP_IMAGES[entry.imageGroup]}
                    alt={`${entry.crop} leaf reference`}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [entry.imageGroup]: true }))
                    }
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[var(--accent-soft)] text-sm font-medium text-[var(--accent)]">
                    {entry.crop}
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col p-4">
                <p className="text-xs font-medium text-[var(--ink-muted)]">
                  {entry.crop}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {entry.category}
                </p>
                <h3 className="mt-1 text-base font-bold text-[var(--ink)]">{entry.name}</h3>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--ink-muted)]">
                  {entry.symptoms}
                </p>
                <div className={`mt-auto pt-3 inline-flex items-center gap-1.5 text-xs font-semibold ${severityClass}`}>
                  {entry.severity === 'none' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{strings.severityLabels[entry.severity]}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-6 py-12 text-center text-sm text-[var(--ink-muted)]">
          No crop conditions match your search.
        </div>
      )}
    </div>
  );
}
