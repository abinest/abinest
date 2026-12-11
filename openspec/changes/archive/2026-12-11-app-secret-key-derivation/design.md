# Design

## Context

See proposal.md for the motivation. Today:

- `JWT_ACCESS_SECRET` is read through `AppConfigService.jwtAccessSecret`. Three call sites use it:
  - `csrf.ts` signs `nonce.HMAC(secret, nonce)`.
  - `search-cursor.ts` signs `payload.HMAC(secret, payload)`.
  - `email-code.ts` derives an ad hoc key with `HMAC(secret, "email-code")` and stores `HMAC(key, userId:purpose:code)` in `email_codes.codeHash`.
- `SettingsCipher` derives an AES-256-GCM key from the optional `SETTINGS_ENCRYPTION_KEY` with `hkdfSync("sha256", raw, empty salt, "abinest/system-settings/v1", 32)`. It tags each value with `kid`, the first 8 hex characters of `sha256(key)`. It reads a value under another `kid` as `unreadable`.
- About 30 API spec files mock `AppConfigService` as a plain object with `jwtAccessSecret`.

## Goals / Non-Goals

**Goals:**
- No code path can sign, hash or encrypt with the raw `APP_SECRET`.
- Each purpose's derivation label is defined in one place.
- Existing value formats (CSRF cookie, cursor, code hash, encrypted secret envelope) stay the same; only their keys change.

**Non-Goals:**
- Accepting previous secrets during rotation (`APP_SECRET_PREVIOUS`). The `kid` in the settings envelope leaves room for it later.
- Binding the CSRF token to the session, adding AAD to settings ciphertexts, or using envelope encryption or a KMS.
- Automatic generation of `APP_SECRET`.

## Decisions

### Derivation through `AppConfigService.deriveKey(purpose)`

```ts
type SecretPurpose = "csrf" | "search-cursor" | "email-code" | "system-settings";
deriveKey(purpose: SecretPurpose): Buffer
```

- A pure function in `src/config/` derives the key: HKDF-SHA256 over `APP_SECRET`, an empty salt, info `abinest/<purpose>/v1`, 32 bytes.
- `AppConfigService.deriveKey` memoizes the result per purpose. The service exposes no getter for `APP_SECRET`.
- Tests that do not use Nest DI build their mock from the same pure function.
- `csrf.ts`, `search-cursor.ts` and `email-code.ts` take `key: Buffer` instead of `secret: string`.
- `email-code.ts` drops its inner `HMAC(secret, "email-code")` step, because the derived key replaces it.

Alternatives considered:
- **A `sign(purpose, data)` method on the config service.** It would hide the key, but `SettingsCipher` needs a raw AES key and the three HMAC helpers already exist. It adds a layer for no gain.
- **Keeping the raw secret readable for later callers.** Rejected: an unlabelled use is exactly the defect being removed.

The `system-settings` info stays `abinest/system-settings/v1`. Only its input changes from `SETTINGS_ENCRYPTION_KEY` to `APP_SECRET`. Changing an info label invalidates every value made under that purpose. Treat the labels as part of the stored format.

### HKDF with an empty salt

`APP_SECRET` is required to be random (the example files say how to generate it) and at least 32 characters long. HKDF is the standard KDF for high-entropy input and is already used by `SettingsCipher` and `node:crypto`.
- **Salt:** RFC 5869 allows an empty salt, and a fixed salt adds nothing here.
- **Slow KDF:** a slow KDF (argon2, scrypt) would only delay brute force of a weak secret. The defence is entropy, enforced by the empty example value.

### `SETTINGS_ENCRYPTION_KEY` merged into `APP_SECRET`

The user chose one secret over two. Separate keys were considered and rejected.

Consequences:
- Secret settings can always be saved. `SettingsCipher.writable`, `secretsWritable`, `SETTINGS_SECRET_KEY_MISSING` and the panel's disabled state are removed.
- Changing `APP_SECRET` makes the SMTP password and the registry token `unreadable` until re-entered. Mail stops until then. The docs must say so.

