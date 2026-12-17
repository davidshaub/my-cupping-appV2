// One row describes one output coffee; commas separate that coffee's source evaluations.
export function parseCoffeeComparisons(text) {
  const lines = String(text).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!lines.length) throw new Error('Enter one coffee group per line, with Sample IDs separated by commas.');
  const used = new Set();
  return lines.map((line, index) => {
    const ids = line.split(',').map(id => id.trim()).filter(Boolean);
    if (!ids.length || ids.some(id => /[\s;]/.test(id))) throw new Error(`Line ${index + 1}: separate Sample IDs with commas; start a new line for another coffee.`);
    ids.forEach(id => { if (used.has(id)) throw new Error(`Sample ID ${id} appears more than once. Include each evaluation in only one group.`); used.add(id); });
    return ids;
  });
}

export function planCoffeeComparisons(lines, records) {
  const byId = new Map(records.map(record => [record.id, record]));
  return lines.map((ids, index) => {
    const missing = ids.filter(id => !byId.has(id));
    if (missing.length) throw new Error(`Coffee ${index + 1}: Sample ID not found: ${missing.join(', ')}. Check the sheet and try again.`);
    const sample = byId.get(ids[0]).sample;
    return { id: crypto.randomUUID(), name: sample.lotName || sample.ositoId || `Coffee ${index + 1}`, sample, ids, summary: '' };
  });
}

// Moisture and Water Activity are measurements of ONE physical sample, so a panel report may only show
// them when every evaluation in the group is provably that same sample: all share one non-empty Lab
// Sample ID (an Osito ID repeats across a coffee's several samples, so it proves nothing). A value is
// shown only if every evaluation that has one agrees; otherwise it is left off.
export function sharedLabMeasurements(evaluations) {
  const samples = (evaluations || []).map(evaluation => evaluation?.sample);
  if (!samples.length || samples.some(sample => !sample)) return { moisture: '', waterActivity: '' };
  const ids = new Set(samples.map(sample => String(sample.labSampleId ?? '').trim()));
  if (ids.size !== 1 || ids.has('')) return { moisture: '', waterActivity: '' };
  const agreed = field => {
    const values = new Set(samples.map(sample => String(sample[field] ?? '').trim()).filter(Boolean));
    return values.size === 1 ? [...values][0] : '';
  };
  return { moisture: agreed('moisture'), waterActivity: agreed('waterActivity') };
}

// Sample Type is shown when every cupping in the group records the same one. A blank is tolerated only
// when all of them share one Lab Sample ID (so they are provably the same physical sample).
export function sharedSampleType(evaluations) {
  const samples = (evaluations || []).map(evaluation => evaluation?.sample);
  if (!samples.length || samples.some(sample => !sample)) return '';
  const types = samples.map(sample => String(sample.sampleType ?? '').trim());
  const present = types.filter(Boolean);
  if (new Set(present.map(type => type.toLowerCase())).size !== 1) return '';
  const ids = new Set(samples.map(sample => String(sample.labSampleId ?? '').trim()));
  const sameSample = ids.size === 1 && !ids.has('');
  return sameSample || present.length === types.length ? present[0] : '';
}

// Returns { groups, warning }. Lot names and table positions are not reliable
// identities across sessions, so evaluations with an Osito ID only ever match
// other evaluations with the same Osito ID. Evaluations missing an Osito ID fall
// back to table position, but only when every one of them has a known position
// and they come from more than one session - otherwise they stay separate.
export function suggestSessionComparisons(records) {
  const grouped = new Map();
  const unresolved = [];
  records.forEach(record => {
    const lot = String(record.sample.ositoId || '').trim().toLowerCase();
    if (!lot) { unresolved.push(record); return; }
    const key = `lot:${lot}`;
    const group = grouped.get(key);
    if (group) group.ids.push(record.id);
    else grouped.set(key, { id: crypto.randomUUID(), name: record.sample.lotName || record.sample.ositoId || 'Coffee', sample: record.sample, ids: [record.id], summary: '' });
  });

  const sessionKeyOf = record => record.sessionCode || record.sourceSessionId || 'unknown';
  const sessionKeys = new Set(unresolved.map(sessionKeyOf));
  const canPairByPosition = sessionKeys.size > 1 && unresolved.every(record => Number.isInteger(record.position));
  let warning = '';
  if (canPairByPosition) {
    const counts = new Map();
    unresolved.forEach(record => counts.set(sessionKeyOf(record), (counts.get(sessionKeyOf(record)) || 0) + 1));
    if (new Set(counts.values()).size > 1) {
      warning = `Sessions without Osito IDs have different coffee counts (${[...counts.values()].join(' vs ')}); positions were paired as far as possible - review each group below before saving.`;
    }
    unresolved.forEach(record => {
      const key = `position:${record.position}`;
      const group = grouped.get(key);
      if (group) group.ids.push(record.id);
      else grouped.set(key, { id: crypto.randomUUID(), name: record.sample.lotName || `Coffee ${record.position}`, sample: record.sample, ids: [record.id], summary: '' });
    });
  } else {
    unresolved.forEach(record => {
      grouped.set(`evaluation:${record.id}`, { id: crypto.randomUUID(), name: record.sample.lotName || record.sample.ositoId || 'Coffee', sample: record.sample, ids: [record.id], summary: '' });
    });
  }
  return { groups: [...grouped.values()], warning };
}

