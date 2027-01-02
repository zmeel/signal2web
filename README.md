# Signal2Web

A self-hosted web client for Signal, for a small group of users. Each user links
their own Signal account.

> **Unofficial.** Signal2Web is not affiliated with, endorsed by or supported by
> Signal Messenger or the Signal Foundation. "Signal" is their trademark.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/liquid-glass-dark.webp">
  <img src="docs/images/liquid-glass-light.webp" alt="Signal2Web on a computer: the list of chats with photos on the left, and an open group chat with a photo, replies and reactions on the right">
</picture>

_The style "Liquid Glass", one of the styles to choose from. All people and messages are invented. See [more pictures](#a-look-around) of everything it can do._

## Status

Complete, but new: it has had **little use with real accounts.** Keep Signal on your phone
as your main device, and make backups.

| Phase | Result                                               | State |
| ----- | ---------------------------------------------------- | ----- |
| 0     | Threat model, project skeleton, automated checks     | Done  |
| 1     | Passkeys, invites, recovery, sessions                | Done  |
| 2     | Encrypted storage and user isolation, on fake data   | Done  |
| 3     | Chat interface, on fake data                         | Done  |
| 4     | Archive, deletion, disappearing messages             | Done  |
| 5     | Linking real Signal accounts                         | Done  |
| 6     | Notifications, final hardening, full operating guide | Done  |

## Security

Read the [threat model](docs/threat-model.md) first. In short: stored history can
be unlocked only by its user, but whoever controls the server can still intercept
new messages. Use an installation only if you trust the person who runs it.

## What it does

- Chats and groups, with replies, reactions, links and attachments
- Shows the photos that your contacts and groups have in Signal
- Shows whether your messages were delivered and read, and in a group by whom
- Pictures, sound and video open inside the page; other files can be saved
- Search through all messages, on your own device
- See all pictures, videos, files and links of a chat together, sorted by month
- Import older messages from an export that you make in Signal
- Keep chats that you exported from WhatsApp, encrypted and apart from Signal, and search in them
- Pin chats, so they stay at the top of the list
- Archive, restore or delete messages and whole chats, one or many at once
- Delete your own recent messages for everyone
- Start a chat with any of your Signal contacts and groups
- Warns you when the safety number of a contact changes
- Notifications, if you want them, that never say who wrote or what
- Disappearing messages disappear here too, including from the archive
- Light and dark colours, or a style such as an old terminal, a home computer, a field guide or
  a sheet of glass, on computers and phones
- Works entirely with the keyboard; press `Ctrl+/` for an overview

Voice and video calls are not supported. Stickers, polls and view-once media show only
that they are there; open Signal on your phone to see them.

**Older messages do not come along by themselves.** You see what is sent and received from
the moment you link your account, even if your phone offers to transfer the history. You
can [import older messages](#importing-older-messages) yourself.

## Contents

- [A look around](#a-look-around)
- [Check your machine](#check-your-machine)
- [Setup](#setup)
- [HTTPS and your proxy](#https-and-your-proxy)
- [Linking Signal](#linking-signal)
- [Photos of contacts and groups](#photos-of-contacts-and-groups)
- [Delivered and read](#delivered-and-read)
- [Importing older messages](#importing-older-messages)
- [Chats from WhatsApp](#chats-from-whatsapp)
- [Passkeys that unlock messages](#passkeys-that-unlock-messages)
- [A PIN on your own devices](#a-pin-on-your-own-devices)
- [Notifications](#notifications)
- [Updates](#updates)
- [Backup and restore](#backup-and-restore)
- [Losing access](#losing-access)
- [Development](#development)

## A look around

All people, messages and photos in these pictures are invented. Choose a picture to see it larger.

### Reading and writing

| Delivered and read                                                                                        | Replies and reactions                                                                                            |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| ![A window that lists who read a message in a group, and who only received it](docs/images/receipts.webp) | ![A reply being written to a message in a group, with a row of emoji below that message](docs/images/react.webp) |
| A mark shows how far your message got. Choose it to see who read it, and when.                            | Reply to one message, or react with an emoji.                                                                    |

| Search                                                                                                                       | New chat                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| ![Search results for the word “train” on the left, and the chosen message in its chat on the right](docs/images/search.webp) | ![A list of contacts and groups to start a chat with, some with a photo and others with initials](docs/images/new-chat.webp) |
| Looks through all messages, in your browser. Choose one to see it in its chat.                                               | Start a chat with any of your Signal contacts and groups.                                                                    |

| Media, files and links                                                                                    | Photos                                                                                               |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| ![The photos of a group, in small tiles below the months in which they were sent](docs/images/media.webp) | ![A large photo of a lake, with buttons to go to the previous and next one](docs/images/viewer.webp) |
| Everything that was shared in a chat, by month.                                                           | Look through the photos with the arrow keys, or by swiping.                                          |

### Keeping order

| Many at once                                                                                 | Archive                                                                       |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ![Two selected chats, with buttons to pin, archive and delete them](docs/images/select.webp) | ![The archive, with two chats of which one is open](docs/images/archive.webp) |
| Pin, archive or delete several chats or messages together.                                   | Put away chats and single messages, and restore them later.                   |

| Delete here, or for everyone                                                                                  | Disappearing messages                                                                                                   |
| ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| ![A question with two separate choices: delete a message only here, or for everyone](docs/images/delete.webp) | ![A chat in which messages disappear after one hour, with a small clock at each message](docs/images/disappearing.webp) |
| You always choose which of the two, and confirm it.                                                           | They disappear here too, also from the archive.                                                                         |

### Older chats

| Import from Signal                                                                       | Chats from WhatsApp                                                                                         |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| ![A list of chats in an export, to choose which ones to import](docs/images/import.webp) | ![An exported group chat from WhatsApp, with a photo, a file and a search field](docs/images/whatsapp.webp) |
| Bring in older messages from an export that you make in Signal.                          | Keep exported chats here, encrypted and apart from Signal, and search in them.                              |

### Safety and settings

| Link your account                                                                        | Safety numbers                                                                                                |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ![A window with a QR code and the steps to link a Signal account](docs/images/link.webp) | ![A warning above a chat that the safety number changed, with a button to accept it](docs/images/safety.webp) |
| Scan a code with Signal on your phone. This one is not real.                             | You get a warning when the safety number of a contact changes.                                                |

| Locked until you unlock                                                                        | Passkeys and recovery                                                                                                      |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| ![A page that says that the messages are locked, with a field for a PIN](docs/images/pin.webp) | ![Settings to add and remove passkeys, and to change the passphrase and recovery code](docs/images/settings-passkeys.webp) |
| With a passkey or passphrase, or a PIN on your own device.                                     | Manage your passkeys, passphrase and recovery code.                                                                        |

| Notifications and sessions                                                                                            | Users                                                                                           |
| --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| ![Settings for notifications, the style, and the devices that are signed in](docs/images/settings-notifications.webp) | ![A list of four users, with buttons to disable, reset and delete them](docs/images/users.webp) |
| Notifications never say who wrote or what. Choose a style, and see where you are signed in.                           | Administrators invite and manage users, but cannot read their messages.                         |

### On a phone, and by keyboard

| Chats                                                        | A chat                                                  | Media                                                            | In the dark                                                                     |
| ------------------------------------------------------------ | ------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| ![The list of chats on a phone](docs/images/phone-list.webp) | ![A group chat on a phone](docs/images/phone-chat.webp) | ![The photos of a chat on a phone](docs/images/phone-media.webp) | ![The same group chat on a phone, in dark colours](docs/images/phone-dark.webp) |

Press `Ctrl+/` to see all keyboard shortcuts:

![The list of keyboard shortcuts, such as Ctrl+K to search and R to reply](docs/images/shortcuts.webp)

### Styles

Each device can have its own style. Liquid Glass, Field glass and Field guide also have dark
colours, and the terminal can be white too.

| Light                                                                     | Dark                                                                    | Liquid Glass                                                                            |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| ![The same group chat in the style “Light”](docs/images/style-light.webp) | ![The same group chat in the style “Dark”](docs/images/style-dark.webp) | ![The same group chat in the style “Liquid Glass”](docs/images/style-liquid-glass.webp) |

| Field glass                                                                           | Field glass, dark                                                                                | Field guide                                                                           |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| ![The same group chat in the style “Field glass”](docs/images/style-field-glass.webp) | ![The same group chat in the style “Field glass, dark”](docs/images/style-field-glass-dark.webp) | ![The same group chat in the style “Field guide”](docs/images/style-field-guide.webp) |

| Terminal, green                                                                              | Terminal, amber                                                                              | Blue home computer                                                                             |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| ![The same group chat in the style “Terminal, green”](docs/images/style-terminal-green.webp) | ![The same group chat in the style “Terminal, amber”](docs/images/style-terminal-amber.webp) | ![The same group chat in the style “Blue home computer”](docs/images/style-home-computer.webp) |

## Check your machine

The app needs Docker with Compose, on an x64 machine. Node.js officially supports
Linux kernel 4.18 or newer, and some NAS systems ship an older one. This command
tests whether the runtime works on yours. It downloads the base image, prints one
line and leaves no container behind:

```bash
sudo docker run --rm --user 10001:10001 --cap-drop ALL --read-only node:26.15.1-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e node -e "require('fs').statSync('/'); require('crypto').randomBytes(32); console.log('Works on kernel', require('os').release())"
```

## Setup

Starting Docker with `sudo` is fine. The app inside the container still runs as an
ordinary user (ID 10001), and refuses to start as root. Do not add your own
account to a `docker` group to avoid `sudo`: that group amounts to root access.

You need about 4 GB of disk space, apart from messages, and up to 3 GB of memory.

**1. Get the code**, in the folder where you keep your Docker projects:

```bash
sudo git clone https://github.com/<owner>/signal2web.git
```

```bash
cd signal2web
```

**2. Create the folders:**

```bash
sudo mkdir -p app-data signal-data secrets
```

**3. Create the master key.** This command refuses to replace a key that already exists:

```bash
sudo sh -c 'set -C; openssl rand -base64 32 > secrets/master.key'
```

**4. Give the folders to the users inside the containers**, and to nobody else. There is
no need to create these users on the machine itself. The part that connects to Signal has a
user of its own (ID 1000). On some systems that is also the first person who got an account
on the machine, who can then read `signal-data`.

```bash
sudo chown -R 10001:10001 app-data secrets
```

```bash
sudo chown -R 1000:1000 signal-data
```

```bash
sudo chmod 700 app-data signal-data secrets
```

```bash
sudo chmod 400 secrets/master.key
```

**5. Create your settings**, then edit `.env`. `ORIGIN` must be the exact HTTPS address
that users will open; passkeys are tied to it, so changing it later makes every
existing passkey useless.

```bash
sudo cp .env.example .env
```

```bash
sudo chmod 600 .env
```

Check that nobody else can read your settings and the master key:

```bash
sudo ls -l .env secrets/master.key
```

The lines have to start with `-rw-------` and `-r--------`, without a `+` behind it. A `+` means
that the folder passes on access rules of its own, as some NAS systems do. Running `chmod` again
on that file removes them.

**6. Start.** The first time takes several minutes, because the app is built on your machine:

```bash
sudo docker compose up -d --build --wait
```

**7. Set up [HTTPS](#https-and-your-proxy)**, because passkeys do not work without it.

**8. Create the first administrator.** This prints a link that works once, for three days:

```bash
sudo docker compose exec app node src/cli/create-invite.ts admin
```

Administrators invite everyone else from the **Users** page.

**9. Copy the master key** to a safe place, such as a password manager:

```bash
sudo cat secrets/master.key
```

It encrypts data that the server itself needs, such as which Signal account belongs to whom.
It cannot open messages; only each user can do that. The app does not start without the key
that belongs to its database, so a backup is useless if you lose it. Keep it **apart from the
backups**: together they reveal the accounts.

## HTTPS and your proxy

The app listens only on the machine itself, at `http://127.0.0.1:3000`. Put something in
front of it that handles HTTPS. Do not open the app's own port to the network. There are two
common ways:

- **A reverse proxy** on the same machine, such as the one built into many NAS systems, or
  nginx or Caddy. Only this machine and the browser can read the traffic.
- **A tunnel or CDN** of another company, such as Cloudflare or a similar service. You do not
  have to open a port in your router. But if it handles HTTPS for you, it **can read and
  change everything that passes**: see the
  [threat model](docs/threat-model.md#a-tls-terminating-proxy-or-cdn) for what that means.

Whatever you use, it must:

- pass on the `Origin` and `Host` headers, and add the visitor's address to `X-Forwarded-For`
- **never cache** private content: respect the `Cache-Control` headers of the app, and switch
  off rules such as "cache everything"
- never change pages: switch off options that rewrite HTML or add scripts, because the app's
  security policy blocks those, which breaks pages
- allow requests of 100 MB, for sending files
- not hold back `/api/events`, which stays open to show new messages at once. In nginx, that
  takes `proxy_buffering off`

An extra sign-in page of the proxy in front of the app is possible, and makes attacks from the
internet harder. Notifications keep working behind it.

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

## Linking Signal

Every user links their own account, on the page with their chats:

1. Choose **Link Signal account**, and scan the QR code with Signal on your phone, under
   **Settings** and **Linked devices**.
2. Signal2Web sends a code to your own **Note to Self**. Enter it on the page. This
   proves that the scanned account is yours.

One person at a time can link. If someone just stopped halfway, wait a few minutes.
Whoever starts five times without finishing has to wait for up to an hour.

- **Unknown contact?** Right after linking, collecting all names from Signal can take a few
  minutes. They appear by themselves.
- **No new messages?** If the device is gone from your phone's list, choose **Link again**
  in the settings. Your stored messages stay. Signal removes linked devices that have
  not been used for about a month, for example because the server was off.
- **“Signal cannot be reached” all the time?** See [below](#when-signal-cannot-be-reached).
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

### When Signal cannot be reached

Check whether the app can reach the `signal` service. This should answer `204`:

```bash
sudo docker compose exec -T app node -e "fetch('http://signal:8080/v1/health').then((r) => console.log(r.status), (e) => console.log(e.cause?.code))"
```

`UND_ERR_CONNECT_TIMEOUT` can mean that a firewall on the server blocks the network between them.
Docker chooses addresses when it creates a network, and with many networks it can move from
`172.16.0.0/12` to `192.168.0.0/16`. Prevent that with fixed addresses, in a range that your
firewall allows and that nothing else uses. Put this in `compose.override.yaml`, which updates
leave alone:

```yaml
networks:
  default:
    ipam: { config: [{ subnet: 172.16.240.0/24 }] }
  signal-api:
    ipam: { config: [{ subnet: 172.16.241.0/24 }] }
  signal-internet:
    ipam: { config: [{ subnet: 172.16.242.0/24 }] }
```

Then create the networks again. Your messages and the link with Signal stay:

```bash
sudo docker compose down
```

```bash
sudo docker compose up -d --wait
```

## Photos of contacts and groups

Chats, and messages in groups, show the photo that somebody has set in Signal. Without one, or
if you may not see it in Signal, you see the initials of the name.

- **A new photo can take some hours to appear.** Signal profiles are refreshed a few times a day.
  Reload the page to see it.
- **Pictures from the address book of your phone** are not used.
- **The photo of a group** can be missing at first. It comes when the group changes, or after you
  send a message to it.

## Delivered and read

A mark next to the time of your own messages shows how far each one got:

- **One check:** sent.
- **Two checks:** delivered to at least one person.
- **Two checks on a filled background:** read by at least one person. In a group, the numbers say how
  many people read it, out of those who received it.

Choose the mark to see who it was, and when.

- **Read receipts are optional in Signal.** You see that somebody read your message only if they have
  turned on **Settings > Privacy > Read receipts**. Otherwise it stays at “delivered”.
- **Messages from before this was possible** have no mark, and neither do imported messages.

The server keeps who it was and when encrypted, so only you can read it. It can see how many people
received and read each message.

## Importing older messages

Signal can export your chats to a folder, and Signal2Web can import that folder. This needs a
recent version of Signal, and a browser on a computer.

1. In Signal, open **Settings**, **Chats** and **Export chat history**. Your phone usually has
   the longest history. Include media if you want your photos and files.
2. If you exported on your phone, copy the whole folder to your computer. Its name starts with
   `signal-export`.
3. In Signal2Web, open **Settings** and **Import an export from Signal**, and choose the folder.
4. Choose the chats, and keep the page open until the import is finished.
5. **Delete the export everywhere.** It is not encrypted, so anyone who gets it can read
   everything. Also empty the trash.

Your browser reads the export and encrypts every message and file with your key. The server
never sees their content.

- **Interrupted?** Import the same export again. What is there already is skipped.
- **Imported without media before?** Make a new export with media, and import that. Your messages
  stay as they are, and get the photos and files that they miss. If the page asks which group a chat
  is, choose the same one as before.
- **Groups** are recognised by their name, because an export does not say more. If that is not
  certain, the page asks which group it is. You can only read chats of groups that you left.
- **Not included** are disappearing messages, and files that Signal had not downloaded.
- **Many photos** take hours, and room on your disk and in your backups. They count towards
  `STORAGE_PER_USER_GB`. When that is full, messages are still imported, but without files.

## Chats from WhatsApp

On the **WhatsApp** page, you can keep chats that you exported from WhatsApp, read them and search
in them. They stay apart from your chats in Signal, you cannot reply, and you do not need to have
linked Signal. Signal2Web has no connection to WhatsApp.

1. On your phone, open the chat in WhatsApp, tap the name at the top, and scroll down to **Export
   chat** (in Dutch: **Exporteer chat**). Choose whether photos and files come along.
2. Save the ZIP file, for example in **Files** on an iPhone.
3. In Signal2Web, open **WhatsApp**, and choose the ZIP file. You can choose several at once.
4. Check the name of the chat, and say which name is yours. Keep the page open until it is ready.
5. **Delete the ZIP file everywhere.** It is not encrypted. Also empty the trash.

Your browser reads the ZIP file and encrypts everything with your key. The server cannot read it,
and other users cannot see it. When you open a chat, your browser fetches its text and searches
in that. Photos and files come only when they are on the screen.

The button **Media, files and links** in an open chat shows everything that was shared in it, by month.
Voice messages are with the files. What WhatsApp left out of the export is not there.

- **A newer export** of the same chat can replace the old one. WhatsApp leaves out the oldest
  messages of a long chat, so the page warns you if replacing would cost you messages or photos.
- **One chat at a time** is all that WhatsApp exports. It refuses for chats in which somebody
  has turned on advanced chat privacy.
- **An export contains less than the chat:** no reactions, and not which message a reply belongs to.
- **Made for an iPhone in Dutch.** Exports from Android phones and in other languages have another
  form. Most of those work too, but look at the dates before you delete the ZIP file.
- **Photos and files** count towards `STORAGE_PER_USER_GB`, and are part of your backups. While
  a chat is being replaced, there has to be room for both.

Unlinking Signal does not delete these chats. A reset of your account by an administrator does.

## Passkeys that unlock messages

One passkey can both sign you in and unlock your messages, but only if the place where it is kept
supports the PRF extension of passkeys. Some password managers do not. Such a passkey still signs
you in, and your passphrase unlocks your messages.

To avoid typing the passphrase, add a second passkey under **Settings > Passkeys** with **Add on
this device**. The list shows which passkeys only sign you in.

## A PIN on your own devices

Messages lock whenever the page closes. On a device of your own, a PIN of 4 to 12 digits is a
quicker way to unlock them: **Settings > PIN on your own devices > Set a PIN for this device**.

- **It works in that browser only,** and you still sign in with your passkey when your session
  has ended.
- **Five wrong attempts in a row** remove the PIN. Unlock with your passkey, passphrase or
  recovery code, and set a new one.
- **Lost a device?** Remove its PIN in the settings on another device, and sign it out there too.
- **Clearing the data of the browser** also removes the PIN. Safari does that by itself for sites
  that you have not used for a while, unless the site is on the Home Screen.

## Notifications

Everyone can turn on notifications in the settings, for each browser separately. They only say
"New message", and also arrive while the page is closed. A message that you read within a few
seconds gives no notification.

- **iPhone and iPad:** first add the site to the Home Screen with the Share button, and open it
  from there.
- **No pop-up?** Choose **Send a test notification** in the settings. It says whether the test
  arrived in your browser. If it did, your computer or phone holds it back.
- **They end with the session:** when you sign out, or when you have not opened the app for
  seven days. After signing in again in the same browser, they come back by themselves.
- **The maker of the browser delivers them.** Google, Mozilla, Apple or Microsoft can see when
  you get a message and from which server, but not from whom or what it says.

The app needs access to the internet for this, but nothing has to reach it from outside.

## Updates

Update regularly: new versions also contain security fixes for the parts that others make.
First make a [backup](#backup-and-restore). Then get the new version and start it:

```bash
sudo git pull
```

```bash
sudo docker compose up -d --build --wait
```

Your data is adapted automatically, and everyone stays signed in. Open pages have to be
reloaded. Old images stay behind; this removes all images that no container uses, also those
of your other projects:

```bash
sudo docker image prune -a
```

**Going back** to an older version works only together with a backup from that time, because an
older version refuses newer data. Get the older code with `sudo git checkout <commit>`, and
restore the backup.

**From an early version:** `secrets` is new since phase 2, and `signal-data` since phase 5.
Create what is missing with steps 2 to 4 of the [setup](#setup) before you start the new
version.

## Backup and restore

A backup contains all accounts and messages, the keys of the linked Signal devices, and your
settings. It does **not** contain the master key, which you should have copied during the setup.

> **Protect your backups like the server itself.** Stored messages are encrypted, but the keys of
> the linked devices in `signal-data` are not. Whoever has them can read new messages and send
> as your users. Choose an encrypted folder or drive.
>
> **Before a backup leaves the machine**, for example to a cloud service or a drive at another
> place, it has to be encrypted with a password that only you know. Many backup programs have
> an option for this, often called client-side encryption. Never put the master key in the
> same place.

Make a backup in a folder that already exists. Everything stops for a moment, and messages that
arrive meanwhile wait at Signal:

```bash
sudo ./scripts/backup.sh /path/to/backups
```

To do this automatically, let the task scheduler of your machine run this as root, for example
every night. With a number, only the newest backups are kept:

```bash
/path/to/signal2web/scripts/backup.sh /path/to/backups 14
```

Deleted and disappeared messages remain in older backups, until those are removed too. This also
goes for snapshots of your file system. Copy the backups to another device now and then, because a
backup on the same disk does not help when that disk fails.

### Restoring

On a new machine, first follow steps 1 to 4 of the [setup](#setup), but put your copy of the
master key in `secrets/master.key` instead of creating a new one. Then:

```bash
sudo ./scripts/restore.sh /path/to/backups/signal2web-2030-01-31-030000.tar
```

This also starts the app. The data that was there is not deleted, but moved to a folder whose name
starts with `before-restored`. Delete that folder once everything works.

Afterwards:

- **Look at the Users page.** Accounts, sessions and passkeys are as they were at the time of the
  backup, so what was removed since then is back.
- **Check that messages arrive.** Signal does not expect a device to go back in time. If new
  messages stay away or cannot be read, choose **Link again** in the settings.
- **Messages from after the backup** are not on the server any more. They are still on your
  phone.
- **Never run two copies** with the same data: they would get in each other's way at Signal.

## Losing access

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

Installing, backing up and restoring have a test too. It needs root and Docker, on a machine
where Signal2Web is not running:

```bash
sudo tests/operations/backup-and-restore.sh
```

Without `SIGNAL_API_URL`, the app is a demo server with invented people and messages. That
is also how `npm run dev` works.

Functions have at most 20 lines. ESLint enforces this, and it cannot be switched
off in a file. Comments explain why, not what. Never commit real phone numbers,
messages, addresses or secrets; use made-up data.

The fonts Bricolage Grotesque and Newsreader, used by the style "Field guide", have the
[SIL Open Font License](src/styles/fonts/).
