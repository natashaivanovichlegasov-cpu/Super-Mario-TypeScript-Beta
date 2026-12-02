# Security Summary

**Reviewed Files**: 9
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Vulnerable WebSocket Package | `package.json` | 29 | The installed `ws` server dependency allowed crafted requests to trigger denial-of-service conditions. | High | Fixed | Upgraded `ws` to `^8.23.0` via package installation and verified clean in dependency audit. |
| Unbounded JSON Body Parser | `server.ts` | 15 | `express.json()` accepted arbitrarily large JSON payloads up to the default limit without an explicit cap. | Medium | Fixed | Restricted request JSON parsing to `{ limit: '16kb' }`. |
| Unsanitized WebSocket Event Payloads | `server.ts` | 256 | `world_event`, `world_events_batch`, and `ping_probe` forwarded raw client payload properties and non-finite coordinates to room peers. | Medium | Fixed | Whitelisted allowed fields (`eventType`, `x`, `y`, `meta`, `t`), validated `Number.isFinite`, clamped coordinates, and truncated `meta` to 64 chars. |
| Unbounded Firestore Event Coordinates | `firestore.rules` | 166 | `isValidRoomEvent` accepted any `number` for `x` and `y` without world coordinate boundaries. | Medium | Fixed | Enforced `data.x >= -100 && data.x <= 20000` and `data.y >= -200 && data.y <= 1000`. |
| Unchecked Profile & Creator Avatar URLs | `firestore.rules` | 49 | `photoUrl` and `authorPhotoUrl` checked string length only, allowing non-HTTPS schemes such as `javascript:` or `data:`. | High | Fixed | Added `isSafePhotoUrl()` (`''` or `^https://.*`) in rules, synced `firebase-blueprint.json`, and sanitized URLs on client writes. |
| Unbound Email & Weak Profile Read Gate | `firestore.rules` | 341 | `/users/{userId}` `get` and `delete` lacked `isVerified()`, and `create` did not verify `incoming().email` matched the signed-in Google token email. | Medium | Fixed | Required `isVerified()` on all `/users/{userId}` operations and bound `incoming().email.lower()` to `request.auth.token.email.lower()` on creation. |
| Unbounded Hex Colors & Counters | `firestore.rules` | 53 | `bgColor` accepted arbitrary strings and `seed`, `score`, `playsCount`, and `clearsCount` lacked upper bounds. | Medium | Fixed | Added `isValidHexColor()` (`^#[0-9a-fA-F]{3,8}$`), capped `seed` (`2147483647`), `score` (`999999999`), and counters (`10000000`), and normalized `bgColor` in client uploaders. |
| Unchecked Legacy ID on World Updates | `firestore.rules` | 542 | `/world_online_worlds/{worldKey}` `update` allowed changing `id` if the previous document lacked an `id` field, and `/community_levels/{levelId}` `get` did not guard `resource != null`. | Low | Fixed | Required `incoming().id == worldKey` when `id` was absent and added `resource != null` on community level reads. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Default-Deny Catch-All | `firestore.rules` | Top-level `match /{document=**} { allow read, write: if false; }` denies access to any unmatched path. |
| PII Isolation | `firestore.rules` | User emails and profiles in `/users/{userId}` are readable and writable solely by the verified document owner (`isVerified() && isOwner(userId)`). |
| Bureaucrat Write Authorization | `firestore.rules` | Official World Online maps (`/world_online_stages`, `/world_online_worlds`) restrict create, update, and delete to verified bureaucrats via `isBureaucrat()` and block collection listing (`allow list: if false;`). |
| Multiplayer Room Membership & Spoofing | `server.ts`, `firestore.rules` | Server and rules verify `senderId`/`uid == request.auth.uid`, enforce 16-player caps, lock closed rooms, and prevent field-tampering via `affectedKeys().hasOnly(...)`. |
| Client Secret Exposure | `src/` | Firebase client configuration is restricted to public project identifiers; no private service credentials or admin keys exist in source files. |

## PoC Verification

### Unchecked Avatar URL Scheme Injection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing URL Scheme Validation |
| Impact | High |
| Affected File | `firestore.rules:49` |
| Test Scenario | Authenticated user attempts to write `photoUrl: "javascript:alert(1)"` to `/users/{uid}`, `/rooms/{roomId}/players/{uid}`, or `authorPhotoUrl` in `/community_levels/{levelId}`. |