// Lab Sample IDs pasted separated by new lines, commas, semicolons or spaces. Duplicates (ignoring case)
// are dropped; the first spelling wins.
export function parseLabSampleIds(text) {
  const seen = new Set(), ids = [];
  for (const token of String(text ?? '').split(/[\s,;]+/)) {
    const id = token.trim();
    if (!id || seen.has(id.toLowerCase())) continue;
    seen.add(id.toLowerCase()); ids.push(id);
  }
  if (!ids.length) throw new Error('Paste at least one Lab Sample ID.');
  return ids;
}

const labKey = value => String(value ?? '').trim().toLowerCase();

// One coffee per Lab Sample ID, holding every cupping recorded under it. `missing` lists IDs with no
// cuppings; `repeats` notes cuppers who cupped the same Lab Sample ID more than once (extras can be left
// out in the report's advanced options), so the averages never include a repeat unnoticed.
export function planLabSampleGroups(labIds, evaluations) {
  const groups = [], missing = [], repeats = [], summaries = [];
  for (const labId of labIds) {
    const matches = (evaluations || []).filter(evaluation => labKey(evaluation?.sample?.labSampleId) === labKey(labId));
    if (!matches.length) { missing.push(labId); continue; }
    const sample = matches[0].sample;
    groups.push({ id: crypto.randomUUID(), name: sample.lotName || sample.ositoId || `Lab Sample ${labId}`, sample, ids: matches.map(match => match.id), summary: '' });
    const cuppers = new Map();
    matches.forEach(match => cuppers.set(match.cupper, (cuppers.get(match.cupper) || 0) + 1));
    summaries.push(`${labId}: ${matches.length} ${matches.length === 1 ? 'cupping' : 'cuppings'} from ${cuppers.size} ${cuppers.size === 1 ? 'cupper' : 'cuppers'}`);
    cuppers.forEach((count, cupper) => { if (count > 1) repeats.push(`${cupper} cupped ${labId} ${count} times`); });
  }
  return { groups, missing, repeats, summaries };
}

// A saved Panel Report lives in ONE spreadsheet cell (about 50,000 characters). Each evaluation carries a full
// copy of its sample (scores and notes appear twice) plus session bookkeeping the report never shows, which
// made reports of roughly 15+ cuppings "too large". This keeps exactly what the report, PDF and list use:
// who cupped it, the scores/notes/mode, and the few sample fields read for Lab Sample ID, Moisture,
// Water Activity and Sample Type.
const EVALUATION_SAMPLE_FIELDS = ['labSampleId', 'moisture', 'waterActivity', 'sampleType', 'ositoId', 'lotName'];
export const compactPanelEvaluation = evaluation => {
  const { sample, sourceSessionId, sessionCode, position, ...rest } = evaluation;
  if (!sample) return rest;
  return { ...rest, sample: Object.fromEntries(EVALUATION_SAMPLE_FIELDS.filter(field => sample[field] !== undefined).map(field => [field, sample[field]])) };
};
export const compactPanelForSave = panel => ({
  ...panel,
  coffees: panel.coffees.map(coffee => {
    const { scores, notes, tags, ...sample } = coffee.sample || {};
    return { ...coffee, sample, evaluations: coffee.evaluations.map(compactPanelEvaluation) };
  })
});
// A saved report is split across up to five spreadsheet cells of 45,000 characters each; leave room for the ID and date.
export const LAB_LOOKUP_BATCH = 7;
export const PANEL_SAVE_LIMIT = 220000;
