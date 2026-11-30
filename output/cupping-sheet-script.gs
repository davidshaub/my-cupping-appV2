/**
 * ============================================================
 *  CUPPING SHEET — FULL SCRIPT
 *  Part 1: Your existing Custom Tools (unchanged)
 *  Part 2: Cupping Lab import (Lab Data tab -> Master tab)
 *  onOpen builds both menus.
 * ============================================================
 */

function onOpen() {
  const ui = SpreadsheetApp.getUi();

  ui.createMenu('⚙️ Custom Tools')
    .addItem('Insert Templated Rows', 'insertMultipleTemplatedRowsBelowHeader')
    .addItem('Hide Specific Columns', 'hideSelectedColumnsIfVisible')
    .addItem('Autofill Coffee IDs', 'autofillCoffeeIDs')
    .addToUi();

  ui.createMenu('Cupping Lab')
    .addItem('1. Refresh import list', 'refreshImportList')
    .addSeparator()
    .addItem('Tick all', 'tickAll')
    .addItem('Untick all', 'untickAll')
    .addSeparator()
    .addItem('2. Import ticked rows into Master', 'importTickedRows')
    .addItem('Skip ticked rows (hide them)', 'skipTickedRows')
    .addSeparator()
    .addItem('Show import log', 'showImportLog')
    .addToUi();
}


/* ============================================================
 *  PART 1 — YOUR EXISTING CUSTOM TOOLS (unchanged)
 * ============================================================ */

function insertMultipleTemplatedRowsBelowHeader() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const ui = SpreadsheetApp.getUi();

  const headerRowIndex = 1;
  const templateRowIndex = 2;

  const response = ui.prompt(
    'Insert Templated Rows',
    'How many rows do you want to insert below the header?',
    ui.ButtonSet.OK_CANCEL
  );

  if (response.getSelectedButton() !== ui.Button.OK) return;

  const numRows = parseInt(response.getResponseText(), 10);
  if (isNaN(numRows) || numRows < 1) {
    ui.alert('Please enter a valid number greater than 0.');
    return;
  }

  sheet.insertRowsAfter(templateRowIndex, numRows);

  const lastCol = sheet.getLastColumn();
  const template = sheet.getRange(templateRowIndex, 1, 1, lastCol);
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'MM/dd/yyyy');

  for (let i = 1; i <= numRows; i++) {
    const targetRow = templateRowIndex + i;
    const targetRange = sheet.getRange(targetRow, 1, 1, lastCol);
    template.copyTo(targetRange, { contentsOnly: false });

    // Populate column B (2) with sequential numbers starting from 1
    sheet.getRange(targetRow, 2).setValue(i);

    // Populate column M (13) with today's date in MM/DD/YYYY format
    sheet.getRange(targetRow, 13).setValue(today);
  }
}

function hideSelectedColumnsIfVisible() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const columnsToHide = ['A', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'AC', 'AD', 'AE', 'AF', 'U', 'V', 'W', 'X', 'Y', 'Z'];
  const colNumbers = columnsToHide.map(col => columnLetterToNumber(col));

  colNumbers.forEach(colNum => {
    if (!sheet.isColumnHiddenByUser(colNum)) {
      sheet.hideColumns(colNum);
    }
  });
}

function columnLetterToNumber(letter) {
  let column = 0;
  for (let i = 0; i < letter.length; i++) {
    column = column * 26 + (letter.charCodeAt(i) - 64);
  }
  return column;
}

function autofillCoffeeIDs() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const range = sheet.getActiveRange();
  const ui = SpreadsheetApp.getUi();

  if (range.getNumColumns() !== 1) {
    ui.alert('Error', 'Please select a single column to autofill IDs.');
    return;
  }

  const values = range.getValues();
  if (values.length < 2) {
    ui.alert('Error', 'Please select at least two cells with starting IDs to establish the pattern.');
    return;
  }

  const pattern = /^(\d+)\.(\d{2})$/;
  const first = String(values[0][0]);
  const second = String(values[1][0]);
  const match1 = first.match(pattern);
  const match2 = second.match(pattern);

  if (!match1 || !match2) {
    ui.alert('Error', 'The selected IDs do not follow the expected "xxx.YY" format.');
    return;
  }

  const baseNum = parseInt(match1[1]);
  const yearSuffix = match1[2];
  const secondNum = parseInt(match2[1]);
  const secondYear = match2[2];

  if (yearSuffix !== secondYear) {
    ui.alert('Error', 'The year suffix must be the same for both seed values.');
    return;
  }

  const increment = secondNum - baseNum;
  if (increment === 0) {
    ui.alert('Error', 'The first two numbers are identical. Cannot determine an increment.');
    return;
  }

  for (let i = 2; i < values.length; i++) {
    values[i][0] = `${baseNum + i * increment}.${yearSuffix}`;
  }

  range.setValues(values);
}

