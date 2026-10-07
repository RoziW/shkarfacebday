// Whatcha looking for? The trivia answers are not in this file. They are checked on the server.
"use strict";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- RE typewriter ---------- */
// Types the subject file one line after another.
(async function typewriter() {
  const lines = [...document.querySelectorAll("[data-typewriter]")];
  if (reduceMotion) { lines.forEach((el) => { el.textContent = el.dataset.typewriter; }); return; }
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  await wait(700);
  for (const [i, el] of lines.entries()) {
    el.classList.add("typing");
    for (const ch of el.dataset.typewriter) {
      el.textContent += ch;
      await wait(40 + Math.random() * 50);
    }
    await wait(350);
    if (i < lines.length - 1) el.classList.remove("typing");
  }
})();

/* ---------- reveal on scroll ---------- */
const revealTargets = document.querySelectorAll(
  ".ud-head, .ud-card, .ud-side, .ud-end, .fifa-stage, .gh-box, .gh-term, .re-file, .trivia-box, .section-title"
);
const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add("in");
    observer.unobserve(entry.target);
  }
}, { threshold: 0.15 });
revealTargets.forEach((el) => { el.classList.add("reveal"); observer.observe(el); });

/* ---------- FIFA card tilt ---------- */
const card = document.querySelector(".fifa-card");
if (!reduceMotion) {
  card.addEventListener("pointermove", (e) => {
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    card.style.setProperty("--ry", `${x * 22}deg`);
    card.style.setProperty("--rx", `${-y * 22}deg`);
  });
  card.addEventListener("pointerleave", () => {
    card.style.setProperty("--ry", "0deg");
    card.style.setProperty("--rx", "0deg");
  });
}

/* ---------- GitHub contribution graph spelling "HBD ♥" ---------- */
// A full year is 53 columns, which does not fit on a phone, so the graph is
// rebuilt with only as many weeks as the box can show, keeping the message centred.
(function contributionGraph() {
  const graph = document.getElementById("gh-graph");
  const ROWS = 7;
  const glyphs = {
    H: ["101", "101", "111", "101", "101"],
    B: ["110", "101", "110", "101", "110"],
    D: ["110", "101", "101", "101", "110"],
    "♥": ["01010", "11111", "11111", "01110", "00100"],
  };
  const word = ["H", "B", "D", " ", "♥"];
  const width = word.reduce((w, ch) => w + (ch === " " ? 1 : glyphs[ch][0].length) + 1, -1);
  let built = 0;

  function build(cols) {
    const lit = new Set();
    let col = Math.floor((cols - width) / 2);
    for (const ch of word) {
      if (ch === " ") { col += 2; continue; }
      const g = glyphs[ch];
      g.forEach((row, r) => [...row].forEach((bit, c) => { if (bit === "1") lit.add(`${col + c},${r + 1}`); }));
      col += g[0].length + 1;
    }
    const frag = document.createDocumentFragment();
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < ROWS; r++) {
        const cell = document.createElement("i");
        const on = lit.has(`${c},${r}`);
        const level = on ? (Math.random() < 0.5 ? 4 : 3) : (Math.random() < 0.1 ? 1 : 0);
        cell.className = `l${level}`;
        frag.appendChild(cell);
      }
    }
    graph.replaceChildren(frag);
    built = cols;
  }

  function fit() {
    const style = getComputedStyle(graph);
    const cell = parseFloat(style.getPropertyValue("--cell")), gap = parseFloat(style.getPropertyValue("--gap"));
    const room = graph.parentElement.clientWidth;
    const cols = Math.max(width + 2, Math.min(53, Math.floor((room + gap) / (cell + gap))));
    if (cols !== built) build(cols);
  }

  fit();
  let timer = 0;
  window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(fit, 120); });
})();

/* ---------- Trivia ---------- */
// The questions arrive without their answers. Each pick is sent to the server,
// and only then does it send back the verdict, the right answer and its comment.
const $ = (id) => document.getElementById(id);
const panels = { start: $("trivia-start"), q: $("trivia-q"), end: $("trivia-end") };
const triviaBox = $("trivia-box"), statusBox = document.querySelector(".trivia-status");
let questions = [];
let index = 0, score = 0, misses = 0, busy = false, answered = false;

