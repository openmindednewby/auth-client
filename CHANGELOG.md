# Changelog

## 4.10.0 (2026-12-13)

Native (React Native / Hermes) authorization-code sign-in. `buildAuthorizeUrl` builds the code + S256 URL on
the discovered `authorization_endpoint` (no provider path is assumed). `createNativePkce` draws the verifier
and a separate `state` from a `PkceCryptoProvider` (inject expo-crypto on Hermes; Web Crypto is the default)
and base64url-encodes without `btoa` or `Buffer`. `createNativeAuthorizeRequest` combines both.

## 4.6.0 (2026-11-17)

`/bff/me` and the sign-in calls send `roles` as a bare string when the user has one role. The user
`BffAuthClient` returns now always carries `roles` as a `string[]` (empty when absent). New exports:
`BffWireUser` (the wire shape, `roles` string or array) and the `BffUser` type moved to `bff/BffUser`.

## 4.5.0 (2026-09-29)

Failed state-changing BFF calls (`login`, `logout`, `register`, `forgot-password`, `reset-password`) now throw
`BffRequestError` carrying `status` and the body `errorCode` (e.g. `USER_EXISTS`, `TENANT_NAME_TAKEN`, 429,
`AUTO_LOGIN_FAILED`). The message text is unchanged. A register response without a user throws it with
`status: null` and the body `errorCode`. New exports: `BffRequestError`, `isBffRequestError`, `readBffErrorCode`.

## 4.4.0 (2026-08-09)

Additive release: **multiple published demo accounts**. `BffLoginConfig.demo`
grows an optional `publishedAccounts` list so a BFF (running Bff.AspNetCore
1.17.0+) can advertise more than one demo persona. Purely additive — a legacy
single-pair wire parses exactly as before.

### Added

- **`DemoCredentials.publishedAccounts?: DemoAccount[]`** — the full list of
  published demo accounts, in order, when the BFF advertises them. Absent
  (`undefined`) for an older BFF that omits the wire field.
- **`DemoAccount`** (`{ label, username, password }`) — exported type. Nested on
  the wire under `demo.publishedAccounts[]` with plain `label`/`username`/
  `password` names. `label` may be `''` (e.g. the entry synthesised from a
  legacy single pair).

### Parsing — fail closed, backward-compatible by omission

`getLoginConfig` reads `publishedAccounts` ONLY when it is a non-empty array;
each entry is kept only when it has a non-empty `username` AND `password`
(half-filled entries are dropped, `label` defaults to `''`). An absent, empty,
or all-invalid list leaves `demo` as the bare `{ username, password }` pair — so
`demo.publishedAccounts === undefined` for every existing single-account BFF and
those consumers are unchanged. `username` / `password` continue to equal the
first account.

## 4.2.0 (2026-07-17)

Additive release surfacing **published demo credentials** on `BffLoginConfig`, so
the one hook that already fetches `GET /bff/config` also carries the demo pair —
no app hand-rolls a second fetch for it. Purely additive: every 4.1.x export is
unchanged, and a BFF that serves no `demo` block yields `config.demo === null`.

### Added

- **`BffLoginConfig.demo: DemoCredentials | null`** — the published demo account
  a deployment advertises (for the auth-web `<DemoCredentialsHint>` one-tap
  sign-in), or `null` when none is configured.
- **`DemoCredentials`** (`{ username, password }`) — exported type. The wire
  spells the fields `demo.publishedUsername` / `demo.publishedPassword`;
  `getLoginConfig` maps them onto `username` / `password` so the auth-web demo
  hooks consume the shape directly.

### Parsing — fail closed on the client too

`getLoginConfig` surfaces `demo` ONLY when the block is an object AND both
`publishedUsername` and `publishedPassword` are present non-empty strings. A
missing block, a partial block (username only), a blank field, or a non-object
`demo` all resolve to `null` — never a half-filled object. The safe fallback
(non-record body / non-2xx / network error) carries `demo: null`.

