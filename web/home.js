(() => {
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const requested = params.get("topic");
  const selected = allTopics().find(t => t.id === requested);
  if (selected && !selected.archived) return;
  $("home").hidden = false;
  let archived = params.get("view") === "archived" || !!selected?.archived;
  let editing = null;
  const dialog = $("topic-dialog");
  function element(tag, cls, text) {
    const item = document.createElement(tag);
    if (cls) item.className = cls;
    if (text !== undefined) item.textContent = text;
    return item;
  }
  function notice(text) { $("home-status").textContent = text; }
  function update(topic) {
    try { writeTopic(topic); return true; }
    catch { notice("Your browser couldn’t save this change. Check that site storage is available."); return false; }
  }
  function edit(topic = null) {
    editing = topic;
    $("dialog-heading").textContent = topic ? "Manage topic" : "New topic";
    $("topic-name").value = topic?.title || "";
    $("topic-skills").value = "";
    $("skill-fields").hidden = !!topic;
    $("archive").hidden = !topic;
    $("archive").textContent = topic?.archived ? "Restore topic" : "Archive topic";
    $("save-topic").textContent = topic ? "Save changes" : "Create topic";
    $("form-error").textContent = "";
    dialog.showModal();
    $("topic-name").focus();
  }
  function relativeDate(time) {
    if (!time) return "";
    const last = new Date(time);
    const today = new Date();
    if (last.toDateString() === today.toDateString()) return "Studied today";
    today.setDate(today.getDate() - 1);
    if (last.toDateString() === today.toDateString()) return "Studied yesterday";
    return "Studied " + last.toLocaleDateString(undefined, {month:"short",day:"numeric"});
  }
  function shelfArt() {
    const art = element("div","shelf-art");
    art.setAttribute("aria-hidden","true");
    const portrait = element("img","shelf-portrait");
    portrait.src = "./assets/socrates.png"; portrait.alt = "";
    art.append(portrait);
    return art;
  }
  function card(topic, summary, featured) {
    const card = element("article","topic-card theme-" + topic.kind + (featured ? " featured" : ""));
    const info = element("div","topic-info");
    const tag = topic.archived ? "Archived" : summary.complete ? "Practice complete" : summary.started ? "Continue studying" : "Ready to start";
    info.append(element("p","topic-tag",tag));
    const title = element("h2","topic-title");
    if (topic.archived) title.textContent = topic.title;
    else {
      const link = element("a","",topic.title); link.href = roomLink(topic); title.append(link);
    }
    info.append(title);
    const description = summary.complete ? "Assessment complete" : summary.focus ? "Focus · " + summary.focus : "Start with a short diagnostic";
    info.append(element("p","topic-focus",description));
    const progress = element("div","topic-progress");
    const meter = element("progress");
    meter.max = summary.total; meter.value = summary.done;
    meter.setAttribute("aria-label", topic.title + " practice progress");
    progress.append(meter,element("span","",summary.label || (summary.done + " of " + summary.total + (topic.kind === "reflection" ? " steps" : " exercises"))));
    if (summary.total) info.append(progress);
    const controls = element("div","topic-actions");
    if (topic.archived) {
      const restore = element("button","open-topic","Restore topic");
      restore.onclick = () => archiveTopic(topic);
      controls.append(restore);
    } else {
      const open = element("a","open-topic",summary.complete ? "Review topic" : summary.started ? "Resume topic" : "Start studying");
      open.href = roomLink(topic); controls.append(open);
    }
    const detail = [summary.count ? summary.count + (summary.count === 1 ? " subskill" : " subskills") : "",relativeDate(summary.last)].filter(Boolean).join(" · ");
    controls.append(element("span","topic-meta",detail));
    info.append(controls);
    const manage = element("button","manage","•••");
    manage.type = "button"; manage.setAttribute("aria-label","Manage " + topic.title); manage.title = "Manage topic";
    manage.onclick = () => edit(topic);
    card.append(info,manage);
    if (featured) card.append(shelfArt());
    return card;
  }
  function archiveTopic(topic) {
    const current = allTopics().find(t => t.id === topic.id);
    if (!current || !update({...current, archived: !topic.archived})) return;
    if (dialog.open) dialog.close();
    render();
    notice(topic.title + (topic.archived ? " restored to Active." : " moved to Archived."));
  }
  function render() {
    const topics = allTopics();
    const visible = topics.filter(t => !!t.archived === archived)
      .map(topic => ({topic, summary:topicSummary(topic)}))
      .sort((a,b) => (b.summary.last || b.topic.createdAt) - (a.summary.last || a.topic.createdAt));
    $("active-view").setAttribute("aria-pressed",String(!archived));
    $("archived-view").setAttribute("aria-pressed",String(archived));
    $("active-view").textContent = "Active · " + topics.filter(t => !t.archived).length;
    $("archived-view").textContent = "Archived · " + topics.filter(t => t.archived).length;
    $("topic-list").replaceChildren(...visible.map(({topic,summary},index) => card(topic, summary, !archived && index === 0)));
    if (!visible.length) {
      const empty = element("div","empty-topics");
      empty.append(element("h2","",archived ? "No archived topics" : "Your study shelf is empty"),
        element("p","",archived ? "Topics you archive will appear here with their progress." : "Create a topic or choose a guided lesson below."));
      $("topic-list").append(empty);
    }
    const suggestions = Object.entries(catalog).filter(([key, preset]) => !topics.some(t => t.kind === key || t.title.toLowerCase() === preset.title.toLowerCase()));
    $("starters").hidden = archived || !suggestions.length;
    $("suggestions").replaceChildren();
    suggestions.forEach(([kind, preset]) => {
      const add = element("button","starter theme-" + kind);
      add.setAttribute("aria-label","Start " + preset.title);
      const book = element("span","book-icon");book.setAttribute("aria-hidden","true");
      const copy = element("span","starter-copy");
      copy.append(element("strong","",preset.title),element("span","",Object.values(preset.lesson).map(s => s.name).join(" · ")));
      const plus = element("span","starter-add","+"); plus.setAttribute("aria-hidden","true");
      add.append(book,copy,plus);
      add.onclick = () => {
        const existing = allTopics().find(t => t.kind === kind);
        if (existing) { render(); return; }
        const topic = {id:kind,title:preset.title,kind,archived:false,createdAt:Date.now()};
        if (update(topic)) location.href = roomLink(topic);
      };
      $("suggestions").append(add);
    });
  }
  function changeView(value) {
    archived = value;
    history.replaceState(null,"",value ? "?view=archived" : location.pathname);
    render();
  }
  $("create").onclick = () => edit();
  $("active-view").onclick = () => changeView(false);
  $("archived-view").onclick = () => changeView(true);
  $("dismiss").onclick = () => dialog.close();
  $("archive").onclick = () => { if (editing) archiveTopic(editing); };
  $("topic-form").onsubmit = event => {
    event.preventDefault();
    const title = $("topic-name").value.trim();
    const topics = allTopics();
    if (!title || topics.some(t => t.id !== editing?.id && t.title.toLowerCase() === title.toLowerCase())) {
      $("form-error").textContent = title ? "There is already a topic with that name." : "Enter a topic name.";
      $("topic-name").focus(); return;
    }
    if (editing) {
      const current = topics.find(t => t.id === editing.id);
      if (!current || !update({...current,title})) { $("form-error").textContent = "The topic could not be saved."; return; }
      dialog.close(); render(); notice("Topic renamed to " + title + "."); return;
    }
    const skills = [...new Set($("topic-skills").value.split(/[,\n]/).map(s => s.trim()).filter(Boolean))];
    if (skills.length > 10 || skills.some(s => s.length > 80)) {
      $("form-error").textContent = "Use up to 10 subskills, each 80 characters or fewer."; return;
    }
    const id = "custom-" + crypto.randomUUID();
    const topic = {id,title,skills,kind:"reflection",createdAt:Date.now(),archived:false};
    if (!update(topic)) { $("form-error").textContent = "Your browser could not save this topic."; return; }
    dialog.close(); location.href = roomLink(topic);
  };
  window.addEventListener("pageshow",render);
  window.addEventListener("storage",render);
  render();
  if (requested && !selected) notice("That topic is unavailable on this device.");
})();