const VERDICTS = {
  right: ["Correct. He'd be proud.", "Right. You were paying attention.", "Bullseye. Leon approves.", "Correct. The pipeline stays green."],
  wrong: ["Wrong. Shkar is disappointed.", "Nope. Did you even do the internship?", "Incorrect. The pipeline just went red.", "Wrong. That one hurt."],
};
// Ranks by share of right answers, best first.
const TIERS = [
  { min: 1, rank: "S", title: "CERTIFIED SHKAROLOGIST", msg: "You know him better than he knows his own pipelines." },
  { min: 0.8, rank: "A", title: "INNER CIRCLE", msg: "Almost perfect. He'd trust you with production." },
  { min: 0.6, rank: "B", title: "TRUSTED COLLEAGUE", msg: "Solid. You've clearly sat through a few of his stand-ups." },
  { min: 0.4, rank: "C", title: "CASUAL ACQUAINTANCE", msg: "You know of him. Maybe go say hi more often." },
  { min: 0.01, rank: "D", title: "HALLWAY STRANGER", msg: "You've seen him by the coffee machine. Once." },
  { min: 0, rank: "F", title: "WHO IS SHKAR?", msg: "Did you wander in from another department?" },
];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const pad = (n) => String(n).padStart(2, "0");

fetch("/api/trivia")
  .then((r) => { if (!r.ok) throw new Error("offline"); return r.json(); })
  .then((data) => { questions = data; })
  .catch(() => { $("trivia-go").disabled = true; $("trivia-offline").hidden = false; });

function show(name) {
  for (const [key, el] of Object.entries(panels)) el.hidden = key !== name;
}

function setCondition() {
  const [label, color] = misses >= 3 ? ["DANGER", "#d32f2f"] : misses >= 1 ? ["CAUTION", "#e3b341"] : ["FINE", "#39d353"];
  $("ecg-label").textContent = label;
  statusBox.style.setProperty("--ecg", color);
}

function flash(kind) {
  triviaBox.classList.remove("hit", "ok");
  void triviaBox.offsetWidth; // restart the animation
  triviaBox.classList.add(kind);
}

function resetPips() {
  const pips = $("trivia-pips");
  pips.replaceChildren(...questions.map(() => document.createElement("li")));
}

function renderQuestion() {
  const q = questions[index];
  answered = false;
  $("trivia-num").textContent = pad(index + 1);
  $("trivia-of").textContent = `/${pad(questions.length)}`;
  $("trivia-question").textContent = q.q;
  $("trivia-aside").textContent = q.aside || "";
  $("trivia-aside").hidden = !q.aside;
  $("trivia-hint").hidden = !q.multi;
  $("trivia-note").hidden = true;
  const lock = $("trivia-lock");
  lock.hidden = !q.multi;
  lock.disabled = true;
  const box = $("trivia-options");
  box.classList.remove("locked");
  box.replaceChildren(...q.options.map((text, i) => {
    const btn = document.createElement("button"), key = document.createElement("b"), label = document.createElement("span");
    btn.type = "button";
    btn.className = "trivia-opt";
    key.textContent = "ABCDEF"[i];
    label.textContent = text;
    btn.append(key, label);
    if (q.multi) btn.setAttribute("aria-pressed", "false");
    btn.addEventListener("click", () => choose(i));
    return btn;
  }));
  const verdict = $("trivia-verdict");
  verdict.textContent = "";
  verdict.className = "trivia-verdict";
  $("trivia-next").hidden = true;
  [...$("trivia-pips").children].forEach((pip, i) => pip.classList.toggle("now", i === index));
}

// One pick answers straight away. Where several options may be picked, a click
// toggles the option and LOCK IN submits the selection.
function choose(i) {
  if (busy || answered) return;
  if (!questions[index].multi) { answer([i]); return; }
  const btn = $("trivia-options").children[i];
  btn.setAttribute("aria-pressed", String(btn.classList.toggle("picked")));
  $("trivia-lock").disabled = !$("trivia-options").querySelector(".picked");
}

function lockIn() {
  const picks = [...$("trivia-options").children].flatMap((b, i) => (b.classList.contains("picked") ? [i] : []));
  if (picks.length) answer(picks);
}