### Key derivation flow

```mermaid
flowchart LR
  ENV["APP_SECRET (env, min 32)"] --> SCHEMA["env.schema.ts validation"]
  SCHEMA --> CFG["AppConfigService.deriveKey(purpose)\nHKDF-SHA256, info abinest/purpose/v1"]
  CFG -->|csrf| CSRF["csrf.ts\nnonce.HMAC(key, nonce)"]
  CFG -->|search-cursor| CUR["search-cursor.ts\npayload.HMAC(key, payload)"]
  CFG -->|email-code| CODE["email-code.ts\nHMAC(key, userId:purpose:code)"]
  CFG -->|system-settings| CIPH["SettingsCipher\nAES-256-GCM, kid = sha256(key)[0..8]"]
  CSRF --> CTRL["AuthController sets cookie"]
  CSRF --> GUARD["CsrfGuard verifies pair"]
  CUR --> SEARCH["SearchService encode/decode"]
  CODE --> DB1[("email_codes.codeHash")]
  CIPH --> DB2[("system_settings JSON $enc")]
```

### Contracts and panel

- `SystemSettingsResponse` drops `secretsWritable` and `ErrorCode` drops `SETTINGS_SECRET_KEY_MISSING`. Both shipped only on `main`, so 0.1 clients are unaffected.
- `SecretField.vue` loses the `writable` prop and the `keyMissing` note. The tabs and `SystemSettingsView.vue` stop passing it.
- The `en` and `tr` locales lose `systemSettings.secret.keyMissing` and `errors.SETTINGS_SECRET_KEY_MISSING`. The `unreadable` state and its text stay.

## Risks / Trade-offs

- [A self-hoster upgrades without renaming the variable] → The API refuses to start, Compose and Swarm stop at `${APP_SECRET:?}`, and the "Upgrading to 0.2" page lists the rename.
- [Open tabs hold CSRF cookies signed with the old key] → Their writes fail with 403 until a reload. The panel fetches a new cookie on boot. This is documented in the upgrade notes; no retry logic is added.
- [Pending email codes fail after the upgrade] → They live at most 15 minutes, and users can request a new one.
- [Changing `APP_SECRET` stops mail until the SMTP password is re-entered] → Documented on the environment variable and system settings pages. Sessions survive, so an admin can sign in and re-enter it.
- [A weak `APP_SECRET` can be brute-forced offline from a public CSRF cookie, and now also exposes settings secrets] → The example files leave it empty, with a generation command, and the docs require a random value.
- [Local `.env` files and the cloud agent install script still set `JWT_ACCESS_SECRET`] → Listed in the PR description. These files are outside the repository and are updated by hand.

## Migration Plan

Self-hosters (documented in `abinest/docs` `self-hosting/upgrading.md`, "Upgrading to 0.2"):
1. Rename `JWT_ACCESS_SECRET` to `APP_SECRET` in `.env`. Keeping the value is fine, because every key is derived anew.
2. Remove `SETTINGS_ENCRYPTION_KEY` if it was set.
3. Download the new Compose or stack file and redeploy.
4. Reload open panel tabs. Enter the SMTP password and the registry token again if they were saved on a pre-release build.

No database migration. Rollback to an older image needs `JWT_ACCESS_SECRET`, and `SETTINGS_ENCRYPTION_KEY` if it was used, back in the environment. Secrets entered after the upgrade are unreadable to the older image.

## Manual verification

- Settings > Email and Settings > Plugins: the secret inputs are editable on a fresh instance and show no encryption key hint.
- A stored SMTP password shows "Set". After restarting the API with a different `APP_SECRET` it shows "Needs re-entry", and entering it again returns it to "Set".
- An open tab after an `APP_SECRET` change: a save fails until the page is reloaded and works afterwards.