## 4.1.0 (2026-07-14)

### 🔴 Security — `logout()` left the user signed in at the IdP (SEC-2)

`BffAuthClient.logout()` cleared the BFF's session cookie and stopped there. But the identity
provider keeps its **own** httpOnly session cookie in the **browser**, on its own origin — and
the BFF cannot touch it (its end-session call is a back-channel POST, which carries no browser
cookie and therefore cannot clear one). So the user *looked* signed out while the IdP still
considered them signed in, and the next trip through the authorize endpoint **silently
re-authenticated them**.

Verified live on `aml-v2`: after sign-out, `/bff/me` returned **401** — yet a fresh authorize
landed straight back on the app with `/bff/me` → **200, `roles: admin`**, with **no credentials
re-entered**. The same was reproduced against Keycloak using a cookie jar holding *only* IdP
cookies and no app cookie.

**Fix.** `logout()` now reads `idpLogoutUrl` from the `POST /bff/logout` response and, when
present, performs a **top-level navigation** (`window.location.assign`) to the IdP's logout
endpoint — the only thing that can end an IdP browser session, because only a navigation sends
the browser's IdP cookie along. A `fetch` here would repeat the original mistake exactly.

Requires `Bff.AspNetCore` >= 1.9.0 to emit `idpLogoutUrl`.

### Changed (non-breaking)

- `logout()` returns `Promise<string | null>` (was `Promise<void>`) — the IdP logout URL, or
  `null` when none applies. Existing `await client.logout()` callers need no change, and
  `@dloizides/auth-web`'s `useBffAuth` picks the behaviour up transitively.
- `logout({ redirect: false })` skips the navigation and returns the URL instead, for tests and
  for callers that must run teardown first. **If you pass it, you own navigating** — dropping
  the URL reintroduces the bug.
- No navigation occurs for ROPC / OTP / device-PIN sessions (the BFF returns `null` — those
  never sent the browser to the IdP), nor against an older BFF that omits the field. Both
  degrade to exactly the previous behaviour.

## 4.0.0 (2026-07-10)

**No API change — an accidental major.** `4.0.0` was published to npm from a stray
`-Bump major` run; its published type declarations are BYTE-IDENTICAL to `3.4.1`
(verified by diffing the packed `dist/index.d.ts` of both versions: 0 lines of
difference). There are no breaking changes and **no migration is required** —
consumers may move from `^3.4.x` to `^4.0.0` with zero code changes.

Recorded here so the version is not mistaken for a real breaking release, and to
reconcile the repo (which sat at 3.4.1) with the registry (which serves 4.0.0).

### Changed

- Version only. No source, behaviour, or type changes vs 3.4.1.

## 3.3.0 (2026-06-02)

Additive release for unified-login Increment 3 — device-bound PIN unlock +
`/bff/config`. Extracts kefi-web's proven device-PIN client (the "second use"),
giving `@dloizides/auth-web` 1.4.0 a shared same-origin client with
**discriminated** results. The published `login` / `pinLogin` throw an opaque
error on any non-2xx, collapsing 401 (wrong PIN) and 429 (locked / rate-limited);
the new device-PIN methods never throw and route on a discriminated `status`
instead. No breaking changes.

### Added

- `BffAuthClient.getLoginConfig()` → `GET /bff/config`. Returns the advertised
  login methods (lowercase, de-duplicated), `registrationEnabled`, and the
  optional per-device state (`rememberedUsername`, `hasPin`, `pinDigits`,
  `preferredMethod`). NEVER throws — on a non-2xx, a network error, or a
  malformed body it returns a safe fallback (`['password']`, registration off,
  empty device-state). Unauthenticated, no CSRF (GET).
- `BffAuthClient.enrollDevicePin({ pin, digits })` → `POST /bff/pin/enroll`.
  Discriminated `DevicePinEnrollResult`: `success` (200), `unauthorized` (401),
  `forbidden` (403, PIN-established session), `invalidPin` (400), `error`
  (anything else / network). Never throws.
