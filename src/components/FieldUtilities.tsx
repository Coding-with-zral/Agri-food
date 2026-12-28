import { LOCAL_PREVIEW } from '../lib/preview';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  CloudRain,
  LocateFixed,
  RefreshCw,
} from 'lucide-react';
import type { AreaUnit, WeatherOutlook } from '../types';

const PRESET_REGIONS = [
  { id: 'nairobi', label: 'Nairobi Highlands, KE', lat: -1.2921, lon: 36.8219 },
  { id: 'nakuru', label: 'Nakuru Rift Valley, KE', lat: -0.3031, lon: 36.08 },
  { id: 'kisumu', label: 'Kisumu Western, KE', lat: -0.0917, lon: 34.768 },
  { id: 'kiambu', label: 'Kiambu Central, KE', lat: -1.1714, lon: 36.8356 },
  { id: 'fresno', label: 'California Central Valley, US', lat: 36.7378, lon: -119.7871 },
  { id: 'desmoines', label: 'Iowa Corn Belt, US', lat: 41.5868, lon: -93.625 },
  { id: 'pune', label: 'Pune Maharashtra, IN', lat: 18.5204, lon: 73.8567 },
];

const AREA_TO_HECTARES: Record<AreaUnit, number> = {
  hectares: 1,
  acres: 0.404686,
  sqm: 0.0001,
};

