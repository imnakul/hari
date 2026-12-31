/* Two illustration directions for the same six rules. `.after` on .art shows the rule applied. */
const POINTER = `<svg class="ptr" viewBox="0 0 24 28" width="26" height="30"><path d="M3 2 L3 22 L8.4 17.2 L12 25.4 L15.8 23.7 L12.3 15.7 L19.4 15.2 Z" fill="#fff" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const bar = (w, o = 0.5) => `<i class="bar" style="width:${w}px;opacity:${o}"></i>`;

const GLASS = {
  fitts: () => `
    <div class="orb o1" style="left:250px;top:-60px;width:270px;height:270px"></div><div class="orb o2" style="left:-50px;top:170px;width:190px;height:190px"></div>
    <div class="gl" style="left:86px;top:38px;width:308px;height:214px;border-radius:26px"></div>
    <div class="g-txt" style="left:112px;top:62px"><b>Table for two</b><span>Friday, 8:30 in the evening</span></div>
    ${["8:00", "8:30", "9:00"].map((t, i) => `<div class="gl slot ${i === 1 ? "on" : ""}" style="left:${112 + i * 74}px">${t}</div>`).join("")}
    <svg class="trail" viewBox="0 0 480 300"><path class="only-before" d="M150 236 C 180 150, 280 170, 356 82"/><path class="only-after" d="M150 236 C 156 230, 166 226, 176 222"/></svg>
    <div class="solid fit-btn"><span>Book</span></div>
    <div class="at" style="left:142px;top:228px">${POINTER}</div>`,
  hick: () => `
    <div class="orb o1" style="left:-40px;top:-50px;width:240px;height:240px"></div><div class="orb o2" style="left:320px;top:130px;width:210px;height:210px"></div>
    <div class="gl hick-trigger" style="left:140px;top:22px;width:200px;height:38px;border-radius:13px"><span class="row-t">Sort by</span><i class="chev"></i></div>
    <div class="gl hick-menu"></div>
    <div class="hick-rows">${["Newest", "Price", "Rating", "Popular", "Distance", "Name", "Discount", "Length", "Stock"].map((t, i) => `<div class="hrow" style="--i:${i}"><em>${t}</em>${i === 0 ? '<i class="tick"></i>' : ""}</div>`).join("")}</div>
    <div class="at hick-ptr">${POINTER}</div>`,
  stage: () => `
    <div class="orb o1" style="left:150px;top:-90px;width:230px;height:230px"></div><div class="orb o2" style="left:300px;top:170px;width:200px;height:200px"></div>
    ${[0, 1, 2, 3].map((i) => `<div class="gl st-slot" style="left:${48 + i * 99}px"></div><div class="gl st" data-i="${i}" style="left:${48 + i * 99}px;--i:${i}"><i class="st-pic"></i>${bar(52, 0.7)}${bar(34, 0.35)}</div>`).join("")}`,
  near: () => `
    <div class="orb o1" style="left:290px;top:-40px;width:250px;height:250px"></div><div class="orb o2" style="left:-60px;top:120px;width:200px;height:200px"></div>
    <div class="gl" style="left:104px;top:22px;width:272px;height:256px;border-radius:26px"></div>
    ${["Name", "Email", "Phone"].map((t, i) => `<div class="near-l" style="--i:${i}">${t}</div><div class="gl near-f" style="--i:${i}">${bar([92, 138, 74][i], 0.45)}</div>`).join("")}`,
  odd: () => `
    <div class="orb o1" style="left:120px;top:140px;width:260px;height:260px"></div><div class="orb o2" style="left:350px;top:-60px;width:180px;height:180px"></div>
    ${[["Solo", "4"], ["Studio", "12"], ["Team", "28"]].map(([n, p], i) => `<div class="gl odd odd${i}" style="left:${56 + i * 126}px"><b>${n}</b><strong>${p}</strong>${bar(66, 0.4)}${bar(48, 0.3)}<span class="pill">Choose</span></div>`).join("")}`,
  ease: () => `
    <div class="orb o1" style="left:-30px;top:90px;width:230px;height:230px"></div><div class="orb o2" style="left:300px;top:-70px;width:220px;height:220px"></div>
    <div class="ease-floor"></div>
    ${[0, 1, 2, 3, 4, 5].map((i) => `<div class="gl eg" style="--i:${i}"></div>`).join("")}
    <div class="gl ease-card"><i class="st-pic"></i><div>${bar(78, 0.75)}${bar(54, 0.35)}</div></div>`,
};

const grain = `<filter id="gr" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 -.12"/></filter>`;
const svg = (bg, body) => `<svg viewBox="0 0 480 300" preserveAspectRatio="xMidYMid slice"><defs>${grain}</defs><rect width="480" height="300" fill="${bg}"/>${body}<rect width="480" height="300" filter="url(#gr)" opacity=".16"/></svg>`;
const BOLD = {
  fitts: () => svg("#1f4e5f", `<line class="bf-line" x1="86" y1="236" x2="352" y2="112" stroke="#cfe3e2" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round"/><circle class="bf-target" cx="352" cy="112" r="150" fill="#f4b860"/><circle cx="86" cy="236" r="11" fill="#fff6e6"/>`),
  hick: () => {
    const all = Array.from({ length: 13 }, (_, i) => {
      const a = ((-62 + i * (124 / 12)) * Math.PI) / 180;
      const keep = [2, 6, 10].includes(i);
      return `<line class="bh ${keep ? "keep" : "drop"}" x1="70" y1="150" x2="${(70 + Math.cos(a) * 520).toFixed(1)}" y2="${(150 + Math.sin(a) * 520).toFixed(1)}" stroke="#3a2e5c" stroke-width="11"/>`;
    });
    return svg("#f2c14e", `${all.join("")}<circle cx="70" cy="150" r="34" fill="#d9573f"/>`);
  },
  stage: () => svg("#3f5e4b", [0, 1, 2, 3, 4].map((i) => `<rect class="bs" data-i="${i}" style="--i:${i}" x="${46 + i * 80}" y="58" width="62" height="242" rx="31" fill="${i === 2 ? "#f0906a" : "#f3d9c4"}"/>`).join("")),
  near: () => svg("#f0b7a4", Array.from({ length: 12 }, (_, i) => {
    const c = i % 4;
    const r = Math.floor(i / 4);
    const g = c === 3 || (c === 2 && r === 2) ? 2 : r === 0 || c === 2 ? 1 : 0;
    return `<circle class="bn" cx="${87 + c * 102}" cy="${64 + r * 86}" r="25" fill="#7a2e3a" data-g="${g}"/>`;
  }).join("")),
  odd: () => svg("#27406b", Array.from({ length: 15 }, (_, i) => {
    const c = i % 5;
    const r = Math.floor(i / 5);
    return `<ellipse class="bo ${i === 8 ? "one" : ""}" style="--c:${["#8fb3d9", "#e9b44c", "#d86c70", "#7cb79a", "#b79ad6"][(i * 2 + r) % 5]}" cx="${72 + c * 84}" cy="${64 + r * 86}" rx="29" ry="36"/>`;
  }).join("")),
  ease: () => svg("#d9e2d0", `<rect y="214" width="480" height="86" fill="#7f9c86"/>${[0, 1, 2, 3, 4, 5, 6].map((i) => `<circle class="be" style="--i:${i};--ax:${(1 - (1 - i / 7) ** 3) * 330}px;--bx:${(i / 7) * 330}px" cx="70" cy="172" r="42" fill="#c8452f" opacity="${0.1 + i * 0.07}"/>`).join("")}<circle class="be-main" cx="400" cy="172" r="42" fill="#c8452f"/>`),
};

