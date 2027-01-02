/**
 * Each entry moves the database one version forward and runs exactly once.
 * Never edit an entry that has been released; add a new one instead.
 */
export const migrations: readonly string[] = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    is_admin INTEGER NOT NULL CHECK (is_admin IN (0, 1)),
    is_disabled INTEGER NOT NULL DEFAULT 0 CHECK (is_disabled IN (0, 1)),
    -- Empty after an administrator reset, until the user enrols again.
    public_key BLOB,
    recovery_verifier_hash BLOB UNIQUE,
    created_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE passkeys (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    public_key BLOB NOT NULL,
    counter INTEGER NOT NULL,
    transports TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_used_at INTEGER
  ) STRICT;
  CREATE INDEX passkeys_by_user ON passkeys (user_id);

  -- Copies of a user's private key, each locked with a different secret that
  -- the server never sees.
  CREATE TABLE key_wraps (
    user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    method TEXT NOT NULL CHECK (method IN ('passkey', 'passphrase', 'recovery')),
    passkey_id TEXT REFERENCES passkeys (id) ON DELETE CASCADE,
    salt BLOB,
    ciphertext BLOB NOT NULL,
    CHECK ((method = 'passkey') = (passkey_id IS NOT NULL)),
    CHECK ((method = 'passphrase') = (salt IS NOT NULL))
  ) STRICT;
  CREATE UNIQUE INDEX one_wrap_per_method ON key_wraps (user_id, method, ifnull(passkey_id, ''));

  CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    token_hash BLOB NOT NULL UNIQUE,
    user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- Removing a passkey also ends the sessions that were opened with it.
    passkey_id TEXT NOT NULL REFERENCES passkeys (id) ON DELETE CASCADE,
    device TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    authenticated_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX sessions_by_user ON sessions (user_id);

  CREATE TABLE invites (
    id TEXT PRIMARY KEY,
    token_hash BLOB NOT NULL UNIQUE,
    kind TEXT NOT NULL CHECK (kind IN ('signup', 'reset')),
    -- For a signup this is the ID the new user will get.
    user_id TEXT NOT NULL,
    is_admin INTEGER NOT NULL CHECK (is_admin IN (0, 1)),
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  ) STRICT;

  -- No foreign keys: the trail must survive the removal of a user.
  CREATE TABLE audit_events (
    id INTEGER PRIMARY KEY,
    happened_at INTEGER NOT NULL,
    event TEXT NOT NULL,
    actor_id TEXT,
    subject_id TEXT,
    client_address TEXT
  ) STRICT;
  CREATE INDEX audit_events_by_time ON audit_events (happened_at);
  `,
  `
  -- Notices a master key that does not belong to this database.
  CREATE TABLE master_key_check (fingerprint BLOB NOT NULL) STRICT;

  CREATE TABLE signal_accounts (
    user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    encrypted_number BLOB NOT NULL,
    -- Unique, so one Signal account can never belong to two users.
    number_fingerprint BLOB NOT NULL UNIQUE,
    linked_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE chats (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES signal_accounts (user_id) ON DELETE CASCADE,
    address_fingerprint BLOB NOT NULL,
    sealed BLOB NOT NULL,
    last_message_at INTEGER NOT NULL,
    UNIQUE (user_id, address_fingerprint),
    -- Lets other tables refer to a chat together with its owner.
    UNIQUE (id, user_id)
  ) STRICT;
  CREATE INDEX chats_by_activity ON chats (user_id, last_message_at DESC);

  -- The owner is part of every reference below. The database itself therefore
  -- refuses a message in somebody else's chat, even if the code has a bug.
  CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    chat_id TEXT NOT NULL,
    message_fingerprint BLOB NOT NULL,
    sent_at INTEGER NOT NULL,
    sealed BLOB NOT NULL,
    UNIQUE (user_id, message_fingerprint),
    UNIQUE (id, user_id),
    FOREIGN KEY (chat_id, user_id) REFERENCES chats (id, user_id) ON DELETE CASCADE
  ) STRICT;
  CREATE INDEX messages_by_time ON messages (chat_id, sent_at DESC, id DESC);

  CREATE TABLE attachments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    message_id TEXT NOT NULL,
    size INTEGER NOT NULL,
    FOREIGN KEY (message_id, user_id) REFERENCES messages (id, user_id) ON DELETE CASCADE
  ) STRICT;
  CREATE INDEX attachments_by_user ON attachments (user_id);
  CREATE INDEX attachments_by_message ON attachments (message_id);
  `,
  `
  -- Until now only invented demo chats existed. Removing them allows a better format
  -- for stored messages without having to support the old one forever.
  DELETE FROM signal_accounts;

  -- Messages up to this time count as read.
  ALTER TABLE chats ADD COLUMN read_until INTEGER NOT NULL DEFAULT 0;

  -- For going through all chats at once, which searching does.
  CREATE INDEX messages_by_user ON messages (user_id, sent_at DESC, id DESC);

  CREATE TABLE reactions (
    message_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    author_fingerprint BLOB NOT NULL,
    sealed BLOB NOT NULL,
    -- One reaction per person: a new one replaces the previous one.
    PRIMARY KEY (message_id, author_fingerprint),
    FOREIGN KEY (message_id, user_id) REFERENCES messages (id, user_id) ON DELETE CASCADE
  ) STRICT;

  -- Encrypted files waiting to be sent with a message.
  CREATE TABLE uploads (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES signal_accounts (user_id) ON DELETE CASCADE,
    size INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX uploads_by_user ON uploads (user_id);
  `,
  `
  ALTER TABLE chats ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0;
  -- The current timer for disappearing messages, in seconds.
  ALTER TABLE chats ADD COLUMN expires_in INTEGER;

  ALTER TABLE messages ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE messages ADD COLUMN expires_in INTEGER;
  -- Empty until the timer starts, which is when the message is sent or read.
  ALTER TABLE messages ADD COLUMN expires_at INTEGER;
  CREATE INDEX messages_by_expiry ON messages (expires_at) WHERE expires_at IS NOT NULL;
  CREATE INDEX archived_messages ON messages (user_id, sent_at DESC, id DESC)
    WHERE is_archived = 1;
  `,
  `
  -- An account is known by Signal's permanent ID, which is not always a phone number.
  ALTER TABLE signal_accounts RENAME COLUMN encrypted_number TO encrypted_account_id;
  ALTER TABLE signal_accounts RENAME COLUMN number_fingerprint TO account_fingerprint;

  -- The encryption key of this contact changed, and the user has not accepted that yet.
  ALTER TABLE chats ADD COLUMN has_new_identity INTEGER NOT NULL DEFAULT 0;

  -- The newest text of an edited message. The original stays sealed as it was.
  ALTER TABLE messages ADD COLUMN sealed_edit BLOB;

  -- Signal can also refer to an edited message by the time of an edit.
  CREATE TABLE message_edits (
    user_id TEXT NOT NULL,
    edit_fingerprint BLOB NOT NULL,
    message_id TEXT NOT NULL,
    PRIMARY KEY (user_id, edit_fingerprint),
    FOREIGN KEY (message_id, user_id) REFERENCES messages (id, user_id) ON DELETE CASCADE
  ) STRICT;
  CREATE INDEX message_edits_by_message ON message_edits (message_id);
  `,
  `
  -- Identifies this server to push services. The private part needs the master key.
  CREATE TABLE push_key (
    public_key TEXT NOT NULL,
    encrypted_private_key BLOB NOT NULL
  ) STRICT;

  -- Ends together with the session, so signing out also stops the notifications.
  CREATE TABLE push_subscriptions (
    session_id TEXT PRIMARY KEY REFERENCES sessions (id) ON DELETE CASCADE,
    endpoint_fingerprint BLOB NOT NULL UNIQUE,
    encrypted_endpoint BLOB NOT NULL
  ) STRICT;
  `,
  `
  ALTER TABLE chats ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0;
  `,
  `
  -- With the owner included, this is what SQLite chooses for a page of one chat, and for
  -- finding the messages of a deleted chat. Before, it went through the messages of all chats.
  DROP INDEX messages_by_time;
  CREATE INDEX messages_by_chat ON messages (chat_id, user_id, sent_at DESC, id DESC);

  -- Disappearing messages whose timer has not started. There are few of them, and the app
  -- looks for them whenever a chat is read.
  CREATE INDEX messages_waiting ON messages (chat_id, sent_at)
    WHERE expires_in IS NOT NULL AND expires_at IS NULL;
  `,
  `
  -- A user's private key, locked with a PIN and a key that never leaves one browser.
  CREATE TABLE device_pins (
    id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    device TEXT NOT NULL,
    verifier_hash BLOB NOT NULL,
    ciphertext BLOB NOT NULL,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    last_used_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, id)
  ) STRICT;
  `,
  `
  -- Exported chats from WhatsApp, separate from everything that belongs to Signal. Without
  -- sealed details, the browser is still adding the chat.
  CREATE TABLE whatsapp_chats (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    sealed BLOB,
    touched_at INTEGER NOT NULL,
    UNIQUE (id, user_id)
  ) STRICT;
  CREATE INDEX whatsapp_chats_by_user ON whatsapp_chats (user_id);

  CREATE TABLE whatsapp_files (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    chat_id TEXT NOT NULL,
    size INTEGER NOT NULL,
    FOREIGN KEY (chat_id, user_id) REFERENCES whatsapp_chats (id, user_id) ON DELETE CASCADE
  ) STRICT;
  CREATE INDEX whatsapp_files_by_chat ON whatsapp_files (user_id, chat_id);
  `,
  `
  -- How many people received and read a message of the user. Empty when that is unknown: for
  -- messages of others, and for those from before the app kept track of it.
  ALTER TABLE messages ADD COLUMN received_by INTEGER;
  ALTER TABLE messages ADD COLUMN read_by INTEGER NOT NULL DEFAULT 0;

  CREATE TABLE receipts (
    message_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    person_fingerprint BLOB NOT NULL,
    -- Zero for somebody who received the message, and did not read it yet.
    is_read INTEGER NOT NULL,
    -- Who it was, and when.
    sealed BLOB NOT NULL,
    PRIMARY KEY (message_id, person_fingerprint),
    FOREIGN KEY (message_id, user_id) REFERENCES messages (id, user_id) ON DELETE CASCADE
  ) STRICT;
  `
];
