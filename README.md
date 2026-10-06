# shkarfacebday

A birthday tribute site for Shkar, Head of DevOps at the Department of Information Technology. It's themed after Resident Evil, Red Dead Redemption, FIFA and GitHub, and ends with a trivia game.

Built with [Bun](https://bun.sh). There are no runtime dependencies.

## Run locally

```sh
bun install   # only installs editor types
bun run dev   # http://localhost:3000, reloads on change
```

## Editing content

| What | Where |
| --- | --- |
| Trivia questions (7) | `public/questions.json`. `answer` is the index of the correct option, starting at 0 |
| His photo | Replace `public/img/shkar.png` (keep the name, or update `index.html`) |
| Personal notes | The `FILES` section in `public/index.html` |
| Card stats, wanted poster text | `public/index.html` |

## Security

`server.ts` serves only files inside `public/`. It:

- accepts only `GET` and `HEAD` requests
- blocks path traversal and dotfiles
- sends a strict Content-Security-Policy (no inline scripts, no framing)
- sends HSTS, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, a locked-down Permissions-Policy, and COOP/CORP
- tells search engines not to index the page (`noindex`)

The server listens on `127.0.0.1` by default, so it isn't reachable from outside the machine unless a proxy is put in front.

## Deploying with HTTPS

1. Buy the domain and point its DNS `A`/`AAAA` records at the server.
2. Put the real domain into `Caddyfile` in place of `example.com`.
3. On the server:
   ```sh
   bun run start             # app on 127.0.0.1:3000
   caddy run --config Caddyfile
   ```
   Caddy gets a Let's Encrypt certificate automatically, renews it, and redirects HTTP to HTTPS.

If you'd rather terminate TLS in Bun directly, set `TLS_CERT` and `TLS_KEY` to certificate file paths, plus `HOST=0.0.0.0` and `PORT=443`.