function artHTML(id, style, after = true) {
  const body = style === "bold" ? BOLD[id]() : `<div class="stage">${GLASS[id]()}</div>`;
  return `<div class="art art-${style} ${after ? "after" : ""}" data-art="${id}" aria-hidden="true">${body}</div>`;
}
const artSize = new ResizeObserver((list) => {
  for (const { target, contentRect } of list) target.firstElementChild.style.transform = `scale(${contentRect.width / 480})`;
});
/** Finds new pictures: fits glass scenes to their box and places the clusters. */
function mountArt(root) {
  root.querySelectorAll(".art-glass").forEach((el) => artSize.observe(el));
  const homes = [[104, 176], [226, 92], [366, 190]];
  root.querySelectorAll('.art-bold[data-art="near"]').forEach((el) => {
    const seen = [0, 0, 0];
    el.querySelectorAll(".bn").forEach((dot) => {
      const g = +dot.dataset.g;
      const n = seen[g]++;
      const x = homes[g][0] + (n % 2 ? 29 : -29);
      const y = homes[g][1] + (n > 1 ? 29 : -29);
      dot.style.setProperty("--dx", `${x - dot.getAttribute("cx")}px`);
      dot.style.setProperty("--dy", `${y - dot.getAttribute("cy")}px`);
    });
  });
}
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Plays the pictures that are about movement. */
function playArt(art) {
  if (!art || calm()) return;
  const after = art.classList.contains("after");
  const go = (el, frames, o) => el && el.animate(frames, { fill: "backwards", ...o });
  if (art.dataset.art === "stage")
    art.querySelectorAll(".st, .bs").forEach((el) => {
      const i = +el.dataset.i;
      const far = el.matches(".bs") ? 240 : 90;
      go(el, [{ transform: `translateY(${far}px)`, opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], after ? { duration: 620, delay: 200 + i * 260, easing: EASE_OUT } : { duration: 520, delay: 200, easing: "linear" });
    });
  if (art.dataset.art === "ease") {
    const el = art.querySelector(".ease-card, .be-main");
    const far = el.matches(".be-main") ? -330 : -262;
    go(el, [{ transform: `translateX(${far}px)` }, { transform: "translateX(0)" }], { duration: after ? 900 : 700, delay: 200, easing: after ? "cubic-bezier(0.16, 1, 0.3, 1)" : "linear" });
  }
}