// Automatically bolds "Negative:" section in column AL when edited
function onEdit(e) {
  const range = e.range;
  const sheet = range.getSheet();
  const col = range.getColumn();

  // Only act on column AL (38th)
  if (col !== 38) return;

  const text = range.getValue();
  applyNegativeFormatting_(range, text);
}

// Helper function that does the actual formatting logic
function applyNegativeFormatting_(range, text) {
  if (typeof text !== 'string' || text.trim() === '') {
    range.setValue('');
    return;
  }

  const negStart = text.indexOf("Negative:");
  const genStart = text.indexOf("General Notes:");
  const negEnd = genStart !== -1 ? genStart : text.length;

  const builder = SpreadsheetApp.newRichTextValue()
    .setText(text)
    .setTextStyle(0, text.length, SpreadsheetApp.newTextStyle().build());

  if (negStart !== -1) {
    const boldStyle = SpreadsheetApp.newTextStyle().setBold(true).build();
    builder.setTextStyle(negStart, negEnd, boldStyle);
  }

  range.setRichTextValue(builder.build());
}

// Run this manually once to apply formatting to all existing rows in column AL
function formatAllNegativeNotes() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const lastRow = sheet.getLastRow();
  const range = sheet.getRange(1, 38, lastRow, 1); // Column AL
  const values = range.getValues();

  for (let r = 0; r < values.length; r++) {
    const text = values[r][0];
    const cell = range.getCell(r + 1, 1);
    applyNegativeFormatting_(cell, text);
  }
}


/* ============================================================
 *  PART 2 — CUPPING LAB IMPORT
 *  Works from a tab called "Lab Import Queue" (no popup windows,
 *  so it works while signed into several Google accounts).
 *  Nothing is copied into Master until you tick rows and choose
 *  "Import ticked rows" from the Cupping Lab menu.
 * ============================================================ */

const LAB_SHEET = 'Osito Cupping Lab Data';
const MASTER_SHEET = 'Master';
const LOG_SHEET = 'Lab Import Log';
const QUEUE_SHEET = 'Lab Import Queue';
const TEMPLATE_ROW = 2;      // the blank row in Master whose formulas get copied
const INSERT_AFTER_ROW = 2;  // new rows go directly under the template row

// Columns on the Lab Import Queue tab
const QUEUE_HEADERS = ['Tick', 'Session', 'Date Cupped', 'Table #', 'Coffee', 'Country',
  'Osito ID', 'Lab Sample ID', 'Cupper', 'Score', 'Note', 'Key (do not edit)'];
const QUEUE_KEY_COL = QUEUE_HEADERS.length; // last column holds the hidden key

// Which Master score column each cupper's score goes in.
// Anyone not listed goes in the first empty "Other" column.
const CUPPER_COLUMNS = {
  'David Stallings': 'David',
  'Kyle Bellinger': 'Kyle'
};
// Cuppers who aren't listed above (or have no name in the app) go in the
// first empty one of these.
const OTHER_CUPPER_COLUMNS = ['Other 1', 'Other 2', 'Other 3'];

// [Lab Data column header, Master column header]
const FIELD_MAP = [
  ['Table Position', 'Table Position'],
  ['Country', 'Country'],
  ['Coffee', 'Coffee'],
  ['Osito ID/REF#', 'Osito ID/REF#'],
  ['Sample Type', 'Sample Type'],
  ['Process', 'Process'],
  ['Roast ID', 'Roast ID'],
  ['Fragrance', 'Fragrance'],
  ['Aroma', 'Aroma'],
  ['Clean Cup', 'Clean Cup'],
  ['Sweetness', 'Sweetness'],
  ['Acidity', 'Acidity'],
  ['Body', 'Body'],
  ['Flavor', 'Flavor'],
  ['Aftertaste', 'Aftertaste'],
  ['Balance', 'Balance'],
  ['Uniformity', 'Uniformity'],
  ['Overall', 'Overall'],
  ['Defect', 'Defect'],
  ['Correction', 'Correction'],
  ['Fragrance/Aroma', 'Fragrance/Aroma'],
  ['On the Palate', 'On the Palate'],
  ['Negative', 'Negative'],
  ['General Notes', 'General Notes']
];

const NUMBER_FIELDS = ['Table Position', 'Fragrance', 'Aroma', 'Clean Cup', 'Sweetness',
  'Acidity', 'Body', 'Flavor', 'Aftertaste', 'Balance', 'Uniformity', 'Overall',
  'Defect', 'Correction'];

// Master columns that hold lookup formulas. The app's value is used if it has one;
// otherwise the formula is kept (or cleared if there is no Osito ID to look up).
const LOOKUP_FIELDS = ['Country', 'Coffee', 'Process'];

// Columns that must stay as text (so 580.10 doesn't become 580.1)
const TEXT_FIELDS = ['Osito ID/REF#', 'Roast ID'];

