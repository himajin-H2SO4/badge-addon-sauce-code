# Badge Add-on v4.0.0 development branch

This branch is based on the verified v3.0.0 source in beta/v2.2.0-beta.1.

## Current development milestone

- Add a guarded Player Dynamic Properties storage foundation.
- Preserve the v3.0.0 source files unchanged while the rebuild is developed.
- Do not treat this module as integrated into the add-on until callers are migrated and tested.
- Do not install this branch as a release package.

## storage-v4.js

- Reads distinguish missing data from invalid or unreadable data.
- JSON parsing failures are returned as errors and never converted silently to empty objects or arrays.
- Writes are serialized per Player object to prevent overlapping writes from this module.
- Individual writes are read-back verified and attempt to restore the previous value on failure.
- Multi-property writes snapshot prior values, verify each write, and attempt reverse-order rollback if any write fails.
- Rollback is best-effort and is not an atomic transaction guarantee from Minecraft.
- The module currently supports string, finite number, and boolean values.
- Player storage byte measurement is exposed through getDynamicPropertyTotalByteCount().

## Not yet complete

- This module is not yet connected to main.js.
- Badge ownership, migration, stats, ranks, profile, Discord, Luminote, violation history, and admin functions have not yet been migrated.
- No .mcaddon release package has been produced from this development branch.
- Runtime behavior and performance must be tested in the target Bedrock/Realms environment.

## Source audit

The v3.0.0 persistent-data audit and migration hazards are documented in [`source-audit-v3.md`](./source-audit-v3.md).

## migration-v4.js

- Adds a read-only preflight snapshot of a joining Player's existing Dynamic Property IDs and values, plus the player's current tags.
- Checks known legacy fields for expected primitive types and parses known JSON fields without replacing malformed values.
- Separates `badge-` possession tags, unknown badge IDs, legacy `badge_` tags, rank tags, progress tags, and Luminote integration tags.
- Unknown properties and tags remain in the captured snapshot; this module does not delete tags or properties and does not write a migration marker.
- Reports validation errors and non-fatal measurement warnings so migration can be held before any destructive step.
- The module is not imported by `main.js` yet and has not been runtime-tested in Bedrock. It is a preflight building block, not an active migration.

### Preflight validation refinements

- Bread collection, unhealthy bread collection, and Christmas bread collection must be JSON arrays containing only strings.
- Violation-history records must be JSON objects with the fields written by v3.0.0: `id`, `timestamp`, `action`, `delta`, `description`, `admin`, and `relatedId`.
- A malformed violation-record property identifier is treated as a validation error.
- A property listed by `getDynamicPropertyIds()` but unreadable/disappeared during capture now makes the snapshot fail rather than allowing an incomplete snapshot to proceed.
- Numeric tag patterns for stamp/secret-command progress and violation-record property indices were corrected to match decimal digits.
- These checks were derived from the actual v3.0.0 write paths. They remain preflight-only and have not been run in Bedrock.

### v3.0.0 property and tag audit refinements

- `badge:management_history_v1` is an array of objects written by two paths: `count_adjustment` records (`kind`, `before`, `delta`, `after`, `reason`, `admin`, `at`) and `badge_revoked` records (`badgeId`, `reason`, `admin`, `at`). Preflight now validates these known shapes.
- `badge:block_category_counts` is written with `placed` / `broken` groups and category keys `wood`, `ore`, `plant`, `ground`, `stone`, `decor`, `other`. Preflight checks these keys and nonnegative numeric values.
- Each `server:violation_record_N` JSON record has `id` equal to N, `timestamp`, `action`, `delta`, `description` (max 200 characters), `admin` (max 40 characters), and `relatedId`. Preflight checks the index-to-record identity.
- `badge_admin` and `Server-Admin` are permission tags, not old badge tags. They are now classified separately and are not included in the `badge_` legacy-tag bucket.
- `badge:rank_display` is a legacy display string; the source uses it as a fallback display value. It is preserved as a property but is not treated as rank ownership.
- Discord link state is stored in `badge:discord_linked_v1` and `badge:discord_username_v1`. The v3.0.0 one-time authentication code is formatted as `username:token`; it is derived from the player name, normalized Discord username, configured HMAC secret, and a 10-minute time slot, with current/previous slot acceptance. The code itself is transient and is not a stored player property. Preserve linked state and username; do not migrate an old one-time code as persistent data. Reuse of the exact old verification algorithm is only possible if its original secret and algorithm configuration are retained.
- The Discord secret in the checked source configuration is a placeholder value. The production world's actual configured secret has not been verified, so cross-version verification compatibility cannot yet be guaranteed.
- These refinements are static source-derived checks only; no Bedrock runtime test or real-world player snapshot has been run.
- `migration-v4.js` now cross-checks violation record indexes against `server:violation_record_count`, detecting gaps and orphaned records caused by interrupted legacy writes. It also validates integer arithmetic in management history adjustments and integer fields in violation records. This is static implementation only; no Bedrock runtime test has been performed.

- Added [migration-matrix-v4.md](./migration-matrix-v4.md), a source-derived inventory of v3.0.0 Dynamic Properties and tag families, with preservation/validation notes and explicit unresolved production configuration. It is not a live-world inventory and does not authorize deletion.

### Backend-neutral migration payload builder

