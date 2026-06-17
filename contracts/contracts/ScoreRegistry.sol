// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "./interfaces/IFhenixForecast.sol";
import "./libraries/ScoringLib.sol";

// ─────────────────────────────────────────────────────────────
//  ScoreRegistry
//
//  Persists user profiles across all rounds:
//    - Total points (lifetime)
//    - Current and best streak
//    - Round count, win count
//    - Sorted leaderboard address list (maintained on every update)
//
//  Only the Scorer contract can write to this registry.
//
//  Leaderboard design:
//    We maintain a sorted `address[]` array.
//    On each update we binary-search the user's old position,
//    remove it, then insert at the correct new position.
//    This is O(n) in the worst case per update, but with the
//    participant cap (500) the gas cost is bounded and acceptable
//    for a hackathon / testnet deployment.
//    Production upgrade path: replace with a rank-indexed mapping
//    or off-chain indexing via The Graph.
// ─────────────────────────────────────────────────────────────

contract ScoreRegistry is Ownable2Step, IFhenixForecast {
    using ScoringLib for *;

    // ─── State ────────────────────────────────────────────────

    /// @dev Authorised Scorer contract.
    address public scorer;

    /// @dev user → UserProfile.
    mapping(address => UserProfile) private _profiles;

    /// @dev Sorted leaderboard (descending by totalPoints).
    ///      Index 0 = highest score.
    address[] private _leaderboard;

    /// @dev Quick lookup: is this address already on the leaderboard?
    mapping(address => bool) private _onLeaderboard;

    // ─── Constructor ──────────────────────────────────────────

    constructor(address initialOwner) Ownable2Step() {
        _transferOwnership(initialOwner);
    }

    // ─── Modifiers ────────────────────────────────────────────

    modifier onlyScorer() {
        if (msg.sender != scorer) revert Unauthorized();
        _;
    }

    // ─── Owner admin ──────────────────────────────────────────

    function setScorer(address scorer_) external onlyOwner {
        if (scorer_ == address(0)) revert ZeroAddress();
        scorer = scorer_;
    }

    // ─── Score writes (Scorer only) ───────────────────────────

    /// @notice Record a scored prediction for a user.
    ///         Called by Scorer for each participant after decryption.
    ///
    /// @param user         Wallet address.
    /// @param roundId      The round just scored.
    /// @param pointsEarned Net points (base × streak multiplier).
    /// @param basePoints_  Raw tier points before multiplier.
    /// @param isWinner     True if this user ranked first in the round.
    function recordScore(
        address user,
        uint256 roundId,
        uint256 pointsEarned,
        uint256 basePoints_,
        bool    isWinner
    ) external onlyScorer {
        UserProfile storage p = _profiles[user];

        // Initialise new users
        if (p.wallet == address(0)) {
            p.wallet = user;
        }

        // Update streak first (uses base points before multiplier)
        if (ScoringLib.extendsStreak(basePoints_)) {
            p.currentStreak++;
            if (p.currentStreak > p.bestStreak) {
                p.bestStreak = p.currentStreak;
            }
        } else {
            p.currentStreak = 0;
        }

        // Update totals
        p.totalPoints  += pointsEarned;
        p.roundsEntered++;
        p.lastRoundId   = uint64(roundId);
        if (isWinner) p.roundsWon++;

        // Reposition on leaderboard
        _updateLeaderboard(user);

        emit ProfileUpdated(user, p.totalPoints, p.currentStreak);
    }

    // ─── Leaderboard maintenance ──────────────────────────────

    /// @dev Insert / reposition a user in the sorted leaderboard.
    function _updateLeaderboard(address user) private {
        uint256 userPoints = _profiles[user].totalPoints;

        if (_onLeaderboard[user]) {
            // Remove from current position
            _removeFromLeaderboard(user);
        } else {
            _onLeaderboard[user] = true;
        }

        // Binary-search for insertion point (descending order)
        uint256 len = _leaderboard.length;
        uint256 lo  = 0;
        uint256 hi  = len;

        while (lo < hi) {
            uint256 mid = (lo + hi) >> 1;
            if (_profiles[_leaderboard[mid]].totalPoints >= userPoints) {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }

        // Insert at position lo
        _leaderboard.push(address(0)); // extend
        for (uint256 i = len; i > lo; i--) {
            _leaderboard[i] = _leaderboard[i - 1];
        }
        _leaderboard[lo] = user;
    }

    /// @dev Remove a user from the leaderboard array (linear scan).
    function _removeFromLeaderboard(address user) private {
        uint256 len = _leaderboard.length;
        for (uint256 i = 0; i < len; i++) {
            if (_leaderboard[i] == user) {
                // Shift left
                for (uint256 j = i; j < len - 1; j++) {
                    _leaderboard[j] = _leaderboard[j + 1];
                }
                _leaderboard.pop();
                return;
            }
        }
    }

    // ─── Views ────────────────────────────────────────────────

    /// @notice Full profile for one user.
    function getProfile(address user) external view returns (UserProfile memory) {
        return _profiles[user];
    }

    /// @notice On-chain rank (1-indexed). Returns 0 if user not ranked.
    function getRank(address user) external view returns (uint256) {
        if (!_onLeaderboard[user]) return 0;
        uint256 len = _leaderboard.length;
        for (uint256 i = 0; i < len; i++) {
            if (_leaderboard[i] == user) return i + 1;
        }
        return 0;
    }

    /// @notice Paginated leaderboard entries.
    /// @param offset Zero-indexed start position.
    /// @param limit  Max entries to return.
    function getLeaderboard(uint256 offset, uint256 limit)
        external
        view
        returns (LeaderboardEntry[] memory entries)
    {
        uint256 total = _leaderboard.length;
        if (offset >= total) return new LeaderboardEntry[](0);
        uint256 end = offset + limit > total ? total : offset + limit;

        entries = new LeaderboardEntry[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            address addr = _leaderboard[i];
            UserProfile storage p = _profiles[addr];
            entries[i - offset] = LeaderboardEntry({
                wallet:        addr,
                totalPoints:   p.totalPoints,
                currentStreak: p.currentStreak,
                roundsEntered: p.roundsEntered,
                rank:          uint32(i + 1)
            });
        }
    }

    /// @notice Total number of ranked users.
    function leaderboardSize() external view returns (uint256) {
        return _leaderboard.length;
    }

    /// @notice Batch profile lookup for multiple addresses.
    function getProfiles(address[] calldata users)
        external
        view
        returns (UserProfile[] memory profiles)
    {
        profiles = new UserProfile[](users.length);
        for (uint256 i = 0; i < users.length; i++) {
            profiles[i] = _profiles[users[i]];
        }
    }
}
