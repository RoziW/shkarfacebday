import { file } from "bun";
import { join, normalize, extname } from "node:path";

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

const server = Bun.serve({
  port: PORT,
  hostname: HOST,
  tls,
  async fetch(req) {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return respond("Method not allowed", 405, { Allow: "GET, HEAD" });
    }
    return serveStatic(new URL(req.url).pathname);
  },
  error() {
    return respond("Internal error", 500);
  },
});

console.log(`🎂 Serving on ${server.url}`);
