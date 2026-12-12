# v3.0.0 Source Audit — Persistent Data

Audited source:
- Repository: `himajin-H2SO4/badge-addon-sauce-code`
- Branch: `rebuild/v4.0.0-dev`
- File: `Badge-Addon_BP/scripts/main.js`
- Source blob: `4628ab7892a09b35e9999eada477d4ee043ad0d3`
- Config blob: `487175e80a107531f01225e8760188652745c071`
- Badge definitions blob: `4f5f6afef54d047ec57eb300b33c050c79d5a898`

## Persistent player properties found in source

### Statistics and progress
- `badge:playtime_seconds`
- `badge:login_streak`
- `badge:last_login_date`
- `badge:total_login_days`
- `badge:move_distance`
- `badge:placed_blocks`
- `badge:broken_blocks`
- `badge:block_category_counts`
- `badge:bread_collection`
- `badge:approved_bug_reports`
- `badge:idea_adoptions`
- `badge:approved_grief_reports`
- `badge:unhealthy_bread_collection_v1`
- `badge:xmas_bread_collection`
- `badge:xmas_snowman_count`

### Badge and display metadata
- `badge:display_order_v1`
- `badge:earned_at_v1`
- `badge:management_history_v1`
- `badge:migration_v1`
- `badge:was_operator_v1`
- `badge:rank_display`

### Profile visibility
- `badge:public_profile`
- `badge:public_stats`
- `badge:public_ranking`
- `badge:public_badges`

### Discord integration
- `badge:discord_linked_v1`
- `badge:discord_username_v1`

### Violation points and history
- `server:violation_points`
- `server:violation_last_add`
- `server:violation_decay_periods`
- `server:violation_decay_check_day`
- `server:violation_record_count`
- `server:violation_record_<index>` (one property per record)

## Tag-based state found in source

- `badge-<badgeId>`: v3.0.0 badge possession source of truth. The current implementation checks, adds, and removes these tags.
- `badge_<suffix>`: configured as `OLD_BADGE_PREFIX`; the existing legacy migration reads this prefix.
- `rank_<value>`: used by v3.0.0 rank display detection.
- `stamp_1` through `stamp_10`: stamp progress.
- `secret_cmd_1` through `secret_cmd_5`: secret-command progress.
- `cevent_star` and `cevent_stamp_1` through `cevent_stamp_10`: event progress.
- `luminote_installed`, `luminote_music_off`, and `luminote_volume_<value>`: Luminote integration state.
- `badge_admin`, `Server-Admin`: permission tags.
- `badge_revoked` is a history entry type, not a player tag.

## Migration hazards confirmed

1. The existing v3.0.0 `migrateOldBadgeTags` does not migrate badge IDs from `badge-` tags. It reads tags starting with `badge_`, awards the `beta` badge if any are found, removes those old tags, and sets `badge:migration_v1`.
2. This old behavior must not be reused for the new possession migration. The new migration must separately enumerate `badge-` tags, map each recognized badge ID into internal possession data, verify the saved result, and only then remove the legacy tags.
3. Existing possession checks are tag-based throughout the source. Replacing only the award function would be incomplete; all ownership, display, condition-revocation, profile, ranking, and badge-list paths must use the new internal possession source.
4. v3.0.0 has many direct synchronous `getDynamicProperty` / `setDynamicProperty` calls. The new asynchronous serialized write helpers cannot be substituted mechanically without redesigning callers and their ordering.
5. The old code frequently treats malformed or missing JSON as an empty object/array. The v4 migration and storage path must distinguish missing data from invalid data and must not silently replace invalid source data with defaults.
6. v3.0.0 has no `permanent` field in its badge definitions. The new `permanent: true/false` policy must be added while preserving the existing definitions and user-facing behavior except where the new rule explicitly changes it.
7. v3.0.0's administrator UI includes manual badge grant and rank editing. These are not to be carried forward where the new project decisions explicitly remove those operations.

## Implementation consequences

- Keep this source inventory as the migration baseline.
- Preserve all listed properties and tags unless a feature is explicitly discontinued; unresolved data remains preserved rather than discarded.
- Treat the v3.0.0 source property list as an initial source audit, not a guarantee that every world-registered property or external add-on state has been discovered.
- Build an explicit schema and conversion function for each persisted field before enabling migration.
- Migration must be resumable and idempotent. It must not set its completion marker until all required transformed data has passed validation and read-back verification.
- Do not remove legacy possession tags or source properties before successful verification.
- Do not claim atomicity for multi-property Dynamic Property writes; rollback is best-effort and failures must be surfaced.
