import type { SavedScan, DiagnosisResult } from '../types';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportScansToCSV(scans: SavedScan[]): void {
  const headers = [
    'Date',
    'Plot',
    'Crop',
    'Condition',
    'Scientific Name',
    'Healthy',
    'Severity',
    'Confidence (%)',
    'Engine',
    'Language',
    'Storage',
    'Immediate Advice',
    'Field Note',
  ];

  const rows = scans.map((scan) => [
    new Date(scan.createdAtMs).toISOString().slice(0, 10),
    scan.fieldName,
    scan.crop,
    scan.disease,
    scan.scientificName,
    scan.isHealthy ? 'Yes' : 'No',
    scan.severity,
    scan.confidence.toFixed(1),
    scan.engine,
    scan.language,
    scan.source,
    scan.advice,
    scan.fieldNote,
  ]);

  const csvLines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  const blob = new Blob([csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `cropmind-scans-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildScanShareText(scan: DiagnosisResult | SavedScan): string {
  const lines: string[] = [];
  const plot = 'fieldName' in scan && scan.fieldName ? scan.fieldName : '';
  const note = 'fieldNote' in scan && scan.fieldNote ? scan.fieldNote : '';
  const dateStr =
    'createdAtMs' in scan
      ? new Date(scan.createdAtMs).toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : new Date().toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        });

  lines.push(`CropMind AI Report — ${dateStr}`);
  if (plot) lines.push(`Plot: ${plot}`);
  lines.push(`Crop: ${scan.crop}`);
  lines.push(`Condition: ${scan.disease}${scan.scientificName ? ` (${scan.scientificName})` : ''}`);
  lines.push(`Severity: ${scan.severity.toUpperCase()} | Confidence: ${scan.confidence.toFixed(1)}%`);
  lines.push('');
  lines.push(`Summary: ${scan.summary}`);
  lines.push(`Immediate Action: ${scan.advice}`);

  if (scan.organicTreatment.length > 0) {
    lines.push('');
    lines.push('Organic Treatment:');
    scan.organicTreatment.slice(0, 3).forEach((step, idx) => {
      lines.push(`${idx + 1}. ${step}`);
    });
  }

  if (scan.chemicalTreatment.length > 0) {
    lines.push('');
    lines.push('Chemical Options (follow label rates):');
    scan.chemicalTreatment.slice(0, 3).forEach((step, idx) => {
      lines.push(`${idx + 1}. ${step}`);
    });
  }

  if (scan.preventionTips.length > 0) {
    lines.push('');
    lines.push('Prevention:');
    scan.preventionTips.slice(0, 3).forEach((step, idx) => {
      lines.push(`${idx + 1}. ${step}`);
    });
  }

  if (note) {
    lines.push('');
    lines.push(`Field Note: ${note}`);
  }

  return lines.join('\n');
}
