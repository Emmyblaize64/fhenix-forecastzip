---
name: Contract compile fixes
description: Bugs found and fixed to get all 4 Fhenix Forecast contracts compiling against OZ v5 + cofhe-contracts 0.1.3
---

## OZ v5 Ownable2Step constructor

**Rule:** In OZ v5, `Ownable2Step` has no own constructor — it inherits `Ownable(address initialOwner)`. Call `Ownable(initialOwner)` directly in the child constructor, not `Ownable2Step()`. Remove manual `_transferOwnership(initialOwner)` — the parent handles it.

**Applied to:** RoundManager, PredictionVault, ScoreRegistry, Scorer.

**Why:** OZ v4→v5 made `Ownable`'s constructor non-empty and required. The old pattern `Ownable2Step() { _transferOwnership(x) }` compiles in v4 but fails in v5 with "No arguments passed to the base constructor".

## euint64.unwrap() returns bytes32, not uint256

**Rule:** `euint64.unwrap(ct)` returns `bytes32` (the raw cofhe-contracts user-defined type). Always cast: `uint256(euint64.unwrap(ct))` when the return type or assignment target is `uint256`.

**Applied to:** PredictionVault.allowDecrypt() and getPredictionHandle().

## RoundClosed event argument mismatch

**Rule:** `IFhenixForecast.RoundClosed` is `event RoundClosed(uint256 indexed roundId)` — one arg only. `IFhenixForecast.RoundRevealing` takes `(uint256 indexed roundId, uint64 actualPrice)`. RoundManager.submitResult() transitions to `Revealing`, so it must emit `RoundRevealing`, not `RoundClosed`.

## @cofhe/mock-contracts TestBed.sol patch

`@cofhe/mock-contracts@0.5.1` calls `ITaskManager.createDecryptTask()` which was removed from `@fhenixprotocol/cofhe-contracts@0.1.3`'s `ITaskManager` interface. Patched in node_modules by replacing the call with `FHE.allowPublic(eNumber)`. This is a mock-only file — no production impact.

**Why:** Version mismatch between mock-contracts (0.5.1) and the cofhe-contracts ITaskManager interface (0.1.3). Only one version of mock-contracts exists on npm — cannot upgrade.

## hardhat-toolbox missing peer deps

`@nomicfoundation/hardhat-toolbox` does not auto-install its peer deps. Must run explicitly:
- `@nomicfoundation/hardhat-chai-matchers`, `@nomicfoundation/hardhat-ignition-ethers`, `@nomicfoundation/hardhat-network-helpers`, `@nomicfoundation/hardhat-verify`, `@typechain/ethers-v6`, `@typechain/hardhat`, `typechain`
- Then also: `@nomicfoundation/hardhat-ignition`, `@nomicfoundation/ignition-core`

Use `--legacy-peer-deps` for all installs in contracts/.

## Hardhat telemetry prompt

Hardhat 2.x prompts interactively for telemetry consent. Suppress by piping `printf 'y\n' |` in front of `npx hardhat` commands. Creating `~/.hardhat/telemetry.json` with `{"consent":true}` did NOT reliably suppress it.
