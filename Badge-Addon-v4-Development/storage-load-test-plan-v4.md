# Storage and load test plan — v4.0.0

Date: 2026-12-12  
Baseline: v3.0.0 source in `rebuild/v4.0.0-dev`, @minecraft/server 2.11.0.  
Purpose: compare storage layouts and write policies under the expected Realm population without mistaking a Node.js mock benchmark for Bedrock performance.

## 1. Workload facts from v3.0.0 source

- `updatePlaytime` reads `badge:playtime_seconds` and writes it once per 20 ticks (one second), inside the periodic loop.
- The periodic loop also runs violation decay, Christmas checks, all badge-condition checks, equipment/head checks, operator synchronization, and name-tag refresh once per 20 ticks per online player.
- Movement location/dimension sampling runs every tick for each online player; accumulated movement is persisted every 20 ticks.
- Therefore, at 51 simultaneous players, playtime alone causes at least 51 Dynamic Property reads + 51 writes per second (102 calls/second), before movement persistence, block events, badge ownership writes, UI reads, and the other periodic checks. This is a source-derived call count, not a measured time or claim that the current add-on is too slow.

## 2. Population scenarios

Run each applicable scenario in a disposable test world first, then a controlled Realm test if available.

| Scenario | Connected players | Duration | Purpose |
|---|---:|---:|---|
| Solo baseline | 1 | 15 min | Establish minimum overhead |
| Typical | 10 | 20 min | Normal small group |
| Busy | 25 | 30 min | Mid-load behavior |
| Expected maximum | 51 | 30–60 min | Target concurrent load |
| Join burst | 10, then 25, then 51 | Each batch, observe 5 min | Initialization/migration spikes |
| Sequential population | 300 distinct accounts over separate sessions | As available | Directory/index growth; not 300 concurrent players |

Use comparable worlds, scripts, devices, and gameplay for each candidate. Do not use real player data for destructive tests.

## 3. Gameplay mix

For each sustained-load scenario, include:
- idle players and active players;
- normal block placement and breaking;
- movement across dimensions and normal movement;
- profile/ranking screens opened by several players;
- badge acquisition/revocation threshold transitions;
- player leave/rejoin;
- a mix of new and returning test accounts.

Do not force every player to open menus simultaneously unless specifically testing a burst.

## 4. Measurements

Collect at least:
- script profiler total/self time and call counts for storage, periodic checks, movement, profile/ranking, and migration paths;
- tick responsiveness, watchdog warnings, script errors, and UI response delay;
- Dynamic Property reads/writes per second, grouped by feature;
- per-player Dynamic Property byte count and largest string value in bytes;
- write queue depth, oldest queued operation age, failures, readback mismatches, rollback failures;
- player join initialization time and migration batch duration;
- world directory size, lookup time, and update frequency;
- memory growth over the run.

Use the official Script Profiler during representative gameplay. Compare identical scenario captures. Do not invent a universal millisecond pass threshold: use baseline comparison and check that the game remains responsive without watchdog warnings or unbounded queues.

## 5. Storage candidate comparison

Compare the following candidates using the same workload and identical logical data:
1. Player Dynamic Properties with bounded logical records.
2. Player Dynamic Properties plus a compact World Dynamic Property directory/index.
3. Scoreboard-backed numeric values only as a limited comparator, not as a complete replacement for structured data.

For candidates 1 and 2, test both small independent properties and bounded JSON records. Measure read/write counts and bytes, not only elapsed wall time. Test record sizes at representative, 50th-percentile, 95th-percentile, and deliberately oversized values. Reject any serialized string that exceeds the documented 32,767-byte value limit before calling the API.

## 6. Reliability and interruption tests

Use a disposable test world and controlled fault injection in the pure storage layer:
- fail before first write;
- fail after each write position in a multi-record update;
- simulate readback mismatch;
- simulate rollback failure;
- corrupt JSON, wrong types, missing fields, negative counters, and unknown fields;
- interrupt a migration between snapshot, transform, write, readback verification, and completion marker;
- retry the same migration to verify idempotence;
- test duplicate simultaneous updates to the same player's record;
- disconnect/rejoin during queued work.

Required outcome: never mark a migration complete until every target record has been read back and validated; never delete old data before that point; on ambiguous failure preserve both old and candidate data and require safe recovery rather than defaulting/resetting.

Mock/fault-injection results validate JavaScript logic only. They do not prove Bedrock persistence or Realm crash consistency.

## 7. Playtime write-policy experiment

The v3.0.0 baseline persists playtime every second. Compare:
- immediate one-second persistence;
- short bounded checkpoint interval;
- longer bounded checkpoint interval.

For each option, record Dynamic Property calls and worst-case uncommitted playtime after forced process/world interruption. A longer interval reduces writes but increases the possible lost interval; do not choose it without explicitly accepting that data-loss bound. Do not silently change the existing playtime accuracy semantics.

## 8. Preliminary pass/fail gates

Pass only if:
- no unexplained script errors or watchdog warnings;
- queue depth remains bounded and drains after bursts;
- no lost or duplicated counters in controlled event tests;
- no migration marker on any failed/incomplete migration;
- old data remains available until verified completion;
- all serialized values remain below the API string-value limit;
- performance does not materially regress against the same v3.0.0 baseline;
- 51-player scenario remains responsive for the full sustained run;
- 300-account sequential directory growth remains bounded and lookup time does not grow unacceptably.

Any failure is a blocker; adjust design and rerun the same scenario.

## 9. Known limits

- Script Profiler captures local script execution; it does not alone establish Realm storage latency or crash durability.
- Node.js benchmarks/mocks are not representative of Minecraft engine native-call costs.
- No Bedrock or Realm performance measurements have been run as part of authoring this plan.
- The plan does not select the final storage backend or commit to a playtime checkpoint interval.
