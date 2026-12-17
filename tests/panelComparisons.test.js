import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCoffeeComparisons, parseLabSampleIds, planCoffeeComparisons, planLabSampleGroups, suggestSessionComparisons } from '../src/lib/panelComparisons.js';

test('two cuppers and five coffees produce five ordered comparisons, not one combined coffee', () => {
  const text=Array.from({length:5},(_,i)=>`david-${i+1}, maria-${i+1}`).join('\n');
  const lines=parseCoffeeComparisons(text);
  const records=lines.flatMap((ids,index)=>ids.map(id=>({id,sample:{ositoId:`lot-${index}`,lotName:`Coffee ${index+1}`}})));
  const groups=planCoffeeComparisons(lines,records.reverse());
  assert.equal(groups.length,5);
  assert.deepEqual(groups.map(g=>g.ids),lines);
  assert.deepEqual(groups.map(g=>g.name),['Coffee 1','Coffee 2','Coffee 3','Coffee 4','Coffee 5']);
});
test('blank lines and extra cuppers are supported; duplicate IDs and missing records cannot silently alter grouping', () => {
  assert.deepEqual(parseCoffeeComparisons(' A, B, C\r\n\r\n D, E '),[['A','B','C'],['D','E']]);
  assert.throws(()=>parseCoffeeComparisons('A,B\nB,C'),/more than once/);
  assert.throws(()=>parseCoffeeComparisons('A B'),/commas/);
  assert.throws(()=>planCoffeeComparisons([['A','missing']],[{id:'A',sample:{}}]),/not found/);
});
test('session suggestions match explicit lot IDs, never table position or name alone', () => {
  const records=[
    {id:'A',sample:{ositoId:'488.26',lotName:'Esperanza',roastId:'Roast A'}},
    {id:'B',sample:{ositoId:' 488.26 ',lotName:'Esperanza',roastId:'Roast B'}},
    {id:'C',sample:{ositoId:'489.26',lotName:'Esperanza'}},
    {id:'D',sample:{lotName:'Same name'}},
    {id:'E',sample:{lotName:'Same name'}}
  ];
  const result=suggestSessionComparisons(records);
  assert.deepEqual(result.groups.map(g=>g.ids),[['A','B'],['C'],['D'],['E']]);
  assert.equal(result.warning,'');
});
test('without Osito IDs, coffees from two sessions pair by table position instead', () => {
  const records=[
    {id:'d1',sessionCode:'HBBS',position:1,sample:{lotName:'Coffee 1'}},
    {id:'d2',sessionCode:'HBBS',position:2,sample:{lotName:'Coffee 2'}},
    {id:'k1',sessionCode:'SLRT',position:1,sample:{lotName:'Coffee 1'}},
    {id:'k2',sessionCode:'SLRT',position:2,sample:{lotName:'Coffee 2'}}
  ];
  const result=suggestSessionComparisons(records);
  assert.deepEqual(result.groups.map(g=>g.ids),[['d1','k1'],['d2','k2']]);
  assert.equal(result.warning,'');
});
test('uneven coffee counts between sessions still pair by position and warn instead of silently dropping extras', () => {
  const records=[
    {id:'d1',sessionCode:'HBBS',position:1,sample:{lotName:'Coffee 1'}},
    {id:'d2',sessionCode:'HBBS',position:2,sample:{lotName:'Coffee 2'}},
    {id:'d3',sessionCode:'HBBS',position:3,sample:{lotName:'Coffee 3'}},
    {id:'k1',sessionCode:'SLRT',position:1,sample:{lotName:'Coffee 1'}},
    {id:'k2',sessionCode:'SLRT',position:2,sample:{lotName:'Coffee 2'}}
  ];
  const result=suggestSessionComparisons(records);
  assert.deepEqual(result.groups.map(g=>g.ids),[['d1','k1'],['d2','k2'],['d3']]);
  assert.match(result.warning,/different coffee counts/);
});
test('a lone session without Osito IDs has nothing to pair against, so coffees stay separate', () => {
  const records=[
    {id:'d1',sessionCode:'HBBS',position:1,sample:{lotName:'Coffee 1'}},
    {id:'d2',sessionCode:'HBBS',position:2,sample:{lotName:'Coffee 2'}}
  ];
  const result=suggestSessionComparisons(records);
  assert.deepEqual(result.groups.map(g=>g.ids),[['d1'],['d2']]);
  assert.equal(result.warning,'');
});

test('panel reports show Moisture/Water Activity only for evaluations of one provable Lab Sample ID', async () => {
  const { sharedLabMeasurements } = await import('../src/lib/panelComparisons.js');
  const ev = (labSampleId, moisture, waterActivity) => ({ sample: { labSampleId, moisture, waterActivity } });
  assert.deepEqual(sharedLabMeasurements([ev('7385', '10.7', '0.56'), ev('7385', '10.7', '0.56')]), { moisture: '10.7', waterActivity: '0.56' });
  assert.deepEqual(sharedLabMeasurements([ev('7385', '10.7', ''), ev('7385', '', '0.56')]), { moisture: '10.7', waterActivity: '0.56' }, 'blank on one side is fine');
  assert.deepEqual(sharedLabMeasurements([ev('7385', '10.7', '0.56'), ev('7386', '10.7', '0.56')]), { moisture: '', waterActivity: '' }, 'different samples');
  assert.deepEqual(sharedLabMeasurements([ev('', '10.7', '0.56'), ev('', '10.7', '0.56')]), { moisture: '', waterActivity: '' }, 'no Lab Sample ID proves nothing');
  assert.deepEqual(sharedLabMeasurements([ev('7385', '10.7', '0.56'), { cupper: 'x' }]), { moisture: '', waterActivity: '' }, 'an evaluation without sample data');
  assert.deepEqual(sharedLabMeasurements([ev('7385', '10.7', '0.56'), ev('7385', '11.2', '0.56')]), { moisture: '', waterActivity: '0.56' }, 'disagreeing values are left off');
});