- `BffAuthClient.unlockWithDevicePin({ pin })` → `POST /bff/pin/unlock`.
  Discriminated `DevicePinUnlockResult`: `success` + `user` (200), `invalid`
  (401), `locked` (429 **with** a JSON body — device lockout), `rateLimited`
  (429 with an **empty** body — per-IP limiter), `error` (anything else /
  malformed 200 / network). Both 429 variants carry the parsed `Retry-After`
  seconds (`null` when absent / unparseable). Never throws. Distinguishing
  `locked` vs `rateLimited` lets UIs poll through rate limits but show lockout
  copy.
- `BffAuthClient.disableDevicePin()` → `POST /bff/pin/disable`. `true` on a 2xx,
  `false` otherwise. Never throws.
- Types: `BffLoginConfig`, `BffDeviceState`, `BffDevicePinEnrollRequest`,
  `BffDevicePinUnlockRequest`, `DevicePinUnlockResult`, `DevicePinEnrollResult`.
- `HttpResponse.header?(name)` — an optional, case-insensitive response-header
  accessor (the bundled `createFetchHttpClient` always provides it). Needed to
  read `Retry-After` off the unlock `429`. Backward-compatible (optional).

## 3.2.0 (2026-05-22)

Additive release for Phase 3d of the unified-auth plan — event-scoped PIN
login. Extends `BffAuthClient` with the browser-facing PIN call so the new
`<PinForm>` in `@dloizides/auth-web` has a same-origin client. No breaking
changes.

### Added

- `BffAuthClient.pinLogin({ pin, eventExternalId })` → `POST /bff/pin/login`.
  The BFF runs the event-scoped PIN direct-grant against Keycloak server-side
  (the `(event, pin)` pair resolves to the staff member's KC account + their
  event-scoped role) and sets the httpOnly session cookie. Returns the
  sanitised `BffUser`, exactly like `login` / `verifyOtp`. Throws on a non-2xx
  (`401` for a bad / expired / locked-out PIN or an unknown event, `501` when
  PIN login is not an enabled method). Carries the `X-BFF-Csrf` header like
  every other state-changing call. No `username` / `password` ever leaves the
  browser.
- Type: `BffPinLoginRequest`.

## 3.1.0 (2026-05-22)

Additive release for Phase 2d of the unified-auth plan — email-OTP. Extends
`BffAuthClient` with the two browser-facing OTP calls so the new `<OtpForm>` in
`@dloizides/auth-web` has a same-origin client. No breaking changes.

### Added

- `BffAuthClient.requestOtp({ identifier })` → `POST /bff/otp/request`. The BFF
  proxies to TenantService, which emails a short-TTL code. The endpoint is
  anti-enumeration (a `200` is the normal path), so the method **returns** the
  relayed `{ success, expiresIn, code }` body — the UI uses `expiresIn` for a
  countdown. It still throws on a non-2xx (`501` OTP not enabled, `502` upstream
  down). Carries the `X-BFF-Csrf` header like every other state-changing call.
- `BffAuthClient.verifyOtp({ username, otp })` → `POST /bff/otp/verify`. The BFF
  runs the OTP direct-grant against Keycloak server-side and sets the httpOnly
  session cookie. Returns the sanitised `BffUser`, exactly like `login`. Throws
  on a non-2xx (e.g. `401` for a bad / expired code).
- Types: `BffOtpRequestRequest`, `BffOtpVerifyRequest`, `BffOtpRequestResult`.

## 3.0.0 (2026-05-19)

Major release for Phase 2 of the identity-hardening initiative. Adds the
shared `BffAuthClient` — the same-origin client for a per-app
**Backend-For-Frontend** (`bff-katalogos`, `bff-erevna`). The BFF terminates
authentication server-side: the browser holds only an opaque httpOnly session
cookie, never a token.