- Added `Badge-Addon_BP/scripts/migration-payload-v4.js`. It accepts only a successful preflight snapshot, preserves the complete legacy property map and tag set, and separately extracts recognized legacy badge ownership, unknown badge tags, rank tags, permission tags, old underscore tags, progress tags, integration tags, and unclassified tags.
- This payload is an intermediate migration representation only. It deliberately does not choose the eventual Dynamic Property layout or other storage backend; the storage design decision remains open pending capacity, performance, persistence, identity, and migration research.
- Ran a Node.js fixture test against the same module logic: 10 assertions passed, covering successful extraction, tag-family separation, duplicate tag de-duplication, unknown property/vector preservation, source immutability, and rejection of invalid snapshots/tags. This is not a Bedrock Script API runtime test.
- No player data is written, no legacy tag/property is deleted, and no migration-complete marker is set.

### Storage architecture research

- Added [storage-research-v4.md](./storage-research-v4.md) with current Microsoft Learn API facts and candidate trade-offs.
- Provisional candidate: player-scoped Dynamic Properties for canonical player records, a compact world-scoped directory/schema index, and no canonical scoreboard storage. This is not a final choice; capacity/performance/Realm behavior still require tests.
- Stable Entity `id` is documented as consistent across loads of a world instance; Player `persistentId` remains pre-release in current docs and is not adopted.
- Dynamic Property string values are limited to 32,767 bytes per the 1.20.40 release notes; total per-entity byte count is diagnostic, not a documented hard capacity. `setDynamicProperties` does not document transaction atomicity.

### Storage and load test plan

- Added [storage-load-test-plan-v4.md](./storage-load-test-plan-v4.md).
- The plan uses the actual v3.0.0 source schedule as its baseline: playtime is persisted every second, movement is sampled every tick and saved every 20 ticks, and the broader periodic checks run every 20 ticks.
- At 51 online players, playtime alone implies at least 102 Dynamic Property get/set calls per second. This is a source-derived call count, not a performance measurement.
- Defines solo/10/25/51-player scenarios, 300 sequential distinct accounts for directory growth, representative gameplay mix, profiler and storage metrics, fault-injection tests, and a playtime checkpoint experiment that makes the data-loss tradeoff explicit.
- No Bedrock or Realm benchmark has been run. No storage layout or checkpoint interval has been finalized.

### Storage layer validation hardening

- Updated `scripts/storage-v4.js` to enforce the documented 32,767-byte UTF-8 string-value limit before writes and flag oversized existing values during reads.
- Added UTF-8 byte counting without depending on TextEncoder availability in the Script API runtime.
- `writeJson` now validates the serialized/readback JSON value with the same schema validator, not only the original in-memory object.
- `writeTransaction` now supports per-entry validators, validates string sizes before queuing, and checks both readback equality and schema validation. It remains best-effort rollback, not an atomic engine transaction.
- Ran 11 Node.js mock test groups covering UTF-8 boundaries, JSON validation, transaction success/rollback, duplicate IDs, serialized concurrent writes, and failed-write restoration. These tests do not replace Bedrock/Realm runtime testing.

### Normalized player-record model

- Added `scripts/player-record-v4.js` as a backend-neutral transformation from the validated legacy migration payload into logical player-data groups: stats, badges/ranks, progress, profile, integrations, violations, and legacy preservation.
- Known legacy properties are assigned to exactly one logical group. Unknown properties and all unclassified tags remain preserved. Known badge ownership is represented as internal `ownedIds`; rank tags remain a separate tag-derived ownership input.
- Legacy display order and other legacy badge metadata are retained without treating legacy rank display text as rank ownership.
- Violation record keys are separated from the legacy count property, retaining original indexed record payloads.
- Added strict payload shape and string-array validation before transformation.
- Node.js fixture validation: 16 assertions passed for grouping, retention, deduplication, rank/permission separation, violation record retention, malformed input rejection, and source immutability. The tests were run against an equivalent local harness, not in Bedrock.
- The output is a logical data model only; it does not commit to Player vs World storage placement, JSON shard size, or write ordering.

### Bounded JSON record codec

- Added `scripts/record-codec-v4.js` for backend-neutral JSON serialization into UTF-8-safe chunks, using the Dynamic Property string-value ceiling as the default maximum.
- Chunk boundaries follow Unicode code points, so surrogate pairs are not split. The encoded envelope records format, chunk count, total UTF-8 byte length, configured chunk limit, and chunks.
- Decoding validates the envelope, each chunk's byte limit, chunk count, total byte count, JSON syntax, and caller-provided schema validator before returning a value.
- The codec does not perform writes, choose Player/World storage placement, or provide cryptographic integrity/authentication. It is a bounded serializer only.
- Node.js tests: 12 assertions passed, including multibyte Japanese/emoji round trips, multi-chunk reconstruction, chunk-boundary limits, malformed envelopes, byte-count mismatch, and schema rejection. This is not a Bedrock runtime test.

### Repeatable Node.js regression tests

- Added `package.json` and `tests/player-record-and-codec.test.mjs` under this development directory.
- Run from `Badge-Addon-v4-Development` with `npm test`. The suite imports the actual BP source modules and covers player-record mapping/retention, invalid payload rejection, UTF-8 chunk round trips, metadata corruption, and schema rejection.
- The test suite is dependency-free and is intended for local regression checks. It does not emulate Minecraft APIs or replace Bedrock/Realm testing.

