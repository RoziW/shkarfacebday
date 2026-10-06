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
  ".rdr-poster, .fifa-stage, .gh-box, .gh-term, .re-file, .trivia-box, .section-title"
);
const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add("in");
    observer.unobserve(entry.target);
  }
}, { threshold: 0.15 });
revealTargets.forEach((el) => { el.classList.add("reveal"); observer.observe(el); });

const honor = document.querySelector(".rdr-honor");
new IntersectionObserver(([e], obs) => {
  if (e.isIntersecting) { honor.classList.add("on"); obs.disconnect(); }
}, { threshold: 0.5 }).observe(honor);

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
  const [label, color] = misses >= 4 ? ["DANGER", "#d32f2f"] : misses >= 2 ? ["CAUTION", "#e3b341"] : ["FINE", "#39d353"];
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
    ratio === 1 ? ["S", "Perfect run. You clearly paid attention in his lectures."] :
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
