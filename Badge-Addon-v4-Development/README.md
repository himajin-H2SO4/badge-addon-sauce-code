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
