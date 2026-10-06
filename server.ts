import { file } from "bun";
import { join, normalize, extname } from "node:path";
// Server-side only: this file holds the correct answers and is never sent to the browser.
import trivia from "./data/trivia.json";

const PUBLIC_DIR = join(import.meta.dir, "public");
const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "127.0.0.1";

// Optional direct TLS. In production the recommended setup is Caddy in front
// (see Caddyfile), which gets and renews Let's Encrypt certificates for you.
const TLS_CERT = process.env.TLS_CERT;
const TLS_KEY = process.env.TLS_KEY;
const tls = TLS_CERT && TLS_KEY ? { cert: file(TLS_CERT), key: file(TLS_KEY) } : undefined;

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    // Only in production: upgrading on plain-http localhost would break local dev.
    ...(process.env.NODE_ENV === "production" ? ["upgrade-insecure-requests"] : []),
  ].join("; "),
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Whatcha-Looking-For": "The trivia answers are not in the headers either.",
};

const CACHEABLE = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg", ".woff2"]);

function respond(body: BodyInit | null, status: number, extra: Record<string, string> = {}) {
  return new Response(body, { status, headers: { ...SECURITY_HEADERS, ...extra } });
}

async function serveStatic(pathname: string): Promise<Response> {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return respond("Bad request", 400);
  }
  if (decoded.includes("\0")) return respond("Bad request", 400);

  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const fullPath = normalize(join(PUBLIC_DIR, relative));
  // Block path traversal and dotfiles.
  if (!fullPath.startsWith(PUBLIC_DIR + "/") || /(^|\/)\./.test(relative)) {
    return respond("Not found", 404);
  }

  const asset = file(fullPath);
  if (!(await asset.exists())) return respond("Not found", 404);

  const cache = CACHEABLE.has(extname(fullPath)) ? "public, max-age=86400" : "no-cache";
  return respond(asset, 200, { "Cache-Control": cache });
}

function json(data: unknown, status = 200) {
  return respond(JSON.stringify(data), status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
}

// Jokes for anyone probing the usual places. None of these paths hold anything real.
const DECOYS: Record<string, string> = {
  "/.env": "NICE_TRY=true\nPASSWORD=hunter2\nTRIVIA_ANSWERS=ask-shkar\n# Shkar taught us never to commit secrets. Happy hunting.\n",
  "/.git/config": "[core]\n\tsnooping = true\n[remote \"origin\"]\n\turl = https://example.com/nice-try.git\n",
  "/admin": "There is no admin panel. It is a birthday card.\n",
  "/wp-admin": "This is not WordPress. Shkar would never.\n",
  "/wp-login.php": "This is not WordPress. Shkar would never.\n",
  "/answers": "Whatcha looking for?\n",
  "/answers.json": "Whatcha looking for?\n",
  "/questions.json": "The answers moved out. They did not leave a forwarding address.\n",
  "/robots.txt": "User-agent: *\nDisallow: /\n# Humans snooping around: also disallowed. (Why are you snooping around?)\n",
};

type TriviaItem = { q: string; aside?: string; options: string[]; answer: number | number[]; note?: string };
const TRIVIA = trivia as TriviaItem[];

function triviaQuestions() {
  // Only the question text and options go out. `multi` says several options may be picked,
  // not which ones. The "answer" field is a decoy.
  return TRIVIA.map(({ q, aside, options, answer }) => ({
    q, aside, options, multi: Array.isArray(answer), answer: "Nice try. Ask Shkar.",
  }));
}

// The right answer and its comment are only sent back after a pick has been submitted.
async function checkAnswer(req: Request): Promise<Response> {
  if (Number(req.headers.get("content-length") ?? 0) > 256) return json({ error: "Too large" }, 413);
  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > 256) return json({ error: "Too large" }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: "Bad request" }, 400);
  }
  const { question, choice } = (body ?? {}) as { question?: unknown; choice?: unknown };
  const item = Number.isInteger(question) ? TRIVIA[question as number] : undefined;
  if (!item) return json({ error: "Bad request" }, 400);

  const picked = Array.isArray(choice) ? choice : [choice];
  const valid = picked.length > 0 && picked.length <= item.options.length
    && picked.every((c) => Number.isInteger(c) && c >= 0 && c < item.options.length)
    && new Set(picked).size === picked.length;
  if (!valid) return json({ error: "Bad request" }, 400);

  const answer = Array.isArray(item.answer) ? item.answer : [item.answer];
  const correct = picked.length === answer.length && answer.every((a) => picked.includes(a));
  return json({ correct, answer, note: item.note ?? "" });
}

const server = Bun.serve({
  port: PORT,
  hostname: HOST,
  tls,
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === "/api/trivia/check") {
      if (req.method !== "POST") return respond("Method not allowed", 405, { Allow: "POST" });
      return checkAnswer(req);
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      return respond("Method not allowed", 405, { Allow: "GET, HEAD" });
    }
    if (pathname === "/api/trivia") return json(triviaQuestions());
    if (pathname === "/api/trivia/answers") {
      return json({ error: "I'm a teapot", hint: "The answers are checked on the server. Why are you snooping around?" }, 418);
    }
    if (pathname in DECOYS) return respond(DECOYS[pathname], 200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    return serveStatic(pathname);
  },
  error() {
    return respond("Internal error", 500);
  },
});

console.log(`🎂 Serving on ${server.url}`);
