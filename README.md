# shkarfacebday

A birthday tribute site for Shkar, Head of DevOps at the Department of Information Technology. It's themed after Resident Evil, Until Dawn, FIFA and GitHub, and ends with a trivia game.

Built with [Bun](https://bun.sh). There are no runtime dependencies.

## Run locally

```sh
bun install   # only installs editor types
bun run dev   # http://localhost:3000, reloads on change
```

## Editing content

| What | Where |
| --- | --- |
| Trivia questions (5) | `data/trivia.json`. `answer` is the index of the correct option, starting at 0, or a list of indexes when several must be picked. `note` is the comment shown after answering and `aside` is an optional line under the question |
| His photo | `public/img/shkar-reveal.webp` is the photo in the altar scene; `public/img/shkar.webp` is used on the Until Dawn and FIFA cards |
| Quote notes | The `FILES` section in `public/index.html` |
| Card stats, Until Dawn section text | `public/index.html` |

## Trivia answers stay on the server

`data/trivia.json` is outside `public/`, so it is never served. The browser gets the questions and options from `GET /api/trivia` (the `answer` field in that response is a decoy). Each pick is sent to `POST /api/trivia/check`, which replies with whether it was right, the correct option and its comment. So the answer to a question only reaches the browser after that question has been answered.

Someone can still learn the answers by playing and guessing, as with any quiz.

There are also a few jokes for people who go looking: console messages, a note that pops up when the inspector shortcuts are used, HTML comments, and decoy paths such as `/.env` and `/api/trivia/answers`.

## Security

`server.ts` serves only files inside `public/`. It:

- accepts only `GET` and `HEAD` requests
- blocks path traversal and dotfiles
- sends a strict Content-Security-Policy (no inline scripts, no framing)
- sends HSTS, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, a locked-down Permissions-Policy, and COOP/CORP
- tells search engines not to index the page (`noindex`)

The server listens on `127.0.0.1` by default, so it isn't reachable from outside the machine unless a proxy is put in front.

## Deploying with HTTPS

The site is hosted on a Contabo server at `169.58.187.193` under `shkarface.com`.

1. **DNS (Namecheap):** two `A` records, `@` and `www`, both pointing at `169.58.187.193`.
2. **On the server** (as the user that will run it; the unit file assumes `rozyar`):
   ```sh
   curl -fsSL https://bun.sh/install | bash          # Bun
   sudo apt install -y caddy                         # Caddy (Debian/Ubuntu)
   git clone git@github.com:RoziW/shkarfacebday.git ~/shkarfacebday
   cd ~/shkarfacebday && ~/.bun/bin/bun install
   sudo cp deploy/shkarfacebday.service /etc/systemd/system/
   sudo systemctl daemon-reload && sudo systemctl enable --now shkarfacebday
   sudo cp Caddyfile /etc/caddy/Caddyfile && sudo systemctl reload caddy
   ```
   Ports 80 and 443 must be open in the server firewall. Caddy gets a Let's Encrypt certificate automatically, renews it, and redirects HTTP to HTTPS. The app itself listens only on `127.0.0.1:3000`.
3. **Updating:** `cd ~/shkarfacebday && git pull && sudo systemctl restart shkarfacebday`.

If you'd rather terminate TLS in Bun directly, set `TLS_CERT` and `TLS_KEY` to certificate file paths, plus `HOST=0.0.0.0` and `PORT=443`.
