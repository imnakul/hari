const $ = (s, r = document) => r.querySelector(s);
const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ICON = { next: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>', tick: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', save: '<svg viewBox="0 0 24 24"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/></svg>', x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>' };
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(`hari-mock.${k}`)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(`hari-mock.${k}`, JSON.stringify(v)); } catch {} } };

/* Segmented switch: one shape glides to the choice. */
function seg(host, options, value, onChange, label) {
  host.className = "seg"; host.setAttribute("role", "radiogroup"); host.setAttribute("aria-label", label);
  host.innerHTML = `<i class="mk"></i>${options.map((o) => `<button role="radio" data-id="${o.id}">${o.label}</button>`).join("")}`;
  const set = (id) => {
    value = id; let on;
    host.querySelectorAll("button").forEach((b) => { const s = b.dataset.id === id; b.setAttribute("aria-checked", s); b.tabIndex = s ? 0 : -1; if (s) on = b; });
    const mk = host.firstElementChild; mk.style.opacity = on ? 1 : 0;
    if (on) { mk.style.width = `${on.offsetWidth}px`; mk.style.transform = `translateX(${on.offsetLeft}px)`; } else host.querySelector("button").tabIndex = 0;
  };
  host.onclick = (e) => { const b = e.target.closest("button"); if (b && b.dataset.id !== value) { set(b.dataset.id); onChange(b.dataset.id); } };
  host.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const i = options.findIndex((o) => o.id === value); const n = options[(i + d + options.length) % options.length].id; set(n); onChange(n); host.querySelector(`[data-id="${n}"]`).focus(); };
  new ResizeObserver(() => set(value)).observe(host);
  set(value);
  return set;
}

const state = { mode: "line", pics: store.get("pics2", "both"), working: true, picks: new Map(), kept: false, scope: "message", three: false, tab: "looks", q: "", side: "screen", rule: null, brief: false };

/* Both: glass where you read how a rule applies, bold where the picture is small. */
const artStyle = (place) => (state.pics !== "both" ? state.pics : place === "card" ? "glass" : "bold");

/* ---------- picture with before / after ---------- */
function picture(host, art, style) {
  host.className = "pic";
  host.innerHTML = `${artHTML(art, style)}<div></div>`;
  mountArt(host);
  const a = $(".art", host);
  seg(host.lastElementChild, [{ id: "before", label: "Before" }, { id: "after", label: "After" }], "after", (v) => { a.classList.toggle("after", v === "after"); playArt(a); }, "Before or after the rule");
  a.onclick = () => playArt(a);
  return a;
}
const ruleText = (r, action) => `<p>${esc(r.why)}</p><dl><div><dt>Where it applies</dt><dd>${esc(r.where)}</dd></div><div><dt>When not to</dt><dd>${esc(r.not)}</dd></div></dl><div class="foot"><button class="pri">${action}</button>${r.url ? `<a href="${r.url}" target="_blank" rel="noreferrer">${esc(r.source)}</a>` : `<span>${esc(r.source)}</span>`}</div>`;