This is the **new recommended auth surface**. The major bump signals that
recommendation — it is **not** a breaking change: every v2.x export
(`AuthClient`, the direct-KC ROPC adapters, `useDirectKcAuth`, the OIDC
primitives, storage adapters, hooks) remains and is unchanged. BaseClient
still consumes the direct-KC path; it is removed in a later phase.

### Added

- `BffAuthClient` — same-origin client for a per-app BFF. Methods:
  `login({username,password})` → `POST /bff/login`; `logout()` →
  `POST /bff/logout`; `getCurrentUser()` → `GET /bff/me`; `register(...)`,
  `forgotPassword(...)`, `resetPassword(...)` → the matching `/bff/*`
  endpoints. Every call is a same-origin `fetch` with
  `credentials: 'include'`; state-changing calls carry the `X-BFF-Csrf: 1`
  header the `Bff.AspNetCore` anti-forgery middleware requires. Does **no
  token handling** — the BFF owns tokens, the browser owns only the cookie.
- Types: `BffAuthClientOptions`, `BffLoginRequest`, `BffRegisterRequest`,
  `BffForgotPasswordRequest`, `BffResetPasswordRequest`, `BffUser`.

## 2.1.0 (2026-05-17)

Additive release. Lays the groundwork for the "shrink identity service"
migration by extracting the OIDC primitives that three apps (BaseClient,
`apps/erevna-web`, `apps/katalogos-web`) had each duplicated in their own
`useKeycloakExchange.ts` files. No breaking changes — v2.0 callers continue
to work unchanged.

### Added

#### New `/oidc` sub-path entry

- `@dloizides/auth-client/oidc` — Pure OIDC primitives (no React, no hooks).
  Lets non-React consumers tree-shake the `AuthClient` class away entirely.

#### OIDC primitives (also re-exported from the main entry)

- `fetchDiscoveryDocument({ issuerUrl, http })` — Fetches
  `{issuer}/.well-known/openid-configuration` and caches the result per
  issuer URL for the lifetime of the process. Throws on non-2xx or invalid
  metadata. Cache cleared with `clearDiscoveryCache()` (test-only).
- `generateCodeVerifier(length?)` — RFC 7636-compliant PKCE verifier
  generator. Defaults to 64 chars; enforces the 43..128 band.
- `deriveCodeChallenge(verifier)` — `BASE64URL(SHA256(verifier))` via
  `crypto.subtle` (browser + Node 16+). Matches the RFC 7636 Appendix B
  test vector.
- `generatePkcePair(length?)` — Convenience: fresh verifier + matching S256
  challenge in one call.
- `exchangeAuthorizationCode({ http, baseUrl, realm, clientId, code,
  redirectUri, codeVerifier })` — POSTs `grant_type=authorization_code` to
  the realm's token endpoint. Returns a normalised `TokenResponse`.
- `refreshAccessToken({ http, baseUrl, realm, clientId, refreshToken })` —
  POSTs `grant_type=refresh_token`. Same return shape.

#### `AuthClient` v2.1 surface

- `useDirectKcAuth?: boolean` config flag. Default `false`. When `true`,
  apps can route their PKCE flow through the shared `exchangeAuthorizationCode`
  primitive instead of the proxied identity-api `/auth/login` flow. The
  flag is read-only at runtime via `AuthClient.isDirectMode()` so apps can
  render conditionally on whether they've opted in.
- `acceptDirectKcTokens(response)` — Persists a `TokenResponse` produced by
  the direct-KC flow into the configured storage, marks the inactivity
  tracker active, and fires `onTokenAcquired`. Use this from the app's
  `useKeycloakExchange.ts` hook after `exchangeAuthorizationCode()` resolves.
- `acceptDirectKcRefresh(response)` — Same as above but fires
  `onTokenRefreshed` instead. Use after `refreshAccessToken()` swaps.
