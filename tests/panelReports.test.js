import test from 'node:test';
import assert from 'node:assert/strict';
import { filterPanelReports, panelReportName } from '../src/lib/panelReports.js';

const reports = [
  { id: 'a', title: 'Muralla comparison', createdAt: '2026-12-09T10:00:00.000Z', coffeeCount: 2, names: ['La Muralla #2', 'La Muralla #3'], ositoIds: ['414.26', '415.26'], cuppers: ['María', 'David'] },
  { id: 'b', title: '', createdAt: '2026-11-01T10:00:00.000Z', coffeeCount: 1, names: ['Mutana 1 Washed'], ositoIds: ['488.26'], cuppers: ['Ana'] }
];

test('Panel Report search matches name, coffee, Osito ID and cupper, ignoring case and accents', () => {
  assert.deepEqual(filterPanelReports(reports, '').map(r => r.id), ['a', 'b']);
  assert.deepEqual(filterPanelReports(reports, 'MURALLA').map(r => r.id), ['a']);
  assert.deepEqual(filterPanelReports(reports, '488').map(r => r.id), ['b']);
  assert.deepEqual(filterPanelReports(reports, 'maria').map(r => r.id), ['a']);
  assert.deepEqual(filterPanelReports(reports, 'muralla david').map(r => r.id), ['a'], 'every word must match');
  assert.deepEqual(filterPanelReports(reports, 'zzz'), []);
});

test('Panel Report name falls back to the coffee names, never the ID', () => {
  assert.equal(panelReportName(reports[0]), 'Muralla comparison');
  assert.equal(panelReportName(reports[1]), 'Mutana 1 Washed');
  assert.equal(panelReportName({ id: 'long-id', names: [] }), 'Untitled report');
});