### Regression test automation and stricter record validation

- Added `.github/workflows/v4-dev-tests.yml` to run the development Node.js test suite on relevant pushes to `rebuild/v4.0.0-dev` and by manual dispatch.
- Tightened `validatePlayerRecordV4`: badge IDs and rank tags must be unique nonempty strings; legacy display order and integration tags must be valid string arrays; violation indexes must be numeric keys with string JSON payloads; optional legacy violation count must be a nonnegative integer; preservation arrays are validated.
- Added regression cases for duplicate badge IDs and malformed violation indexes.
- The workflow file and test suite are committed and verified from GitHub. No workflow run was returned for the checked commits, so CI execution is not yet confirmed; do not treat the suite as CI-passing until a run result is available.

### Double-buffered player record store

- Added `scripts/record-store-v4.js`. Each logical record has an active pointer and two storage slots. A write fills the inactive slot's UTF-8 chunks and slot metadata, then writes the active pointer last. Readers follow only the active pointer.
- Each chunk is capped at 8,192 UTF-8 bytes; a record is limited to 64 chunks (up to 512 KiB of serialized JSON). This is an implementation ceiling, not a claim that the world/Realm can safely sustain that much data.
- Slot metadata and active pointers include schema/revision information. Reads validate pointer, slot metadata, every chunk, total byte count, JSON, and the caller's schema validator.
- Two-slot alternation avoids overwriting the currently active record while a replacement is prepared. Smaller replacements may leave unused old chunk properties in the inactive slot; the recorded chunk count makes them unreachable, and later reuse overwrites them.
- Per-record write calls are serialized by player entity ID; the underlying storage write queue also serializes writes by player entity ID. Queue entries are removed after completion.
- The commit uses the existing best-effort multi-property write/rollback helper. Minecraft does not document multi-property atomicity, so this is not described as crash-atomic. A world interruption during the pointer update remains a runtime reliability test item.
- Added Node.js mock tests for first write/read, two-slot revision changes, inactive-slot write failure preserving the old active record, concurrent writes, invalid IDs, and corrupt pointers. Tests are committed but no GitHub Actions run result has been returned yet; execution is not confirmed.
- Fixed migration record validation to use numeric violation indexes correctly and retain the complete original tag list plus progress tags, so categorization does not discard raw tag information.
- Changed per-player write queues to use the stable Player entity ID where available, avoiding dependence on JavaScript wrapper object identity.

### Verified and resumable legacy migration coordinator

- Added `scripts/legacy-migration-runner-v4.js`. It snapshots v3.0.0 player properties/tags, builds the normalized record, writes all seven logical groups, reads them back, validates the complete record, and compares each group before starting legacy-tag cleanup.
- Migration marker stages are `writing`, `cleanup_pending`, and `complete`. The `writing` stage is saved before group writes so a retry can rebuild all groups after an interrupted/failed partial write. `cleanup_pending` is saved and read back only after all groups verify.
- Only known `badge-` ownership tags represented in the verified internal `ownedIds` list are removed. Unknown `badge-` tags, rank tags, permissions, progress tags, integration tags, and every original tag are retained in the legacy record; unknown badge tags are not deleted.
- Cleanup is retryable. If tag removal or the final completion marker fails, the marker remains `cleanup_pending`; a later join can verify records, repeat idempotent tag cleanup, and mark complete.
- If the marker is missing but all seven v4 records already exist and validate, the runner treats this as a recoverable post-write/pre-marker state and completes cleanup. A partial record set without a usable marker is treated as unresolved and is not overwritten automatically.
- The migration snapshot now excludes the `badge:v4:` namespace. This prevents the runner's own marker and partially written v4 records from being copied into the legacy archive on retries.
- Legacy display order is parsed into a validated string array while its original JSON string is retained separately. Legacy property values are validated as supported primitives or finite Vector3-shaped objects; violation records require positive numeric indexes and valid JSON objects.
- Added mock tests for full migration, preservation of unknown tags, known-tag cleanup only after verification, already-migrated behavior, and retry after a partial record write. Test files are committed; GitHub Actions execution is not yet confirmed.

### Paged violation-history migration

- The v3.0.0 violation history is not capped by the source append function, so it must not be placed into one bounded JSON record.
- The migration runner now stores violation summary/counters in the `violations` record and splits indexed history into separate `violations_000000`-style page records, 64 entries per page.
- The summary records the page count. Reads validate each page's schema/index, entry IDs, JSON object payloads, duplicates, and the reconstructed contiguous legacy index/count relationship before accepting the complete player record.
- The page count is guarded at 10,000 pages (up to 640,000 records) to prevent unbounded metadata-driven loops. This is a defensive implementation ceiling, not a claim that such a history size is practical for a Realm.
- Pages are written before the summary that references them. Interrupted migrations remain in `writing` stage and rebuild pages from untouched legacy source data on retry. Stale pages beyond the current page count are ignored and reused/overwritten on later migrations.
- Added a fixture test with 130 violation records, expecting three pages and complete reconstruction. Test files are committed; test execution is not confirmed.
- Legacy rank tags are stored under `rankTagsAtMigration` to make clear they are a migration snapshot only; current rank ownership remains determined by live player tags.

