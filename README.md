# Signal2Web

A self-hosted web client for Signal, for a small group of users. Each user links
their own Signal account.

> **Unofficial.** Signal2Web is not affiliated with, endorsed by or supported by
> Signal Messenger or the Signal Foundation. "Signal" is their trademark.

## Status

Under construction. Real Signal accounts can be linked, but this is new and has had
**little use with real accounts.** Keep Signal on your phone as your main device.

| Phase | Result                                               | State   |
| ----- | ---------------------------------------------------- | ------- |
| 0     | Threat model, project skeleton, automated checks     | Done    |
| 1     | Passkeys, invites, recovery, sessions                | Done    |
| 2     | Encrypted storage and user isolation, on fake data   | Done    |
| 3     | Chat interface, on fake data                         | Done    |
| 4     | Archive, deletion, disappearing messages             | Done    |
| 5     | Linking real Signal accounts                         | Testing |
| 6     | Notifications, final hardening, full operating guide | Planned |

## Security

Read the [threat model](docs/threat-model.md) first. In short: stored history can
be unlocked only by its user, but whoever controls the server can still intercept
new messages. Use an installation only if you trust the person who runs it.

## What it does

- Chats and groups, with replies, reactions, links and attachments
- Pictures, sound and video open inside the page; other files can be saved
- Search through all messages, on your own device
- Archive, restore or delete messages and whole chats, one or many at once
- Delete your own recent messages for everyone
- Start a chat with any of your Signal contacts and groups
- Warns you when the safety number of a contact changes
- Disappearing messages disappear here too, including from the archive
- Light and dark colours, on computers and phones
- Works entirely with the keyboard; press `Ctrl+/` for an overview

Voice and video calls are not supported. Stickers, polls and view-once media show only
that they are there; open Signal on your phone to see them.

**Older messages do not come along.** You see what is sent and received from the moment
you link your account, even if your phone offers to transfer the history.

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

Create the folders:

```bash
sudo mkdir -p app-data signal-data secrets
```

Create the master key. This command refuses to replace a key that already exists:

```bash
sudo sh -c 'set -C; openssl rand -base64 32 > secrets/master.key'
```

Give both to the app's user, and to nobody else. There is no need to create that
user on the machine itself.

```bash
sudo chown -R 10001:10001 app-data secrets
```

The part that connects to Signal has a user of its own (ID 1000). On some systems that is
also the first person who got an account on the machine, who can then read this folder.

```bash
sudo chown -R 1000:1000 signal-data
```

```bash
sudo chmod 700 app-data signal-data secrets
```

```bash
sudo chmod 400 secrets/master.key
```

Create your settings, then edit `.env`. `ORIGIN` must be the exact HTTPS address
that users will open; passkeys are tied to it, so changing it later makes every
existing passkey useless.

```bash
cp .env.example .env
```

```bash
sudo docker compose up -d --build --wait
```

Create the first administrator. This prints a link that works once, for three days:

```bash
sudo docker compose exec app node src/cli/create-invite.ts admin
```

Administrators invite everyone else from the **Users** page.

The app listens only on the machine itself, at `http://127.0.0.1:3000`. Put an
HTTPS reverse proxy of your choice in front of it. The proxy must pass on the
`Origin` header, and must not cache or modify responses.

**Tell the app about your proxy.** Set `TRUSTED_PROXIES` in `.env` to the address
from which the proxy reaches the app. Otherwise all visitors appear to come from one
address: they share their rate limits, so a single attacker can block signing in for
everyone, and the audit log is of little use. For a proxy on the same machine as
Docker, that address belongs to Docker's own network, which is normally covered by:

```
TRUSTED_PROXIES=172.16.0.0/12
```

Start the app again after a change, sign in, and look at **Recent activity** in the
settings: it should show your real address. If it still shows a private address, add
that one. While the setting is missing, the log contains `proxy_not_trusted`:

```bash
sudo docker compose logs app
```

### Linking Signal

Every user links their own account, on the page with their chats:

1. Choose **Link Signal account**, and scan the QR code with Signal on your phone, under
   **Settings** and **Linked devices**.
2. Signal2Web sends a code to your own **Note to Self**. Enter it on the page. This
   proves that the scanned account is yours.

One person at a time can link. If someone just stopped halfway, wait a few minutes.

- **Unknown contact?** Right after linking, collecting all names from Signal can take a few
  minutes. They appear by themselves.
- **No new messages?** If the device is gone from your phone's list, choose **Link again**
  in the settings. Your stored messages stay. Signal removes linked devices that have
  not been used for about a month, for example because the server was off.
- **Unlinking** in the settings deletes everything stored here. Then remove the device on
  your phone too.
- **Read confirmations** follow the setting in Signal on your phone.

If you used an earlier version, first choose **Remove demo chats**.

The `signal` service must belong to this app alone: accounts that belong to no user here
are removed from it. It writes no log, because that would contain phone numbers. To solve
a problem, set `SIGNAL_LOG_DRIVER=json-file` in `.env` for a while and start the app again:

```bash
sudo docker compose logs signal
```

`signal-data` holds the keys of the linked devices and is **not encrypted**. Whoever copies
it can read new messages and send as your users, so protect its backups accordingly.

### The master key

`secrets/master.key` encrypts data that the server itself needs, such as which
Signal account belongs to whom. It cannot open messages; only each user can do that. The app does not
start without the key that belongs to its database, so keep a copy. Store that copy
**apart from backups of `app-data`**: together they reveal the accounts.

### Upgrading from phase 1

The master key is new in phase 2. Before starting the new version, create the
`secrets` folder and the key with the commands above. Existing accounts are kept.

### Upgrading from phase 4 or earlier

The folder `signal-data` is new in phase 5. Create it before starting the new version, and
give it to its user, with the commands above. The Signal service needs about 2 GB of disk
space and up to 2 GB of memory. Then get the new version and start it:

```bash
sudo git pull
```

```bash
sudo docker compose up -d --build --wait
```

### Losing access

| Lost                           | What to do                                             | Stored messages           |
| ------------------------------ | ------------------------------------------------------ | ------------------------- |
| A passkey                      | Sign in with another passkey, or use the recovery code | Kept                      |
| Passkeys and recovery code     | An administrator resets the account                    | **Deleted**               |
| Access for every administrator | Run the command below on the server                    | **Deleted** for that user |

```bash
sudo docker compose exec app node src/cli/create-invite.ts reset "User name"
```

## Development

Requires Node.js 26.

| Command            | Purpose                                                               |
| ------------------ | --------------------------------------------------------------------- |
| `npm ci`           | Install the exact dependencies                                        |
| `npm run dev`      | Start a development server; needs `app-data` and `secrets/master.key` |
| `npm run check`    | Type checks                                                           |
| `npm run lint`     | Formatting and code rules                                             |
| `npm test`         | Unit tests                                                            |
| `npm run test:e2e` | Browser tests; start the test container first                         |

The browser tests run against the real container, with throw-away data. An imitation
takes the place of Signal, so no real account is ever involved:

```bash
npm run test:e2e:server
```

Without `SIGNAL_API_URL`, the app is a demo server with invented people and messages. That
is also how `npm run dev` works.

Functions have at most 20 lines. ESLint enforces this, and it cannot be switched
off in a file. Comments explain why, not what. Never commit real phone numbers,
messages, addresses or secrets; use made-up data.