async function answer(picks) {
  if (busy || answered) return;
  busy = true;
  const q = questions[index];
  const box = $("trivia-options"), buttons = [...box.children], verdict = $("trivia-verdict"), lock = $("trivia-lock");
  buttons.forEach((b) => { b.disabled = true; });
  lock.disabled = true;
  box.classList.add("locked");
  picks.forEach((i) => buttons[i].classList.add("picked", "pending"));

  let result;
  try {
    const res = await fetch("/api/trivia/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: index, choice: q.multi ? picks : picks[0] }),
    });
    if (!res.ok) throw new Error("check failed");
    result = await res.json();
  } catch {
    verdict.textContent = "Lost the connection. Pick again.";
    buttons.forEach((b, i) => {
      b.disabled = false;
      b.classList.remove("pending");
      if (!q.multi) b.classList.remove("picked");
    });
    lock.disabled = !q.multi || !picks.length;
    box.classList.remove("locked");
    busy = false;
    return;
  }

  const { correct, answer: right, note } = result;
  busy = false;
  answered = true;
  lock.hidden = true;
  buttons.forEach((b, i) => {
    b.classList.remove("pending");
    if (correct && picks.includes(i)) b.classList.add("right");
    else if (right.includes(i)) b.classList.add("answer");
    else if (picks.includes(i)) b.classList.add("wrong");
  });
  if (correct) score++; else misses++;
  const pip = $("trivia-pips").children[index];
  pip.classList.remove("now");
  pip.classList.add(correct ? "right" : "wrong");
  flash(correct ? "ok" : "hit");
  setCondition();
  verdict.textContent = pick(correct ? VERDICTS.right : VERDICTS.wrong);
  verdict.classList.add(correct ? "right" : "wrong");
  $("trivia-note").textContent = note;
  $("trivia-note").hidden = !note;
  const next = $("trivia-next");
  next.textContent = index === questions.length - 1 ? "RESULTS ▸" : "NEXT ▸";
  next.hidden = false;
  next.focus({ preventScroll: true });
}

