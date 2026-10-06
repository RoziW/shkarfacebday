"use strict";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- RE typewriter ---------- */
function typewriter(el) {
  const text = el.dataset.typewriter || "";
  if (reduceMotion) { el.textContent = text; return; }
  let i = 0;
  const tick = () => {
    el.textContent = text.slice(0, ++i);
    if (i < text.length) setTimeout(tick, 45 + Math.random() * 50);
  };
  setTimeout(tick, 700);
}
document.querySelectorAll("[data-typewriter]").forEach(typewriter);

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
(function buildGraph() {
  const graph = document.getElementById("gh-graph");
  const COLS = 53, ROWS = 7;
  const glyphs = {
    H: ["101", "101", "111", "101", "101"],
    B: ["110", "101", "110", "101", "110"],
    D: ["110", "101", "101", "101", "110"],
    "♥": ["01010", "11111", "11111", "01110", "00100"],
  };
  const word = ["H", "B", "D", " ", "♥"];
  const lit = new Set();
  const width = word.reduce((w, ch) => w + (ch === " " ? 1 : glyphs[ch][0].length) + 1, -1);
  let col = Math.floor((COLS - width) / 2);
  for (const ch of word) {
    if (ch === " ") { col += 2; continue; }
    const g = glyphs[ch];
    g.forEach((row, r) => [...row].forEach((bit, c) => { if (bit === "1") lit.add(`${col + c},${r + 1}`); }));
    col += g[0].length + 1;
  }
  const frag = document.createDocumentFragment();
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const cell = document.createElement("i");
      const on = lit.has(`${c},${r}`);
      const level = on ? (Math.random() < 0.5 ? 4 : 3) : (Math.random() < 0.1 ? 1 : 0);
      cell.className = `l${level}`;
      frag.appendChild(cell);
    }
  }
  graph.appendChild(frag);
})();

/* ---------- Trivia ---------- */
const $ = (id) => document.getElementById(id);
const panels = { start: $("trivia-start"), q: $("trivia-q"), end: $("trivia-end") };
const statusBox = document.querySelector(".trivia-status");
let questions = [];
let index = 0, score = 0, misses = 0;

fetch("/questions.json")
  .then((r) => r.json())
  .then((data) => { questions = data; })
  .catch(() => { $("trivia-go").disabled = true; });

function show(name) {
  for (const [key, el] of Object.entries(panels)) el.hidden = key !== name;
}

function setCondition() {
  const [label, color] = misses >= 3 ? ["DANGER", "#d32f2f"] : misses >= 2 ? ["CAUTION", "#e3b341"] : ["FINE", "#39d353"];
  $("ecg-label").textContent = label;
  statusBox.style.setProperty("--ecg", color);
}

function renderQuestion() {
  const q = questions[index];
  $("trivia-count").textContent = `FILE ${index + 1} / ${questions.length}`;
  $("trivia-question").textContent = q.q;
  const box = $("trivia-options");
  box.replaceChildren();
  q.options.forEach((text, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "trivia-opt";
    btn.textContent = text;
    btn.addEventListener("click", () => answer(i));
    box.appendChild(btn);
  });
  $("trivia-next").hidden = true;
}

function answer(choice) {
  const q = questions[index];
  const buttons = [...$("trivia-options").children];
  buttons.forEach((b) => { b.disabled = true; });
  buttons[q.answer].classList.add("right");
  if (choice === q.answer) score++;
  else { misses++; buttons[choice].classList.add("wrong"); }
  setCondition();
  $("trivia-next").textContent = index === questions.length - 1 ? "RESULTS ▸" : "NEXT ▸";
  $("trivia-next").hidden = false;
  $("trivia-next").focus();
}

function finish() {
  const ratio = score / questions.length;
  const [rank, msg] =
    ratio === 1 ? ["S", "Perfect run. You clearly paid attention during the internship."] :
    ratio >= 0.7 ? ["A", "Excellent. Shkar would approve this pull request."] :
    ratio >= 0.4 ? ["B", "Not bad, but your pipeline has a few failing tests."] :
    ["C", "You died. Go re-read the documentation and try again."];
  $("trivia-rank").textContent = rank;
  $("trivia-score").textContent = `${score} / ${questions.length} correct`;
  $("trivia-msg").textContent = msg;
  show("end");
  if (ratio >= 0.7) confetti(4000);
}

$("trivia-go").addEventListener("click", () => {
  if (!questions.length) return;
  index = 0; score = 0; misses = 0;
  setCondition();
  renderQuestion();
  show("q");
});
$("trivia-next").addEventListener("click", () => {
  index++;
  if (index < questions.length) renderQuestion();
  else finish();
});
$("trivia-again").addEventListener("click", () => show("start"));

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
