import { createPortal } from 'react-dom';
import useSharedAutosave from '../hooks/useSharedAutosave';
import React, { useEffect, useRef, useState } from 'react';
import SessionEvaluation from './SessionEvaluation';
import FlavorWheel from './FlavorWheel';
import SpiderGraph from './SpiderGraph';
import LexiconSearch from './LexiconSearch';
import PanelPasswordDialog from './PanelPasswordDialog';
import RecallPanelDialog from './RecallPanelDialog';
import PanelReportsList from './PanelReportsList';
import SharedCuppingList from './SharedCuppingList';
import { rememberSharedCupping } from '../lib/sharedCuppingSearch';
import CollaborationPdfDialog from './CollaborationPdfDialog';
import { acceptsPanelPassword } from '../lib/panelAccess';
import { INITIAL_SCORE } from '../constants';
import { LEXICON_OPTIONS } from '../lib/lexicon';
import { nextTagModifier } from '../lib/tagModifiers';
import { translate } from '../i18n';
import { parseCoffeeComparisons, parseLabSampleIds, planCoffeeComparisons, planLabSampleGroups, suggestSessionComparisons, compactPanelForSave, PANEL_SAVE_LIMIT, LAB_LOOKUP_BATCH } from '../lib/panelComparisons';
import { aggregateEvaluations, asPanelEvaluation, collaborationRequest, emptyContribution, evaluationScore, getChimesEnabled, getCupper, getDefaultLexicon, getOsitoMode, getOsitoPassword, getReadyMinutes, hostTokenFor, invitationUrl, normalizeInviteCode, notesFields, readSharedReport, setChimesEnabled, setCupper, setDefaultLexicon, setOsitoMode, setOsitoPassword, setReadyMinutes, tokenFor } from '../lib/collaboration';
import './collaboration.css';
import { displaySessionName } from '../lib/sessionDisplay';

const t = key => translate('en', key);
const modes = [['quick','Quick feedback','Add a final score, sensory tags, and notes.'],['full','Full evaluation','Score each cupping attribute, with sensory tags and notes.']];
function ModePicker({ value, onChange, legend='Choose your form · switch anytime; your data stays' }) { return <fieldset className="collab-modes"><legend>{legend}</legend>{modes.map(([id,title,description])=><label key={id} className={value===id?'selected':''}><input type="radio" name="evaluation-mode" checked={value===id} onChange={()=>onChange(id)}/><span><strong>{title}</strong><small>{description}</small></span></label>)}</fieldset>; }
function formatScore(score) { return score == null ? '—' : score.toFixed(2); }
function ReportCoffee({ coffee, evaluations, panel = false, summary, onSummary }) {
  const result=aggregateEvaluations(evaluations);
  return <article className="collab-coffee report-screen">
    {coffee.processing && coffee.processing!=='Select One' && <div className="collab-eyebrow">{coffee.processing==='Other'?coffee.processingOther:coffee.processing}</div>}
    <div className="collab-row"><div><h2>{coffee.lotName||'Coffee'}</h2><p className="collab-muted">{coffee.ositoId&&`Osito ID: ${coffee.ositoId}`}</p></div><div className="collab-average"><span>{formatScore(result.score)}</span><small>{result.scoreCount} scores · {result.contributorCount} evaluations</small></div></div>
    <div className="collab-report-grid"><section><h3>Flavor profile</h3><FlavorWheel notes={result.notes} language="en" t={t} einkMode={false} forceCategoryKey categoriesOnly={!panel}/>{panel&&result.attributes&&<><h3>Attribute Map</h3><SpiderGraph scores={result.attributes} size={280} language="en"/></>}</section><section>{notesFields.map(([key,label])=><div className="collab-sensory" key={key}><h4>{label}</h4>{result.counts[key].length?result.counts[key].map(({tag,count})=><span className="collab-tag" key={tag}>{tag} <small>· {count}</small></span>):<p className="collab-muted">None.</p>}</div>)}</section></div>
    {panel ? <section className="collab-panel-summary"><h3>Panel observations</h3>{onSummary?<><p>{summary?.trim()||'None.'}</p><details><summary>Edit panel observations</summary><textarea aria-label="Panel observations" value={summary||''} placeholder="None." onChange={e=>onSummary(e.target.value)}/></details></>:<p>{summary?.trim()||'None.'}</p>}<p className="collab-muted">Cupped by {[...new Set(evaluations.map(e=>e.cupper||'Unnamed cupper'))].join(', ')}</p></section> : <section><h3>Each cupper’s perspective</h3>{evaluations.map((entry,index)=><details key={entry.id||index} className="collab-perspective"><summary>{entry.cupper||'Host'} <span>{formatScore(evaluationScore(entry))}</span></summary>{notesFields.map(([key,label])=><p key={key}><strong>{label}</strong> · {(entry.notes?.[key]||[]).join(', ')||(key==='negativeTags'?'None':'Not provided')}</p>)}<p className="collab-muted">{[[entry.notes?.sweetnessLevel,"sweetness"],[entry.notes?.acidityLevel,"acidity"]].filter(([level])=>level).map(([level,label])=>`${level} ${label}`).join(" · ")}</p><p className="collab-prose">{entry.notes?.otherText}</p></details>)}</section>}
  </article>;
}