export default function FieldUtilities() {
  // Dosage & Tank-Mix Calculator state
  const [area, setArea] = useState('1');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('acres');
  const [waterPerHectare, setWaterPerHectare] = useState('200');
  const [tankCapacity, setTankCapacity] = useState('20');
  const [dosePerTank, setDosePerTank] = useState('30');
  const [doseUnit, setDoseUnit] = useState<'mL' | 'g'>('mL');

  // Weather Risk Outlook state
  const [regionId, setRegionId] = useState(PRESET_REGIONS[0].id);
  const [weather, setWeather] = useState<WeatherOutlook | null>(null);
  const [weatherLabel, setWeatherLabel] = useState<string>(PRESET_REGIONS[0].label);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const calc = useMemo(() => {
    const numArea = Math.max(0, Number(area) || 0);
    const numWaterPerHa = Math.max(0, Number(waterPerHectare) || 0);
    const numTank = Math.max(1, Number(tankCapacity) || 20);
    const numDose = Math.max(0, Number(dosePerTank) || 0);

    const hectares = numArea * AREA_TO_HECTARES[areaUnit];
    const totalWaterL = hectares * numWaterPerHa;
    const tanksNeeded = totalWaterL > 0 ? Math.ceil((totalWaterL / numTank) * 10) / 10 : 0;
    const fullTanks = Math.ceil(totalWaterL / numTank);
    const totalProduct = (totalWaterL / numTank) * numDose;

    return {
      hectares,
      totalWaterL,
      tanksNeeded,
      fullTanks,
      totalProduct,
    };
  }, [area, areaUnit, waterPerHectare, tankCapacity, dosePerTank]);

  const fetchWeather = async (lat: number, lon: number, label: string) => {
    if (LOCAL_PREVIEW) { setWeatherError("Live weather is disabled in this preview."); return; }
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const res = await fetch(
        `/api/weather?lat=${encodeURIComponent(lat.toFixed(4))}&lon=${encodeURIComponent(lon.toFixed(4))}`
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.risks) {
        setWeatherError(data?.detail || 'Weather outlook is unavailable right now.');
        return;
      }
      setWeather(data as WeatherOutlook);
      setWeatherLabel(label);
    } catch {
      setWeatherError('Could not reach the weather service. Check your connection.');
    } finally {
      setWeatherLoading(false);
    }
  };

  const handleUseLocation = () => {
    if (LOCAL_PREVIEW) { setWeatherError("Live weather and location access are disabled in this preview."); return; }
    if (!navigator.geolocation) {
      setWeatherError('Geolocation is not supported in this browser. Pick a region instead.');
      return;
    }
    setWeatherLoading(true);
    setWeatherError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void fetchWeather(pos.coords.latitude, pos.coords.longitude, 'Your Farm Location');
      },
      () => {
        setWeatherLoading(false);
        setWeatherError('Location access denied. Select a preset region from the dropdown.');
      },
      { timeout: 8000 }
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Smart Dosage & Tank-Mix Calculator */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[var(--ink)]">Tank-Mix &amp; Dosage Calculator</h2>
        </div>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          Estimate total spray water, knapsack fills, and product quantity from your product label rate.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
          <label className="block">
            <span className="font-medium text-[var(--ink-muted)]">Plot Area</span>
            <input
              type="number"
              min="0"
              step="0.1"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] tabular-nums focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="font-medium text-[var(--ink-muted)]">Unit</span>
            <select
              value={areaUnit}
              onChange={(e) => setAreaUnit(e.target.value as AreaUnit)}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="acres">Acres</option>
              <option value="hectares">Hectares</option>
              <option value="sqm">Square meters</option>
            </select>
          </label>

          <label className="block">
            <span className="font-medium text-[var(--ink-muted)]">Water Volume (L/ha)</span>
            <input
              type="number"
              min="0"
              step="10"
              value={waterPerHectare}
              onChange={(e) => setWaterPerHectare(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] tabular-nums focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="font-medium text-[var(--ink-muted)]">Tank Size (L)</span>
            <select
              value={tankCapacity}
              onChange={(e) => setTankCapacity(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="15">15 L knapsack</option>
              <option value="20">20 L knapsack</option>
              <option value="100">100 L drum</option>
              <option value="200">200 L tank</option>
            </select>
          </label>

          <label className="block">
            <span className="font-medium text-[var(--ink-muted)]">Label Rate / Tank</span>
            <input
              type="number"
              min="0"
              step="1"
              value={dosePerTank}
              onChange={(e) => setDosePerTank(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] tabular-nums focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="font-medium text-[var(--ink-muted)]">Product Unit</span>
            <select
              value={doseUnit}
              onChange={(e) => setDoseUnit(e.target.value as 'mL' | 'g')}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="mL">mL (liquid)</option>
              <option value="g">g (powder / granule)</option>
            </select>
          </label>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-4">
          <div>
            <p className="text-xs text-[var(--ink-muted)]">Total Water</p>
            <p className="mt-1 font-mono text-lg font-bold text-[var(--ink)] tabular-nums">
              {calc.totalWaterL.toFixed(1)} L
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--ink-muted)]">Tanks Needed</p>
            <p className="mt-1 font-mono text-lg font-bold text-[var(--ink)] tabular-nums">
              {calc.tanksNeeded.toFixed(1)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--ink-muted)]">Total Product</p>
            <p className="mt-1 font-mono text-lg font-bold text-[var(--accent)] tabular-nums">
              {calc.totalProduct >= 1000
                ? `${(calc.totalProduct / 1000).toFixed(2)} ${doseUnit === 'mL' ? 'L' : 'kg'}`
                : `${calc.totalProduct.toFixed(0)} ${doseUnit}`}
            </p>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[var(--ink-muted)]">
          Always verify dilution rates, pre-harvest intervals, and PPE instructions printed on the official product label before mixing.
        </p>
      </section>

      {/* Live Weather Disease Risk Outlook */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center gap-2">
          <CloudRain className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[var(--ink)]">Weather Disease Risk Outlook</h2>
        </div>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          {LOCAL_PREVIEW ? "Live forecasts and location access are disabled in this preview." : "3-day forecast risk indicators from Open-Meteo based on humidity, rainfall, and temperature."}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select
            value={regionId}
            onChange={(e) => setRegionId(e.target.value)}
            aria-label="Select farm region"
            className="flex-1 min-w-[180px] rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          >
            {PRESET_REGIONS.map((region) => (
              <option key={region.id} value={region.id}>
                {region.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={LOCAL_PREVIEW || weatherLoading}
            onClick={() => {
              const found = PRESET_REGIONS.find((r) => r.id === regionId) ?? PRESET_REGIONS[0];
              void fetchWeather(found.lat, found.lon, found.label);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${weatherLoading ? 'animate-spin-smooth' : ''}`} aria-hidden="true" />
            Check Forecast
          </button>

          <button
            type="button"
            disabled={LOCAL_PREVIEW || weatherLoading}
            onClick={handleUseLocation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
            Use GPS
          </button>
        </div>

        {weatherError && (
          <p className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--crimson-soft)] px-3 py-2 text-xs text-[var(--crimson)]" role="alert">
            {weatherError}
          </p>
        )}

        {weather ? (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)] border-b border-[var(--border)] pb-3">
              <span className="font-semibold text-[var(--ink)]">{weatherLabel}</span>
              <span className="tabular-nums font-mono">
                {weather.summary.minTemp}°–{weather.summary.maxTemp}°C · {weather.summary.avgHumidity}% RH · {weather.summary.totalRainMm} mm rain
              </span>
            </div>

            <div className="space-y-2.5">
              {weather.risks.map((risk) => {
                const riskColor =
                  risk.level === 'high'
                    ? 'text-[var(--crimson)]'
                    : risk.level === 'moderate'
                      ? 'text-[var(--amber)]'
                      : 'text-[var(--accent)]';

                return (
                  <div
                    key={risk.name}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--ink)]">{risk.name}</span>
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold capitalize ${riskColor}`}>
                        {risk.level === 'low' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        {risk.level} risk
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-muted)] leading-relaxed">{risk.reason}</p>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-5 rounded-lg border border-dashed border-[var(--border)] bg-[var(--canvas)] px-4 py-8 text-center text-xs text-[var(--ink-muted)]">
            Choose a farming region or tap Use GPS to load a 3-day disease pressure outlook.
          </div>
        )}
      </section>
    </div>
  );
}