### Main-script integration: internal badge ownership

- The development `main.js` now runs the verified legacy migration before loading the player's badge state. Player activity, menus, rankings, and admin target lists are gated until that state is loaded.
- Badge ownership reads now use the internal `badges.ownedIds` record through a per-player cache. Acquisitions and condition-based revocations write the internal record; the cache changes only after successful persistence. Repeated pending requests for the same badge/state are deduplicated.
- Runtime acquisition/revocation no longer adds or removes `badge-` tags. The one-time migration runner is the only code that reads legacy `badge-` possession tags, and it removes only known migrated tags after verified storage.
- Operator and Discord badge changes use the same internal ownership path. Disconnect cleanup releases the in-memory badge cache; unsaved movement-distance accumulation remains retained for the next join.
- Migration jobs are globally serialized. The caller yields to the next game tick between player migrations; large violation-history writes yield every 8 pages and page reads every 32 pages. Main activity and target lists skip players whose migration/state load is incomplete.
- Removed the manual badge-grant admin UI. Admin rank management is now read-only; legacy `badge:rank_display` is preserved as data but is no longer used as rank ownership or displayed as a fallback.
- Added syntax checking for all BP script files to `npm test`, plus static main-script checks for the internal ownership path and removed admin/tag-based paths.
- These are source changes only. No Bedrock/Realms runtime test has been performed, and GitHub Actions has not returned a run result; do not treat the addon as runtime-verified.

### Permanent and condition-bound badge behavior

- All badge definitions without a valid `permanent: false` default to permanent behavior. Only the existing movement and placement tier badges are explicitly marked `permanent: false`, matching the previous condition-based revocation scope.
- Condition-bound badges are revoked only when their related numeric statistic can be read and validated. A malformed/throwing read, or a missing statistic for a player who already owns a related badge, preserves current ownership.
- Condition-bound revocation updates internal ownership and management history but does not send a revocation chat notice. Reacquisition uses the normal badge acquisition notice.
- Repeated read failures are logged once per player until a later successful evaluation, avoiding console spam.
- Added catalog and static source tests for the default-permanent rule, movement/placement exceptions, safe read path, silent revocation, and normal reacquisition notice. Test execution remains unconfirmed.

### Rank ownership synchronization and profile display settings

- Added `scripts/rank-state-v4.js`. Live player tags remain the sole rank-ownership source: `rank_xxx` is normal and `rank_xxx_locked` is locked. The stored rank arrays/order are a selection/history cache and are reconciled to current tags; a tag read error never clears ownership.
- The badge record now stores normal/locked acquisition order, selected normal/locked rank, and `displayEnabled` (default `true`). Locked ranks override normal ranks. Losing a selected locked rank falls back to the first remaining locked rank, or the saved normal selection when no locked ranks remain.
- Only players with `badge_admin` can see and select locked ranks. Permission and current tag ownership are checked again inside the serialized save operation, not trusted from the UI's earlier state.
- Rank tags are synchronized on addon initialization and player join, then polled every 100 ticks (about 5 seconds). The current stable `WorldAfterEvents` reference does not list tag-add/tag-remove events, so this polling is used instead of an every-Tick scan: https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/worldafterevents?view=minecraft-bedrock-stable
- Existing rank order at migration is seeded from the tag enumeration returned by the API; the API does not provide a dedicated historical acquisition timestamp. New tags are appended when detected. If multiple rank tags are changed within one polling interval, their exact relative acquisition order may not be recoverable.
- Added `プロフィール設定 > 表示設定 > ランク表示` with ON/OFF and a shared normal/locked selection screen. The selected indicator is based on persisted selection. Rank visibility applies to both name tags and profiles. The badge display settings now live in the same display-settings route; the duplicate path in the badge menu was removed.
- Profile privacy controls are grouped as profile/stats settings and other ranking/badge privacy settings; all four existing privacy flags remain.
- Added tests for rank migration defaults, tag reconciliation, locked priority/fallback, live permission checks, read-error preservation, display toggle, and settings navigation. Execution remains unconfirmed; no Bedrock/Realm runtime test has been performed.

### Profile visibility and badge display save verification

- Profile visibility flags now distinguish missing (default public) from malformed/read-failed (fail closed as private). Changes are written immediately, read back, and rolled back best-effort on failure.
- The visibility screens show save success/failure in the screen itself rather than sending a chat message. Failed writes do not update the displayed setting.
- Badge display order saves now normalize, write, read back, and restore the previous value best-effort on failure. The badge display screen and reorder screen show save status and only refresh the name tag after a successful save.
- Reading a display order no longer silently writes normalized data. It returns a safe normalized view; explicit initialization/settings save performs persistence.
- BP/RP manifests and the script version label now identify this branch as `v4.0.0-dev` with manifest version arrays `[4,0,0]`; pack UUIDs and Script API dependencies remain unchanged.
- Source-level changes are committed and verified from GitHub. Bedrock/Realm execution remains untested.

### Migration-time measurement continuity and remaining runtime adapters