- `onTokenAcquired?: (tokens) => void` collaborator — fires after any login
  path (OTP, password, direct-KC) successfully persists a fresh token
  bundle. For app-side analytics/logging only — NOT designed for BFF
  integration (Phase 2 designs that fresh).
- `onTokenRefreshed?: (tokens) => void` collaborator — fires after any
  refresh (interceptor or direct-KC) persists a fresh bundle.

### Notes

- The `useDirectKcAuth` flag is the dormant-path flip mechanism. After v2.1
  ships, apps still default to the proxied path. Per-app cutover (flipping
  the flag to `true`) happens in subsequent steps of the
  shrink-identity-to-tenant-service migration.
- The proxied `/auth/login`, `/auth/refresh`, `/auth/refresh-cookie` methods
  on `AuthApiClient` are unchanged — production apps still call them.

## 2.0.0 (2026-05-07)

Major release. Extends the realm-aware OIDC core into a single source of truth for every auth surface in the dloizides.com portfolio: web cookies, mobile secure storage, biometric gating, silent token refresh with single-flight, inactivity enforcement, password reset, and sessions management.

### Added

#### New entry points

- `@dloizides/auth-client/react` — React Query hooks. Imported separately so non-React consumers (or pure-utility usage) don't load `react` / `@tanstack/react-query`.

#### Storage adapters

- `CookieTokenStorage` — web adapter that pairs an in-memory access token with a backend-managed `__Host-refresh` httpOnly cookie. The adapter intentionally does NOT persist refresh material into JS-readable storage; refresh swaps go via `/auth/refresh-cookie` with `credentials: 'include'`.
- `SecureStoreTokenStorage` — mobile adapter for `expo-secure-store`. Splits tokens across four slots (`auth.access`, `auth.refresh`, `auth.id`, `auth.expiresAt`) so the OS can apply different ACLs per slot. Optional `requireAuthentication` triggers OS biometric prompts on read. Optional `biometricGate` adds an in-process biometric check before reads.

#### Biometric

- `BiometricGate` — wraps `expo-local-authentication`. Provides `isAvailable`, `prompt`, `setEnabled`, `unlock`, `hydrate`. Opt-in by default. After 3 consecutive `unlock()` failures, throws `locked out` so consumers force a re-login.

#### Refresh / inactivity

- `RefreshInterceptor` — single-flight refresh queue with pluggable `RefreshFn`. Concurrent 401s join the same in-flight refresh; on failure the storage clears and `sessionExpired` fires once. Decoupled from transport — works for both `/auth/refresh` (mobile) and `/auth/refresh-cookie` (web).
- `InactivityTracker` — persists `lastRefreshedAt` via a pluggable `InactivityStore` and decides whether the session has aged past `maxInactivityDays` (default 90).

#### Events

- `AuthEventEmitter` — tiny zero-dependency event emitter with `sessionExpired` event. Subscriptions return an unsubscribe function. Snapshot dispatch so listeners may unsubscribe mid-emit.

#### HTTP transport

- `HttpClient` interface + `createFetchHttpClient(fetch)` factory. Lets the auth API client work with native fetch, axios, ky, or any caller-supplied transport.

#### API client

- `AuthApiClient` — typed wrapper for `IdentityService` auth endpoints: `loginWithOtp`, `loginWithPassword`, `refreshCookie`, `logout`, `forgotPassword`, `resetPassword`, `listSessions`, `revokeSession`. Supports optional Bearer auth and cookie credentials.

#### `AuthClient` collaborators

- `AuthClient` constructor accepts an optional `AuthClientCollaborators` bag: `{ api, interceptor, inactivityTracker, events }`. v1 callers continue to work — collaborators are all optional.
- New methods on `AuthClient`: `init()`, `refresh()`, `loginWithOtp()`, `loginWithPassword()`, `logout({ everywhere })`, `requestPasswordReset()`, `confirmPasswordReset()`, `on('sessionExpired', listener)`.
- `buildAuthorizationUrl({ offlineAccess: true })` appends `offline_access` to scope (idempotent if already present).