function finish() {
  const ratio = score / questions.length, percent = Math.round(ratio * 100);
  const tier = TIERS.find((t) => ratio >= t.min);
  const end = panels.end, arc = $("trivia-arc"), pct = $("trivia-pct"), full = 326.73;
  end.className = `trivia-panel tier-${tier.rank.toLowerCase()}`;
  $("trivia-rank").textContent = tier.rank;
  $("trivia-title").textContent = tier.title;
  $("trivia-msg").textContent = tier.msg;
  $("trivia-score").textContent = `${score} of ${questions.length} correct`;
  show("end");

  // Fill the gauge and count the percentage up together.
  arc.style.strokeDashoffset = full;
  pct.textContent = reduceMotion ? percent : 0;
  requestAnimationFrame(() => requestAnimationFrame(() => { arc.style.strokeDashoffset = full * (1 - ratio); }));
  if (!reduceMotion) {
    const started = performance.now(), duration = 1600;
    const tick = (now) => {
      const t = Math.min(1, (now - started) / duration);
      pct.textContent = Math.round(percent * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  if (ratio >= 0.8) confetti(4000);
}

$("trivia-go").addEventListener("click", () => {
  if (!questions.length) return;
  index = 0; score = 0; misses = 0;
  setCondition();
  resetPips();
  renderQuestion();
  show("q");
});
$("trivia-lock").addEventListener("click", lockIn);
$("trivia-next").addEventListener("click", () => {
  index++;
  if (index < questions.length) renderQuestion();
  else finish();
});
$("trivia-again").addEventListener("click", () => {
  misses = 0;
  setCondition();
  $("trivia-pips").replaceChildren();
  show("start");
});
// A-D or 1-4 on the keyboard (and Enter to lock in), while the question is on screen.
document.addEventListener("keydown", (e) => {
  if (panels.q.hidden || busy || answered || e.ctrlKey || e.metaKey || e.altKey) return;
  const rect = triviaBox.getBoundingClientRect();
  if (rect.bottom < 0 || rect.top > window.innerHeight) return;
  const i = "abcd".indexOf(e.key.toLowerCase()) >= 0 ? "abcd".indexOf(e.key.toLowerCase()) : "1234".indexOf(e.key);
  if (i >= 0 && i < questions[index].options.length) choose(i);
  else if (e.key === "Enter" && questions[index].multi && !e.target.closest("button")) lockIn();
});

/* ---------- confetti ---------- */
const canvas = $("confetti");
const ctx = canvas.getContext("2d");
let pieces = [], confettiUntil = 0, running = false;

function confetti(duration) {
  if (reduceMotion) return;
  confettiUntil = performance.now() + duration;
  if (!running) { running = true; requestAnimationFrame(frame); }
}

function frame(now) {
  canvas.width = window.innerWidth; canvas.height = window.innerHeight;
  const colors = ["#b3121b", "#e9c46a", "#39d353", "#e8dcc0", "#4493f8"];
  if (now < confettiUntil) {
    for (let i = 0; i < 4; i++) {
      pieces.push({
        x: Math.random() * canvas.width, y: -10,
        vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3,
        r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.2,
        w: 6 + Math.random() * 6, h: 4 + Math.random() * 4,
        c: colors[(Math.random() * colors.length) | 0],
      });
    }
  }
  pieces = pieces.filter((p) => p.y < canvas.height + 20);
  for (const p of pieces) {
    p.x += p.vx; p.y += p.vy; p.r += p.vr;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
    ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
  }
  if (pieces.length || now < confettiUntil) requestAnimationFrame(frame);
  else running = false;
}

new IntersectionObserver(([e]) => { if (e.isIntersecting) confetti(3500); }, { threshold: 0.4 })
  .observe(document.querySelector(".finale"));

/* ---------- blood running down from the title into the next scene ---------- */
(function bleed() {
  const box = document.querySelector(".bleed");
  if (!box) return;
  const svg = $("bleed-svg"), grad = $("bleed-grad"), paths = [$("bleed-path"), $("bleed-shadow")];
  const EDGE = 12; // thickness of the pooled edge the drips hang from
  const n = (v) => Math.round(v * 10) / 10;
  let drips = [], W = 0, H = 0, ticking = false;

  // Seeded, so the drips keep their shape between frames and reloads.
  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function layout() {
    W = box.clientWidth; H = box.clientHeight;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    grad.setAttribute("y2", H);
    const rand = rng(11);
    drips = [];
    let x = 0, prev = 0;
    while (true) {
      const r = 3 + rand() * rand() * 12; // mostly thin, a few fat
      const q = r * 1.6 + 4; // fillet where the drip joins the edge
      x += prev + r + q + 8 + rand() * Math.min(80, W * 0.06); // tighter on narrow screens
      if (x + r + q > W) break;
      const len = H * (rand() < 0.24 ? 0.45 + rand() * 0.45 : 0.05 + rand() * 0.24);
      drips.push({ x, r, q, len, speed: 1 + rand() * 1.5 });
      prev = r + q;
    }
    draw();
  }

  function draw() {
    ticking = false;
    const top = box.getBoundingClientRect().top;
    // 0 while the title fills the screen, 1 once it has scrolled away.
    const g = reduceMotion ? 1 : Math.min(1, Math.max(0, 1 - top / window.innerHeight));
    let d = `M0,0V${EDGE}`;
    for (const k of drips) {
      const { x, r, q } = k, R = r * 1.3;
      const L = k.len * Math.min(1, 0.1 + g * k.speed), y = EDGE + L;
      if (L < R * 3 + q) { // too short for a teardrop yet: just a bulge
        d += `L${n(x - r - q)},${EDGE}Q${n(x)},${n(EDGE + L * 2)} ${n(x + r + q)},${EDGE}`;
        continue;
      }
      d += `L${n(x - r - q)},${EDGE}Q${n(x - r)},${EDGE} ${n(x - r)},${n(EDGE + q)}`
        + `C${n(x - r * 0.75)},${n(EDGE + L * 0.55)} ${n(x - R)},${n(y - R * 2.4)} ${n(x - R)},${n(y - R)}`
        + `A${n(R)},${n(R)} 0 0 0 ${n(x + R)},${n(y - R)}`
        + `C${n(x + R)},${n(y - R * 2.4)} ${n(x + r * 0.75)},${n(EDGE + L * 0.55)} ${n(x + r)},${n(EDGE + q)}`
        + `Q${n(x + r)},${EDGE} ${n(x + r + q)},${EDGE}`;
    }
    d += `L${W},${EDGE}V0Z`;
    for (const p of paths) p.setAttribute("d", d);
  }

  const schedule = () => {
    const r = box.getBoundingClientRect();
    if (ticking || r.top > window.innerHeight || r.bottom < 0) return;
    ticking = true; requestAnimationFrame(draw);
  };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", layout);
  layout();
})();

/* ---------- RE: the shot (scroll-driven) ---------- */
(function theShot() {
  const section = document.getElementById("shot");
  if (!section || reduceMotion) return;
  const sticky = $("shot-sticky"), track = $("shot-track"), altar = $("shot-altar"), stage = $("shot-stage");
  const leon = $("shot-leon"), balloon = $("shot-balloon"), wall = $("shot-wall");
  const caption = section.querySelector(".shot-caption");
  const flash = $("shot-flash"), breach = $("shot-breach"), bullet = $("shot-bullet"), pop = $("shot-pop");
  const veil = $("shot-veil");
  const MUZZLE = { x: 0.265, y: 0.355 }; // muzzle position as a fraction of the Leon image
  const TARGET = { x: 0.5, y: 0.66 }; // balloon centre as a fraction of the altar image (matches the CSS)
  // Scroll timeline (fractions of the section): fire, pan, hit, then the reveal
  // plays out with further scrolling and is held until the section ends.
  const FIRE = 0.08, PAN_START = 0.13, HIT = 0.58, REVEAL_END = 0.88;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  let popped = false, ticking = false;
  let revealTarget = 0, revealShown = 0, revealing = false, celebrated = false, first = true;

  // The reveal eases towards the scroll position so wheel steps do not make it jump.
  function stepReveal() {
    revealShown += (revealTarget - revealShown) * 0.14;
    if (Math.abs(revealTarget - revealShown) < 0.002) revealShown = revealTarget;
    altar.style.setProperty("--reveal", revealShown.toFixed(4));
    veil.style.opacity = Math.sin(Math.PI * Math.min(1, revealShown * 1.15)) * 0.9;
    altar.classList.toggle("named", revealShown > 0.55);
    if (revealShown >= 0.995 && !celebrated) { celebrated = true; confetti(1800); }
    if (revealShown < 0.8) celebrated = false;
    if (revealShown !== revealTarget) requestAnimationFrame(stepReveal);
    else revealing = false;
  }

  function burst(x, y) {
    pop.style.transform = `translate(${x}px, ${y}px)`;
    pop.replaceChildren();
    for (let i = 0; i < 18; i++) {
      const s = document.createElement("i");
      const a = (i / 18) * Math.PI * 2, d = 80 + Math.random() * 120;
      s.style.setProperty("--dx", `${Math.cos(a) * d}px`);
      s.style.setProperty("--dy", `${Math.sin(a) * d}px`);
      s.style.setProperty("--rot", `${Math.random() * 720 - 360}deg`);
      pop.appendChild(s);
    }
  }

  function update() {
    ticking = false;
    const rect = section.getBoundingClientRect();
    const p = clamp(-rect.top / (rect.height - sticky.offsetHeight));
    const vw = sticky.clientWidth;

    // The view starts on the graveyard (right end of the track) and pans left to the altar.
    const panned = clamp((p - PAN_START) / (HIT - PAN_START));
    track.style.setProperty("--pan", `${-(track.offsetWidth - vw) * (1 - panned)}px`);
    wall.style.opacity = clamp(Math.sin(Math.PI * panned) * 4);
    caption.style.visibility = p < FIRE ? "visible" : "hidden";

    // Muzzle flash and recoil right after firing.
    const f = clamp(1 - Math.abs(p - FIRE - 0.015) / 0.025);
    leon.style.setProperty("--recoil", `${f * 14}px`);

    // Everything below is in on-screen coordinates, measured after the pan is applied.
    const sr = sticky.getBoundingClientRect(), lr = leon.getBoundingClientRect();
    const gr = stage.getBoundingClientRect(), wr = wall.getBoundingClientRect();
    const mx = lr.left - sr.left + lr.width * MUZZLE.x, my = lr.top - sr.top + lr.height * MUZZLE.y;
    const bx = gr.left - sr.left + gr.width * TARGET.x, by = gr.top - sr.top + gr.height * TARGET.y;

    flash.style.opacity = f;
    flash.style.transform = `translate(${mx}px, ${my}px) scale(${0.6 + f * 0.6})`;

    // Bullet travels from the muzzle to the balloon.
    const t = clamp((p - FIRE) / (HIT - FIRE));
    const inFlight = p > FIRE && p < HIT;
    const x = lerp(mx, bx, t), y = lerp(my, by, t);
    bullet.style.opacity = inFlight ? 1 : 0;
    if (inFlight) {
      const angle = Math.atan2(by - my, bx - mx);
      // The trail grows from the muzzle instead of appearing at full length.
      const trail = Math.min(vw * 0.34, Math.hypot(bx - mx, by - my) * t + 28);
      bullet.style.width = `${trail}px`;
      bullet.style.transform = `translate(${x - trail}px, ${y}px) rotate(${angle}rad)`;
    }

    // Sparks as the bullet punches through the middle of the wall.
    const wallX = wr.left - sr.left + wr.width / 2;
    const b = inFlight ? clamp(1 - Math.abs(x - wallX) / (vw * 0.07)) : 0;
    breach.style.opacity = b;
    breach.style.transform = `translate(${x}px, ${y}px) scale(${0.5 + b * 0.7})`;

    const hit = p >= HIT;
    if (hit !== popped) {
      popped = hit;
      balloon.classList.toggle("popped", hit);
      if (hit) burst(bx, by);
      else pop.replaceChildren();
    }

    revealTarget = clamp((p - HIT) / (REVEAL_END - HIT));
    if (first) { first = false; revealShown = revealTarget; stepReveal(); } // e.g. a reload part-way down the page
    else if (!revealing && revealTarget !== revealShown) { revealing = true; requestAnimationFrame(stepReveal); }
  }

  const schedule = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  leon.addEventListener("load", schedule);
  update();
})();

/* ---------- Until Dawn: turning fortune totem ---------- */
// The sprite holds four flat drawings of the carving: front, back and both sides.
// The body is drawn as a column, one thin slice at a time, and each slice takes
// its texture from the drawings that face that part of the surface best. That
// makes it turn smoothly and match each drawing exactly when seen head-on. The
// wings and the beak stick out of the column, so they are drawn as flat cards.
(function totem() {
  const canvas = $("totem");
  if (!canvas) return;
  const out = canvas.getContext("2d");
  // The column is built on its own canvas and trimmed to the carving's outline before it is placed.
  const column = document.createElement("canvas"), outline = document.createElement("canvas");
  const ctx = column.getContext("2d"), octx = outline.getContext("2d");
  const img = new Image();
  const TOP = 55.5, HEIGHT = 656; // rows of the sprite that the carving occupies
  const RX = 95, RZ = 90; // half-width of the column from the front, half-depth from the side
  const WING = 186, BEAK = 124; // how far the wings and the beak reach from the axis
  const rad = Math.PI / 180;
  // Each view: the angle it was drawn from and where its axis sits in the sprite.
  // d points from the carving to that viewer, e is that viewer's "right".
  const VIEWS = [[0, 199.75], [90, 1222.5], [180, 594], [270, 926.5]].map(([deg, x]) => ({
    x, dx: Math.sin(deg * rad), dz: Math.cos(deg * rad), ex: Math.cos(deg * rad), ez: -Math.sin(deg * rad),
  }));
  const [FRONT, RIGHT, BACK, LEFT] = VIEWS;
  let W = 0, H = 0, k = 1, visible = false, running = false;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.width = column.width = outline.width = Math.round(canvas.clientWidth * dpr);
    H = canvas.height = column.height = outline.height = Math.round(canvas.clientHeight * dpr);
    k = Math.min((H * 0.9) / HEIGHT, (W * 0.98) / (WING * 2));
  }

  function draw(angle, lift) {
    if (!img.complete || !img.naturalWidth || !W) return;
    const s = Math.sin(angle), c = Math.cos(angle); // viewer direction is (s, c), viewer's right is (c, -s)
    const cx = W / 2, dh = HEIGHT * k, y0 = (H - dh) / 2 + lift * dh;
    for (const g of [out, ctx, octx]) {
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, W, H);
    }

    // Sprite columns u0..u1 of a view (measured from its axis), squeezed sideways by `scale`.
    const card = (view, u0, u1, scale, alpha = 1) => {
      const w = (u1 - u0) * scale * k;
      if (w < 0.5 || alpha <= 0) return;
      out.globalAlpha = alpha;
      out.drawImage(img, view.x + u0, TOP, u1 - u0, HEIGHT, cx + u0 * scale * k, y0, w, dh);
      out.globalAlpha = 1;
    };
    const wing = (side) => {
      const view = c > 0 ? FRONT : BACK;
      if ((c > 0 ? side : -side) > 0) card(view, RX - 3, WING, Math.abs(c));
      else card(view, -WING, -RX + 3, Math.abs(c));
    };
    // The beak card only fades in once the carving is nearly side-on; before that the front drawing shows the beak.
    const beakAlpha = Math.min(1, Math.max(0, (Math.abs(s) - 0.6) / 0.35));
    const beak = () => (s > 0 ? card(RIGHT, -BEAK, -RZ + 3, s, beakAlpha) : card(LEFT, RZ - 3, BEAK, -s, beakAlpha));

    // Parts on the far side go first so the column covers them.
    for (const side of [1, -1]) if (side * s <= 0) wing(side);
    if (c <= 0) beak();

    // The column: for each screen slice find the surface point, then texture it.
    const R = Math.sqrt(RX * RX * c * c + RZ * RZ * s * s);
    const A = (s / RX) ** 2 + (c / RZ) ** 2;
    const half = Math.floor(R * k);
    // The two drawings nearest the current angle give the outline, mixed by how close each is.
    const near = VIEWS.map((v) => ({ v, cam: s * v.dx + c * v.dz })).sort((a, b) => b.cam - a.cam).slice(0, 2);
    const mix = near[0].cam ** 2 / (near[0].cam ** 2 + Math.max(0, near[1].cam) ** 2);
    octx.globalCompositeOperation = "lighter";
    for (const [i, { v }] of near.entries()) {
      const share = i === 0 ? mix : 1 - mix, r = v === FRONT || v === BACK ? RX : RZ;
      if (share < 0.01) continue;
      octx.globalAlpha = share;
      octx.drawImage(img, v.x - r, TOP, r * 2, HEIGHT, cx - R * k, y0, R * 2 * k, dh);
    }
    for (let px = -half; px < half; px++) {
      const X = (px + 0.5) / k;
      const B = 2 * X * s * c * (1 / (RX * RX) - 1 / (RZ * RZ));
      const C = X * X * ((c / RX) ** 2 + (s / RZ) ** 2) - 1;
      const disc = B * B - 4 * A * C;
      if (disc < 0) continue;
      const t = (-B + Math.sqrt(disc)) / (2 * A);
      const Px = X * c + t * s, Pz = -X * s + t * c;
      let nx = Px / (RX * RX), nz = Pz / (RZ * RZ);
      const len = Math.hypot(nx, nz);
      nx /= len; nz /= len;
      const towardViewer = Math.max(0.05, nx * s + nz * c);

      // Weight each drawing by how squarely it sees this point and how close it is to the current angle.
      let w1 = 0, v1 = null, f1 = 0, w2 = 0, v2 = null, f2 = 0;
      for (const v of VIEWS) {
        const facing = nx * v.dx + nz * v.dz;
        if (facing <= 0.02) continue;
        const w = facing ** 4 * Math.max(0, s * v.dx + c * v.dz) ** 3;
        if (w > w1) { w2 = w1; v2 = v1; f2 = f1; w1 = w; v1 = v; f1 = facing; }
        else if (w > w2) { w2 = w; v2 = v; f2 = facing; }
      }
      if (!v1) continue;
      const slice = (v, facing, alpha) => {
        const u = Px * v.ex + Pz * v.ez;
        const sw = Math.min(8, Math.max(0.6, (facing / towardViewer) / k));
        ctx.globalAlpha = alpha;
        ctx.drawImage(img, v.x + u - sw / 2, TOP, sw, HEIGHT, cx + px, y0, 1.6, dh);
      };
      slice(v1, f1, 1);
      if (v2 && w2 / (w1 + w2) > 0.03) slice(v2, f2, w2 / (w1 + w2));
    }

    // Soft shadow on both edges so the column reads as round.
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-atop";
    const shade = ctx.createLinearGradient(cx - R * k, 0, cx + R * k, 0);
    shade.addColorStop(0, "rgba(4,8,14,.5)");
    shade.addColorStop(0.3, "rgba(4,8,14,0)");
    shade.addColorStop(0.7, "rgba(4,8,14,0)");
    shade.addColorStop(1, "rgba(4,8,14,.5)");
    ctx.fillStyle = shade;
    ctx.fillRect(cx - R * k, y0, 2 * R * k, dh);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(outline, 0, 0);
    out.drawImage(column, 0, 0);

    for (const side of [1, -1]) if (side * s > 0) wing(side);
    if (c > 0) beak();
  }

  // data-angle="<degrees>" on the canvas pins the totem at one angle.
  const pinned = canvas.dataset.angle !== undefined ? Number(canvas.dataset.angle) * rad : reduceMotion ? 0 : null;
  function frame(now) {
    if (!visible || pinned !== null) { running = false; return; }
    const t = now / 1000, turn = t * (2 * Math.PI / 20); // one turn every 20 seconds
    // Lingers on the four head-on views and moves quicker through the angles between them.
    draw(turn - 0.15 * Math.sin(4 * turn), Math.sin(t * 1.4) * 0.012);
    requestAnimationFrame(frame);
  }
  const refresh = () => {
    resize();
    if (pinned !== null) draw(pinned, 0);
    else if (visible && !running) { running = true; requestAnimationFrame(frame); }
  };
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh(); }).observe(canvas);
  window.addEventListener("resize", refresh);
  img.addEventListener("load", refresh);
  img.src = "/img/totem.webp";
})();

