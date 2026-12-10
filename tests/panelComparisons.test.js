import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCoffeeComparisons, planCoffeeComparisons, suggestSessionComparisons } from '../src/lib/panelComparisons.js';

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