test('panel reports show Sample Type only when the cuppings agree on it', async () => {
  const { sharedSampleType } = await import('../src/lib/panelComparisons.js');
  const ev = (sampleType, labSampleId = '') => ({ sample: { sampleType, labSampleId } });
  assert.equal(sharedSampleType([ev('Arrival', '1'), ev('arrival ', '2')]), 'Arrival', 'different samples, same type');
  assert.equal(sharedSampleType([ev('Arrival'), ev('Offer')]), '', 'types differ');
  assert.equal(sharedSampleType([ev('Arrival', '1'), ev('', '2')]), '', 'unknown on a different sample');
  assert.equal(sharedSampleType([ev('Arrival', '7385'), ev('', '7385')]), 'Arrival', 'blank is fine for the same sample');
  assert.equal(sharedSampleType([ev(''), ev('')]), '');
  assert.equal(sharedSampleType([ev('Arrival'), { cupper: 'x' }]), '');
});

test('Lab Sample IDs can be separated by new lines, commas, semicolons or spaces, with repeats dropped', () => {
  assert.deepEqual(parseLabSampleIds('3835\n3836, 3837;3838   3835\r\n 3839 '), ['3835', '3836', '3837', '3838', '3839']);
  assert.deepEqual(parseLabSampleIds('ab1 AB1'), ['ab1']);
  assert.throws(() => parseLabSampleIds(' , \n '), /at least one Lab Sample ID/);
});

test('each Lab Sample ID becomes one coffee holding all its cuppings, and problems are reported', () => {
  const evaluation = (id, cupper, labSampleId, extra = {}) => ({ id, cupper, sample: { labSampleId, lotName: extra.lot || '', ositoId: extra.osito || '' } });
  const evaluations = [
    evaluation('a', 'Ann', '3835', { lot: 'Mutana' }), evaluation('b', 'Bob', ' 3835 '), evaluation('c', 'Ann', '3835'),
    evaluation('d', 'Ann', '3836', { osito: '488.26' }), evaluation('e', 'Bob', '9999')
  ];
  const plan = planLabSampleGroups(['3835', '3836', '4000'], evaluations);
  assert.equal(plan.groups.length, 2);
  assert.deepEqual(plan.groups[0].ids, ['a', 'b', 'c']);
  assert.equal(plan.groups[0].name, 'Mutana');
  assert.equal(plan.groups[1].name, '488.26');
  assert.deepEqual(plan.missing, ['4000']);
  assert.deepEqual(plan.repeats, ['Ann cupped 3835 2 times']);
  assert.deepEqual(plan.summaries, ['3835: 3 cuppings from 2 cuppers', '3836: 1 cupping from 1 cupper']);
});

test('saving a Panel Report keeps everything the report needs but roughly halves its size', async () => {
  const { aggregateEvaluations, asPanelEvaluation } = await import('../src/lib/collaboration.js');
  const { compactPanelForSave } = await import('../src/lib/panelComparisons.js');
  const sample = { syncId: 'x', noScore: false, ositoId: '488.26', labSampleId: '3835', lotName: 'Mutana', moisture: '10.5', waterActivity: '0.55', sampleType: 'Green', supplier: 'S', country: 'Rwanda', scores: { fragrance: 8, aroma: 8, cleanCup: 8, sweetness: 8, acidity: 8, mouthfeel: 8, flavor: 8, aftertaste: 8, balance: 8, overall: 8 }, notes: { fragAromaTags: ['Jasmine'], inCupTags: ['Peach'], negativeTags: [], otherText: 'Lovely' } };
  const evaluations = ['Ann', 'Bob'].map((cupper, i) => asPanelEvaluation({ id: 'e' + i, source: 'primary', sample: { ...sample, syncId: 'e' + i }, cupper, sessionName: 'QA', date: '2026-12-01', sessionCode: 'AAAA-AAAA', sourceSessionId: 's' + i, position: i }));
  const panel = { title: 'T', coffees: [{ name: 'Mutana', summary: 'Nice', sample, evaluations }] };
  const slim = compactPanelForSave(panel);
  assert.ok(JSON.stringify(slim).length < JSON.stringify(panel).length * 0.7);
  assert.deepEqual(aggregateEvaluations(slim.coffees[0].evaluations), aggregateEvaluations(panel.coffees[0].evaluations));
  assert.deepEqual(slim.coffees[0].evaluations.map(e => e.cupper), ['Ann', 'Bob']);
  assert.equal(slim.coffees[0].evaluations[0].sample.labSampleId, '3835');
  assert.equal(slim.coffees[0].evaluations[0].sourceSessionId, undefined);
  assert.equal(slim.coffees[0].sample.country, 'Rwanda');
  assert.equal(slim.coffees[0].sample.scores, undefined);
  assert.equal(slim.coffees[0].summary, 'Nice');
});