/* ---------- for the snoopers ---------- */
(function snoop() {
  const LINES = [
    "Whatcha looking for?",
    "Why are you snooping around?",
    "The trivia answers aren't in here. Nice try, DevSecOps.",
    "Inspecting a birthday card? Bold move.",
    "Shkar taught us never to leave secrets in the client.",
    "This incident will be reported. To Shkar. At his own birthday.",
    "kubectl get answers → Error from server (Forbidden)",
    "helm install nice-try ./snooping → Error: chart not found",
    "Still looking? The cake is not in the source code either.",
  ];
  const big = "font: 700 26px Oswald, Impact, sans-serif; color: #b3121b; text-shadow: 0 0 12px rgba(179,18,27,.6);";
  const small = "font: 13px monospace; color: #c9b48a; line-height: 1.6;";
  console.log("%cWHATCHA LOOKING FOR?", big);
  console.log("%cWhy are you snooping around?\nThe trivia answers are checked on the server, so they are not in here.\nIf you are from DevSecOps: we see you. Shkar taught us well.", small);
  console.log("%cTry typing  answers  and pressing Enter.", small);
  try {
    Object.defineProperty(window, "answers", {
      configurable: true,
      get() { console.log("%cNICE TRY.", big); return "Ask Shkar. Or just play the trivia like everyone else."; },
    });
  } catch { /* someone already defined it; the joke is optional */ }

  // A note pops up when someone reaches for the inspector. Nothing is blocked.
  const note = document.createElement("div");
  note.className = "snoop";
  note.setAttribute("role", "status");
  document.body.appendChild(note);
  let next = 0, timer = 0;
  const caught = () => {
    note.textContent = LINES[next++ % LINES.length];
    note.classList.add("show");
    clearTimeout(timer);
    timer = setTimeout(() => note.classList.remove("show"), 3800);
  };
  window.addEventListener("contextmenu", caught);
  window.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey, key = e.code;
    const inspector = key === "F12"
      || (mod && e.shiftKey && ["KeyI", "KeyJ", "KeyC"].includes(key))
      || (e.metaKey && e.altKey && ["KeyI", "KeyJ", "KeyC", "KeyU"].includes(key))
      || (mod && key === "KeyU");
    if (inspector) caught();
  });
})();
