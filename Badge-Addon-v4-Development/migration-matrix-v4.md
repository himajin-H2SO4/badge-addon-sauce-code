# v3.0.0 → v4.0.0 legacy migration inventory

Source reviewed: `Badge-Addon_BP/scripts/main.js`, `config.js`, and `badges.js` on `rebuild/v4.0.0-dev`, whose source baseline is the audited v3.0.0 code. This is a static source inventory, not a live-world inventory. Dynamic property presence and actual values vary by player/world.

## Dynamic Properties

| Legacy property | Source type / shape | Migration handling |
|---|---|---|
| `badge:playtime_seconds` | number | Preserve |
| `badge:login_streak` | number | Preserve |
| `badge:last_login_date` | string (JST date) | Preserve |
| `badge:total_login_days` | number | Preserve |
| `badge:move_distance` | number | Preserve |
| `badge:placed_blocks` | number | Preserve |
| `badge:broken_blocks` | number | Preserve |
| `badge:block_category_counts` | JSON object with `placed` / `broken` groups and seven category counters | Preserve and validate |
| `badge:bread_collection` | JSON string array | Preserve |
| `badge:unhealthy_bread_collection_v1` | JSON string array | Preserve |
| `badge:xmas_bread_collection` | JSON string array | Preserve |
| `badge:xmas_snowman_count` | number | Preserve |
| `badge:approved_bug_reports` | number | Preserve |
| `badge:idea_adoptions` | number | Preserve |
| `badge:approved_grief_reports` | number | Preserve |
| `badge:display_order_v1` | JSON string array | Preserve as legacy order; normalize only after successful transformation |
| `badge:earned_at_v1` | JSON object of badge IDs to nonnegative timestamps | Preserve and validate |
| `badge:management_history_v1` | JSON array of `count_adjustment` and `badge_revoked` records | Preserve and validate |
| `badge:migration_v1` | boolean | Retain as legacy marker; do not use as v4 migration completion marker |
| `badge:was_operator_v1` | boolean | Preserve |
| `badge:rank_display` | string | Preserve as legacy display text; not rank ownership |
| `badge:public_profile` | boolean | Preserve |
| `badge:public_stats` | boolean | Preserve |
| `badge:public_ranking` | boolean | Preserve |
| `badge:public_badges` | boolean | Preserve |
| `badge:discord_linked_v1` | boolean | Preserve |
| `badge:discord_username_v1` | string | Preserve |
| `server:violation_points` | number | Preserve |
| `server:violation_last_add` | number timestamp | Preserve |
| `server:violation_decay_periods` | number | Preserve |
| `server:violation_decay_check_day` | string date | Preserve |
| `server:violation_record_count` | number | Preserve and reconcile with record indexes |
| `server:violation_record_N` | JSON record with matching integer ID, timestamp, action, delta, description, admin, relatedId | Preserve; missing/orphaned indexes block migration pending review |

## Tags

| Tag family | Meaning / handling |
|---|---|
| `badge-<id>` | Legacy badge possession tags. Known IDs migrate to internal v4 possession data. Unknown IDs are preserved for review; do not silently delete. |
| `badge_<suffix>` | Separate legacy underscore family used by v3.0.0's old migration helper. Preserve and classify independently; do not confuse with `badge-<id>`. |
| `badge_admin`, `Server-Admin` | Permission tags. Never migrate as badge possession. |
| `rank_<id>` | Rank ownership tags. Preserve; rank ownership remains tag-derived in v4. |
| `stamp_N`, `secret_cmd_N`, `cevent_star`, `cevent_stamp_N` | Progress/event tags. Preserve unless a specific completed feature migration proves a tag obsolete. |
| `luminote_installed`, `luminote_music_off`, `luminote_volume_<value>` | Luminote integration state. Preserve for the retained integration. |
| Any other tag | Preserve as unclassified legacy data until its origin and use are established. |

## Important compatibility notes

- The v3.0.0 one-time Discord code is transient, not a stored player property. It is generated from player name, normalized Discord username, a configured HMAC secret, and a time slot. Preserve linked state and username; do not persist an old one-time code as player data.
- The checked repository config contains a placeholder Discord secret. Production secret/configuration has not been verified; exact cross-version verification compatibility remains unconfirmed.
- The old `badge:migration_v1` helper handles the underscore-prefixed family and awards the beta badge; it is not the v4 possession migration.
- The inventory is based on source declarations and read/write sites. It does not establish which keys exist in a live world, nor does it authorize deletion. Migration must snapshot actual IDs/tags, validate, transform, read back, and only then mark completion or remove eligible legacy tags.
- No live-world migration, Bedrock runtime test, or production-secret check has been performed.