// Extra columns added to the END of Master (after the last existing column),
// so no existing column moves and no formula or script position changes.
// They are created automatically the first time you import, if not already there.
const EXTRA_COLUMNS = [
  { header: 'Lab Sample ID',  source: 'labSampleId',   format: '@' },     // kept as text
  { header: 'Moisture',       source: 'moisture',      format: '0.0' },   // e.g. 10.3
  { header: 'Water Activity', source: 'waterActivity', format: '0.00' }   // e.g. 0.53
];

// SUPPLIER: Master's existing "Supplier" column. It comes from the Sample ID lookup in the app (AirTable)
// and is read from the lab data's hidden "App Data" column. It is only ever filled in when the app had a
// supplier: if there isn't one, whatever Master already has in that cell (a formula, or text you typed)
// is left alone. If Master has no "Supplier" column, this is skipped.
const SUPPLIER_HEADER = 'Supplier';

// Plain-English record of where each imported row came from (added at the far right of Master)
const HISTORY_COLUMN = 'Import History';

// When two cuppings are merged, these should match. If they don't, the "Done" message lists them.
const CHECK_MATCH_FIELDS = ['Country', 'Coffee', 'Process', 'Sample Type', 'Roast ID', 'Osito ID/REF#'];

// Score attributes that get averaged when several cuppers cupped the same sample
const ATTRIBUTE_FIELDS = ['Fragrance', 'Aroma', 'Clean Cup', 'Sweetness', 'Acidity', 'Body',
  'Flavor', 'Aftertaste', 'Balance', 'Uniformity', 'Overall', 'Defect', 'Correction'];

// Note columns made of "; "-separated tags. Tags from several cuppers are merged (no repeats).
const TAG_FIELDS = ['Fragrance/Aroma', 'On the Palate', 'Negative'];


/* ---------------- Menu actions ---------------- */

function refreshImportList() {
  const rows = getPendingRows_();
  const sh = getQueueSheet_();
  writeQueue_(sh, rows);
  sh.activate();
  SpreadsheetApp.getActive().toast(
    rows.length
      ? rows.length + ' cupping row(s) waiting. Tick the ones you want, then use the Cupping Lab menu.'
      : 'Nothing new. Everything in the Lab Data tab has been imported or skipped.',
    'Cupping Lab', 8);
}

function importTickedRows() {
  const ui = SpreadsheetApp.getUi();
  const keys = getTickedKeys_();
  if (!keys.length) {
    ui.alert('Nothing is ticked', 'Tick rows on the "' + QUEUE_SHEET + '" tab first (or run "Refresh import list").', ui.ButtonSet.OK);
    return;
  }
  const answer = ui.alert('Import into Master', 'Copy ' + keys.length + ' ticked row(s) into the Master tab?', ui.ButtonSet.YES_NO);
  if (answer !== ui.Button.YES) return;

  const result = runLocked_(() => {
    const wanted = new Set(keys);
    const items = getPendingRows_().filter(r => wanted.has(r.key));
    if (!items.length) return { added: 0, updated: 0, warnings: [] };
    const res = writeToMaster_(items);
    logRows_(items, 'Imported');
    return res;
  });

  writeQueue_(getQueueSheet_(), getPendingRows_());

  let msg = 'Added ' + result.added + ' new row(s) to the top of Master (just under row 2).';
  if (result.updated) msg += '\nAdded cupper(s) to ' + result.updated + ' existing Master row(s) and moved them to the top (just below the new rows).';
  if (result.warnings.length) msg += '\n\nPlease check:\n• ' + result.warnings.join('\n• ');
  ui.alert('Done', msg, ui.ButtonSet.OK);
}

function skipTickedRows() {
  const ui = SpreadsheetApp.getUi();
  const keys = getTickedKeys_();
  if (!keys.length) {
    ui.alert('Nothing is ticked', 'Tick rows on the "' + QUEUE_SHEET + '" tab first (or run "Refresh import list").', ui.ButtonSet.OK);
    return;
  }
  const answer = ui.alert('Skip rows', 'Skip ' + keys.length + ' ticked row(s)? They will not be imported and will stop showing up in the list.\n\n(To bring one back later, delete its row from the import log.)', ui.ButtonSet.YES_NO);
  if (answer !== ui.Button.YES) return;

  const n = runLocked_(() => {
    const wanted = new Set(keys);
    const items = getPendingRows_().filter(r => wanted.has(r.key));
    if (!items.length) return 0;
    logRows_(items, 'Skipped');
    return items.length;
  });

  writeQueue_(getQueueSheet_(), getPendingRows_());
  ui.alert('Done', 'Skipped ' + n + ' row(s).', ui.ButtonSet.OK);
}

function tickAll() { setAllTicks_(true); }
function untickAll() { setAllTicks_(false); }

function showImportLog() {
  const sh = getLogSheet_();
  sh.showSheet();
  sh.activate();
}


/* ---------------- Queue tab ---------------- */

function getQueueSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(QUEUE_SHEET);
  if (!sh) {
    sh = ss.insertSheet(QUEUE_SHEET, ss.getNumSheets());
    sh.getRange(1, 1, 1, QUEUE_HEADERS.length).setValues([QUEUE_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.setColumnWidth(1, 50);
    sh.setColumnWidth(2, 320);
    sh.setColumnWidth(5, 320);
    sh.hideColumns(QUEUE_KEY_COL);
  }
  return sh;
}

function writeQueue_(sh, rows) {
  const width = QUEUE_HEADERS.length;
  const maxRows = sh.getMaxRows();
  if (maxRows > 1) {
    const old = sh.getRange(2, 1, maxRows - 1, width);
    old.clearContent();
    old.clearDataValidations();
  }
  if (!rows.length) return;

  if (sh.getMaxRows() < rows.length + 1) {
    sh.insertRowsAfter(sh.getMaxRows(), rows.length + 1 - sh.getMaxRows());
  }

  // Work out which rows will merge, so the Note column can say so
  const inMaster = masterLabIdRows_();
  const labCount = {};
  rows.forEach(r => {
    const id = String(r.extra.labSampleId || '').trim();
    if (id) labCount[id] = (labCount[id] || 0) + 1;
  });
  const noteFor = (r) => {
    if (r.blank) return 'Blank, likely a test';
    const id = String(r.extra.labSampleId || '').trim();
    if (!id) return '';
    const notes = [];
    if (inMaster[id]) notes.push('Lab Sample ID already in Master (row ' + inMaster[id] + '): will be added to that row');
    if (labCount[id] > 1) notes.push('Same Lab Sample ID as ' + (labCount[id] - 1) + ' other row(s) here: will merge if imported together');
    return notes.join('. ');
  };

  const data = rows.map(r => [
    false,
    r.sessionLabel,
    r.fields['Date Cupped'] || '',
    r.fields['Table Position'] || '',
    r.fields['Coffee'] || '(blank)',
    r.fields['Country'] || '',
    r.fields['Osito ID/REF#'] || '',
    r.extra.labSampleId || '',
    r.cupper,
    r.noScore ? 'No score' : (r.fields['Score'] || ''),
    noteFor(r),
    r.key
  ]);

  sh.getRange(2, 2, data.length, width - 1).setNumberFormat('@'); // keep everything as shown
  sh.getRange(2, 1, data.length, 1).insertCheckboxes();
  sh.getRange(2, 1, data.length, width).setValues(data);
}

// Returns { 'labSampleId': rowNumber } for Lab Sample IDs already in Master (topmost row wins).
function masterLabIdRows_() {
  const master = SpreadsheetApp.getActive().getSheetByName(MASTER_SHEET);
  const out = {};
  if (!master) return out;
  const lastCol = master.getLastColumn();
  const mh = headerIndex_(master.getRange(1, 1, 1, lastCol).getDisplayValues()[0]);
  if (mh['Lab Sample ID'] === undefined) return out;
  const lastRow = master.getLastRow();
  if (lastRow <= TEMPLATE_ROW) return out;
  master.getRange(TEMPLATE_ROW + 1, mh['Lab Sample ID'] + 1, lastRow - TEMPLATE_ROW, 1).getDisplayValues()
    .forEach((v, i) => {
      const id = String(v[0]).trim();
      if (id && !out[id]) out[id] = TEMPLATE_ROW + 1 + i;
    });
  return out;
}

function getTickedKeys_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(QUEUE_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, QUEUE_KEY_COL).getValues();
  return vals.filter(r => r[0] === true && r[QUEUE_KEY_COL - 1]).map(r => String(r[QUEUE_KEY_COL - 1]));
}

function setAllTicks_(on) {
  const sh = SpreadsheetApp.getActive().getSheetByName(QUEUE_SHEET);
  if (!sh || sh.getLastRow() < 2) {
    SpreadsheetApp.getActive().toast('Run "Refresh import list" first.', 'Cupping Lab', 5);
    return;
  }
  const n = sh.getLastRow() - 1;
  sh.getRange(2, 1, n, 1).setValues(Array.from({ length: n }, () => [on]));
  sh.activate();
}

