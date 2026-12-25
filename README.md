# Signal2Web

A self-hosted web client for Signal, for a small group of users. Each user links
their own Signal account.

> **Unofficial.** Signal2Web is not affiliated with, endorsed by or supported by
> Signal Messenger or the Signal Foundation. "Signal" is their trademark.

## Status

Under construction. **There is nothing useful to run yet.**

| Phase | Result                                               | State   |
| ----- | ---------------------------------------------------- | ------- |
| 0     | Threat model, project skeleton, automated checks     | Done    |
| 1     | Passkeys, invites, recovery, sessions                | Planned |
| 2     | Encrypted storage and user isolation, on fake data   | Planned |
| 3     | Chat interface, on fake data                         | Planned |
| 4     | Archive, deletion, disappearing messages             | Planned |
| 5     | Linking real Signal accounts                         | Planned |
| 6     | Notifications, final hardening, full operating guide | Planned |

## Security

Read the [threat model](docs/threat-model.md) first. In short: stored history can
be unlocked only by its user, but whoever controls the server can still intercept
new messages. Use an installation only if you trust the person who runs it.

## Check your machine

The app needs Docker with Compose, on an x64 machine. Node.js officially supports
Linux kernel 4.18 or newer, and some NAS systems ship an older one. This command
tests whether the runtime works on yours. It downloads the base image, prints one
line and leaves no container behind:

```bash
sudo docker run --rm --user 10001:10001 --cap-drop ALL --read-only node:26.15.1-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e node -e "require('fs').statSync('/'); require('crypto').randomBytes(32); console.log('Works on kernel', require('os').release())"
```

## Run the current version

Starting Docker with `sudo` is fine. The app inside the container still runs as an
ordinary user (ID 10001), and refuses to start as root. Do not add your own
account to a `docker` group to avoid `sudo`: that group amounts to root access.

```bash
cp .env.example .env
```

Edit `.env`, then:

```bash
sudo docker compose up -d --build
```

The app listens only on the machine itself, at `http://127.0.0.1:3000`. To make
it reachable for users, put an HTTPS reverse proxy of your choice in front of it.

## Development

Requires Node.js 26.

| Command                             | Purpose                                    |
| ----------------------------------- | ------------------------------------------ |
| `npm ci`                            | Install the exact dependencies             |
| `npm run dev`                       | Start a development server                 |
| `npm run check`                     | Type checks                                |
| `npm run lint`                      | Formatting and code rules                  |
| `npm test`                          | Unit tests                                 |
| `npm run build && npm run test:e2e` | Browser tests against the production build |

Functions have at most 20 lines. ESLint enforces this, and it cannot be switched
off in a file. Comments explain why, not what. Never commit real phone numbers,
messages, addresses or secrets; use made-up data.
