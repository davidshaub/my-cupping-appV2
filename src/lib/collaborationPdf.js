import { buildCombinedReportPdf, createZipBytes, prepareReportAssets } from './pdfReport.js';
import { coffeePdfFilenames, safeFilenamePart } from './reportFilenames.js';
import { aggregateEvaluations, evaluationScore, notesFields } from './collaboration.js';
import { sharedLabMeasurements, sharedSampleType } from './panelComparisons.js';
import { normalizeLanguage, translate, translateTag } from '../i18n.js';
import HandsLogo from '../../assets/hands.png';

export const preloadCollaborationPdf = () => prepareReportAssets(HandsLogo);
// Section labels for the shared report's per-cupper notes, in the report's language.
const NOTE_LABEL_KEYS = { fragAromaTags: 'fragranceAroma', inCupTags: 'inCup', negativeTags: 'negative' };
export const collaborationReportSamples = (coffees, panel, language = 'en') => coffees.map(item => {
  const unnamed = translate(language, 'unnamedCupper');
  const result = aggregateEvaluations(item.evaluations);
  const cuppers = [...new Set(item.evaluations.map(e => e.cupper || unnamed))];
  // Panel reports only: show Moisture / Water Activity when every evaluation is the same Lab Sample ID.
  const lab = panel ? sharedLabMeasurements(item.evaluations) : { moisture: '', waterActivity: '' };
  return {
    ...item.sample, lotName: item.name || item.sample.lotName,
    country: '', sampleType: panel ? sharedSampleType(item.evaluations) : '', roastId: '', waterActivity: lab.waterActivity, moisture: lab.moisture,
    reportKind: panel ? 'panel' : 'shared', reportScore: result.score,
    reportAttributesAvailable: Boolean(result.attributes),
    reportAttribution: translate(language, 'cuppedBy') + ' ' + cuppers.join(', '),
    reportEvaluations: item.evaluations.map(e => ({ cupper: e.cupper || unnamed, score: evaluationScore(e) })),
    reportPerspectives: panel ? [] : item.evaluations.map(e => ({ title: `${e.cupper || unnamed} · ${evaluationScore(e) == null ? translate(language, 'noScore') : evaluationScore(e).toFixed(2)}`, text: [...notesFields.map(([key]) => `${translate(language, NOTE_LABEL_KEYS[key])}: ${(e.notes?.[key] || []).map(tag => translateTag(language, tag)).join(' · ') || translate(language, 'nonePeriod')}`),e.notes?.otherText].filter(Boolean).join('\n') })),
    noScore: result.score == null, scores: result.attributes || {},
    notes: { ...result.notes, otherText: panel ? (item.summary || '').trim() : '' }
  };
});
export async function buildCollaborationPdf({ title, coffees, panel=false, language: requestedLanguage = 'en' }) {
  if (!coffees.length) throw new Error('Add at least one coffee before exporting.');
  const language = normalizeLanguage(requestedLanguage);
  // The built-in English default titles follow the report language; a title the user typed is kept as is.
  const englishDefaults = ['Osito Panel Report', 'Shared Cupping Report'];
  const name = !title || englishDefaults.includes(title) ? translate(language, panel ? 'panelReportTitle' : 'sharedReportTitle') : title;
  return buildCombinedReportPdf(collaborationReportSamples(coffees, panel, language), { sessionStartTime: name, language, logoSrc: HandsLogo, title: name });
}
export async function buildCollaborationPdfSet(options) {
  if (!options.coffees.length) throw new Error('Add at least one coffee before exporting.');
  const names = coffeePdfFilenames(options.coffees);
  const files = [];
  for (let index = 0; index < options.coffees.length; index++) {
    files.push({ name: names[index], data: await buildCollaborationPdf({ ...options, coffees: [options.coffees[index]] }) });
  }
  return { files, zipBytes: createZipBytes(files), zipFilename: `${safeFilenamePart(options.title, 'Osito_Report')}.zip` };
}
export async function downloadCollaborationPdf(options) {
  const bytes = await buildCollaborationPdf(options);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a'); a.href = url;
  a.download = (options.title || 'Osito Report').replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 100) + '.pdf';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