function runLocked_(fn) {
  const lock = LockService.getDocumentLock();
  lock.waitLock(30000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}


/* ---------------- Reading the lab data ---------------- */

function getPendingRows_() {
  const lab = SpreadsheetApp.getActive().getSheetByName(LAB_SHEET);
  if (!lab) throw new Error('Could not find the "' + LAB_SHEET + '" tab.');
  const data = lab.getDataRange().getDisplayValues();
  if (data.length < 2) return [];

  const headers = data[0].map(h => String(h).trim());
  const done = getLoggedKeys_();
  const counts = {};
  const out = [];

  for (let r = 1; r < data.length; r++) {
    const fields = {};
    headers.forEach((h, j) => {
      if (h && !(h in fields)) fields[h] = String(data[r][j]).trim();
    });

    const sampleId = fields['Sample ID'] || '';
    const sessionId = fields['Session ID'] || '';
    if (!sampleId && !sessionId) continue; // empty line

    const cupper = fields['Cupper'] || '';
    const baseKey = (sampleId || (sessionId + '#' + fields['Table Position'])) + '|' + cupper;
    counts[baseKey] = (counts[baseKey] || 0) + 1;
    const key = counts[baseKey] === 1 ? baseKey : baseKey + '#' + counts[baseKey];
    if (done.has(key)) continue;

    let app = {};
    try { app = JSON.parse(fields['App Data'] || '{}'); } catch (e) { app = {}; }
    const session = app.session || {};
    const sample = app.sample || {};

    out.push({
      key: key,
      sampleId: sampleId,
      sessionId: sessionId,
      sessionLabel: (session.name || fields['Date Cupped'] || 'Unknown session') +
        (fields['Session Code'] ? '  (' + fields['Session Code'] + ')' : ''),
      cupper: cupper,
      noScore: sample.noScore === true,
      blank: !fields['Coffee'] && !fields['Osito ID/REF#'] && !fields['Lab Sample ID'],
      fields: fields,
      extra: {
        labSampleId: fields['Lab Sample ID'] || String(sample.labSampleId || '').trim(),
        moisture: String(sample.moisture || '').trim(),
        waterActivity: String(sample.waterActivity || '').trim(),
        supplier: String(sample.supplier || '').trim(), // SUPPLIER: from the app's Sample ID lookup, via App Data
        sampleId: sampleId
      }
    });
  }
  return out;
}


/* ---------------- Writing to Master ---------------- */

// Writes ticked cuppings into Master.
// MERGE RULE: cuppings are merged ONLY when their Lab Sample ID is an exact match
// (e.g. "7385" and "7385"), no matter what day they were cupped.
// Cuppings with no Lab Sample ID are never merged; each gets its own row.
// Merged cuppings become ONE Master row:
//   - each cupper's score goes in their own score column
//   - the attribute scores are the average of the cuppers
//   - tasting-note tags are merged, general notes are labelled by cupper
// If that Lab Sample ID is already in Master's "Lab Sample ID" column, the new
// cupper is added to that existing row instead of making a new one.
// Returns { added, updated, warnings }.
function writeToMaster_(items) {
  const ss = SpreadsheetApp.getActive();
  const master = ss.getSheetByName(MASTER_SHEET);
  if (!master) throw new Error('Could not find the "' + MASTER_SHEET + '" tab.');

  ensureExtraColumns_(master);

  const lastCol = master.getLastColumn();
  const mh = headerIndex_(master.getRange(1, 1, 1, lastCol).getDisplayValues()[0]);

  const scoreHeaders = Object.values(CUPPER_COLUMNS).concat(OTHER_CUPPER_COLUMNS);
  const needed = FIELD_MAP.map(p => p[1])
    .concat(['Date Cupped', 'Frag/Aroma', 'Overall', 'Defect', 'Correction'])
    .concat(scoreHeaders)
    .concat(EXTRA_COLUMNS.map(x => x.header))
    .concat([HISTORY_COLUMN]);
  const missing = needed.filter(n => mh[n] === undefined);
  if (missing.length) throw new Error('Master is missing these column headers: ' + missing.join(', '));

  const warnings = [];

  // Group the ticked cuppings by exact Lab Sample ID.
  // No Lab Sample ID = its own group (never merged).
  const groups = [];
  const byLabId = {};
  items.forEach(it => {
    const labId = String(it.extra.labSampleId || '').trim();
    if (!labId) { groups.push({ labId: '', items: [it] }); return; }
    if (!byLabId[labId]) { byLabId[labId] = { labId: labId, items: [] }; groups.push(byLabId[labId]); }
    byLabId[labId].items.push(it);
  });

  // Find Lab Sample IDs already in Master (exact match, topmost row wins)
  const idCol = mh['Lab Sample ID'];
  const existingRow = {};
  const lastRow = master.getLastRow();
  if (lastRow > TEMPLATE_ROW) {
    master.getRange(TEMPLATE_ROW + 1, idCol + 1, lastRow - TEMPLATE_ROW, 1).getDisplayValues()
      .forEach((v, i) => {
        const id = String(v[0]).trim();
        if (id && !existingRow[id]) existingRow[id] = TEMPLATE_ROW + 1 + i;
      });
  }

  const newGroups = groups.filter(g => !g.labId || !existingRow[g.labId]);
  const oldGroups = groups.filter(g => g.labId && existingRow[g.labId]);

  // 1) Add new cuppers to rows already in Master (done first, before rows shift)
  oldGroups.forEach(g => addToExistingRow_(master, mh, existingRow[g.labId], g.items, warnings));

  // 2) Move those rows up to the top of Master (just under row 2).
  //    Going from the lowest row upward keeps the other row numbers correct while moving.
  const toMove = oldGroups.map(g => existingRow[g.labId]).sort((a, b) => a - b);
  toMove.forEach(r => {
    if (r > TEMPLATE_ROW + 1) master.moveRows(master.getRange(r, 1), TEMPLATE_ROW + 1);
  });

  // 3) Insert new rows for new samples (these go above the rows moved in step 2)
  const n = newGroups.length;
  if (n) {
    const start = INSERT_AFTER_ROW + 1;
    master.insertRowsAfter(INSERT_AFTER_ROW, n);
    const template = master.getRange(TEMPLATE_ROW, 1, 1, lastCol);
    for (let i = 0; i < n; i++) {
      template.copyTo(master.getRange(start + i, 1, 1, lastCol));
    }

    TEXT_FIELDS.forEach(name => master.getRange(start, mh[name] + 1, n, 1).setNumberFormat('@'));
    EXTRA_COLUMNS.forEach(x => master.getRange(start, mh[x.header] + 1, n, 1).setNumberFormat(x.format));

    const block = master.getRange(start, 1, n, lastCol);
    const formulas = block.getFormulas();
    const values = block.getValues();
    const out = values.map((row, i) => row.map((v, j) => formulas[i][j] || v));
    const scoreCols = scoreHeaders.map(h => mh[h]);

    newGroups.forEach((g, i) => {
      const rowNum = start + i;
      const row = out[i];
      const list = g.items;
      const scored = list.filter(it => !it.noScore);
      const forAverage = scored.length ? scored : list;
      const first = (name) => firstNonBlank_(list.map(it => it.fields[name]));

      const disagreements = [];
      if (list.length > 1) {
        CHECK_MATCH_FIELDS.forEach(name => {
          const vals = Array.from(new Set(list.map(it => String(it.fields[name] || '').trim()).filter(String)));
          if (vals.length > 1) {
            warnings.push('Lab Sample ID ' + g.labId + ': cuppers disagree on ' + name + ' (' + vals.join(' vs ') + '). Used "' + first(name) + '".');
            disagreements.push('Cuppers disagreed on ' + name + ' (' + vals.map(v => '"' + v + '"').join(' vs ') + '); kept "' + first(name) + '".');
          }
        });
      }

      FIELD_MAP.forEach(pair => {
        const labName = pair[0];
        const masterName = pair[1];
        const c = mh[masterName];

        if (LOOKUP_FIELDS.indexOf(masterName) !== -1) {
          const raw = first(labName);
          if (raw) row[c] = raw;
          else if (!first('Osito ID/REF#')) row[c] = '';
          // otherwise leave the lookup formula in place
          return;
        }
        if (ATTRIBUTE_FIELDS.indexOf(labName) !== -1) {
          row[c] = average_(forAverage.map(it => it.fields[labName]));
          return;
        }
        if (TAG_FIELDS.indexOf(labName) !== -1) {
          row[c] = mergeTags_(list.map(it => it.fields[labName]));
          return;
        }
        if (labName === 'General Notes') {
          row[c] = list.length === 1 ? (list[0].fields['General Notes'] || '') : labelledNotes_(list);
          return;
        }
        const raw = first(labName);
        row[c] = NUMBER_FIELDS.indexOf(labName) !== -1 ? toNumber_(raw) : raw;
      });

      const dateText = first('Date Cupped');
      row[mh['Date Cupped']] = parseLabDate_(dateText) || dateText || '';

      EXTRA_COLUMNS.forEach(x => {
        const v = firstNonBlank_(list.map(it => it.extra[x.source]));
        row[mh[x.header]] = x.format === '@' ? v : toNumber_(v);
      });

      // SUPPLIER: fill Master's Supplier column only when the app had one; otherwise leave the template's cell as is.
      if (mh[SUPPLIER_HEADER] !== undefined) {
        const supplier = firstNonBlank_(list.map(it => it.extra.supplier));
        if (supplier) row[mh[SUPPLIER_HEADER]] = supplier;
      }

      // Scores: each cupper in their own column
      scoreCols.forEach(c => { row[c] = ''; });
      const taken = new Set();
      list.forEach(it => {
        const col = pickScoreColumn_(it.cupper, taken);
        if (!col) {
          warnings.push('No empty score column left for ' + cupperName_(it) + ' on "' + (first('Coffee') || 'blank coffee') + '". Their score was not added.');
          return;
        }
        taken.add(col);
        let score;
        if (it.noScore) score = 0;
        else if (list.length === 1) score = scoreFormula_(mh, rowNum);      // one cupper: live formula from the row
        else score = toNumber_(it.fields['Score']);                          // several cuppers: each person's own score
        row[mh[col]] = score;
      });

      // Plain-English history
      let history = 'Imported ' + today_() + ' from the cupping app. ';
      if (list.length === 1) {
        history += 'Cupped by ' + describeCupping_(list[0]) + '.';
      } else {
        history += 'Merged ' + list.length + ' cuppings of Lab Sample ID ' + g.labId + ': ' +
          joinAnd_(list.map(describeCupping_)) + '. Attribute scores are the average of these cuppings.';
      }
      if (disagreements.length) history += ' ' + disagreements.join(' ');
      row[mh[HISTORY_COLUMN]] = history;
    });

    block.setValues(out);
  }

  return { added: n, updated: oldGroups.length, warnings: warnings };
}

// Adds more cuppers to a sample that is already in Master.
// Only fills empty score columns and adds to the notes; nothing already there is erased.
// The attribute scores already in the row are left as they are.
function addToExistingRow_(master, mh, rowNum, list, warnings) {
  const lastCol = master.getLastColumn();
  const range = master.getRange(rowNum, 1, 1, lastCol);
  const shown = range.getDisplayValues()[0];
  const coffee = shown[mh['Coffee']] || 'blank coffee';

  const labId = shown[mh['Lab Sample ID']];
  const disagreements = [];

  CHECK_MATCH_FIELDS.forEach(name => {
    const inRow = String(shown[mh[name]] || '').trim();
    list.forEach(it => {
      const v = String(it.fields[name] || '').trim();
      if (inRow && v && v !== inRow) {
        warnings.push('Lab Sample ID ' + labId + ': ' + cupperName_(it) + ' has ' + name + ' "' + v + '" but Master has "' + inRow + '". Master was left as is.');
        disagreements.push(cupperName_(it) + ' recorded ' + name + ' as "' + v + '" but this row says "' + inRow + '"; the row was left as is.');
      }
    });
  });

  const scoreHeaders = Object.values(CUPPER_COLUMNS).concat(OTHER_CUPPER_COLUMNS);
  const taken = new Set(scoreHeaders.filter(h => String(shown[mh[h]]).trim() !== ''));

  list.forEach(it => {
    const col = pickScoreColumn_(it.cupper, taken);
    if (!col) {
      warnings.push('No empty score column left for ' + cupperName_(it) + ' on "' + coffee + '" (Lab Sample ID ' + labId + '). Their score was not added.');
      return;
    }
    taken.add(col);
    master.getRange(rowNum, mh[col] + 1).setValue(it.noScore ? 0 : toNumber_(it.fields['Score']));
  });

  // Merge tag notes
  TAG_FIELDS.forEach(name => {
    const c = mh[name];
    const merged = mergeTags_([shown[c]].concat(list.map(it => it.fields[name])));
    if (merged !== shown[c]) master.getRange(rowNum, c + 1).setValue(merged);
  });

  // Add general notes, labelled by cupper
  const gc = mh['General Notes'];
  const addNotes = labelledNotes_(list);
  if (addNotes) {
    const now = shown[gc] ? shown[gc] + ' | ' + addNotes : addNotes;
    master.getRange(rowNum, gc + 1).setValue(now);
  }

  // Fill extra columns only if empty
  EXTRA_COLUMNS.forEach(x => {
    const c = mh[x.header];
    if (String(shown[c]).trim() !== '') return;
    const v = firstNonBlank_(list.map(it => it.extra[x.source]));
    if (!v) return;
    const cell = master.getRange(rowNum, c + 1);
    cell.setNumberFormat(x.format);
    cell.setValue(x.format === '@' ? v : toNumber_(v));
  });

  // SUPPLIER: fill Master's Supplier only if it is empty there and the app has one (never overwrites)
  if (mh[SUPPLIER_HEADER] !== undefined && String(shown[mh[SUPPLIER_HEADER]]).trim() === '') {
    const supplier = firstNonBlank_(list.map(it => it.extra.supplier));
    if (supplier) master.getRange(rowNum, mh[SUPPLIER_HEADER] + 1).setValue(supplier);
  }

  // Plain-English history
  const hc = mh[HISTORY_COLUMN];
  let add = today_() + ': Added ' + joinAnd_(list.map(describeCupping_)) +
    ' to this row (same Lab Sample ID ' + labId + '). Attribute scores were not changed.';
  if (disagreements.length) add += ' ' + disagreements.join(' ');
  master.getRange(rowNum, hc + 1).setValue(shown[hc] ? shown[hc] + ' ' + add : add);

  warnings.push('Lab Sample ID ' + labId + ' ("' + coffee + '") was already in Master, so ' +
    joinAnd_(list.map(cupperName_)) + (list.length === 1 ? ' was' : ' were') + ' added to that row and it was moved to the top. Its attribute scores were not changed.');
}

// Picks the score column for a cupper: their own column if free, otherwise the first free "Other" column.
function pickScoreColumn_(cupper, taken) {
  const own = CUPPER_COLUMNS[cupper];
  if (own && !taken.has(own)) return own;
  for (let i = 0; i < OTHER_CUPPER_COLUMNS.length; i++) {
    if (!taken.has(OTHER_CUPPER_COLUMNS[i])) return OTHER_CUPPER_COLUMNS[i];
  }
  return null;
}

function today_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'MM/dd/yyyy');
}