export default function Collaboration({ initialView='settings', session, initialCode='', onClose }) {
  const [view,setView]=useState(initialView),[name,setName]=useState(getCupper),[code,setCode]=useState(initialCode),[data,setData]=useState(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const [selected,setSelected]=useState(()=>new Set(session?.samples.map(s=>s.syncId)||[])),[mode,setMode]=useState('quick'),[blind,setBlind]=useState(false),[sampleId,setSampleId]=useState(''),[loaded,setLoaded]=useState(false);
  const [password,setPassword]=useState(''),[identifiers,setIdentifiers]=useState(''),[records,setRecords]=useState([]),[groups,setGroups]=useState([]),[title,setTitle]=useState('Osito Panel Report'),[panelId,setPanelId]=useState(''),[savedPanel,setSavedPanel]=useState(null);
  const [panelUnlocked,setPanelUnlocked]=useState(false),[comparisonMode,setComparisonMode]=useState('lab'),[labInput,setLabInput]=useState('');
  const [sessionCodesInput,setSessionCodesInput]=useState('');
  const [pdfOptions,setPdfOptions]=useState(null);
  const [showRecallPanel,setShowRecallPanel]=useState(false),[fromList,setFromList]=useState(false),[needsPassword,setNeedsPassword]=useState(false);
  const [lexicon,setLexicon]=useState(getDefaultLexicon);
  const [chimesEnabled,setChimesOn]=useState(getChimesEnabled),[readyMinutesInput,setReadyMinutesInput]=useState(()=>String(getReadyMinutes()));
  const [ositoMode,setOsitoState]=useState(getOsitoMode),[ositoPrompt,setOsitoPrompt]=useState(false);
  const actionOrigin=useRef(null),feedbackRef=useRef(null);
  const [feedback,setFeedback]=useState(null);
  const autosave=useSharedAutosave(data?.invitation.code||'',data,(entries,savedCode)=>setData(previous=>normalizeInviteCode(previous?.invitation.code)===normalizeInviteCode(savedCode)?{...previous,entries:[...previous.entries.filter(e=>!entries.some(saved=>saved.id===e.id)),...entries.map(e=>({...e,own:true}))]}:previous));
  useEffect(()=>{feedbackRef.current?.remove();feedbackRef.current=null;setFeedback(null);},[view]);
  useEffect(()=>()=>feedbackRef.current?.remove(),[]);
  const cacheResult=result=>{try{localStorage.setItem('osito_shared_snapshot_'+normalizeInviteCode(result.invitation.code),JSON.stringify(result));}catch{setError('Device storage is full. Keep this page open while cupping; offline reload is unavailable.');}};

  const run=async action=>{const origin=actionOrigin.current;feedbackRef.current?.remove();if(origin?.isConnected){const node=document.createElement('span');node.className='collab-action-feedback';origin.insertAdjacentElement('afterend',node);feedbackRef.current=node;setFeedback(node);}setBusy(true);setError('');setMessage('');try{return await action();}catch(e){setError(e.message||'Unable to complete this request.');return null;}finally{setBusy(false);}};
  const load=async (currentCode=code,remember=true)=>{
    let result;
    try{if(!navigator.onLine)throw new Error('Offline');result=await readSharedReport(currentCode);}catch(e){try{result=JSON.parse(localStorage.getItem('osito_shared_snapshot_'+normalizeInviteCode(currentCode))||'null');}catch{}if(!result||navigator.onLine)throw e;}
    if(!result.invitation)throw new Error('Shared reports require the updated Google Apps Script deployment.');
    cacheResult(result);
    if(remember)rememberSharedCupping(result);
    setData(result);setCode(result.invitation.code);setSampleId(previous=>result.coffees.some(s=>s.syncId===previous)?previous:result.coffees[0]?.syncId||'');
    setLoaded(true);return result;
  };
  useEffect(()=>{if(!initialCode)return;let active=true;
    try{const cached=JSON.parse(localStorage.getItem('osito_shared_snapshot_'+normalizeInviteCode(initialCode))||'null');if(cached?.invitation){setData(cached);setSampleId(cached.coffees[0]?.syncId||'');setLoaded(true);}}catch{}
    run(async()=>{try{const result=await readSharedReport(initialCode);if(!active)return;if(!result.invitation)throw new Error('Shared reports require the updated Google Apps Script deployment.');cacheResult(result);setData(result);setCode(result.invitation.code);setSampleId(previous=>previous||result.coffees[0]?.syncId||'');setLoaded(true);setView('guest');}catch(e){if(navigator.onLine)throw e;}});return()=>{active=false;};},[]);
  useEffect(()=>{if(!data?.invitation)return;let running=false,active=true;const refresh=async()=>{if(document.hidden||running||!navigator.onLine)return;running=true;try{const result=await readSharedReport(data.invitation.code);if(active){cacheResult(result);setData(result);}}catch{}finally{running=false;}};const timer=setInterval(refresh,60000);window.addEventListener('online',refresh);return()=>{active=false;clearInterval(timer);window.removeEventListener('online',refresh);};},[data?.invitation.code]);
  const blindHidden=!!data?.invitation.blind&&!data.invitation.identitiesRevealed;
  const displayCoffee=(coffee,index)=>blindHidden?{syncId:coffee.syncId,lotName:`Coffee ${index+1}`,hostEvaluation:coffee.hostEvaluation}:coffee;
  const rawActiveSample=data?.coffees.find(s=>s.syncId===sampleId);
  const activeSample=rawActiveSample?displayCoffee(rawActiveSample,data.coffees.indexOf(rawActiveSample)):null;
  const draft=autosave?.draft(sampleId)||emptyContribution(data?.invitation.defaultMode||'quick');
  const updateDraft=patch=>autosave.edit(sampleId,patch);
  const saveText=autosave?.storageError?autosave.storageError:!navigator.onLine?'Offline · saved on this device':autosave?.status==='blocked'?autosave.error:autosave?.status==='retry'?'Saved on this device · retrying upload…':autosave?.status==='name'?'Enter your name to sync your observations':null;
  const SaveStatus=()=>saveText?<div className="collab-save-status" role={autosave?.storageError||autosave?.status==='blocked'?'alert':'status'}>{saveText}{autosave?.status==='blocked'&&<button onClick={()=>{autosave.status='pending';autosave.flush();}}>Retry upload</button>}</div>:null;
  const changeName=value=>{setName(value);setCupper(value);};
  const changeChimesEnabled=value=>{setChimesOn(value);setChimesEnabled(value);};
  const commitReadyMinutes=value=>{
    const parsed=Number.parseInt(value,10);
    const clamped=Number.isFinite(parsed)?Math.min(99,Math.max(1,parsed)):getReadyMinutes();
    setReadyMinutesInput(String(clamped));
    setReadyMinutes(clamped);
  };
  const createInvitation=()=>run(async()=>{
    if(!selected.size)throw new Error('Select at least one coffee.');
    const signature=JSON.stringify([session.syncId,[...selected].sort(),mode,blind]);
    let pending;try{pending=JSON.parse(localStorage.getItem('osito_pending_invitation')||'null');}catch{}
    if(pending?.signature!==signature)pending={signature,hostToken:crypto.randomUUID(),requestId:crypto.randomUUID()};
    const {hostToken,requestId}=pending;
    // Keep the request and owner credential so a retry cannot create a duplicate invitation.
    localStorage.setItem('osito_pending_invitation',JSON.stringify(pending));
    const result=await collaborationRequest('createInvitation',{requestId,hostToken,defaultMode:mode,blind,session:{...session,cupper:session.cupper||getCupper(),samples:session.samples.filter(s=>selected.has(s.syncId))}});
    localStorage.setItem('osito_host_'+normalizeInviteCode(result.code),hostToken);
    const confirmed=await load(result.code,false);
    if(blind&&!confirmed.invitation.blind){localStorage.removeItem('osito_pending_invitation');throw new Error('Update the Google Apps Script deployment before creating blind invitations.');}
    rememberSharedCupping(confirmed);
    localStorage.removeItem('osito_pending_invitation');
    setView('host');
  });
  const hostUpdate=patch=>run(async()=>{const result=await collaborationRequest('updateInvitation',{code,hostToken:hostTokenFor(code),...patch});let updated;if(result.invitation){updated={...data,invitation:result.invitation};cacheResult(updated);setData(updated);}else updated=await load();if(typeof patch.blind==='boolean'&&!!updated.invitation.blind!==patch.blind)throw new Error('Update the Google Apps Script deployment to enable changing blind cuppings.');});
  const unlockPanel=()=>run(async()=>{
    if (!await acceptsPanelPassword(password)) throw new Error('Incorrect Panel Report password.');
    setPanelUnlocked(true);
  });
  // Turning Osito Mode off never needs the password - only going from off to on does, same as
  // Panel Report access itself always re-checking. The on/off state then persists on this device.
  const unlockOsito=()=>run(async()=>{
    if (!await acceptsPanelPassword(password)) throw new Error('Incorrect Panel Report password.');
    setOsitoMode(true); setOsitoState(true); setOsitoPassword(password); setOsitoPrompt(false); setPassword('');
  });
  // Panel Reports list (Osito Mode): reuse the password saved when Osito Mode was enabled; only ask if it is missing or no longer valid.
  useEffect(()=>{
    if(view!=='panelList'||panelUnlocked)return;
    const stored=getOsitoPassword();
    if(!stored){setNeedsPassword(true);return;}
    let live=true;
    acceptsPanelPassword(stored).then(ok=>{
      if(!live)return;
      if(ok){setPassword(stored);setPanelUnlocked(true);}
      else{setOsitoPassword(null);setNeedsPassword(true);}
    }).catch(()=>{if(live){setError('Unable to reach the server. Check your connection and try again.');setNeedsPassword(true);}});
    return ()=>{live=false;};
  },[view,panelUnlocked]);
  useEffect(()=>{
    if (view === 'panel' || view === 'guest' || view === 'report') import('../lib/collaborationPdf').then(module=>module.preloadCollaborationPdf()).catch(()=>{});
  },[view]);
  // Lab Sample IDs: one coffee per ID, using every cupping recorded under it.
  const lookupLab=async()=>{
    const labIds=parseLabSampleIds(labInput);
    // Ask for a few Lab Sample IDs at a time: one answer can only carry so many evaluations, and a long list
    // (say 14 coffees from 4 cuppers) would not fit in a single reply.
    const result={evaluations:[]};
    for(let start=0;start<labIds.length;start+=LAB_LOOKUP_BATCH){
      const batch=await collaborationRequest('panelLookup',{password,labSampleIds:labIds.slice(start,start+LAB_LOOKUP_BATCH)});
      if(!Array.isArray(batch.missingLabSampleIds))throw new Error('Update the Google Apps Script deployment to enable Lab Sample ID lookup.');
      result.evaluations.push(...batch.evaluations);
    }
    const plan=planLabSampleGroups(labIds,result.evaluations);
    if(!plan.groups.length)throw new Error('No cuppings were found for '+labIds.join(', ')+'. Check the Lab Sample IDs and try again.');
    setRecords(previous=>Array.from(new Map([...previous,...result.evaluations].map(r=>[r.id,r])).values()));
    setGroups(previous=>plan.groups.map(group=>{
      const existing=previous.find(old=>old.ids.length===group.ids.length&&old.ids.every(id=>group.ids.includes(id)));
      return existing?{...group,id:existing.id,name:existing.name,summary:existing.summary}:group;
    }));
    setSavedPanel(null);
    const notes=[`Built ${plan.groups.length} ${plan.groups.length===1?'coffee':'coffees'}.`,...plan.summaries.map(line=>line+'.')];
    if(plan.missing.length)notes.push('No cuppings found for: '+plan.missing.join(', ')+'.');
    if(plan.repeats.length)notes.push('Check for repeats: '+plan.repeats.join('; ')+'. Leave extras out under Advanced options.');
    setMessage(notes.join(' '));
  };
  const lookup=(forceFresh=false)=>run(async()=>{
    if(comparisonMode==='lab')return lookupLab();
    const lines=comparisonMode==='coffees'?parseCoffeeComparisons(identifiers):[];
    const sessionCodes=comparisonMode==='sessions'?sessionCodesInput.split(/[\s,;]+/).filter(Boolean):[];
    if(comparisonMode==='sessions'&&!sessionCodes.length)throw new Error('Enter the session codes you want to group.');
    const cached = !forceFresh && comparisonMode==='coffees' && lines.flat().every(id=>records.some(record=>record.id===id));
    const result = cached ? {evaluations:records.filter(record=>lines.flat().includes(record.id)),missingSampleIds:[],missingSessionCodes:[]} : await collaborationRequest('panelLookup',{password,sampleIds:lines.flat(),sessionCodes});
    const missing=[...result.missingSampleIds,...result.missingSessionCodes];
    if(missing.length)throw new Error('Not found: '+missing.join(', ')+'. Check these identifiers before building the groups.');
    if(!result.evaluations.length)throw new Error('No evaluations were found. Check the identifiers and try again.');
    const sessionResult=comparisonMode==='sessions'?suggestSessionComparisons(result.evaluations):null;
    const nextGroups=comparisonMode==='coffees'?planCoffeeComparisons(lines,result.evaluations):sessionResult.groups;
    setRecords(previous=>Array.from(new Map([...previous,...result.evaluations].map(r=>[r.id,r])).values()));
    setGroups(previous=>nextGroups.map(group=>{
      const existing=previous.find(old=>old.ids.length===group.ids.length&&old.ids.every(id=>group.ids.includes(id)));
      return existing?{...group,id:existing.id,name:existing.name,summary:existing.summary}:group;
    }));
    setSavedPanel(null);
    const baseMessage=`Built ${nextGroups.length} coffee groups from ${result.evaluations.length} evaluations. ${comparisonMode==='sessions'?'Matching Osito IDs are grouped for review; coffees without an Osito ID are paired by table position across sessions instead. Check roast and preparation before exporting.':'Each input line is now one coffee in the report. Review the groupings below.'}`;
    setMessage(sessionResult?.warning?`${baseMessage} ${sessionResult.warning}`:baseMessage);
  });
  const makePanel=()=>({title,coffees:groups.filter(g=>g.ids.length).map(g=>({name:g.name,summary:g.summary||'',sample:{...g.sample,lotName:g.name},evaluations:g.ids.map(id=>asPanelEvaluation(records.find(r=>r.id===id)))}))});
  const pdf=()=>{
    const panel=view==='panel';
    const coffees=panel?(savedPanel||makePanel()).coffees:data.coffees.map((sample,index)=>({sample:displayCoffee(sample,index),evaluations:[...(sample.hostEvaluation?[sample.hostEvaluation]:[]),...data.entries.filter(e=>e.sampleId===sample.syncId)]}));
    setPdfOptions(structuredClone({title:panel?title:'Shared Cupping Report',coffees,panel}));
  };
  const showReport=()=>{setView('report');};
  return <div className="collab-shell" onClickCapture={event=>{actionOrigin.current=event.target.closest('button, input, select');}}><div className="collab-window"><header className="collab-header"><div><span className="collab-brand">Osito Cupping Lab</span></div><button onClick={onClose}>Back to app</button></header>
    {feedback?.isConnected&&!(view==='panel'&&!panelUnlocked)?createPortal(<>{busy&&<span role="status">Working…</span>}{!busy&&error&&<span role="alert">{error}</span>}{!busy&&message&&<span role="status">{message}</span>}</>,feedback):<>{error&&!(view==='panel'&&!panelUnlocked)&&<p className="collab-error" role="alert">{error}</p>}{message&&<p className="collab-notice" role="status">{message}</p>}{busy&&<p role="status">Loading cupping…</p>}</>}

    {(view==='settings'||(view==='panel'&&!panelUnlocked))&&<div className="collab-settings"><h1>Settings</h1>
      <section className="collab-section"><h2>You</h2><label>Your name<input value={name} maxLength={80} onChange={e=>changeName(e.target.value)} placeholder="Cupper name"/></label><p className="collab-muted">Added to your future evaluations.</p></section>
      <section className="collab-section"><h2>Cupping</h2>
        <p className="collab-setting-label" id="settings-lexicon">Lexicon</p>
        <div className="collab-segmented" role="group" aria-labelledby="settings-lexicon">{[['osito','Osito'],['wcr','WCR'],['both','Both']].map(([id,label])=><button type="button" key={id} aria-pressed={lexicon===id} onClick={()=>{setDefaultLexicon(id);setLexicon(id);}}>{label}</button>)}</div>
        <p className="collab-muted">Used for new sessions. To change it during a session, tap Lots.</p>
        <label className="collab-blind-option collab-chime-toggle"><span className="collab-chime-toggle-row"><input type="checkbox" checked={chimesEnabled} onChange={e=>changeChimesEnabled(e.target.checked)}/><span>Timer chimes</span></span><small>A quiet tone at 4:00 for crust break, and again once cups reach tasting temperature. The screen stays on until then. Silent Mode mutes it on iPhone and iPad.</small></label>
        <label className="collab-setting-number">Minutes until ready to taste<input type="number" inputMode="numeric" min="1" max="99" step="1" value={readyMinutesInput} onChange={e=>setReadyMinutesInput(e.target.value)} onBlur={e=>commitReadyMinutes(e.target.value)}/></label>
      </section>
      <section className="collab-section"><h2>Osito team</h2>
        <label className="collab-blind-option collab-chime-toggle"><span className="collab-chime-toggle-row"><input type="checkbox" checked={ositoMode} onChange={e=>{if(e.target.checked){setPassword('');setError('');setOsitoPrompt(true);}else{setOsitoMode(false);setOsitoState(false);}}}/><span>Osito Mode</span></span><small>Adds Sample ID lookup, Push to AirTable and the Panel Reports list. Needs the team password.</small></label>
      </section>
      <section className="collab-section"><h2>Your shared cuppings</h2><SharedCuppingList onOpen={entry=>run(async()=>{await load(entry.code);setView('host');})}/></section>
    </div>}
    {view==='create'&&session&&<><h1>Share cupping</h1><p>{session.name}</p><p>Select the entire session or specific coffees. Everyone receives the same link and code.</p><div className="collab-row"><button onClick={()=>setSelected(new Set(session.samples.map(s=>s.syncId)))}>Select all</button><button onClick={()=>setSelected(new Set())}>Clear selection</button></div><div className="collab-selection">{session.samples.map((s,i)=><label key={s.syncId}><input type="checkbox" checked={selected.has(s.syncId)} onChange={()=>setSelected(previous=>{const next=new Set(previous);next.has(s.syncId)?next.delete(s.syncId):next.add(s.syncId);return next;})}/><span>{i+1}. {s.lotName||'Coffee'} {s.ositoId&&`· ${s.ositoId}`}</span></label>)}</div><label className="collab-blind-option"><input type="checkbox" checked={blind} onChange={e=>setBlind(e.target.checked)}/><span>Blind cupping<small>Guests see only coffee numbers until you share results.</small></span></label><ModePicker value={mode} onChange={setMode} legend="Starting form for guests"/><p className="collab-muted">Guests can choose either form and switch at any time without losing their scores, tags, or notes. Results stay hidden until you reveal them.</p><button className="collab-primary" disabled={busy||!selected.size} onClick={createInvitation}>Create invitation</button></>}
    {view==='join'&&<><h1>Join a cupping</h1><label>Invitation code<input value={code} onChange={e=>setCode(e.target.value)} placeholder="ABCD-EFGH" autoCapitalize="characters"/></label><button className="collab-primary" disabled={busy||!code.trim()} onClick={()=>run(async()=>{await load();setView('guest');})}>Open cupping</button></>}
    {data&&['host','guest','report'].includes(view)&&<>
      <div className="collab-row collab-navigation"><h1>{displaySessionName(data.invitation.name)}</h1><div className="collab-actions"><button onClick={()=>setView('guest')}>Your impressions</button><button onClick={showReport}>Shared report</button>{data.isHost&&<button onClick={()=>setView('host')}>Host controls</button>}<button disabled={busy} onClick={()=>run(()=>load())}>Refresh</button></div></div>
      {view==='host'&&data.isHost&&<><h2>Invite collaborators</h2><p className="collab-code">{code}</p><label>Same link for everyone<input readOnly value={invitationUrl(code)} onFocus={e=>e.target.select()}/></label><button onClick={()=>run(async()=>{await navigator.clipboard.writeText(invitationUrl(code));setMessage('Invitation link copied.');})}>Copy link</button><label className="collab-blind-option"><input type="checkbox" role="switch" checked={!!data.invitation.blind} disabled={busy} onChange={e=>hostUpdate({blind:e.target.checked,identitiesRevealed:data.invitation.revealed||!e.target.checked})}/><span>Blind cupping<small>When on, guests see coffee numbers until you reveal results. When off, coffee names and details are visible.</small><small>{data.invitation.blind?(data.invitation.revealed?'Results are shared; coffee identities are visible.':'Coffee identities are hidden from guests.'):'Coffee identities are visible to guests.'}</small><small>Hiding identities again cannot undo details someone has already seen.</small></span></label><div className="collab-section collab-actions"><button disabled={busy} onClick={()=>hostUpdate({closed:!data.invitation.closed})}>{data.invitation.closed?'Reopen submissions':'Close submissions'}</button><button disabled={busy} onClick={()=>hostUpdate({revealed:!data.invitation.revealed,identitiesRevealed:!data.invitation.revealed})}>{data.invitation.revealed?'Hide results':'Reveal results'}</button></div><p>{data.invitation.closed?'Submissions and edits are closed.':'Submissions are open.'} {data.invitation.revealed?'Results are visible to invitees.':'Other cuppers’ evaluations are hidden from guests.'}</p><ModePicker legend="Starting form for new guests" value={data.invitation.defaultMode} onChange={defaultMode=>hostUpdate({defaultMode})}/><p className="collab-muted">Changing the default affects new drafts. Existing entries retain their form and data. Host controls are remembered on this browser; keep this browser’s site data.</p></>}
      {view==='guest'&&<><div className="collab-notice">{data.invitation.closed?'Submissions are closed. You can view your saved impressions.':data.invitation.revealed?'Results have been revealed.':'Others’ impressions stay hidden until the host reveals results.'}</div><fieldset disabled={data.invitation.closed} className="collab-entry"><label>Your name<input value={autosave?.state.name??draft.cupper} maxLength={80} onChange={e=>{setCupper(e.target.value);autosave.preference('name',e.target.value);}}/></label><ModePicker value={draft.mode} onChange={value=>autosave.preference('mode',value)} legend="Your form for this session · switch anytime; your data stays"/></fieldset><SaveStatus/><nav className="collab-coffee-tabs" aria-label="Coffee">{data.coffees.map((coffee,index)=><button type="button" key={coffee.syncId} aria-label={`Coffee ${index+1}`} aria-pressed={sampleId===coffee.syncId} onClick={()=>setSampleId(coffee.syncId)}>{index+1}</button>)}</nav>{activeSample&&<>{draft.mode==='quick'&&<h2>{activeSample.lotName||'Coffee'}</h2>}{!blindHidden&&draft.mode==='quick'&&<p className="collab-muted">{[activeSample.country,activeSample.ositoId].filter(Boolean).join(" · ")}</p>}<fieldset disabled={data.invitation.closed} className="collab-entry">{draft.mode==='quick'?<label>Final score<input type="number" min="0" max="100" step="0.25" value={draft.quickScore} onChange={e=>updateDraft({quickScore:e.target.value})} placeholder="87.00"/></label>:<div className="session-evaluation">
          <div className="flex justify-between items-end gap-3 mb-8"><div><span className="text-stone-400 text-[9px] font-black uppercase tracking-[0.2em]">{blindHidden?'Blind cupping':t('analyzingLot')}</span><h2 className="cupping-coffee-title text-base md:text-xl font-black tracking-tight">{activeSample.lotName||'Coffee'}</h2></div><div className="text-right shrink-0"><span className="text-stone-400 text-[9px] font-black uppercase tracking-[0.2em] block mb-1">{t(draft.noScore?'noScore':'liveScore')}</span><span className="text-3xl md:text-4xl font-black tabular-nums">{formatScore(evaluationScore(draft))}</span></div></div>
          <SessionEvaluation sample={draft} language="en" t={t} notesPlaceholder="Additional observations."
            onScore={(id,delta)=>{if(draft.noScore)return;const current=draft.scores[id];let next=current===null?INITIAL_SCORE:Math.round(((current??0)+delta)*4)/4;if(id!=='correction')next=Math.max(0,next);if(!['defects','correction'].includes(id))next=Math.min(10,next);updateDraft({scores:{...draft.scores,[id]:next}});}}
            onLevel={(field,value)=>updateDraft({notes:{...draft.notes,[field]:value}})}
            onNoScore={()=>updateDraft({noScore:!draft.noScore})}
            onTag={(field,tag)=>{const key=field+'Tags';updateDraft({notes:{...draft.notes,[key]:draft.notes[key].includes(tag)?draft.notes[key].filter(v=>v!==tag):[...draft.notes[key],tag]}});}}
            onCycle={(field,tag)=>{const key=field+'Tags';updateDraft({notes:{...draft.notes,[key]:draft.notes[key].map(v=>v===tag?nextTagModifier(v):v)}});}}
            onNotes={value=>updateDraft({notes:{...draft.notes,otherText:value}})}
          />
        </div>}

        {draft.mode==='quick'&&<>{notesFields.map(([key,label])=><section key={key} className="collab-sensory"><LexiconSearch label={label} tags={draft.notes[key]} options={key==='negativeTags'?LEXICON_OPTIONS.both.negative:LEXICON_OPTIONS.both.positive} language="en" t={t} onToggle={tag=>updateDraft({notes:{...draft.notes,[key]:draft.notes[key].includes(tag)?draft.notes[key].filter(v=>v!==tag):[...draft.notes[key],tag]}})} onCycle={tag=>updateDraft({notes:{...draft.notes,[key]:draft.notes[key].map(v=>v===tag?nextTagModifier(v):v)}})}/></section>)}<label>Notes<textarea maxLength={6000} value={draft.notes.otherText} placeholder="Additional observations." onChange={e=>updateDraft({notes:{...draft.notes,otherText:e.target.value}})}/></label></>}</fieldset><p className="collab-muted">Changes save automatically on this device and upload when connected. You can keep cupping while offline. </p></>}</>}
      {view==='report'&&<>{!data.invitation.revealed&&!data.isHost?<p className="collab-notice">The host hasn’t revealed the group results yet.</p>:<><div className="collab-row"><p className="collab-muted">Shared Cupping Report · Separate from primary evaluations · {data.invitation.closed?'Submissions closed':'Submissions open'}</p><button onClick={pdf} disabled={busy}>Export PDF</button></div>{data.coffees.map((coffee,index)=><ReportCoffee key={coffee.syncId} coffee={displayCoffee(coffee,index)} evaluations={[...(coffee.hostEvaluation?[coffee.hostEvaluation]:[]),...data.entries.filter(e=>e.sampleId===coffee.syncId)]}/>)}</>}</>}
    </>}
    {view==='panel'&&!panelUnlocked&&<PanelPasswordDialog password={password} onPassword={setPassword} onUnlock={unlockPanel} busy={busy} error={error} onClose={()=>{setPassword('');setError('');setView('settings');}}/>}
    {ositoPrompt&&<PanelPasswordDialog password={password} onPassword={setPassword} onUnlock={unlockOsito} busy={busy} error={error} title="Enable Osito Mode" submitLabel="Enable" busyLabel="Enabling…" onClose={()=>{setPassword('');setError('');setOsitoPrompt(false);}}/>}
    {view==='panelList'&&!panelUnlocked&&!needsPassword&&<p className="collab-muted" role="status">Opening Panel Reports…</p>}
    {view==='panelList'&&!panelUnlocked&&needsPassword&&<PanelPasswordDialog password={password} onPassword={setPassword} onUnlock={unlockPanel} busy={busy} error={error} title="Open Panel Reports" submitLabel="Open" onClose={onClose}/>}
    {view==='panelList'&&panelUnlocked&&<PanelReportsList password={password} onNew={()=>{setSavedPanel(null);setRecords([]);setGroups([]);setPanelId('');setTitle('Osito Panel Report');setIdentifiers('');setError('');setMessage('');setFromList(true);setView('panel');}} onRecallById={()=>{setError('');setMessage('');setShowRecallPanel(true);}} onOpen={(panel,id)=>{setSavedPanel(panel);setTitle(panel.title||'Osito Panel Report');setPanelId(id);setFromList(true);setError('');setMessage('');setView('panel');}}/>}
    {view==='panel'&&panelUnlocked&&<><div className="collab-row"><h1>Osito Panel Report</h1><div className="collab-actions">{fromList&&<button disabled={busy} onClick={()=>{setSavedPanel(null);setRecords([]);setGroups([]);setPanelId('');setFromList(false);setView('panelList');}}>← Panel Reports</button>}<button disabled={busy} onClick={()=>setShowRecallPanel(true)}>Recall Panel Report</button></div></div><p>Build one coffee group per report section, then review the scores, observations, and flavor profiles.</p><div className="collab-panel-tools"><div className="collab-actions" aria-label="Grouping input"><button aria-pressed={comparisonMode==='lab'} onClick={()=>setComparisonMode('lab')}>By Lab Sample ID</button><button aria-pressed={comparisonMode==='coffees'} onClick={()=>setComparisonMode('coffees')}>Group specific coffees</button><button aria-pressed={comparisonMode==='sessions'} onClick={()=>setComparisonMode('sessions')}>Group complete sessions</button></div>
    {comparisonMode==='lab'?<><label htmlFor="panel-lab-ids">Lab Sample IDs</label><p className="collab-muted" id="panel-lab-help">Paste one or more Lab Sample IDs, separated by new lines, commas or spaces. Each ID becomes one coffee in the report, using every cupping recorded under it.</p><textarea id="panel-lab-ids" aria-describedby="panel-lab-help" value={labInput} onChange={e=>setLabInput(e.target.value)} placeholder={"3835 3836 3837"}/></>:comparisonMode==='coffees'?<><label htmlFor="panel-comparisons">Coffee groups — Sample IDs</label><p className="collab-muted" id="panel-comparisons-help">One line per coffee. Separate that coffee’s Sample IDs with commas. Use the Sample ID column in your sheet, not the lot number.</p><textarea id="panel-comparisons" aria-describedby="panel-comparisons-help" value={identifiers} onChange={e=>setIdentifiers(e.target.value)} placeholder={"David’s Sample ID for coffee 1, María’s Sample ID for coffee 1\nDavid’s Sample ID for coffee 2, María’s Sample ID for coffee 2"}/><p className="collab-muted">Two cuppers × five coffees: paste five lines, each containing the two Sample IDs for the same coffee. Three or more cuppers work the same way.</p></>:<><label htmlFor="panel-session-codes">Session codes</label><p id="panel-session-help" className="collab-muted">Enter each cupper’s session code, separated by commas or new lines. Matching lot IDs will be grouped for your review. Coffees without a lot ID stay separate.</p><textarea id="panel-session-codes" aria-describedby="panel-session-help" value={sessionCodesInput} onChange={e=>setSessionCodesInput(e.target.value)} placeholder="ABCD-EFGH, JKLM-NPQR"/></>}
    <button className="collab-primary" disabled={busy} onClick={()=>lookup()}>Build groups</button></div>
    {!savedPanel&&<><label>Report name<input value={title} maxLength={160} onChange={e=>setTitle(e.target.value)}/><small className="collab-muted">Shown in your Panel Reports list and on the PDF.</small></label><details className="collab-section"><summary>Advanced options</summary><button disabled={busy} onClick={()=>lookup(true)}>Refresh evaluations</button><p className="collab-muted">Your input rows already assigned the evaluations. Use these menus only to move an evaluation to another coffee or leave it out. Each menu chooses where that evaluation belongs. The included evaluation count appears beside each coffee heading.</p>{records.map(record=><div className="collab-record" key={record.id}><div><strong>{record.sample.lotName||record.sample.ositoId||'Coffee'}</strong><small>{record.cupper} · {record.date||record.sessionName} · {formatScore(evaluationScore(asPanelEvaluation(record)))}</small><small>Sample ID: {record.id}</small></div><label className="collab-group-destination">Where should this evaluation go?<select aria-label={`Where should evaluation ${record.id} go?`} value={groups.find(g=>g.ids.includes(record.id))?.id||''} onChange={e=>{const target=e.target.value;setGroups(previous=>{const cleared=previous.map(g=>({...g,ids:g.ids.filter(id=>id!==record.id)}));if(target==='new')return [...cleared,{id:crypto.randomUUID(),name:record.sample.lotName||record.sample.ositoId||'Coffee',sample:record.sample,ids:[record.id],summary:''}];return cleared.map(g=>g.id===target?{...g,ids:[...g.ids,record.id]}:g);});}}><option value="">Exclude this evaluation</option><option value="new">Keep as a separate coffee</option>{groups.map(g=><option key={g.id} value={g.id}>Combine under {g.name}</option>)}</select></label></div>)}</details>
    {groups.map((g,index)=><section className="collab-panel-group" key={g.id}><div className="collab-row"><label>Coffee heading <small>· {g.ids.length} {g.ids.length===1?'evaluation':'evaluations'} combined</small><input value={g.name} onChange={e=>setGroups(p=>p.map(x=>x.id===g.id?{...x,name:e.target.value}:x))}/></label><div className="collab-actions"><button disabled={!index} onClick={()=>setGroups(p=>{const n=[...p];[n[index-1],n[index]]=[n[index],n[index-1]];return n;})}>Move up</button><button onClick={()=>setGroups(p=>p.filter(x=>x.id!==g.id))}>Remove coffee</button></div></div><p className="collab-muted">Confirm these evaluations represent the same coffee and an appropriate roast/preparation to combine.</p>{g.ids.length?<ReportCoffee coffee={{...g.sample,lotName:g.name}} evaluations={g.ids.map(id=>asPanelEvaluation(records.find(r=>r.id===id)))} panel summary={g.summary} onSummary={summary=>setGroups(p=>p.map(x=>x.id===g.id?{...x,summary}:x))}/>:<p>No evaluations included.</p>}</section>)}</>}
    {savedPanel&&savedPanel.coffees.map((g,i)=><ReportCoffee key={i} coffee={{...g.sample,lotName:g.name}} evaluations={g.evaluations} panel summary={g.summary}/>)}
    <div className="collab-actions collab-section"><button disabled={busy||(!savedPanel&&!groups.some(g=>g.ids.length))} onClick={pdf}>Export PDF</button>{!savedPanel&&<button disabled={busy||!password||!groups.length||groups.some(g=>!g.ids.length)} className="collab-primary" onClick={()=>run(async()=>{const panel=makePanel();panel.coffees=panel.coffees.map((c,i)=>({...c,sample:{...c.sample,lotName:groups[i].name}}));const slim=compactPanelForSave(panel);if(JSON.stringify(slim).length>PANEL_SAVE_LIMIT){const count=slim.coffees.reduce((sum,coffee)=>sum+coffee.evaluations.length,0);throw new Error(`This report has ${count} cuppings, which is too many to save as one report. Save it as two smaller reports, or leave some out under Advanced options. Export PDF still works.`);}const result=await collaborationRequest('savePanel',{password,panel:slim});setPanelId(result.panelId);setSavedPanel(slim);setMessage('Panel report saved. Report ID: '+result.panelId);})}>Save Panel Report</button>}{savedPanel&&<button onClick={()=>{setSavedPanel(null);setRecords([]);setGroups([]);}}>Start a new report</button>}</div></>}
    {showRecallPanel&&<RecallPanelDialog password={password} initialId={panelId} onClose={()=>setShowRecallPanel(false)} onRecall={(panel,id)=>{setSavedPanel(panel);setTitle(panel.title||'Osito Panel Report');setPanelId(id);setError('');setMessage('Panel report recalled. Report ID: '+id);setShowRecallPanel(false);if(view==='panelList'){setFromList(true);setView('panel');}}}/>}
    {pdfOptions&&<CollaborationPdfDialog options={pdfOptions} onClose={()=>setPdfOptions(null)}/>}
  </div></div>;
}
