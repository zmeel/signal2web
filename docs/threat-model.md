# Threat model

This document says what Signal2Web protects, against whom, and where its
protection ends. It was written before the code. The "Phase" column shows when a
control is due, and a control counts as present only once its phase is marked
done in the [README](../README.md#status).

## What we protect

| Asset                                                | Why it matters                                     |
| ---------------------------------------------------- | -------------------------------------------------- |
| Message text, attachments, reactions                 | The private content itself                         |
| Contacts, groups, phone numbers                      | Show who talks to whom                             |
| Signal device keys (held by signal-cli)              | Allow reading new messages and sending as the user |
| User private keys, recovery codes, passphrases, PINs | Unlock stored history                              |
| Sessions and passkeys                                | Give access to an account                          |
| Server master key                                    | Protects operational data in the database          |

## Trust boundaries

```
Browser ──TLS── reverse proxy (optional, may be a third party) ── app ── signal-api ── Signal
   A                       B                                       C         D
```

- **A, browser:** trusted by its own user only. The only place where stored
  history is decrypted.
- **B, reverse proxy:** not trusted for authentication. If it terminates TLS, it
  can read and change traffic.
- **C, app:** enforces every access rule. Sees new messages briefly in memory.
- **D, signal-api:** has no authentication of its own and holds the device keys
  of all users. Only the app may reach it.

## Who might attack, and what stops them

### Anyone on the internet

| Threat                              | Control                                                                           | Phase |
| ----------------------------------- | --------------------------------------------------------------------------------- | ----- |
| Guessing or phishing a login        | Passkeys only, bound to the configured origin; no passwords for login             | 1     |
| Signing up uninvited                | Single-use, expiring invites created by an admin                                  | 1     |
| Brute force and resource exhaustion | Rate limits per account and per client address, body size limits                  | 1     |
| Bypassing the reverse proxy         | The app authenticates every request itself; the port binds to loopback by default | 0, 1  |
| Forged proxy headers                | Forwarded headers are ignored unless the direct peer is a configured proxy        | 1     |
| Cross-site scripting                | Strict nonce-based CSP, Trusted Types, no raw HTML rendering                      | 0     |
| Cross-site request forgery          | Origin checks, `SameSite=Strict` cookies                                          | 1     |

### Another user of the same installation

| Threat                                         | Control                                                                                                                                 | Phase |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Reading another user's chats by changing an ID | Ownership is part of every query; other users' IDs answer "not found"                                                                   | 2     |
| Receiving another user's live events           | Events are routed by the session's user, never by client input. The session is checked again before every event                         | 2     |
| Fetching another user's attachment             | signal-api keeps all attachments in one folder without owners, so the app records ownership, encrypts the file and deletes the original | 2, 5  |
| Reading another user's chats from WhatsApp     | The same rules: every query includes the owner, and only the owner's key opens the content                                              | –     |
| Ending up with another user's Signal account   | One linking attempt at a time, confirmed with a code sent to the account's own "Note to Self"                                           | 5     |
| Keeping others from linking                    | After five attempts in an hour without finishing, a user has to wait                                                                    | 6     |

### A sender of malicious messages

| Threat                                             | Control                                                                                                                                                                                 | Phase |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Active content in attachments (HTML, SVG, scripts) | The browser looks at the content itself, not at the claimed type. Only common picture, audio and video formats that cannot contain scripts are shown; everything else can only be saved | 2, 3  |
| Misleading names or text                           | Always rendered as text. Control characters and characters that reverse text are removed                                                                                                | 3     |
| Misleading links                                   | Only `http` and `https` links whose visible host is the real one become clickable. They open separately and do not reveal where they were clicked                                       | 3     |
| Taking over a contact                              | Signal holds back messages when the safety number changes. The chat shows a warning until the user accepts it                                                                           | 5     |
| Oversized content                                  | Size limits and storage quotas                                                                                                                                                          | 2     |

### Someone who steals the database, a disk or a backup

| Threat                                       | Control                                                                                                                                       | Phase |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Reading stored messages                      | Content is encrypted to the user's public key. The private key is stored only wrapped by a passkey, recovery code or passphrase               | 2     |
| Guessing a weak passphrase offline           | Argon2id and a minimum strength                                                                                                               | 1     |
| Reading phone numbers and push subscriptions | Encrypted with the master key, which lives outside the database                                                                               | 2     |
| Stealing signal-cli's files                  | **Not prevented by the app.** These files are not encrypted, and hold device keys and contacts. Use an encrypted folder and encrypted backups | –     |

### An app administrator (no access to the server itself)

| Threat                                  | Control                                                                                                                                                                                                                                                               | Phase   |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Reading messages in the app             | No admin function returns user content, and the server has no key for stored content                                                                                                                                                                                  | 1, 2    |
| Taking over an account through recovery | An admin reset deletes the wrapped keys and stored messages and unlinks Signal, so it gives access to neither history nor the Signal account                                                                                                                          | 1, 2, 5 |
| Removing the other admins               | **Not prevented.** Every admin can reset, disable or delete any other admin, so one compromised admin account can remove the rest. Admins cannot remove themselves, such changes need a recent passkey check, and access can be restored with a command on the server | 1       |

### The server administrator (root on the host)

Root controls the machine, so the app **cannot** fully protect against them.

- **Protected:** history stored earlier cannot be read just by copying files.
- **Not protected:** root can intercept new messages while signal-cli and the app
  handle them, misuse the linked Signal device, or serve changed app code that
  steals a user's key at the next unlock.
- **Always visible to root:** who has an account, timestamps, message sizes,
  number of messages and reactions per chat, how many people received and read each
  message of a user, how far a chat has been read, and signal-cli's contact data.

Use an installation only if you trust the person who runs the server.

### A TLS-terminating proxy or CDN

This applies to any third party placed in front of the app that decrypts HTTPS.

- **Protected:** stored messages and attachments pass through it encrypted, and
  it never receives private keys, recovery codes or passphrases.
- **Not protected:** it can read messages the user sends and the names of
  contacts, steal session cookies, or change the app's code in transit.
- **Caching:** every dynamic response carries `Cache-Control: no-store`, so
  private content must not be cached. Only versioned, public app files are
  cacheable. A proxy rule that overrides these headers would break this, so
  configure it to respect origin headers. (Phase 0)

## Other risks

| Risk                                     | Control                                                                                                                                                            | Phase |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- |
| Vulnerable or malicious dependencies     | Exact versions and a lockfile, no install scripts by default, images pinned by digest, automated scans                                                             | 0     |
| Escape from a container                  | Non-root, no capabilities, read-only filesystem, no privilege escalation                                                                                           | 0     |
| Secrets or content in logs               | One logger that accepts only known event names and safe fields                                                                                                     | 1     |
| Secrets in Git                           | Ignored local files, secret scanning in CI                                                                                                                         | 0     |
| Messages lost while the app is down      | signal-api fetches messages only while the app is connected; until then they stay queued at Signal. A crash between receiving and storing can still lose a message | 5     |
| Deleted content surviving on disk        | SQLite `secure_delete`, removal of attachment files. Older backups keep it until they expire                                                                       | 4     |
| Push services learning content           | Opt-in; a notification is an empty signal, and the browser itself shows "New message". See the limits below                                                        | 6     |
| Requests to addresses inside the network | A browser may only register a notification address of a known push service, and redirects are not followed                                                         | 6     |
| Filling the disk                         | Quota per user, also for files stored at the same time. Failed sign-ins are kept up to a maximum                                                                   | 6     |
| Restoring an old backup                  | Brings back sessions, passkeys and accounts that were removed since. The guide says to check them                                                                  | 6     |

## Known limits of accounts

- User names, sign-in times, client addresses and a coarse browser name ("Firefox
  on Linux") are stored readable. Administrators see names and the audit log,
  which is kept for 90 days.
- A stolen, unlocked browser gives access to what its user can see until the page
  is closed or the session is revoked. Adding or replacing credentials still
  needs the passkey.
- A passphrase could be guessed by someone with enough computers. The server hands out
  the key locked with it only within ten minutes of a passkey check, so a session
  stolen later is not enough to start guessing.
- A PIN is optional, for each browser separately, and short, so it does not rely on being
  hard to guess. The browser mixes it with a key that scripts cannot read out, and the
  server hands out the locked private key only for the right PIN. After five wrong
  attempts in a row it deletes that copy. The server never receives the PIN. Someone who
  has both the browser's files and the database can try all PINs quickly.
- Names that mix Latin with another alphabet are refused, because they can imitate an
  existing name. A name written entirely in another alphabet can still look similar.
- The server seals messages with the user's public key, but cannot sign them. Someone
  who can write to the database could add invented messages. They still cannot read
  existing ones, and the browser notices if records are swapped.
- Rate limits and pending passkey requests live in memory and reset on restart.

## Known limits of the connection to Signal

- **Received files are briefly unencrypted on disk.** signal-cli saves each file in its own
  folder. The app encrypts it into its own storage and deletes the original right away.
  Files it does not use, such as link previews, are removed within about 20 minutes.
- **signal-cli keeps received messages in its unencrypted folder** until it has passed
  them on, which normally takes less than a second.
- **The service must belong to this app alone.** It cannot tell who scanned a QR code, so
  accounts that belong to no user here are removed: at the start, and before each link.
- **A code proves who owns a linked account.** Without it, someone could show their own QR
  code to a victim and read along. The code goes to the victim's phone, with a warning.
  A victim who passes on that code as well is not protected.
- **The Signal service is software of others**, and holds the most sensitive keys. It has
  no published port, no rights on the machine and a pinned version. It does need the
  internet, so if it were compromised, nothing here would stop it from leaking those keys.
- **Reading sends confirmations**, if the user allows those in Signal. That includes chats
  with people who are not contacts yet.
- **Photos of contacts and groups are not encrypted by signal-cli.** It keeps them in its own
  folder, `signal-data/avatars`, where root can see them. That can include pictures from the
  user's address book, which this app never asks for. The app itself stores no photos. It seals
  each one for the user when the browser asks for it.
- **All users share that folder**, so the app gives a photo only if the user's own account knows
  that the person has one, or has the group. Photos stay in the folder after unlinking.
- **Receipts arrive readable.** Who received or read a message of the user, and when, is sealed for
  the user before it is stored. Only the numbers stay readable, because the page needs them for
  every message. signal-cli does not say whether the user allows read receipts in Signal, so the
  app shows all that arrive.
- **Timers are known from the first message on.** Signal does not tell the app the timer of
  a chat in advance, so a chat started here shows it only after a message has arrived.

## Known limits of importing older messages

- **The export itself is not encrypted.** Signal writes it that way. Until the user deletes it,
  anyone with access to that phone or computer can read it. The app can only say so.
- **The server sees who and when, not what.** The browser seals the content itself. To recognise
  duplicates, the server gets the address of the chat, and the author and time of each message.
  It keeps those as keyed fingerprints and times, as with new messages.
- **Groups are matched by name.** An export does not contain the identity of a group. If a name
  is not unique, the user decides. If someone gives a group the name of one that the user has
  left, old messages can end up in the wrong chat here. Nothing is sent to that group.
- **An import can change stored messages, but only to add what is missing.** If an export has
  files that an earlier one did not have, the browser opens those messages, adds the files, and
  seals them again. The server checks that the messages and files belong to the user, and refuses
  a message that was changed or deleted in the meantime. It learns which messages got files.
- **Imported messages are as real as the export.** Someone who changes the export before the
  import can add invented messages.

## Known limits of chats from WhatsApp

- **The export itself is not encrypted,** as with Signal. The app can only ask the user to delete it.
- **The server sees sizes and moments.** It knows how many chats a user keeps, how many files each
  one has, how large those are, and when the user opens them. Names, texts, dates and the number of
  messages are sealed or encrypted in the browser.
- **The ZIP file is read by the browser only.** It comes from the user, but its content was partly
  written by others. Nothing is unpacked beyond the size that the file announces, pictures are
  recognised by their content, and texts are cleaned in the same way as those from Signal.
- **The export is not proof.** It is ordinary text that anyone can change before adding it.
- **People are only names.** Two people with the same name are one person here.

## Known limits of notifications

- **Push services see timing.** Google, Mozilla, Apple or Microsoft can see when a user gets a
  message, the address of the browser, and the origin and address of the server. Several messages
  within a few seconds give one signal. Users who do not want this leave notifications off.
- **They belong to a session.** When it ends in any way, the server forgets the browser's address.
  A notification that was already on its way can still arrive.
- **Addresses are secrets.** Whoever knows one still needs the server's private key to use it. Both
  are encrypted with the master key.
- **The background script does one thing.** It is installed only when notifications are turned on,
  sees no requests of the page and stores nothing.
- **The app can reach the internet**, which it needs only for this. If the app were taken over,
  that connection could be used to leak what it handles. Without notifications, a firewall may
  block it.

## Out of scope

- A compromised browser, operating system or phone of the user.
- Weaknesses in Signal itself or in signal-cli.
- Voice and video calls, which are not supported.

## Choices worth explaining

- **Searching happens in the browser.** The server cannot read messages, so the
  browser fetches and opens all of them once, and keeps them in memory until the page
  is closed. The first search in a long history therefore takes a while.
- **So does collecting media, files and links of a chat.** The browser opens all its messages
  to find them. The server has no small versions of pictures, because it cannot see them.
- **The server cannot read whom a chat is with.** When sending, the browser supplies the
  address, and the server compares its fingerprint with the chat. A mistake can
  therefore not send a message to somebody else.
- **Deleting is final here, but not in backups.** Deleted content is overwritten in the
  database, its journal is emptied, and attachments are removed. Copies remain in
  backups and file system snapshots until those are deleted, which also goes for
  disappearing messages.
- **Quotes keep a copy.** A reply contains the text it quotes. When the original is
  deleted for everyone, the app hides that text while the original's note is on the
  screen, but the server cannot open the reply to remove it.
- **The server knows when messages disappear.** It stores the timer of each message in
  the open, because it has to delete them while nobody is signed in.
- **The server knows which chats are archived or pinned,** and how many messages are unread.
  It sorts and counts them, but cannot read their names.
- **Sending needs the server's help.** The server sees a message and its files in
  memory while it passes them to Signal. On disk they are encrypted at all times.

- **Live updates use server-sent events, not WebSockets.** Updates only travel from
  server to browser. Server-sent events are ordinary requests, so they pass through
  the same session check and rate limits as everything else.
- **Fingerprints instead of addresses.** The server must recognise a chat it has seen
  before. It stores a keyed hash for that, which includes the user, so the database
  does not show that two users know the same person.

## Rules that follow from this

1. Never implement cryptography; use libsodium and WebAuthn libraries.
2. The server never receives a user's private key, recovery code or passphrase.
3. Every query for user data takes the user ID from the session.
4. Anything unexpected in configuration stops the app from starting.
5. A route needs a session unless it is on the short list of public routes.
6. Sensitive changes need a passkey check from the last ten minutes.