// e.g. "David Stallings on 11/17/2026 (score 86)"
function describeCupping_(it) {
  const raw = it.fields['Date Cupped'] || '';
  const d = parseLabDate_(raw);
  const when = d ? Utilities.formatDate(d, Session.getScriptTimeZone(), 'MM/dd/yyyy') : (raw.split(',')[0] || 'an unknown date');
  const score = it.noScore ? 'no score' : ('score ' + (it.fields['Score'] || '?'));
  return cupperName_(it) + ' on ' + when + ' (' + score + ')';
}

// ["a"] -> "a"; ["a","b"] -> "a and b"; ["a","b","c"] -> "a, b and c"
function joinAnd_(arr) {
  if (arr.length <= 1) return arr.join('');
  return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
}

function cupperName_(it) {
  return it.cupper || 'an unnamed cupper';
}

function labelledNotes_(list) {
  return list
    .filter(it => it.fields['General Notes'])
    .map(it => (it.cupper ? it.cupper.split(' ')[0] : 'Unnamed') + ': ' + it.fields['General Notes'])
    .join(' | ');
}

function mergeTags_(values) {
  const seen = new Set();
  const out = [];
  values.forEach(v => String(v || '').split(';').forEach(t => {
    const tag = t.trim();
    if (tag && !seen.has(tag.toLowerCase())) { seen.add(tag.toLowerCase()); out.push(tag); }
  }));
  return out.join('; ');
}