- Corrected the initialization gate so measurement and legacy progress updates continue while a player's migration is queued: playtime, movement distance, block placement/breaking, and item/event progress continue writing their existing legacy Dynamic Properties.
- Badge ownership mutations and player menus remain gated until the internal badge record is loaded. `awardBadge` now exits without attempting a write while unloaded.
- After migration and badge-state load, `checkMigratedProgressBadges` re-evaluates playtime, movement/placement, bread collections, event counters, and bug-report counters so thresholds reached during migration are not missed.
- Movement distance is accumulated and saved while migration is pending; condition-bound badge evaluation runs only after the badge state is loaded.
- Important boundary: the migrated `stats`, `progress`, `profile`, `integrations`, and `violations` records are currently preserved migration records/snapshots. Existing runtime code still reads/writes the corresponding legacy Dynamic Properties/tags. The internal `badges` record is authoritative for badge possession and rank selection. Runtime adapters for the other groups remain unfinished; do not treat all player data as switched to the new record store yet.

### Domain validation for migrated player records

- `player-record-v4.js` now validates the actual value types and structures in stats, progress, profile, integrations, badge legacy metadata, and violation summary records by reusing the migration preflight property validator.
- Legacy display order is stored as both its raw JSON string and parsed string array; the validator checks that both representations match.
- Violation record payloads are individually validated, indexes must be canonical positive decimal strings and contiguous from 1, and the record count must match the number of stored records.
- Unknown legacy properties are still preserved, but their values must remain valid Dynamic Property primitives or Vector3-shaped values. Raw tags, progress tags, warnings, and other preservation arrays are validated.
- Added negative-value, wrong-type, mismatched-display-order, malformed-index, and gap regression cases. The suite is configured to run under GitHub Actions, but no successful workflow execution has been confirmed.

### Preserve invalid display-order data until explicit repair

- Initialization now distinguishes a genuinely missing display-order property from a malformed string or wrong stored type. Missing data receives defaults; malformed or wrong-typed existing data is left untouched and logged.
- Automatic badge acquisition/revocation updates do not overwrite malformed display-order data. Explicit user changes in the badge display/reorder screens may repair it, and those screens only refresh the name tag after a successful readback-verified save.
- The display-order reader provides a normalized fallback for rendering without silently writing it back.

### Latest automated regression run