/* ---------- reading line ---------- */
const reader = $("#reader");
const known = new Set(store.get("known", []));
const saved = new Set(store.get("saved", []));
const HOLD = 11000;
let current = null, currentEl = null, timer = 0, sheet = null, recent = [], waiting = [];
const lineOn = () => state.working && state.mode === "line" && $("#panel").hidden;
function nextRule() {
  const pool = RULES.filter((r) => !recent.includes(r.id));
  const weight = (r) => (saved.has(r.id) ? 2.5 : known.has(r.id) ? 0.25 : 1);
  let n = Math.random() * pool.reduce((s, r) => s + weight(r), 0);
  const pick = pool.find((r) => (n -= weight(r)) <= 0) ?? pool[0];
  recent = [pick.id, ...recent].slice(0, 5);
  return pick;
}
const actions = (r) => `<span class="fb"></span><button class="act kn ${known.has(r.id) ? "on" : ""}" title="I know this: show it less" aria-label="I know this, show it less" aria-pressed="${known.has(r.id)}">${ICON.tick}</button><button class="act sv ${saved.has(r.id) ? "on" : ""}" title="Save: show it more" aria-label="Save, show it more" aria-pressed="${saved.has(r.id)}">${ICON.save}</button><button class="act nx" title="Next" aria-label="Next">${ICON.next}</button>`;
function wireActions(root, r, afterKnown) {
  const fb = $(".fb", root);
  const say = (t) => { fb.textContent = t; fb.classList.add("show"); clearTimeout(fb.t); fb.t = setTimeout(() => fb.classList.remove("show"), 1300); };
  const paint = () => { for (const [c, s] of [[".kn", known], [".sv", saved]]) { const b = $(c, root); b.classList.toggle("on", s.has(r.id)); b.setAttribute("aria-pressed", s.has(r.id)); } store.set("known", [...known]); store.set("saved", [...saved]); };
  $(".kn", root).onclick = () => { const on = !known.has(r.id); if (on) { known.add(r.id); saved.delete(r.id); } else known.delete(r.id); paint(); say(on ? "Shown less often" : "Back to normal"); if (on) afterKnown?.(); };
  $(".sv", root).onclick = () => { const on = !saved.has(r.id); if (on) { saved.add(r.id); known.delete(r.id); } else saved.delete(r.id); paint(); say(on ? "Saved in Learn" : "Removed"); };
}
async function show(item, from) {
  clearTimeout(timer);
  const old = currentEl;
  const dir = from === "left" ? -1 : 1;
  current = item;
  const th = item.chat
    ? el(`<div class="th" role="status"><div class="say"><i class="dot"></i><span>${esc(item.chat)}</span></div><button class="open">Open chat</button></div>`)
    : el(`<div class="th" style="--lc:${LABELS[item.label]}"><button class="say" aria-expanded="false"><span class="lb">${item.label}</span><span>${esc(item.line)}</span></button>${actions(item)}</div>`);
  currentEl = th;
  if (old) {
    old.style.pointerEvents = "";
    await old.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${-14 * dir}px)` }], { duration: 220, easing: EASE_IN, fill: "forwards" }).finished.catch(() => {});
    old.remove();
    if (currentEl !== th) return;
  }
  reader.append(th);
  // Not clickable until it has arrived, so a click can't land on the wrong one.
  th.style.pointerEvents = "none";
  setTimeout(() => (th.style.pointerEvents = ""), 320);
  th.animate([{ opacity: 0, transform: `translateX(${calm() ? 0 : 44 * dir}px)` }, { opacity: 1, transform: "none" }], { duration: 560, easing: EASE_OUT });
  if (item.chat) $(".open", th).onclick = () => { $("#other").classList.remove("fin"); advance(); };
  else { $(".say", th).onclick = () => openSheet(item, th); $(".nx", th).onclick = () => { clearTimeout(timer); advance(); }; wireActions(th, item, () => { clearTimeout(timer); timer = setTimeout(advance, 900); }); }
  timer = setTimeout(advance, HOLD);
}
function advance() { if (!lineOn() || sheet) return; if (waiting.length) show({ chat: waiting.shift() }, "left"); else show(nextRule(), "right"); }
/* The line itself opens upward into its card; everything runs on transform and opacity. */
function openSheet(r, th) {
  clearTimeout(timer);
  let line = th;
  const node = el(`<div class="sheet" style="--lc:${LABELS[r.label]}"><div class="sheet-clip"><div class="sheet-bg"></div></div><div class="sheet-in"><div class="sheet-h"><button class="say" aria-expanded="true"><span class="lb">${r.label}</span><span>${esc(r.line)}</span></button>${actions(r)}</div><div class="sheet-b ${r.art ? "" : "bare"}">${r.art ? "<div></div>" : ""}<div class="txt"><h3>${esc(r.name)}</h3>${ruleText(r, "Use in this message")}</div></div></div></div>`);
  reader.append(node);
  th.style.visibility = "hidden";
  if (r.art) playArt(picture($(".sheet-b > div", node), r.art, artStyle("card")));
  const H = node.offsetHeight, drop = H - 47, ms = calm() ? 1 : 460, o = { duration: ms, easing: EASE_OUT, fill: "both" };
  const words = $(".sheet-h .say span:last-child", node);
  const anims = [
    $(".sheet-bg", node).animate([{ opacity: 0, transform: `translateY(${drop}px)` }, { opacity: 1, transform: "none" }], o),
    $(".sheet-h", node).animate([{ transform: `translateY(${drop}px)` }, { transform: "none" }], o),
    words.animate([{ transform: "scale(.75)" }, { transform: "none" }], o),
    $(".sheet-b", node).animate([{ opacity: 0, transform: "translateY(26px)" }, { opacity: 0, transform: "translateY(20px)", offset: 0.25 }, { opacity: 1, transform: "none" }], o),
  ];
  sheet = { close: async (then) => {
    if (sheet?.closing) return; sheet.closing = true;
    anims.forEach((a) => a.updatePlaybackRate(-1.5)); anims.forEach((a) => a.play());
    await Promise.all(anims.map((a) => a.finished)).catch(() => {});
    node.remove(); th = line; th.style.visibility = ""; sheet = null;
    if (!node.used) $(".say", th)?.focus({ preventScroll: true });
    th.querySelectorAll(".kn").forEach((b) => b.classList.toggle("on", known.has(r.id))); th.querySelectorAll(".sv").forEach((b) => b.classList.toggle("on", saved.has(r.id)));
    timer = setTimeout(advance, waiting.length ? 500 : 3500); then?.();
  } };
  $(".sheet-h .say", node).onclick = () => sheet?.close();
  $(".sheet-h .say", node).focus({ preventScroll: true });
  const wire = () => {
    $(".pri", node).onclick = () => { setPick(r.id, "use"); node.used = true; sheet?.close(() => $("#msg").focus()); };
    wireActions(node, r);
    $(".nx", node).onclick = next;
  };
  // Next keeps the card open: the old words leave to the left, the new ones arrive from the right.
  let moving = false;
  const next = async () => {
    if (moving || sheet?.closing) return; moving = true;
    const say = $(".sheet-h .say", node), body = $(".sheet-b", node), h0 = node.offsetHeight;
    await Promise.all([say, body].map((n) => n.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(-16px)" }], { duration: calm() ? 1 : 160, easing: EASE_IN, fill: "forwards" }).finished)).catch(() => {});
    if (sheet?.closing) return;
    r = nextRule(); current = r;
    node.style.setProperty("--lc", LABELS[r.label]);
    say.innerHTML = `<span class="lb">${r.label}</span><span>${esc(r.line)}</span>`;
    body.className = `sheet-b ${r.art ? "" : "bare"}`; body.innerHTML = `${r.art ? "<div></div>" : ""}<div class="txt"><h3>${esc(r.name)}</h3>${ruleText(r, "Use in this message")}</div>`;
    node.style.minHeight = `${h0}px`; // the card keeps its height, so the Next button stays under the pointer
    for (const c of [".kn", ".sv"]) { const b = $(c, node), on = (c === ".kn" ? known : saved).has(r.id); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }
    if (r.art) playArt(picture($(".sheet-b > div", node), r.art, artStyle("card")));
    [say, body].forEach((n) => { n.getAnimations().forEach((a) => { if (!anims.includes(a)) a.cancel(); }); n.animate([{ opacity: 0, transform: `translateX(${calm() ? 0 : 36}px)` }, { opacity: 1, transform: "none" }], { duration: calm() ? 1 : 420, easing: EASE_OUT }); });
    // The line under the card becomes the same thought, so closing lands on it.
    const l = el(`<div class="th" style="--lc:${LABELS[r.label]};visibility:hidden"><button class="say" aria-expanded="false"><span class="lb">${r.label}</span><span>${esc(r.line)}</span></button>${actions(r)}</div>`), rule = r;
    line.replaceWith(l); line = currentEl = l;
    $(".say", l).onclick = () => openSheet(rule, l); $(".nx", l).onclick = () => { clearTimeout(timer); advance(); };
    wireActions(l, rule, () => { clearTimeout(timer); timer = setTimeout(advance, 900); });
    wire(); moving = false;
  };
  wire();
}
function paintReader() {
  clearTimeout(timer);
  reader.innerHTML = ""; currentEl = null; sheet = null;
  reader.toggleAttribute("data-off", !state.working || !$("#panel").hidden);
  if (!state.working) return;
  if (state.mode === "mascot") reader.append(el(`<div class="masc"><svg viewBox="0 0 8 8" fill="#e3b06f"><path d="M1 1h1v1h4V1h1v5H1z"/><path d="M1 6h2v1H1zM5 6h2v1H5z" fill="#b57f45"/><path d="M2 3h1v1H2zM5 3h1v1H5z" fill="#2a2018"/></svg></div>`));
  else if (lineOn()) timer = setTimeout(advance, 500);
}

/* ---------- style: picks ---------- */
const groupPick = (g) => [...state.picks].map(([id, v]) => v === "use" && byId.get(id)).filter((o) => o && o.group === g).pop();
function setPick(id, value) {
  const o = byId.get(id);
  if (state.picks.get(id) === value) state.picks.delete(id);
  else {
    if (value === "use" && !MULTI.has(o.group)) for (const k of [...state.picks.keys()]) if (byId.get(k).group === o.group && state.picks.get(k) === "use") state.picks.delete(k);
    state.picks.delete(id); state.picks.set(id, value);
    if (value === "use" && o.set) { for (const k of [...state.picks.keys()]) if (!["look", "rule", "part", "layout"].includes(byId.get(k).group)) state.picks.delete(k); o.set.forEach((k) => state.picks.set(k, "use")); }
  }
  paintPicks(); paintChip();
}
function briefText() {
  const use = [...state.picks].filter(([, v]) => v === "use").map(([id]) => byId.get(id));
  const no = [...state.picks].filter(([, v]) => v === "avoid").map(([id]) => byId.get(id).name);
  const rules = use.filter((o) => o.group === "rule");
  const rest = use.filter((o) => o.group !== "rule");
  return [rest.length && `Use these exact values:\n${rest.map((o) => `- ${o.spec}`).join("\n")}`, rules.length && `Keep in mind:\n${rules.map((o) => `- ${o.say}`).join("\n")}`, no.length && `Avoid: ${no.join(", ")}`, state.three && "Make 3 versions. Keep everything above the same in each, and vary the rest clearly."].filter(Boolean).join("\n");
}
function paintChip() {
  const box = $("#cmpStyle"), look = groupPick("look"), names = [...state.picks].filter(([id, v]) => v === "avoid" || !look?.set.includes(id)).map(([id, v]) => (v === "avoid" ? `no ${byId.get(id).name.toLowerCase()}` : byId.get(id).name));
  const empty = !names.length && !state.three, open = !$("#panel").hidden;
  // The row is there as soon as the panel opens, so the first pick doesn't push the panel up.
  box.hidden = empty && !open;
  if (empty) { state.brief = false; box.innerHTML = open ? '<div class="hint">Your picks land here</div>' : ""; return; }
  const p = PALETTES[groupPick("colour")?.key ?? "mist"], text = briefText();
  const title = names.length ? names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "") : "Style";
  box.innerHTML = `<div class="chip"><i class="sw" style="background:radial-gradient(circle at 30% 25%,${p.c},transparent 60%),linear-gradient(140deg,${p.a},${p.accent})"></i><button aria-expanded="${state.brief}" title="See what the agent gets">${esc(title)}${state.three ? ", 3 versions" : ""}</button><button class="x" aria-label="Clear style">${ICON.x}</button></div>${state.brief ? `<div class="brief"><b>What the agent gets, once: about ${Math.round(text.length / 4)} tokens</b>${esc(text)}</div>` : ""}`;
  $(".chip button", box).onclick = () => { state.brief = !state.brief; paintChip(); };
  $(".x", box).onclick = () => { state.picks.clear(); state.three = false; paintPicks(); paintChip(); };
}

/* ---------- style: pictures of each option ---------- */
function surfaceOf(k, p) {
  const s = SURFACES[k], d = p.dark, w = (a) => `rgb(255 255 255 / ${Math.round(a * 100)}%)`, sh = `color-mix(in srgb, ${d ? "#0a1218" : p.ink} 45%, transparent)`;
  const bg = s.tint ? `color-mix(in srgb, ${p.accent} 20%, transparent)` : k === "solid" || k === "raised" ? (d ? `color-mix(in srgb, ${p.a} 86%, #fff)` : `color-mix(in srgb, ${p.a} 22%, #fff)`) : `linear-gradient(150deg, ${w(s.fill * (d ? 0.5 : 1.25))}, ${w(s.fill * (d ? 0.18 : 0.6))})`;
  const parts = [];
  if (s.line) parts.push(`inset 0 1px 0 ${w(s.line * (d ? 0.4 : 1))}`, `inset 0 0 0 1px ${w(d ? 0.08 : 0.2)}`);
  if (s.edge) parts.push(`inset 0 0 0 1px color-mix(in srgb, ${p.ink} 26%, transparent)`);
  if (s.shadow !== "none") parts.push(`${s.shadow} -14px ${sh}`);
  return `--sf:${s.edge ? "transparent" : bg};--sb:${s.blur}px;--ss:${parts.join(",") || "none"}`;
}
function screenVars(g) {
  const p = PALETTES[g.colour];
  return `--pa:${p.a};--pb:${p.b};--pc:${p.c};--ink:${p.ink};--accent:${p.accent};--onac:${p.dark ? "#2a2018" : "#fff"};--po:${p.dark ? `color-mix(in srgb, ${p.b} 88%, #fff)` : "rgb(255 255 255 / 80%)"};--hf:${FONTS[g.type].replace(/"/g, "'")};--hw:${g.weight};--rad:${g.radius};${surfaceOf(g.surface, p)}`;
}
const screenHTML = (g, extra = "") => `<div class="scr" ${PALETTES[g.colour].dark ? "data-dark" : ""} style="${screenVars(g)}"><div class="scr-h"><h5>Kiln Studio</h5><i></i></div><div class="scr-g" style="grid-template-areas:${(g.areas ?? `"a a b" "a a c" "d d c"`).replace(/"/g, "'")}"><div class="srf" style="grid-area:a"><i class="im"></i><b>Wheel throwing</b><span>Thursday, 6:30</span></div><div class="srf" style="grid-area:b"><b>3 left</b><span>places</span></div><div class="srf" style="grid-area:c"><b>Glazing</b><span>Saturday</span></div><div class="srf" style="grid-area:d"><b>Your pots</b><span>2 ready to collect</span></div></div><div class="cta">Book a place</div>${extra}</div>`;
const ln = (t, on = "", r = "") => `<div class="ln ${on ? "on" : ""}"><span>${t}</span><span>${r}</span></div>`;
const PARTS = {
  "p-dropdown": ["left:50%;top:50%;width:150px;margin:-62px 0 0 -75px;--org:50% 0", `<div class="bx">${ln("Newest first", 1, "✓")}${ln("Price")}${ln("Nearest")}${ln("Places left")}</div>`],
  "p-popover": ["left:50%;top:50%;width:176px;margin:-46px 0 0 -88px;--org:20% 100%", `<div class="bx" style="padding:11px 13px"><strong>Glazing</strong>Bring one fired pot. Aprons are here.</div>`],
  "p-modal": ["left:50%;top:50%;width:204px;margin:-56px 0 0 -102px;--org:50% 50%", `<div class="bx" style="padding:14px"><strong>Cancel this class?</strong>You'll get your money back.<div style="text-align:right;margin-top:10px"><span class="b0">Keep it</span><span class="b1">Cancel class</span></div></div>`, 1],
  "p-panel": ["right:8px;top:8px;bottom:8px;width:150px;--org:100% 50%", `<div class="bx" style="height:100%;padding:13px"><strong>Thursday</strong>${ln("Clay", "", "Stoneware")}${ln("Seats", "", "3")}<span class="b1" style="margin-top:8px">Book</span></div>`],
  "p-toast": ["left:50%;bottom:16px;width:206px;margin-left:-103px;--org:50% 100%", `<div class="bx" style="display:flex;justify-content:space-between;align-items:center;padding:8px 9px 8px 13px"><span>Place booked</span><span class="b0" style="font-weight:600;color:var(--accent,#39697f)">Undo</span></div>`],
  "p-tooltip": ["left:50%;top:50%;width:112px;margin:-34px 0 0 -56px;--org:50% 100%", `<div class="bx" style="text-align:center;padding:5px 8px;white-space:nowrap">Add to calendar</div><div class="bx" style="width:34px;height:34px;margin:8px auto 0;display:grid;place-items:center"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/></svg></div>`],
  "p-command": ["left:50%;top:50%;width:224px;margin:-70px 0 0 -112px;--org:50% 0", `<div class="bx"><div class="ln" style="opacity:.65">Type to search classes</div>${ln("Book wheel throwing", 1, "↵")}${ln("Move my booking")}${ln("Message the studio")}</div>`],
  "p-switch": ["left:50%;top:50%;width:204px;margin:-20px 0 0 -102px;--org:50% 50%", `<div class="bx" style="display:flex;padding:4px">${ln("Week", 1)}${ln("Month")}${ln("Mine")}</div>`],
};
const partHTML = (id) => `<div class="part" data-part style="${PARTS[id][0]}">${PARTS[id][1]}</div>`;
const curve = (pts) => pts.map((y, i) => `${i ? "L" : "M"}${(22 + i * 3).toFixed(1)} ${(62 - y * 38).toFixed(1)}`).join("");
function vis(o) {
  const g = o.group;
  if (g === "look") return `<span class="vis v-scr">${screenHTML(gatherFrom(o.set))}</span>`;
  if (g === "part") return `<span class="vis v-p"><span>${partHTML(o.id)}</span></span>`;
  if (g === "layout") return `<span class="vis v-y"><span class="blk" style="grid-template-areas:${o.areas.replace(/"/g, "'")}">${["a", "b", "c", "d"].map((a) => `<i style="grid-area:${a}"></i>`).join("")}</span></span>`;
  if (g === "colour") { const p = PALETTES[o.key]; return `<span class="vis v-c" style="background:linear-gradient(150deg,${p.a},${p.b})"><i style="left:20%;top:-34px;width:104px;height:104px;background:radial-gradient(circle at 32% 28%,#ffffff88,transparent 50%),${p.c}"></i><i style="left:50%;top:26px;width:96px;height:96px;background:radial-gradient(circle at 32% 28%,#ffffff66,transparent 50%),${p.accent};box-shadow:0 14px 24px -8px ${p.ink}88"></i><i style="left:10%;top:56px;width:26px;height:26px;background:${p.ink}"></i></span>`; }
  if (g === "surface") { const p = PALETTES.mist; return `<span class="vis v-s" style="background:radial-gradient(circle at 26% 40%,#d9875f 0 23px,transparent 24px),radial-gradient(circle at 74% 66%,#39697f 0 27px,transparent 28px),linear-gradient(150deg,#d5e0e2,#8eaab4);${surfaceOf(o.key, p)}"><i class="srf" style="border-radius:13px"></i></span>`; }
  if (g === "type") return `<span class="vis v-t" style="font-family:${FONTS[o.key].replace(/"/g, "'")}">Rag</span>`;
  if (g === "weight") return `<span class="vis v-t" style="font-weight:${o.key};font-family:${FONTS.clean.replace(/"/g, "'")}">Rag</span>`;
  if (g === "radius") return `<span class="vis v-r"><i style="border-radius:${o.key * 1.9}px"></i></span>`;
  if (g === "ease") return `<span class="vis v-m"><svg viewBox="0 0 164 100" preserveAspectRatio="none"><path vector-effect="non-scaling-stroke" d="${curve(o.pts)}"/></svg>${[0, 1, 2, 3, 4, 5].map((i) => `<i class="tile" style="width:20px;height:16px;border-radius:5px;top:74px;left:calc(12% + ${o.pts[i * 8]} * (76% - 20px));opacity:${i === 5 ? 1 : 0.16 + i * 0.09}" ${i === 5 ? "data-go" : ""}></i>`).join("")}</span>`;
  if (g === "effect") {
    const t = (x, s = "") => `<i class="tile" data-go style="width:32px;height:44px;top:28px;left:calc(${x}% - 16px);${s}"></i>`;
    return `<span class="vis v-e">${{ "e-one": [22, 41, 60, 79].map((x, i) => t(x, `opacity:${1 - i * 0.26};translate:0 ${i * 5}px`)).join(""), "e-fade": t(28, "opacity:.18") + t(50, "opacity:.5") + t(72), "e-slide": t(72) + t(58, "opacity:.32") + t(44, "opacity:.14"), "e-scale": t(50, "scale:1.45;opacity:.3") + t(50, "scale:1.1;opacity:.55") + t(50, "scale:.7"), "e-blur": t(28, "filter:blur(7px)") + t(50, "filter:blur(3px)") + t(72) }[o.id]}</span>`;
  }
  if (g === "rule") return o.rule.art ? `<span class="vis">${artHTML(o.rule.art, artStyle("thumb"))}</span>` : `<span class="vis v-word" style="--lc:${LABELS[o.rule.label]}"><span>${esc(o.name)}</span></span>`;
}
function gatherFrom(ids) { const g = { colour: "mist", surface: "frosted", type: "clean", weight: 500, radius: 18 }; ids.forEach((id) => { const o = byId.get(id); if (o.group in g) g[o.group] = o.key; }); return g; }
const gather = () => ({ ...gatherFrom([...state.picks].filter(([, v]) => v === "use").map(([id]) => id)), areas: groupPick("layout")?.areas });

/* ---------- style: motion ---------- */
function frames() {
  const on = (id) => state.picks.get(id) === "use";
  const any = ["e-fade", "e-slide", "e-scale", "e-blur"].some(on);
  const a = { opacity: 0 }, b = { opacity: 1 }, t = [];
  if (on("e-slide") || !any) t.push("translateY(12px)");
  if (on("e-scale")) t.push("scale(.94)");
  if (t.length) { a.transform = t.join(" "); b.transform = "none"; }
  if (on("e-blur")) { a.filter = "blur(8px)"; b.filter = "blur(0)"; }
  return [a, b];
}
function playScreen() {
  const root = $("#screen"); if (!root || calm()) return;
  const e = groupPick("ease") ?? byId.get("m-out"), f = frames(), gap = state.picks.get("e-one") === "use" ? 70 : 0;
  root.getAnimations({ subtree: true }).forEach((a) => a instanceof CSSTransition || a.cancel());
  const list = [...root.querySelectorAll(".scr-g > div, .cta")];
  list.forEach((n, i) => n.animate(f, { duration: e.ms, easing: e.css, delay: i * gap, fill: "backwards" }));
  const part = $("[data-part]", root);
  if (part) { part.style.transformOrigin = part.style.getPropertyValue("--org"); part.animate(f, { duration: e.ms, easing: e.css, delay: list.length ? 180 + list.length * gap : 0, fill: "backwards" }); }
}
function playCard(card, o) {
  if (calm()) return;
  if (o.group === "ease") { const n = $("[data-go]", card), w = $(".vis", card).clientWidth; n.animate([{ transform: `translateX(${-(w * 0.76 - 20)}px)` }, { transform: "none" }], { duration: o.ms * 1.6, easing: o.css }); }
  if (o.group === "effect") card.querySelectorAll("[data-go]").forEach((n, i) => n.animate({ "e-one": [{ opacity: 0, translate: "0 26px" }, { opacity: 1, translate: "0 0" }], "e-fade": [{ opacity: 0 }, { opacity: 1 }], "e-slide": [{ opacity: 0, translate: "-30px 0" }, {}], "e-scale": [{ opacity: 0, scale: 0.4 }, {}], "e-blur": [{ opacity: 0, filter: "blur(12px)" }, {}] }[o.id], { duration: 520, easing: EASE_OUT, delay: o.id === "e-one" ? i * 130 : 0, fill: "backwards" }));
  if (o.group === "rule" && o.rule.art) playArt($(".art", card));
}

/* ---------- style: panel ---------- */
const GROUP_TITLE = { colour: "Colour", surface: "Surface", type: "Typeface", weight: "Heading weight", radius: "Roundness", ease: "How it moves", effect: "How it arrives" };
const STOP = new Set(["a", "an", "the", "that", "it", "is", "to", "and", "with", "of", "for", "in", "like", "do", "make", "please", "effect", "very"]);
function found() {
  const words = state.q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w));
  if (!words.length) return OPTIONS.filter((o) => o.tab === state.tab);
  return OPTIONS.map((o) => { const name = o.name.toLowerCase(), all = `${name} ${o.say} ${o.feel} ${o.spec}`.toLowerCase().split(/[^a-z0-9]+/); const hits = words.filter((w) => all.some((x) => x.startsWith(w.replace(/(ly|ing|s)$/, "")))).length; return { o, s: hits + (words.some((w) => name.includes(w)) ? 0.5 : 0), hits }; }).filter((x) => x.hits >= Math.ceil(words.length * 0.6)).sort((a, b) => b.s - a.s).map((x) => x.o);
}
let setTab;
function buildPanel() {
  const p = $("#panel");
  p.innerHTML = `<div class="p-top"><div></div><input type="search" placeholder="Search, or describe it: lands softly" aria-label="Search styles"><button class="x" aria-label="Close style">${ICON.x}</button></div><div class="p-mid"><div class="p-list"></div><div class="p-side"></div></div><div class="p-foot"><span class="note"></span><label class="sw-l"><input type="checkbox">3 versions</label><div id="scope"></div><button class="pri">Done</button></div>`;
  setTab = seg($(".p-top > div", p), TABS, state.tab, (id) => { state.tab = id; state.q = ""; state.rule = id === "rules" ? RULES[0] : null; $("input[type=search]", p).value = ""; paintList(); paintSide(); }, "Style groups");
  $("input[type=search]", p).oninput = (e) => { state.q = e.target.value; setTab(state.q.trim() ? "" : state.tab); paintList(); };
  $(".x", p).onclick = $(".pri", p).onclick = () => togglePanel(false);
  $("input[type=checkbox]", p).onchange = (e) => { state.three = e.target.checked; paintChip(); paintNote(); };
  seg($("#scope"), [{ id: "message", label: "This message" }, { id: "project", label: "This project" }], state.scope, (v) => { state.scope = v; paintNote(); }, "Use the style for");
  $(".p-list", p).onclick = (e) => { const c = e.target.closest(".card"); if (!c) return; const o = byId.get(c.dataset.id); state.rule = o.rule ?? null; setPick(o.id, e.target.closest(".av") ? "avoid" : "use"); };
  $(".p-list", p).onpointerover = (e) => { const c = e.target.closest(".card"); if (c && !c.contains(e.relatedTarget)) playCard(c, byId.get(c.dataset.id)); };
  paintList(); paintSide(); paintNote();
}
function paintList() {
  const list = $(".p-list"); if (!list) return;
  const items = found(), searching = !!state.q.trim(), key = (o) => (searching ? o.tab : GROUP_TITLE[o.group] ? o.group : ""), groups = new Map();
  items.forEach((o) => groups.set(key(o), [...(groups.get(key(o)) ?? []), o]));
  list.innerHTML = items.length ? [...groups].map(([k, os]) => `${k ? `<h4>${searching ? TABS.find((t) => t.id === k).label : GROUP_TITLE[k]}</h4>` : '<div style="height:8px"></div>'}<div class="cards">${os.map((o) => `<div class="card" data-id="${o.id}"><button class="hit">${vis(o)}<b>${esc(o.name)}</b><span>${esc(o.say)}</span></button><button class="av">Avoid</button></div>`).join("")}</div>`).join("") : `<p class="none">Nothing matches "${esc(state.q)}". Try a feeling, such as calm, bouncy or premium.</p>`;
  list.scrollTop = 0; mountArt(list); list.querySelectorAll(".v-scr").forEach((v) => v.style.setProperty("--k", v.clientWidth / 290)); markCards();
}
function markCards() { document.querySelectorAll(".card").forEach((c) => { const v = state.picks.get(c.dataset.id); c.classList.toggle("use", v === "use"); c.classList.toggle("no", v === "avoid"); $(".hit", c).setAttribute("aria-pressed", v === "use"); $(".av", c).textContent = v === "avoid" ? "Avoiding" : "Avoid"; }); }
function paintNote() { const n = $(".p-foot .note"); if (!n) return; n.textContent = state.scope === "project" ? "Kept for this project. Each new chat gets it once." : state.three ? "Your picks stay the same. The rest varies." : "Goes with your next message only."; $(".p-foot input").checked = state.three; }
function paintSide() {
  const side = $(".p-side"); if (!side) return;
  if (state.rule) {
    const r = state.rule;
    side.innerHTML = `${r.art ? "<div></div>" : ""}<div class="txt" style="--lc:${LABELS[r.label]};${r.art ? "" : "margin-top:0"}"><span class="lb">${r.label}</span><h2>${esc(r.line)}</h2>${ruleText(r, state.picks.get(r.id) === "use" ? "Remove from message" : "Use in this message")}</div>`;
    if (r.art) picture(side.firstElementChild, r.art, artStyle("card"));
    $(".pri", side).onclick = () => { state.rule = r; setPick(r.id, "use"); };
    return;
  }
  const g = gather(), part = groupPick("part"), box = part ? `<div class="partbox ${PARTS[part.id][2] ? "dim" : ""}">${partHTML(part.id)}</div>` : "";
  side.innerHTML = `<div class="row"><div></div><button class="btn">Play motion</button></div><div id="screen">${state.side === "part" ? `<div class="scr" ${PALETTES[g.colour].dark ? "data-dark" : ""} style="${screenVars(g)}">${box || partHTML("p-popover")}</div>` : screenHTML(g, box)}</div>`;
  seg($(".row div", side), [{ id: "screen", label: "Screen" }, { id: "part", label: "Part" }], state.side, (v) => { state.side = v; paintSide(); }, "Preview");
  $(".btn", side).onclick = playScreen;
  playScreen();
}
function paintPicks() { markCards(); paintSide(); paintNote(); }
function togglePanel(open) {
  const p = $("#panel"), b = $("#styleBtn");
  if (open === !p.hidden) return;
  b.setAttribute("aria-expanded", open);
  const f = [{ opacity: 0, transform: "translateY(10px) scale(.985)" }, { opacity: 1, transform: "none" }];
  if (open) { p.hidden = false; paintReader(); paintChip(); buildPanel(); p.animate(f, { duration: calm() ? 1 : 300, easing: EASE_OUT }); $("input[type=search]", p).focus({ preventScroll: true }); }
  else p.animate([...f].reverse(), { duration: calm() ? 1 : 150, easing: EASE_IN }).finished.then(() => { p.hidden = true; paintReader(); paintChip(); b.focus({ preventScroll: true }); });
}