function average_(values) {
  const nums = values.filter(v => v !== '' && v !== null && v !== undefined).map(Number).filter(n => !isNaN(n));
  if (!nums.length) return '';
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function firstNonBlank_(values) {
  for (let i = 0; i < values.length; i++) {
    const v = String(values[i] || '').trim();
    if (v) return v;
  }
  return '';
}

// Adds any missing extra columns to the far right of Master, copying the
// header style from the current last header cell. Existing columns never move.
function ensureExtraColumns_(master) {
  const lastCol = master.getLastColumn();
  const headers = master.getRange(1, 1, 1, lastCol).getDisplayValues()[0].map(h => String(h).trim());
  const toAdd = EXTRA_COLUMNS.map(x => x.header).concat([HISTORY_COLUMN]).filter(h => headers.indexOf(h) === -1);
  if (!toAdd.length) return;

  if (master.getMaxColumns() < lastCol + toAdd.length) {
    master.insertColumnsAfter(master.getMaxColumns(), lastCol + toAdd.length - master.getMaxColumns());
  }
  const newHeaders = master.getRange(1, lastCol + 1, 1, toAdd.length);
  master.getRange(1, lastCol).copyTo(newHeaders, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  newHeaders.setValues([toAdd]);
}

function scoreFormula_(mh, r) {
  const fa = colLetter_(mh['Frag/Aroma']);
  const ov = colLetter_(mh['Overall']);
  const d = colLetter_(mh['Defect']);
  const c = colLetter_(mh['Correction']);
  return '=CEILING((SUM(' + fa + r + ':' + ov + r + ')-' + d + r + '+' + c + r + '),0.25)';
}


/* ---------------- Import log ---------------- */

function getLogSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(LOG_SHEET);
  if (!sh) {
    const current = ss.getActiveSheet();
    sh = ss.insertSheet(LOG_SHEET, ss.getNumSheets());
    sh.getRange(1, 1, 1, 6).setValues([['Import Key', 'Status', 'Logged At', 'Session', 'Coffee', 'Cupper']]);
    sh.setFrozenRows(1);
    sh.hideSheet();
    if (current) current.activate();
  }
  return sh;
}

function getLoggedKeys_() {
  const sh = getLogSheet_();
  const last = sh.getLastRow();
  if (last < 2) return new Set();
  return new Set(sh.getRange(2, 1, last - 1, 1).getDisplayValues().map(r => r[0]).filter(String));
}

function logRows_(items, status) {
  const sh = getLogSheet_();
  const now = new Date();
  const rows = items.map(it => [it.key, status, now, it.sessionLabel, it.fields['Coffee'] || '', it.cupper]);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 6).setValues(rows);
}


/* ---------------- Helpers ---------------- */

function headerIndex_(headerRow) {
  const map = {};
  headerRow.forEach((h, i) => {
    const k = String(h).trim();
    if (k && map[k] === undefined) map[k] = i;
  });
  return map;
}

function colLetter_(idx0) {
  let n = idx0 + 1, s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function toNumber_(s) {
  if (s === '' || s === null || s === undefined) return '';
  const n = Number(s);
  return isNaN(n) ? s : n;
}

// Handles "11/18/2026, 12:02:46 PM" and day-first "18/11/2026, 11:34:37 am"
function parseLabDate_(s) {
  const m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]\.?m\.?)?)?/i);
  if (!m) return null;
  const a = +m[1], b = +m[2], y = +m[3];
  let month = a, day = b;
  if (a > 12 && b <= 12) { day = a; month = b; }
  let h = m[4] ? +m[4] : 0;
  const min = m[5] ? +m[5] : 0;
  const sec = m[6] ? +m[6] : 0;
  const ap = m[7] ? m[7].toLowerCase().replace(/\./g, '') : '';
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return new Date(y, month - 1, day, h, min, sec);
}
