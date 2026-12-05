function openStudyRoom() {
  const topicId = new URLSearchParams(location.search).get("topic");
  const topic = allTopics().find(item => item.id === topicId && !item.archived);
  if (!topic) return;
  const lesson = lessonFor(topic);
  const reflection = topic.kind === "reflection";
  const STORAGE = sessionKey(topic.id);
  const ids = Object.keys(lesson);
  const $ = id => document.getElementById(id);
  const turn = (role, text, question = "") => ({role, text, question});
  function initialState() {
    const subskills = ids.map(id => ({id, name: lesson[id].name, level: lesson[id].level}));
    const [context, question] = lesson[ids[0]].tasks[0];
    return {
      map: {version: 1, currentSkillId: ids[0], subskills},
      attempts: Object.fromEntries(ids.map(id => [id, []])),
      helped: {}, misses: {}, draft: "", messages: [turn("tutor", context, question)]
    };
  }
  function storedSession() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE));
      if (s?.map?.version !== 1 || !Array.isArray(s.map.subskills) || s.map.subskills.length !== ids.length) return null;
      if (!ids.every(id => {
        const skill = s.map.subskills.find(x => x.id === id);
        return skill?.name === lesson[id].name && Number.isInteger(skill.level) && skill.level >= 0 && skill.level <= 5 &&
          Array.isArray(s.attempts?.[id]) && s.attempts[id].length <= lesson[id].tasks.length &&
          s.attempts[id].every(value => ["unaided","assisted","revealed","reflection","rated"].includes(value));
      })) return null;
      if (s.map.currentSkillId !== null && (!ids.includes(s.map.currentSkillId) || !remaining(s, s.map.currentSkillId))) return null;
      if (s.map.currentSkillId === null && ids.some(id => remaining(s, id))) return null;
      if (typeof s.draft !== "string" || !s.helped || !s.misses || !Array.isArray(s.messages) || !s.messages.length) return null;
      return s.messages.every(m => ["user","tutor","note"].includes(m.role) && typeof m.text === "string" && typeof m.question === "string") ? s : null;
    } catch { return null; }
  }
  function remaining(s, id) { return s.attempts[id].length < lesson[id].tasks.length; }
  let session = storedSession() || initialState();
  function save() {
    session.lastStudied = Date.now();
    try { localStorage.setItem(STORAGE, JSON.stringify(session)); $("save-status").textContent = "Saved on this device"; }
    catch { $("save-status").textContent = "Progress is available in this tab only"; }
  }
  function node(tag, cls, value) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value !== undefined) el.textContent = value;
    return el;
  }
  function appendMessage(m) {
    const entry = node("div","turn " + m.role);
    if (m.role !== "note") entry.append(node("span","who",m.role === "user" ? "You" : "Socrates"));
    if (m.text) entry.append(node(m.role === "note" ? "span" : "p","",m.text));
    if (m.question) entry.append(node("p","question",m.question));
    $("messages").append(entry);
  }
  function say(role, text, question = "") {
    const m = turn(role, text, question);
    session.messages.push(m);
    appendMessage(m);
  }
  function drawMap(changedId) {
    const parent = $("skills");
    const previousFocus = parent.contains(document.activeElement) ? document.activeElement.dataset.skill : null;
    parent.replaceChildren();
    for (const skill of session.map.subskills) {
      const active = session.map.currentSkillId === skill.id;
      const button = node("button","skill" + (active ? " active" : "") + (skill.id === changedId ? " changed" : ""));
      button.type = "button";
      button.dataset.skill = skill.id;
      button.setAttribute("aria-pressed", String(active));
      const done = !remaining(session, skill.id);
      button.setAttribute("aria-label", skill.name + ", level " + skill.level + " of 5, " + LEVELS[skill.level] + (done ? ", sample complete" : ""));
      const row = node("span","row");
      row.append(node("span","skill-name",skill.name),node("span","score",skill.level + "/5"));
      const segments = node("span","segments");
      segments.setAttribute("aria-hidden","true");
      for (let i=0; i<5; i++) segments.append(node("i", i<skill.level ? "filled" : ""));
      const subrow = node("span","subrow");
      subrow.append(node("span","",LEVELS[skill.level]));
      if (active || done) subrow.append(node("span","focus-tag",active ? "In focus" : "Reviewed"));
      button.append(row,segments,subrow);
      button.addEventListener("click", () => selectSkill(skill.id));
      parent.append(button);
    }
    if (previousFocus) parent.querySelector('[data-skill="' + previousFocus + '"]')?.focus({preventScroll:true});
  }
  function task() {
    const id = session.map.currentSkillId;
    return lesson[id].tasks[session.attempts[id].length];
  }
  function ask() {
    const [context, question] = task();
    say("tutor",context,question);
  }
  function sync(changed, persist = true) {
    drawMap(changed);
    const complete = session.map.currentSkillId === null;
    $("answer").disabled = $("hint").disabled = $("explain").disabled = complete;
    $("send").disabled = complete || !$("answer").value.trim();
    if (complete) $("answer").placeholder = "Practice complete";
    const rating = reflection && !complete && session.attempts[session.map.currentSkillId].length === 3;
    $("ratings").hidden = !rating;
    $("hint").hidden = rating;
    $("explain").hidden = reflection;
    if (persist) save();
    $("messages").scrollTop = $("messages").scrollHeight;
  }
  function selectSkill(id) {
    if (!remaining(session,id)) {
      $("progress-note").textContent = lesson[id].name + " sample complete.";
      return;
    }
    if (id === session.map.currentSkillId) return;
    session.map.currentSkillId = id;
    session.draft = $("answer").value = "";
    ask();
    if (matchMedia("(max-width:760px)").matches) $("map").open = false;
    sync();
  }
  function finishItem(outcome) {
    const id = session.map.currentSkillId;
    const skill = session.map.subskills.find(x => x.id === id);
    const history = session.attempts[id];
    history.push(outcome);
    delete session.helped[id];
    delete session.misses[id];
    let changed;
    if (!reflection && outcome === "unaided" && history.filter(value => value === "unaided").length % 2 === 0 && skill.level < 3) {
      skill.level++;
      changed = id;
      const note = skill.name + " moved to " + skill.level + "/5 · " + LEVELS[skill.level];
      say("note",note);
      $("progress-note").textContent = note;
    }
    if (!remaining(session,id)) session.map.currentSkillId = ids.find(key => remaining(session,key)) || null;
    if (session.map.currentSkillId !== null) ask();
    else say("tutor",reflection ? "Your reflections and self-rated levels are saved in this topic." : "That was the last exercise. Your skill map shows where you finished.");
    return changed;
  }
  const normalize = s => s.trim().toLowerCase().replace(/[.!?]+$/, "").replace(/\s+/g," ");
  function handle(raw, action = "") {
    if (!session.map.currentSkillId || !raw.trim()) return;
    const id = session.map.currentSkillId;
    const [,question,answers,hint,explanation] = task();
    const reply = normalize(raw);
    say("user",raw.trim());
    let changed;
    if (reflection) {
      const step = session.attempts[id].length;
      const skill = session.map.subskills.find(s => s.id === id);
      if (reply === "show progress" || reply === "progress") {
        $("map").open = true;
        say("tutor", "Your skill map is open.", question);
      } else if (step === 3) {
        const level = Number(reply);
        if (!/^[0-5]$/.test(reply)) {
          say("tutor", "Choose a level from 0 to 5 using the buttons below.", question);
        } else {
          skill.level = level;
          say("note", skill.name + " · self-rated " + level + "/5 · " + LEVELS[level]);
          finishItem("rated");
          changed = id;
        }
      } else if (action === "hint" || ["hint","give me a hint","i'm stuck"].includes(reply)) {
        say("tutor", "", hint);
      } else {
        changed = finishItem("reflection");
      }
      sync(changed);
      return;
    }
    if (action === "hint" || ["hint","give me a hint","i'm stuck","i’m stuck"].includes(reply)) {
      session.helped[id] = true;
      say("tutor","",hint);
    } else if (action === "explain" || ["just tell me","explain this","show answer","i give up"].includes(reply)) {
      say("tutor",explanation);
      changed = finishItem("revealed");
    } else if (["show progress","progress","skill map"].includes(reply)) {
      $("map").open = true;
      say("tutor","Your skill map is open. We’re working on " + lesson[id].name.toLowerCase() + ".",question);
    } else if (answers.includes(reply) || answers.includes(reply.replace(/^(i think (it.s |it is )?|it.s |it is )/,""))) {
      say("tutor",explanation);
      changed = finishItem(session.helped[id] ? "assisted" : "unaided");
    } else if (reply.length > 38 || raw.trim().endsWith("?")) {
      say("tutor","This sample can check a short answer. You can also ask for a hint or an explanation.",question);
    } else {
      session.helped[id] = true;
      session.misses[id] = (session.misses[id] || 0) + 1;
      if (session.misses[id] >= 2) {
        say("tutor",explanation);
        changed = finishItem("revealed");
      } else say("tutor","",hint);
    }
    sync(changed);
  }
  function render(persist = false) {
    $("messages").replaceChildren();
    session.messages.forEach(appendMessage);
    $("answer").placeholder = "Write your answer…";
    $("answer").value = session.draft;
    sync(undefined, persist);
  }
  $("answer").addEventListener("input", e => {
    session.draft = e.target.value;
    $("send").disabled = !session.draft.trim();
    save();
  });
  $("form").addEventListener("submit", e => {
    e.preventDefault();
    const raw = $("answer").value;
    if (!raw.trim()) return;
    session.draft = $("answer").value = "";
    handle(raw);
    if (!$("answer").disabled) $("answer").focus({preventScroll:true});
  });
  $("answer").addEventListener("keydown", e => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) {
      e.preventDefault(); $("form").requestSubmit();
    }
  });
  $("hint").addEventListener("click", () => handle("Give me a hint","hint"));
  $("explain").addEventListener("click", () => { session.draft = $("answer").value = ""; handle("Explain this","explain"); });
  $("restart").addEventListener("click", () => { $("confirm").showModal(); $("cancel").focus(); });
  $("cancel").addEventListener("click", () => $("confirm").close());
  $("reset").addEventListener("click", () => { session=initialState(); $("confirm").close(); $("progress-note").textContent=""; render(true); });
  function updateHeading(current) {
    $("room-title").textContent = current.title;
    document.title = current.title + " · Socrates";
  }
  $("room").hidden = $("room-nav").hidden = false;
  updateHeading(topic);
  $("room-kind").textContent = reflection ? "Guided reflection" : "Guided practice";
  if (reflection) {
    $("scale-explanation").textContent = "Your answers are saved as reflections. After three prompts, you choose the level that describes what you can do yourself.";
    LEVELS.forEach((name,index) => {
      const button = node("button","",index + " · " + name);
      button.type = "button";
      button.onclick = () => { session.draft = $("answer").value = ""; handle(String(index)); };
      $("ratings").append(button);
    });
  } else {
    $("scale-explanation").textContent = "Two distinct unaided answers move a bar one step. Each topic keeps its own exercise history.";
  }
  function refreshFromStorage() {
    const current = allTopics().find(item => item.id === topic.id);
    if (!current || current.archived) { location.replace("?view=archived"); return; }
    updateHeading(current);
    const saved = storedSession();
    if (saved) { session = saved; render(); }
  }
  window.addEventListener("pageshow", e => { if (e.persisted) refreshFromStorage(); });
  window.addEventListener("storage", e => {
    if (e.key === STORAGE || e.key === TOPIC_PREFIX + topic.id) refreshFromStorage();
  });
  if (matchMedia("(max-width:760px)").matches) $("map").open = false;
  render();
}
if (new URLSearchParams(location.search).get("mode") === "practice") openStudyRoom();
