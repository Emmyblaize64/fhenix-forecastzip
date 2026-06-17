// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

// ─────────────────────────────────────────────────────────────
//  MockPredictionVaultCoFHE
//
//  Test double for PredictionVault used in Scorer.test.ts.
//  Replicates the CoFHE vault interface without any FHE calls.
//
//  allowDecrypt() → emits PredictionDecryptAllowed with a fake ctHash
//  scoreReveal()  → returns plaintext directly (skips publishDecryptResult)
//
//  NEVER deploy to production.
// ─────────────────────────────────────────────────────────────

contract MockPredictionVaultCoFHE {

    address public scorer;

    mapping(uint256 => mapping(address => uint64))  public mockPrices;
    mapping(uint256 => mapping(address => bool))    public hasPredicted;
    mapping(uint256 => mapping(address => bool))    public hasRevealed;
    mapping(uint256 => address[])                   private _participants;

    event PredictionDecryptAllowed(uint256 indexed roundId, address indexed user, uint256 ctHash);

    modifier onlyScorer() {
        require(msg.sender == scorer, "MockVault: not scorer");
        _;
    }

    function setScorer(address scorer_) external { scorer = scorer_; }

    function setMockPrediction(uint256 roundId, address user, uint64 price) external {
        mockPrices[roundId][user]   = price;
        hasPredicted[roundId][user] = true;
        _participants[roundId].push(user);
    }

    function allowDecrypt(uint256 roundId, address user)
        external onlyScorer returns (uint256 ctHashValue)
    {
        ctHashValue = uint256(keccak256(abi.encode(roundId, user)));
        emit PredictionDecryptAllowed(roundId, user, ctHashValue);
    }

    function scoreReveal(
        uint256 roundId,
        address user,
        uint64  plaintext,
        bytes calldata
    ) external onlyScorer returns (uint64) {
        require(hasPredicted[roundId][user],  "MockVault: no prediction");
        require(!hasRevealed[roundId][user],  "MockVault: already revealed");
        hasRevealed[roundId][user] = true;
        return plaintext;
    }

    function getParticipants(uint256 roundId) external view returns (address[] memory) {
        return _participants[roundId];
    }

    function participantCount(uint256 roundId) external view returns (uint256) {
        return _participants[roundId].length;
    }
}
