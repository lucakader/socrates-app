// Topic metadata and study sessions have separate keys so editing one topic never rewrites another.
const TOPIC_PREFIX = "socrates.topic.v1:";
const catalog = {
  maps: {title: "Reading a map", lesson: LESSON},
  shapes: {title: "Everyday geometry", lesson: {
    perimeter: {name: "Perimeter", level: 0, tasks: [
      ["A square picture frame has sides that are five centimetres long.", "What is its perimeter in centimetres?", ["20", "20 cm", "twenty"], "How many equal sides make up the frame?", "The four sides add up to 20 centimetres."],
      ["A rectangular garden measures six metres by two metres.", "How many metres of fencing will enclose all four sides?", ["16", "16 m", "sixteen"], "Opposite sides of a rectangle are equal.", "Six plus two plus six plus two gives 16 metres."]
    ]},
    area: {name: "Area", level: 0, tasks: [
      ["A mosaic is three square tiles wide and four tiles tall.", "How many square tiles cover the mosaic?", ["12", "twelve", "12 tiles"], "Count the tiles in each row, then count the rows.", "Four rows of three tiles make 12 tiles."],
      ["A rectangle covers 18 square metres. Its width is three metres.", "What is its length in metres?", ["6", "6 m", "six"], "Width multiplied by length gives the area.", "Eighteen square metres divided by three metres gives a length of six metres."]
    ]}
  }},
  water: {title: "The water cycle", lesson: {
    evaporation: {name: "Evaporation", level: 0, tasks: [
      ["A small puddle slowly disappears on a dry afternoon.", "Which process takes liquid water from the puddle into the air as vapour?", ["evaporation"], "The water changes from a liquid to a gas at its surface.", "During evaporation, liquid water at the surface becomes water vapour."],
      ["A wet cloth hangs on a line outdoors. Its water enters the air without boiling.", "What process dries the cloth?", ["evaporation"], "What change of state can occur at the surface of the wet cloth?", "Evaporation carries water from the cloth into the surrounding air."]
    ]},
    condensation: {name: "Condensation", level: 0, tasks: [
      ["Water droplets appear on the outside of a cold glass.", "What process turns nearby water vapour into those droplets?", ["condensation"], "The water in the air changes from a gas into a liquid.", "Condensation forms liquid droplets when water vapour cools."],
      ["Warm, humid air meets a cool mirror and tiny droplets collect on it.", "Which process makes the mirror mist over?", ["condensation"], "Was the water liquid or vapour before it met the mirror?", "Water vapour condenses into liquid droplets on the cool mirror."]
    ]}
  }}
};
function sessionKey(id) {
  return "socrates.session.v1:" + id;
}
function readLocal(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}
function allTopics() {
  const list = new Map();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(TOPIC_PREFIX)) continue;
      const item = readLocal(key);
      if (item?.id !== key.slice(TOPIC_PREFIX.length) || typeof item?.title !== "string") continue;
      if (!Object.hasOwn(catalog,item.kind) && !(item.kind === "reflection" && Array.isArray(item.skills))) continue;
      list.set(item.id,item);
    }
  } catch { /* The catalog can still render when saved topics are unavailable. */ }
  return [...list.values()];
}
function writeTopic(topic) {
  localStorage.setItem(TOPIC_PREFIX + topic.id, JSON.stringify(topic));
}
function lessonFor(topic) {
  if (topic.kind !== "reflection") return catalog[topic.kind].lesson;
  return Object.fromEntries((topic.skills.length ? topic.skills : [topic.title]).map((name, i) => ["skill-" + i, {
    name, level: 0, tasks: [
      ["Let’s start with " + name + ".", "How would you explain it in your own words?", [], "Try starting with one sentence. What does this idea help you understand?", ""],
      ["Think about where that explanation applies.", "What concrete example would you use to test it?", [], "Think of an instance from your own experience. What happened?", ""],
      ["Now vary one detail in your example.", "What would change, and why?", [], "Name one condition your example depends on. What happens when it changes?", ""],
      ["Reflect on what you could explain on your own.", "How would you rate your current level in " + name + "?", [], "", ""]
    ]
  }]));
}
function liveSessionKey(id) { return "socrates.tutor.v1:" + id; }
function topicSummary(topic) {
  const live = readLocal(liveSessionKey(topic.id));
  if (live?.version === 1 && Array.isArray(live.skills)) {
    const count = live.skills.length;
    const done = live.skills.filter(s => s.level >= 4).length;
    return {total:count, done, count, focus:live.focus, started:!!live.messages.length || !!readLocal(liveSessionKey(topic.id) + ":draft"),
      last:live.lastStudied, complete:live.phase === "complete", label:done + " of " + count + " independent"};
  }
  if (!readLocal(sessionKey(topic.id))) {
    return {total:0, done:0, count:topic.kind === "reflection" ? topic.skills.length : Object.keys(lessonFor(topic)).length, started:!!readLocal(liveSessionKey(topic.id) + ":draft")};
  }
  const lesson = lessonFor(topic);
  const saved = readLocal(sessionKey(topic.id));
  const total = Object.values(lesson).reduce((sum, s) => sum + s.tasks.length, 0);
  const done = Object.entries(lesson).reduce((sum, [id, skill]) => {
    const attempts = saved?.attempts?.[id];
    return sum + (Array.isArray(attempts) ? Math.min(attempts.length, skill.tasks.length) : 0);
  }, 0);
  const focusId = saved?.map?.currentSkillId ?? Object.keys(lesson)[0];
  const started = done > 0 || !!saved?.draft || (saved?.messages?.length ?? 0) > 1;
  return {total, done, started, focus: lesson[focusId]?.name, count: Object.keys(lesson).length,
    last: Number(saved?.lastStudied) || 0, complete: done === total};
}
function roomLink(topic) { return "?topic=" + encodeURIComponent(topic.id); }