#### React Query hooks (under `@dloizides/auth-client/react`)

- `useForgotPassword({ api })` — POST `/auth/forgot-password`.
- `useResetPassword({ api })` — POST `/auth/reset-password`.
- `useSessions({ api })` — GET `/me/sessions` with exported `SESSIONS_QUERY_KEY` for invalidation.
- `useRevokeSession({ api })` — POST `/me/sessions/{id}/revoke`. Auto-invalidates the sessions query.
- `useLogoutEverywhere({ client })` — calls `AuthClient.logout({ everywhere: true })` and invalidates the sessions query.

### Peer dependencies

- `react` (`>=17.0.0`) — optional, only needed when importing from `@dloizides/auth-client/react`.
- `@tanstack/react-query` (`^5.0.0`) — optional, same as react.
- `expo-secure-store` — optional, only needed by `SecureStoreTokenStorage` consumers (i.e. mobile). Web bundles never load it.
- `expo-local-authentication` — optional, only needed by `BiometricGate` consumers.

### Migration from v1.x

The v1 API is fully preserved. To upgrade in a no-op way:

```ts
// v1 — still works in v2
const auth = new AuthClient(config, storage);
```

To opt into v2 features, pass collaborators:

```ts
import {
  AuthClient,
  AuthApiClient,
  RefreshInterceptor,
  InactivityTracker,
  AuthEventEmitter,
  CookieTokenStorage,        // web
  createFetchHttpClient,
} from '@dloizides/auth-client';

const events = new AuthEventEmitter();
const storage = new CookieTokenStorage();
const http = createFetchHttpClient(fetch);
const api = new AuthApiClient({ http, baseUrl: 'https://api.dloizides.com', useCredentials: true });
const interceptor = new RefreshInterceptor({
  storage,
  events,
  refresh: async () => {
    const raw = await api.refreshCookie();
    if (typeof raw.access_token !== 'string') return null;
    // …convert to AuthTokens
  },
});
const inactivityTracker = new InactivityTracker({
  store: yourPlatformInactivityStore,
  maxInactivityDays: 90,
});

const auth = new AuthClient(config, storage, { api, interceptor, inactivityTracker, events });

events.on('sessionExpired', () => navigate('/login'));
const { hasSession } = await auth.init();
```

Hooks live in the React entry point:

```ts
import { useSessions, useRevokeSession } from '@dloizides/auth-client/react';
```

### Coverage

100% statements / branches / functions / lines (290 tests).

## 1.0.0 (2026-05-01)

Initial production release. Extracts realm-aware auth helpers from `BaseClient/src/auth/`.

### Added

- `AuthClient` class with constructor-injected `realm`, `clientId`, `baseUrl`. `AuthClient.fromIssuerUrl()` factory for migrating from a legacy issuer URL.
- Token storage adapters: `InMemoryTokenStorage`, `BrowserStorageTokenStorage` (wraps any `Storage`-shaped backend).
- Pure URL builders: `buildIssuerUrl`, `buildAuthorizationEndpoint`, `buildTokenEndpoint`, `buildUserInfoEndpoint`, `buildLogoutEndpoint`, `buildAuthorizationUrl`.
- Pure body builders: `buildAuthorizationCodeBody`, `buildRefreshTokenBody`.
- Pure helpers: `extractAuthCode`, `normalizeTokenResponse`, `tokenResponseToAuthTokens`, `isTokenExpired`, `computeExpiresAt`, `decodeJwt`, `normalizeKeycloakUser`, `parseRealmFromIssuer`, `parseBaseUrlFromIssuer`.
- Types: `AuthClientConfig`, `AuthTokens`, `TokenStorage`, `RawTokenResponse`, `TokenResponse`, `KeycloakUserInfo`, `NormalizedUser`, `KeycloakRoles` (`const enum` + `isKeycloakRole` guard).

### Coverage

100% statements / branches / functions / lines (138 tests).