- The GitHub Actions workflow `Badge Add-on v4 development tests` completed successfully for commit `78cda0bda74edbec96b5abb87ac1254abad97eef` (run #79, run ID `48951916107`). The `node-regression-tests` job and its regression-test step both report success; the log confirms 24 tests passed and 0 failed.
- This confirms the configured Node.js regression suite and source checks passed for that commit. It does not establish Bedrock Script API runtime behavior, world persistence, Realm behavior, or multiplayer performance; those remain untested.
- An unused draft `storage-schema-v4.js` was removed because its proposed record shape did not match the active migration/player-record format and it was not imported by runtime code. `player-record-v4.js` remains the current migration record validator.
- The migration record store currently snapshots all legacy domains, while the runtime canonical switch is limited to badge ownership and rank selection. Stats, progress, profile visibility, Discord/Luminote integration, and violation operations still use their legacy Dynamic Properties/tags; adapters for those domains remain future implementation work.

### Profile visibility runtime adapter

- Added `profile-state-v4.js` to load the migrated profile visibility record into a per-player cache and route visibility changes through the versioned record store.
- Missing visibility flags retain the existing default-public behavior. Wrong-typed stored flags reject profile-state loading rather than silently replacing the source data.
- Visibility updates are serialized per player, written to the `profile` record, read back, and reflected in cache only after successful verification. Failed writes leave the previous cached setting in effect.
- Main initialization now loads profile state after migration and before badge-state activation; a failed profile load keeps the player behind the initialization gate. Player leave releases the profile cache.
- GitHub Actions run #82 for commit `93287307df218b9d979ce6269021a1b7ca8d6728` completed successfully: all BP script syntax checks passed and the Node regression suite reported 27 passed, 0 failed.
- This is source/Node regression verification only. No Bedrock or Realm runtime test has been performed.

### Luminote player settings adapter

- The migration builder now converts the legacy `luminote_music_off` and `luminote_volume_*` tags into typed `integrations.luminote` settings while preserving the original integration tag list and complete raw tag archive.
- Added `integration-state-v4.js` with a per-player cache and serialized writes for Luminote music ON/OFF and volume. Values are read from the migrated record; settings are persisted and read back before the cache or success message changes.
- The `luminote_installed` tag remains the integration-presence detector. The old OFF/volume tags are no longer runtime settings sources or mutation targets.
- Existing v4 integration records created before the structured Luminote field existed are upgraded from their preserved legacy tags on load. Invalid present values fail closed; they are not silently replaced.
- Main initialization loads integration state before enabling badge/menu processing, and player leave releases its cache.
- GitHub Actions run #92 for commit `b458bbe7f1b35dcb5a6c0463d4dc91a57ed9c803` succeeded: all BP script syntax checks passed; Node regression tests reported 31 passed, 0 failed.
- Verification remains limited to syntax checks and Node.js mocks. Bedrock/Realms runtime and Luminote cross-addon behavior are not yet tested.

### Discord linkage runtime adapter

- Migration now creates typed `integrations.discord` state from the legacy linked flag and username while retaining the original legacy Dynamic Property keys in the record for compatibility/audit.
- `integration-state-v4.js` now loads, caches, validates, serializes, writes, and reads back Discord linkage state through the same integrations record as Luminote settings.
- Discord authentication still uses the existing username/token code format and validation window. Only the persistence path changed; a failed save does not update the cached link state or proceed as a successful link.
- Unlinking removes the internal Discord badge first, then clears the integration record. If clearing fails, the old cached link state remains so the player can retry; display-order cleanup only follows a successful clear.
- Earlier integration records without typed Discord state are upgraded from the preserved `badge:discord_linked_v1` and `badge:discord_username_v1` fields. Invalid legacy types are rejected without replacing the source record.
- GitHub Actions run #98 for commit `6540fff3ec6e5fc33f9eec12e82dfe0fa92e1ce5` succeeded: all BP script syntax checks passed; Node regression tests reported 33 passed, 0 failed.
- Bedrock/Realms execution and actual Discord external verification remain untested.

### Progress record runtime adapter

- Added `progress-state-v4.js` and connected bread collection arrays, unhealthy-bread/Christmas collection progress, snowman count, approved bug reports, idea adoptions, and approved grief reports to the migrated `progress` record.
- Reads use a per-player cache. Mutations are serialized per player, preserve unknown progress fields, write through the versioned record store, read back, and update cache only after successful verification. Admin count adjustments and progress-driven badge checks now read the record cache.
- Migration continuity is preserved: before the progress adapter finishes loading, event progress still writes the legacy Dynamic Properties with readback verification. Events arriving during adapter loading wait for that load. The first successful load merges live legacy arrays/counters into the migrated record.
- A persisted `_v4ProgressAdapter: 1` marker makes reconciliation one-time. This prevents stale legacy counter values from restoring a higher count after a later v4 admin decrement. Invalid legacy values are not overwritten by fallback writes.
- Main initialization loads progress state before enabling the badge/menu state; player leave releases the cache. A failed progress load keeps the player behind the initialization gate.
- GitHub Actions run #109 for commit `1a15f2521daf06ded13c9bf0128f0939c1a4102e` succeeded: all BP script syntax checks passed; Node regression tests reported 39 passed, 0 failed.
- This remains Node.js mock/static verification. Bedrock/Realms behavior, actual event ordering, and storage performance under multiplayer load remain untested.

### Badge metadata runtime adapter

- Badge acquisition timestamps and management history now use the internal `badges.legacyMetadata` fields in the versioned badge record instead of their legacy Dynamic Properties.
- Added strict validation for the earned-at JSON object and the management-history array, including supported entry types, nonnegative timestamps, count-adjustment arithmetic, and the existing 100-entry retention limit.
- Badge acquisition and condition revocation await metadata persistence. Count-adjustment history is appended after the progress count save; a history write failure is logged without falsely reverting the already-committed count.
- Badge encyclopedia detail and admin history screens now read the cached badge record. Unrelated legacy metadata remains preserved.
- GitHub Actions run #113 for commit `0fe5e3fa2e69166863fc1109cb7ca7995b3e5ada` succeeded: all BP script syntax checks passed; Node regression tests reported 41 passed, 0 failed.
- Bedrock/Realms runtime behavior remains untested.

### Badge display-order runtime adapter

- The badge display order is now read from and written to the internal badge record. The original `badge:display_order_v1` property remains preserved in the migration record as legacy evidence; main runtime no longer reads or writes that Dynamic Property.
- On initialization, the migrated legacy order is normalized using current ownership, tier rules, and the existing maximum of 10, then copied into the canonical `displayOrder` field. If no legacy order existed, the existing default-display behavior is retained and saved.
- Badge acquisition, revocation, Discord unlink, display toggles, and reorder UI now await verified record writes before treating the new order as saved. Name-tag rendering reads the cached record.
- GitHub Actions run #118 for commit `dd4f52d273abfe065100b43b8c8cd5f66bbfae83` succeeded: all BP script syntax checks passed; Node regression tests reported 43 passed, 0 failed.
- Bedrock/Realms runtime behavior remains untested.

### Operator-history marker adapter

- The `badge:was_operator_v1` marker is now read from and written to badge-record metadata; main runtime no longer reads or writes the legacy Dynamic Property.
- Existing marker values are preserved during migration and validated as booleans. Operator transitions await verified record updates while retaining the existing current-OP/former-OP badge behavior.
- GitHub Actions run #121 for commit `c35deb65aa27c569e15aefafa493b0d542283420` succeeded: all BP script syntax checks passed; Node regression tests reported 44 passed, 0 failed.
- Bedrock/Realms runtime behavior remains untested.

### Display-order validation follow-up

- The canonical v4 `displayOrder` field and setter now enforce the configured maximum of 10 entries as well as unique, nonempty IDs. The legacy archived order remains readable and is normalized during initialization.
- GitHub Actions run #123 for commit `e56bda73aacc22e489e1a75f3ef5fdc3bd74ff4e` succeeded: all BP script syntax checks passed; Node regression tests reported 44 passed, 0 failed.

### JST login-day boundary and midnight evaluation

- Added a pure, tested login-day transition helper. It counts a player once per JST calendar date, continues the streak only when the prior saved date is yesterday, and resets the streak after a missed date. Invalid date/counter values are rejected without overwriting the source.
- Login-day state is written as a three-property `writeTransaction` (total days, streak, last date) with readback verification and best-effort rollback. Badge thresholds are evaluated only after the transaction succeeds.
- Player initialization now runs the login-day check for both newly joined players and players already online when the add-on starts. A 20-tick watcher detects JST date changes and runs the same login-day update plus all badge-condition checks for online initialized players.
- Transient write failures are retried without incrementing a date twice; invalid stored values are warned once and left untouched.
- GitHub Actions run #133 for commit `cee9b511c7202984896ff15520d642f1bbcb9547` succeeded: all BP script syntax checks passed; Node regression tests reported 47 passed, 0 failed.
- Actual midnight timing and persistence still require Bedrock/Realms runtime testing.

### Login statistics runtime adapter

- Added `stats-state-v4.js` for cumulative login days, consecutive login days, and last-login date. These values now read/write the versioned `stats` record; the legacy Dynamic Property values are merged once during adapter upgrade and then no longer used by main runtime.
- The persisted `_v4LoginAdapter: 1` marker prevents stale legacy values from overriding later v4 updates. Other stats fields remain in the record as preserved migration data but continue to use legacy Dynamic Properties at runtime pending high-frequency performance testing.
- Initialization loads login statistics before enabling badge/menu state. Login-day updates use the pure JST transition helper and verified record writes; profile, admin information, and the login-days ranking now read the record cache.
- GitHub Actions run #137 for commit `92a23dc9585aceb47c506eddaed7abb5385eb98a` succeeded: all BP script syntax checks passed; Node regression tests reported 50 passed, 0 failed.
- Bedrock/Realms persistence and actual midnight runtime behavior remain untested.

### Violation summary and paged-history runtime adapter

- Added `violation-state-v4.js`. Violation points, last-add timestamp, decay periods/check date, record count, and paged history are now read/written through the versioned `violations` record and `violations_000000` page records. Main runtime no longer reads or writes the legacy `server:violation_*` Dynamic Properties.
- Summary loads independently; history pages are loaded lazily and cached up to four pages per player. Full history enumeration yields every 32 pages. This avoids loading every historical record into memory at player join.
- Appends write and verify the target page first, then commit the summary count. If the summary write fails, the page entry remains an uncommitted orphan and is overwritten on retry using the unchanged next record ID; it is not exposed as committed history.
- Admin additions, manual reductions, cancellations, automatic decay, history display, and cancellation candidate selection use the adapter. Point changes are not reported as successful unless both the history page and summary commit succeed.
- Automatic decay is calculated inside the per-player serialized queue against the latest last-add timestamp, preventing a concurrent new point addition from being reduced using a stale precomputed decay interval.
- GitHub Actions run #148 for commit `836d46d3cbb6bc7addf964a275dfd4d56373c9df` succeeded: all BP script syntax checks passed; Node regression tests reported 56 passed, 0 failed.
- Bedrock/Realms persistence, large-history load behavior, and concurrent admin operations remain untested in-world.

### Legacy Dynamic Property runtime boundary audit

- A final scan of `main.js` after the violation adapter found eight remaining direct Dynamic Property access sites: the generic numeric-stat getter, block-category JSON read/write, playtime checkpoint, movement-distance checkpoint, and placed/broken block counters.
- No direct legacy runtime access remains in `main.js` for badge display order/earned timestamps/management history/operator marker, login-day fields, progress counters/arrays, profile visibility, Discord/Luminote settings, or violation summary/history.
- The remaining fields are high-frequency statistics. Their legacy keys remain preserved in the migration record, but runtime cutover is deliberately deferred until save cadence and write amplification can be measured without changing the agreed data-accuracy behavior.
- GitHub Actions run #149 for commit `0abc55263fbb33363a6a3da959ba36a14a8248d4` succeeded: all BP script syntax checks passed; Node regression tests reported 56 passed, 0 failed.

### Retry-throttling follow-up

- Repeated failed login-day and violation-decay saves now use a 30-second retry interval instead of retrying every second. Warnings are deduplicated per player and cleared after a successful save or player leave.
- Violation decay is calculated inside the serialized player queue using the latest committed last-add timestamp, so a concurrent point addition cannot be reduced using stale decay calculations.
- GitHub Actions run #150 for commit `431723bb528e1901eeef045b073f25d05be3a5cf` succeeded: all BP script syntax checks passed; Node regression tests reported 56 passed, 0 failed.

### Full legacy gameplay-stat migration fixture

- Added a regression fixture covering all eight known gameplay-stat keys in the migrated `stats` logical record: playtime, login streak, last login date, total login days, movement distance, placed blocks, broken blocks, and placed/broken block-category breakdown JSON.
- The fixture asserts exact value preservation, including fractional movement distance and the full category breakdown structure; this confirms migration payload grouping without claiming the high-frequency runtime has been switched over.
- GitHub Actions run #151 for commit `af74d80e0bf610a2711623368b700c6018d53994` passed: 57 tests passed, 0 failed.

### Gameplay-stat record validation hardening

- Extended the stats record validator to check all migrated gameplay-stat fields, not only login-day fields: playtime, movement distance, placed/broken totals, and block-category breakdown JSON.
- Numeric stats must be finite and nonnegative. Category JSON must contain only `placed`/`broken` groups, the seven known categories, and finite nonnegative counts. Malformed records are rejected rather than treated as empty/default data.
- Added acceptance/rejection regression tests for valid migrated values, negative/non-numeric counters, malformed JSON, unknown categories, and invalid groups.
- GitHub Actions run #153 for commit `e410a3e1fa12345495762cf9489358cf667a5a68` succeeded: 59 tests passed, 0 failed.

### High-frequency statistics cutover cost review

- The current 1-chunk record-store write uses three Dynamic Property entries (chunk, slot metadata, active pointer). With the current safety path, a write performs three snapshot reads, three writes, three readback reads, and a three-entry post-commit readback: 12 Dynamic Property calls per record update.
- Replacing the existing per-second playtime update with one record-store write per player would therefore be approximately 612 Dynamic Property calls/second at 51 concurrent players, versus the current minimum of 102 calls/second for the existing one-read/one-write playtime path alone. This is a source-derived estimate, not a runtime benchmark.
- Movement-distance checkpoints and block events add more calls. A naïve cutover would increase write amplification and could create avoidable tick/Realm load.
- Therefore the four remaining high-frequency stat domains stay on their legacy runtime path until a purpose-built low-call numeric-stat persistence strategy is benchmarked. Their complete legacy values are already preserved in the migration record. Do not weaken readback/rollback or change the current persistence accuracy merely to force this cutover.

### Legacy gameplay-stat corruption guard

- The remaining legacy runtime statistic writers now validate existing numeric values before incrementing. Missing values still start at zero; wrong-type, negative, non-finite, or unreadable values are not silently reset to zero and overwritten.
- Block-category JSON updates now validate the complete existing structure (placed/broken groups, known categories, finite nonnegative counts). Malformed JSON or structure is preserved untouched and the update is skipped with a deduplicated warning.
- Failed movement-distance writes retain the pending distance rather than clearing it. Successful writes clear the pending amount. Player leave clears per-stat warning state.
- This is a corruption-safety guard only; the legacy high-frequency save cadence and runtime storage path remain unchanged.
- GitHub Actions run #155 for commit `50101839ffd81a360838cc9a4ad8e288d8ba5a90` succeeded: 59 tests passed, 0 failed; main runtime script syntax checks passed.


### プロフィール非公開プレイヤーの一覧表示

- プロフィール一覧には、プロフィール公開設定が非公開のプレイヤーも含め、読み込み済みのオンラインプレイヤーを表示する。
- 非公開プレイヤーを選択した場合は、既存の閲覧処理で非公開メッセージを表示し、プロフィール内容は開示しない。本人および管理者の閲覧権限は従来どおり維持する。
- 回帰テストで一覧の抽出条件が公開設定に依存しないことを確認する。


### ランキングの同順位処理

- ランキング順位を競技順位方式に統一し、同点は `1位、1位、3位` のように表示する。
- 15位以内の表示は順位値で判定し、15位に同点のプレイヤーが複数いる場合は全員を表示する。
- スコア0も有効な順位対象として扱う。負数・非有限値など不正なスコアが見つかった場合はランキングを表示せず、データを勝手に補正しない。
- 回帰テストで同順位、15位の同点、0点、負数の拒否を確認する。


### ランクタグ同期の検知方式確認

- 現行のランク同期は100 tick（通常約5秒）ごとに実行。毎tickの全プレイヤー走査ではない。
- `@minecraft/server` 2.11.0のMicrosoft公式 `WorldAfterEvents` 一覧と `Entity` APIを確認した範囲では、タグ追加/削除専用イベントは見当たらない。`addTag`/`removeTag` はEntityのメソッドとして提供されるが、タグ変更イベントは公開されていない。
- そのため、外部コマンド等でタグが追加/削除された場合も検出するには定期同期を維持する必要がある。同期処理は内部状態に差分がある場合だけレコードを書き込み、変化がなければ保存しない。
- 同期頻度は100 tickを維持し、毎tick化は行わない。イベント追加など公式APIに変化があれば再評価する。
- 参照: https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/worldafterevents?view=minecraft-bedrock-stable
- 参照: https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/entity?view=minecraft-bedrock-stable


### Playtime persistence batching

- The runtime now accumulates playtime in per-player memory state and persists it after every 60 playtime-update calls, rather than reading and writing the Dynamic Property every second.
- Each flush writes the accumulated total and immediately reads it back. The in-memory pending amount is cleared only after the readback matches.
- A failed write/readback keeps all pending seconds and schedules the next attempt at least 10 seconds later. The warning remains deduplicated by player/property.
- Playtime badge thresholds are evaluated against the last successfully persisted total, so a newly crossed threshold can be awarded up to 60 update calls later.
- PlayerLeaveAfterEvent exposes only the leaving player's ID and name; WorldBeforeEvents callbacks run in read-only mode. Therefore the after-leave handler cannot write the pending amount. Pending time is retained in memory for that player ID and resumes if they rejoin. If the script/world restarts before a successful flush, pending time can be lost; under normal successful writes this is less than 60 update calls, and repeated save failures can extend that amount.
- This is a source-level batching change. Realms/Bedrock runtime load and persistence timing have not yet been measured in a live test world.
- GitHub Actions run #170 for commit 3433de3eb3863a8ec1789de8d6fca8ea403c2895 succeeded: 63 tests passed, 0 failed.
