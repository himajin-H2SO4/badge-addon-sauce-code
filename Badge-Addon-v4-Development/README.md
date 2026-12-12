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
