import {makeRequest, applyTurn, newSession} from './tutor.mjs';
import {connected, connect, disconnect, finishConnection, complete, defaultModel} from './provider.mjs';

const params = new URLSearchParams(location.search);
const topic = allTopics().find(t=>t.id===params.get('topic') && !t.archived);
if (topic && params.get('mode') !== 'practice') openRoom(topic);

async function openRoom(topic) {
  const $ = id => document.getElementById(id);
  const key = liveSessionKey(topic.id);
  const draftKey = key + ':draft';
  const initial = () => {
    const skills = topic.kind === 'reflection' ? topic.skills : Object.values(lessonFor(topic)).map(s=>s.name);
    return newSession({...topic,skills},readLocal(sessionKey(topic.id)));
  };
  const stored = () => { const s=readLocal(key); return s?.version === 1 && Array.isArray(s.messages) && Array.isArray(s.skills) ? s : null; };
  let state = stored() || initial();
  let busy = false, timer, controller, instructions;
  const settings = $('model-dialog');
  const modelSlot = 'socrates.tutor.model';
  const model = () => sessionStorage.getItem(modelSlot) || defaultModel;
  const node = (tag,cls,text) => {
    const el=document.createElement(tag);
    if (cls) el.className=cls;
    if (text !== undefined) el.textContent=text;
    return el;
  };
  function status(text='') { $('turn-status').textContent=text; $('turn-status').hidden=!text; }
  function syncButtons() {
    $('send').disabled=busy || !$('answer').value.trim();
    for (const id of ['answer','hint','explain','begin','model-settings','restart']) $(id).disabled=busy;
    $('model-settings').textContent = connected() ? 'Model settings' : 'Connect model';
    $('tutor-byline').textContent = connected() ? model() : 'AI tutor';
    $('begin').hidden=state.messages.length>0;
    $('hint').hidden=$('explain').hidden=!state.messages.length;
  }
  function show() {
    const log=$('messages'); log.replaceChildren();
    if (!state.messages.length) {
      const intro=node('div','turn');
      intro.append(node('p','question','Let’s find your starting point.'),node('p','', 'Start a short diagnostic, or tell Socrates what you want to work on.'));
      log.append(intro);
    }
    for (const m of state.messages) {
      const isUser=m.role==='user';
      const turn=node('div','turn '+(isUser?'user':'tutor'));
      turn.append(node('span','who',isUser?'You':'Socrates'),node('p','',m.text)); log.append(turn);
    }
    const skills=$('skills'); skills.replaceChildren();
    if (!state.skills.length) skills.append(node('p','map-empty','Socrates will suggest subskills when you start.'));
    for (const skill of state.skills) {
      const active=state.focus===skill.name;
      const b=node('button','skill'+(active?' active':''));
      b.type='button'; b.disabled=busy; b.setAttribute('aria-pressed',String(active));
      b.setAttribute('aria-label',skill.name+', level '+skill.level+' of 5, '+LEVELS[skill.level]);
      const row=node('span','row'), bars=node('span','segments'), sub=node('span','subrow');
      row.append(node('span','skill-name',skill.name),node('span','score',skill.level+'/5'));
      bars.setAttribute('aria-hidden','true');
      for(let i=0;i<5;i++) bars.append(node('i',i<skill.level?'filled':''));
      sub.append(node('span','',LEVELS[skill.level]));
      if(active) sub.append(node('span','focus-tag','In focus'));
      b.append(row,bars,sub);
      b.onclick=()=>submit('Practise '+skill.name+' with me.','focus');
      skills.append(b);
    }
    syncButtons();
    log.scrollTop=log.scrollHeight;
  }
  function saveDraft() {
    try { localStorage.setItem(draftKey,JSON.stringify($('answer').value)); }
    catch { $('save-status').textContent='Draft available in this tab only'; }
  }
  function openSettings() {
    $('model-name').value=model();
    $('disconnect').hidden=!connected();
    $('connect-model').textContent=connected()?'Save model':'Connect OpenRouter';
    settings.showModal();
  }
  async function run(input,action) {
    const current=stored();
    if ((state.turnId||null)!==(current?.turnId||null)) {
      state=current||initial(); show(); status('This topic changed in another tab. Review the conversation and try again.'); return;
    }
    const activeTopic=allTopics().find(t=>t.id===topic.id && !t.archived);
    if (!activeTopic) { location.replace('?view=archived'); return; }
    busy=true; show(); status('Socrates is thinking…');
    const snapshot=state;
    controller=new AbortController(); timer=setTimeout(()=>controller.abort(),70000);
    try {
      if (!instructions) {
        const response=await fetch('./skills/socratic-tutor/SKILL.md',{signal:controller.signal});
        if (!response.ok) throw new Error('The tutoring instructions could not be loaded. Please try again.');
        const skill=await response.text();
        if (!skill.includes('# Socratic Tutor')) throw new Error('The tutoring instructions could not be loaded.');
        instructions=skill;
      }
      const data=await complete(makeRequest(instructions,activeTopic,snapshot,input,action,model()),controller.signal);
      if ((stored()?.turnId||null)!==(snapshot.turnId||null) || !allTopics().some(t=>t.id===topic.id && !t.archived)) {
        throw new Error('This topic changed during the reply. Review it before sending again.');
      }
      const next=applyTurn(snapshot,data,input,action);
      next.turnId=crypto.randomUUID();
      localStorage.setItem(key,JSON.stringify(next));
      state=next;
      if(action==='answer') { $('answer').value=''; saveDraft(); }
      status();
      if(action==='focus' && matchMedia('(max-width:760px)').matches) $('map').open=false;
    } catch (e) {
      state=stored() || snapshot;
      status(e.name==='AbortError'?'The request timed out. Please try again.':e.name==='QuotaExceededError'?'Your browser could not save this turn. Your draft is still here.':e instanceof TypeError?'Could not reach the model. Check your connection and try again.':e.message);
    } finally { clearTimeout(timer); busy=false; show(); }
  }
  async function submit(input,action) {
    if(busy || !input.trim()) return;
    if(!connected()) { openSettings(); return; }
    if (navigator.locks) {
      await navigator.locks.request(key,{ifAvailable:true},lock=>lock?run(input,action):status('Another turn is running for this topic. Please wait for it to finish.'));
    } else await run(input,action);
  }
  $('model-settings').onclick=openSettings;
  $('close-model').onclick=()=>settings.close();
  $('disconnect').onclick=()=>{disconnect();settings.close();show();status('Model disconnected. Your conversation is saved here.');};
  $('model-form').onsubmit=async e=>{
    e.preventDefault();
    const selected=$('model-name').value.trim();
    if (!/^[a-zA-Z0-9_~.-]+\/[a-zA-Z0-9_.:~-]+$/.test(selected)) {
      $('model-name').setCustomValidity('Enter a provider/model ID.');$('model-name').reportValidity();return;
    }
    sessionStorage.setItem(modelSlot,selected);
    settings.close();
    if (connected()) { show(); status(); return; }
    saveDraft();
    try { await connect(); } catch { status('Could not open the model connection. Check that this tab allows site storage.'); }
  };
  $('model-name').oninput=()=>{ $('model-name').setCustomValidity(''); };
  $('answer').oninput=()=>{saveDraft(); syncButtons();};
  $('form').onsubmit=e=>{e.preventDefault();submit($('answer').value.trim(),'answer');};
  $('answer').onkeydown=e=>{if(e.key==='Enter' && (e.metaKey||e.ctrlKey) && !e.isComposing){e.preventDefault();$('form').requestSubmit();}};
  $('begin').onclick=()=>submit('Begin the diagnostic for this topic.','start');
  $('hint').onclick=()=>submit('Give me a hint.','hint');
  $('explain').onclick=()=>submit('Explain this one to me.','explain');
  $('restart').onclick=()=>{ $('confirm').showModal(); $('cancel').focus(); };
  $('cancel').onclick=()=>$('confirm').close();
  $('reset').onclick=()=>{
    const seed=topic.kind==='reflection'?topic.skills:Object.values(lessonFor(topic)).map(s=>s.name);
    const fresh=newSession({...topic,skills:seed},null);
    fresh.turnId=crypto.randomUUID();
    try { localStorage.setItem(key,JSON.stringify(fresh)); state=fresh; $('answer').value=''; saveDraft(); status(); }
    catch { status('Your browser could not save the restarted session.'); }
    $('confirm').close();show();
  };
  function refresh() {
    const updated=allTopics().find(t=>t.id===topic.id && !t.archived);
    if(!updated) {location.replace('?view=archived');return;}
    $('room-title').textContent=updated.title;
    document.title=updated.title+' · Socrates';
    if(!busy) {state=stored()||initial();show();}
  }
  window.addEventListener('storage',e=>{if(e.key===key || e.key===TOPIC_PREFIX+topic.id || e.key===null) refresh();});
  window.addEventListener('pageshow',e=>{if(e.persisted) refresh();});
  window.addEventListener('pagehide',()=>controller?.abort());
  $('room').hidden=$('room-nav').hidden=$('model-settings').hidden=false;
  $('room-kind').textContent='Socratic tutoring';
  $('scale-explanation').textContent='Levels reflect what you demonstrate. Socrates looks for two independent checks, including unprompted recall, before raising a level.';
  $('answer').value=readLocal(draftKey) ?? state.draft;
  if(matchMedia('(max-width:760px)').matches) $('map').open=false;
  $('offline-option').href=roomLink(topic)+'&mode=practice';
  const practice=node('a','practice-link','Use offline practice');
  practice.href=roomLink(topic)+'&mode=practice';
  $('scale-explanation').after(practice);
  refresh();
  if(params.has('code')) {
    busy=true;syncButtons();status('Connecting your model…');
    try { await finishConnection();status('Model connected. Start the diagnostic or send your message.'); }
    catch(e) {status(e instanceof TypeError?'Could not connect to OpenRouter. Please try again.':e.message);}
    finally {busy=false;show();}
  }
}
