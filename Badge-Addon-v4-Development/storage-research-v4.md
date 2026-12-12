# Storage architecture research — Bedrock Script API

Research date: 2026-12-12. Target source baseline: @minecraft/server 2.11.0 / Bedrock stable API documentation reviewed on Microsoft Learn.

## Verified API facts

1. Entity Dynamic Properties are available to Player because Player extends Entity. `getDynamicProperty`, `setDynamicProperty`, `getDynamicPropertyIds`, and `getDynamicPropertyTotalByteCount` are documented on Entity.
2. Microsoft multiplayer guidance explicitly states Dynamic Properties persist across server restarts and demonstrates both Player-scoped values and World-scoped shared values.
3. Entity `id` is documented as intended to remain consistent across loads of a world instance. The docs explicitly say not to parse its structure. Player `persistentId` is currently marked pre-release, so do not adopt it as the primary identifier for a stable release without confirming it is stable in the target stable module.
4. `getDynamicPropertyTotalByteCount()` reports the combined byte size of keys and values on that entity. The API documentation describes it as a diagnostic useful for spotting large per-entity data that may slow loading; it is not a published hard-capacity figure.
5. Minecraft 1.20.40 release notes state that previous count/size limits on Dynamic Properties were removed, while string Dynamic Property values remain limited to 32,767 bytes. Treat the per-string limit as a hard validation constraint; do not infer unlimited total practical capacity or unlimited performance.
6. Entity `setDynamicProperties()` accepts a record of multiple property values, but its documentation only describes setting multiple values and possible errors. It does not promise atomic commit, crash consistency, rollback, or transaction semantics.
7. Microsoft scripting performance guidance warns that too many native calls and processing too much data at once can cause lag/watchdog issues; it recommends profiling representative play sessions and splitting large work into batches.
8. Scoreboard objectives store numeric scores for participants and can enumerate participants/scores. They are useful for numeric values and visible ranking integrations, but are not a general replacement for JSON objects, strings, badge ownership arrays, histories, or structured per-player settings.

## Candidate trade-offs

### Player-scoped Dynamic Properties
- Strengths: native per-player ownership, persistent across sessions/restarts, no global monolithic player-data blob, natural fit for stats/settings/badge data.
- Constraints: player data is easiest to access while that Player entity is loaded/online; a separate world-level index may be needed for offline player lists, join order, and directory metadata. Actual byte usage should be monitored per player. Large JSON strings must be sharded below the documented string-value limit.
- Risk: do not assume offline Player objects can be opened or queried arbitrarily through the stable API.

### World-scoped Dynamic Properties
- Strengths: shared world registry and metadata, available without a Player object, useful for migration state, schema version, player directory, and small global indexes.
- Constraints: a single large JSON string risks the per-string limit and creates a shared write hotspot. Sharding and versioned writes are needed. Avoid copying every player's full record into one global blob.

### Scoreboard
- Strengths: numeric values and participant enumeration; convenient for online/offline numeric ranking views where scoreboard participant data is sufficient.
- Constraints: scores are numeric and not a general structured storage format. It cannot directly represent nested badge ownership, acquisition timestamps, profile settings, violation records, or arbitrary text. Avoid using it as the canonical source for the full Badge Add-on dataset.

## Provisional direction (not a final storage decision)

A hybrid layout appears most promising for further testing:
- Player Dynamic Properties as canonical storage for each player's structured data, divided into bounded logical records rather than one giant JSON blob.
- Small World Dynamic Properties for schema/migration state and a compact player directory/index (player ID, last known name, join order, index revision), not full player records.
- Scoreboard only if a later feature specifically benefits from numeric scoreboard integration; not canonical Badge Add-on storage.
- Keep all existing player records intact during migration; transform and verify each player when they next join, consistent with the already-approved offline-player migration approach.
- Validate string byte length before writes, monitor `getDynamicPropertyTotalByteCount()`, process large migrations in batches, and profile a representative 50–51 concurrent-player test rather than assuming 300+ simultaneous players.

This direction is provisional. Before selecting it, test actual storage throughput, per-player byte growth, world-index behavior, save/readback under simulated interruption, player ID continuity across restart/rejoin, and Realm persistence. No test here establishes Realm-specific guarantees.

## Official references
- Microsoft Learn, Entity Class: https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/entity?view=minecraft-bedrock-stable
- Microsoft Learn, Player Class: https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/player?view=minecraft-bedrock-stable
- Microsoft Learn, World Class: https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/world?view=minecraft-bedrock-stable
- Microsoft Learn, Building Multiplayer-Aware Scripts: https://learn.microsoft.com/en-us/minecraft/creator/documents/scripting/multiplayer-scripts?view=minecraft-bedrock-stable
- Microsoft Learn, Performance in Scripting: https://learn.microsoft.com/en-us/minecraft/creator/documents/scripting/script-performance?view=minecraft-bedrock-stable
- Minecraft 1.20.40 release notes (Dynamic Property limits): https://www.minecraft.net/en-us/article/1-20-40-update-available-bedrock

No final backend choice has been made. No Bedrock runtime, Realm, or performance test has been run.