/* ---------- chat ---------- */
function paintSend() { const s = $("#send"), stop = state.working && !$("#msg").value.trim() && !state.picks.size; s.setAttribute("aria-label", stop ? "Stop" : "Send"); s.innerHTML = stop ? '<svg viewBox="0 0 24 24" width="12" height="12"><rect x="4" y="4" width="16" height="16" rx="3" fill="currentColor"/></svg>' : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>'; $("#log").classList.toggle("idle", !state.working); }
function send() {
  const text = $("#msg").value.trim(), n = state.picks.size;
  if (!text && !n) { state.working = !state.working; paintSend(); paintReader(); return; }
  const project = state.scope === "project" && n;
  const names = [...state.picks].map(([id, v]) => (v === "avoid" ? "no " : "") + byId.get(id).name).join(", ");
  document.querySelectorAll(".step.live").forEach((s) => s.classList.remove("live"));
  $("#log").append(el(`<div class="me">${esc(text || "Use this style.")}${n ? `<small>${project ? "Project style" : "Style"}: ${esc(names)}${state.three ? ", 3 versions" : ""}</small>` : ""}</div>`), el(`<div class="ai"><p class="step live">${state.three ? "Making version 1 of 3" : "Working on it"}</p></div>`));
  $("#log").scrollTop = 1e6; $("#msg").value = "";
  if (project) { state.kept = true; $("#styleBtn").classList.add("kept"); }
  state.picks.clear(); state.three = false; state.working = true; state.scope = "message";
  if (!$("#panel").hidden) togglePanel(false);
  paintChip(); paintSend(); paintReader();
}
$("#send").onclick = send;
$("#msg").oninput = paintSend;
$("#msg").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if ($("#msg").value.trim() || state.picks.size) send(); } };
$("#styleBtn").onclick = () => togglePanel($("#panel").hidden);
$("#finish").onclick = () => { $("#other").classList.add("fin"); waiting.push("Landing page copy is finished: 3 files changed"); if (lineOn() && !sheet) advance(); };
addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (sheet) sheet.close(); else if (!$("#panel").hidden) togglePanel(false); });
addEventListener("pointerdown", (e) => { if (sheet && !e.target.closest(".sheet, .ctl")) sheet.close(); else if (!$("#panel").hidden && !e.target.closest(".dock, .ctl")) togglePanel(false); });
new MutationObserver(paintSend).observe($("#cmpStyle"), { childList: true });