#### How It Was Fixed
Added `isSafePhotoUrl(url)` in `firestore.rules`, requiring every avatar URL to be either an empty string `""` or match `^https://.*` within 300 characters, and added matching regex sanitization in `src/firebase.ts`, `src/game/multiplayer.ts`, and `src/game/communityLevels.ts`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Write payload with `photoUrl: "javascript:alert(1)"` hits `/users/{uid}` or `/community_levels/{levelId}`. | Rule validation starts |
| 2 | `isValidUserProfile` / `isValidRoomPlayer` / `isValidCommunityLevel` calls `isSafePhotoUrl()` (`firestore.rules:49`). | Evaluates `url == '' \|\| url.matches('^https://.*')` |
| 3 | `"javascript:alert(1)"` fails the `^https://.*` regex check. | **Blocked (`PERMISSION_DENIED`)** |

#### Conclusion
**Fix Verified** - Non-HTTPS URL schemes can no longer be stored in user profiles, multiplayer avatars, or community level records.

---

### Unsanitized WebSocket World Event Forwarding
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Realtime Relay Input |
| Impact | Medium |
| Affected File | `server.ts:256` |
| Test Scenario | Connected peer sends `{ type: "world_event", payload: { eventType: "coin_collect", data: { x: NaN, y: 999999, extraAdmin: true } } }`. |

#### How It Was Fixed
Updated `server.ts` handlers for `world_event`, `world_events_batch`, and `ping_probe` to reconstruct clean objects containing only whitelisted keys, enforce `Number.isFinite(...)`, clamp coordinates to `x in [-100, 20000]` and `y in [-200, 1000]`, and slice `meta` to 64 characters.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Raw `world_event` message reaches WebSocket message handler (`server.ts:256`). | `eventType` checked against `allowedEvents` |
| 2 | Sanitizer (`server.ts:260`) checks `Number.isFinite(rawData.x)` and clamps `x`, `y`, discarding `extraAdmin`. | Untrusted keys stripped, coordinates clamped |
| 3 | Only `{ eventType, data: { x: 0, y: 1000 } }` is broadcast to room peers. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Arbitrary payload properties and out-of-range or `NaN` coordinates are stripped before broadcasting to other players.

---

### User Profile Email Spoofing & Unverified Access
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Token-to-Payload Identity Binding |
| Impact | Medium |
| Affected File | `firestore.rules:341` |
| Test Scenario | Authenticated user attempts `create` on `/users/{uid}` with `email: "other-person@example.com"` mismatched against `request.auth.token.email`, or attempts `get`/`delete` with an unverified session. |

#### How It Was Fixed
Required `isVerified()` on `get` and `delete` for `/users/{userId}` and added a lowercase equality check between `incoming().email` and `request.auth.token.email` on document creation.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches `match /users/{userId}` (`firestore.rules:341`). | Ownership and `isVerified()` checked |
| 2 | Create rule evaluates `incoming().email.lower() == request.auth.token.email.lower()`. | Mismatched email fails comparison |
| 3 | Firestore rejects the write before storing the document. | **Blocked (`PERMISSION_DENIED`)** |

#### Conclusion
**Fix Verified** - Users can only create profiles matching their verified Google account email and cannot read or delete profiles without email verification.

---

### Unbounded Event Coordinates, Color Strings & Counters
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Numeric & Format Bounds |
| Impact | Medium |
| Affected File | `firestore.rules:53` |
| Test Scenario | Client submits a room event with `x: 99999999`, a room with negative/huge seed, a player score above `999999999`, or a stage `bgColor` containing invalid CSS strings. |

#### How It Was Fixed
Added `isValidHexColor()` (`^#[0-9a-fA-F]{3,8}$`), bounded `seed` (`0..2147483647`), `score` (`0..999999999`), `playsCount`/`clearsCount` (`0..10000000`), and room event coordinates (`x: -100..20000`, `y: -200..1000`), with matching `#hex` normalization in client uploaders.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Out-of-bounds event or malformed `bgColor` hits `isValidRoomEvent` / `isValidCommunityLevel` / `isValidWorldOnlineStage`. | Blueprint validator runs |
| 2 | Range bounds (`>= -100 && <= 20000`) or `isValidHexColor()` rejects the malformed field. | Expression evaluates to `false` |
| 3 | Firestore denies the mutation before persistence. | **Blocked (`PERMISSION_DENIED`)** |

#### Conclusion
**Fix Verified** - Out-of-range coordinates, inflated numeric counters, and non-hex color strings are rejected at the security rule boundary.