/* ---------- pictures page and mock-up controls ---------- */
function buildGallery() {
  const g = $("#gallery");
  g.innerHTML = `<div><h1>Two directions for the pictures</h1><p class="lead">Same six rules, drawn two ways. Switch each one between before and after. Click a picture to play it again.</p><div class="g-head"><span></span><span>Soft glass</span><span>Bold editorial</span></div></div>`;
  RULES.filter((r) => r.art).forEach((r) => {
    const row = el(`<div class="g-row"><div style="--lc:${LABELS[r.label]}"><span class="lb">${r.label}</span><h2>${esc(r.line)}</h2><p>${esc(r.name)}</p></div><div></div><div></div></div>`);
    g.firstElementChild.append(row); picture(row.children[1], r.art, "glass"); picture(row.children[2], r.art, "bold");
  });
}
seg($("#view"), [{ id: "chat", label: "In the chat" }, { id: "gallery", label: "Compare pictures" }], "chat", (v) => { $("#chat").hidden = v !== "chat"; $("#gallery").hidden = v === "chat"; if (v !== "chat") buildGallery(); }, "View");
seg($("#mode"), [{ id: "line", label: "Reading line" }, { id: "mascot", label: "Mascot" }, { id: "off", label: "Off" }], "line", (v) => { state.mode = v; paintReader(); }, "While working");
seg($("#pics"), [{ id: "both", label: "Both" }, { id: "glass", label: "Soft glass" }, { id: "bold", label: "Bold" }], state.pics, (v) => { state.pics = v; store.set("pics2", v); if (!$("#panel").hidden) { paintList(); paintSide(); } }, "Picture style");
seg($("#theme"), [{ id: "dark", label: "Dark" }, { id: "light", label: "Light" }], "dark", (v) => (document.documentElement.dataset.theme = v), "Theme");
paintSend(); paintReader();
