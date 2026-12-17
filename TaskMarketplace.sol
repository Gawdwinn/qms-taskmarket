// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title TaskMarketplace
 * @notice App-layer marketplace for optimization challenges on QMS Testnet (chain 19480).
 *         Clients publish a challenge and may lock a native-QMS reward in escrow.
 *         Solvers submit proposed solutions. The client shortlists / rejects / accepts;
 *         accepting a solution pays the escrowed reward to that solver.
 *
 * @dev    This is NOT the protocol-level proof-of-useful-work marketplace described in the
 *         QMS docs (that arrives with QMS v2). It is an ordinary EVM contract.
 *
 *         Compile for `prague` (or `cancun`), per https://docs.qms.finance/for-developers/evm-compatibility/
 *
 *         STATUS: written for this prototype, NOT audited. Compile it and run your own
 *         tests before trusting it with anything of value.
 *
 * Lifecycle
 *   Open        - accepting submissions
 *   InProgress  - the client shortlisted at least one submission
 *   Completed   - a solution was accepted and the reward paid
 *   Cancelled   - the client cancelled and the escrow was refunded
 *
 * Solver protection: once a submission is shortlisted the client cannot cancel until
 * the deadline plus REVIEW_GRACE has passed. Escrowed challenges therefore require a deadline.
 */
contract TaskMarketplace {
    enum ChallengeStatus { Open, InProgress, Completed, Cancelled }
    enum SubmissionStatus { Pending, Shortlisted, Rejected, Accepted }

    struct Challenge {
        address creator;
        uint64 createdAt;
        uint64 deadline; // unix seconds; 0 = none (only allowed when reward == 0)
        ChallengeStatus status;
        uint32 shortlisted;
        uint256 reward; // wei of native QMS held in escrow while Open / InProgress
        uint256 acceptedSubmissionId;
        string title;
        string category;
        string details; // JSON text produced by the front end
    }

    struct Submission {
        address solver;
        uint64 submittedAt;
        SubmissionStatus status;
        string content;
    }

    uint256 public constant MAX_TITLE_BYTES = 200;
    uint256 public constant MAX_CATEGORY_BYTES = 64;
    uint256 public constant MAX_DETAILS_BYTES = 8000;
    uint256 public constant MAX_CONTENT_BYTES = 8000;
    uint256 public constant MAX_SUBMISSIONS = 200;
    uint256 public constant REVIEW_GRACE = 7 days;

    Challenge[] private _challenges;
    mapping(uint256 => Submission[]) private _submissions;

    uint256 private _lock = 1;

    event ChallengeCreated(uint256 indexed id, address indexed creator, uint256 reward, uint64 deadline);
    event SubmissionCreated(uint256 indexed challengeId, uint256 indexed submissionId, address indexed solver);
    event SubmissionShortlisted(uint256 indexed challengeId, uint256 indexed submissionId);
    event SubmissionRejected(uint256 indexed challengeId, uint256 indexed submissionId);
    event SolutionAccepted(uint256 indexed challengeId, uint256 indexed submissionId, address indexed solver, uint256 reward);
    event ChallengeCancelled(uint256 indexed id, uint256 refunded);

    modifier nonReentrant() {
        require(_lock == 1, "Reentrancy");
        _lock = 2;
        _;
        _lock = 1;
    }

    modifier challengeExists(uint256 id) {
        require(id < _challenges.length, "No such challenge");
        _;
    }

    modifier onlyCreator(uint256 id) {
        require(msg.sender == _challenges[id].creator, "Only the challenge creator");
        _;
    }

    modifier isActive(uint256 id) {
        ChallengeStatus s = _challenges[id].status;
        require(s == ChallengeStatus.Open || s == ChallengeStatus.InProgress, "Challenge is closed");
        _;
    }

    // ───────────────────────── writes ─────────────────────────

    function createChallenge(
        string calldata title,
        string calldata category,
        string calldata details,
        uint64 deadline
    ) external payable returns (uint256 id) {
        uint256 tl = bytes(title).length;
        require(tl > 0 && tl <= MAX_TITLE_BYTES, "Bad title length");
        require(bytes(category).length <= MAX_CATEGORY_BYTES, "Category too long");
        require(bytes(details).length <= MAX_DETAILS_BYTES, "Details too long");

        if (deadline != 0) require(deadline > block.timestamp, "Deadline in the past");
        if (msg.value > 0) require(deadline != 0, "Escrow needs a deadline");

        id = _challenges.length;
        Challenge storage c = _challenges.push();
        c.creator = msg.sender;
        c.createdAt = uint64(block.timestamp);
        c.deadline = deadline;
        c.status = ChallengeStatus.Open;
        c.reward = msg.value;
        c.title = title;
        c.category = category;
        c.details = details;

        emit ChallengeCreated(id, msg.sender, msg.value, deadline);
    }

    function submitSolution(uint256 challengeId, string calldata content)
        external
        challengeExists(challengeId)
        isActive(challengeId)
        returns (uint256 submissionId)
    {
        Challenge storage c = _challenges[challengeId];
        require(msg.sender != c.creator, "Creator cannot submit");
        require(c.deadline == 0 || block.timestamp <= c.deadline, "Deadline passed");

        uint256 cl = bytes(content).length;
        require(cl > 0 && cl <= MAX_CONTENT_BYTES, "Bad content length");

        Submission[] storage subs = _submissions[challengeId];
        require(subs.length < MAX_SUBMISSIONS, "Too many submissions");

        submissionId = subs.length;
        Submission storage s = subs.push();
        s.solver = msg.sender;
        s.submittedAt = uint64(block.timestamp);
        s.status = SubmissionStatus.Pending;
        s.content = content;

        emit SubmissionCreated(challengeId, submissionId, msg.sender);
    }

    function shortlistSubmission(uint256 challengeId, uint256 submissionId)
        external
        challengeExists(challengeId)
        onlyCreator(challengeId)
        isActive(challengeId)
    {
        require(submissionId < _submissions[challengeId].length, "No such submission");
        Submission storage s = _submissions[challengeId][submissionId];
        require(s.status == SubmissionStatus.Pending, "Not pending");

        Challenge storage c = _challenges[challengeId];
        s.status = SubmissionStatus.Shortlisted;
        c.shortlisted += 1;
        c.status = ChallengeStatus.InProgress;

        emit SubmissionShortlisted(challengeId, submissionId);
    }

    function rejectSubmission(uint256 challengeId, uint256 submissionId)
        external
        challengeExists(challengeId)
        onlyCreator(challengeId)
        isActive(challengeId)
    {
        require(submissionId < _submissions[challengeId].length, "No such submission");
        Submission storage s = _submissions[challengeId][submissionId];
        require(
            s.status == SubmissionStatus.Pending || s.status == SubmissionStatus.Shortlisted,
            "Cannot reject"
        );

        Challenge storage c = _challenges[challengeId];
        if (s.status == SubmissionStatus.Shortlisted) {
            c.shortlisted -= 1;
            if (c.shortlisted == 0) c.status = ChallengeStatus.Open;
        }
        s.status = SubmissionStatus.Rejected;

        emit SubmissionRejected(challengeId, submissionId);
    }

    function acceptSubmission(uint256 challengeId, uint256 submissionId)
        external
        nonReentrant
        challengeExists(challengeId)
        onlyCreator(challengeId)
        isActive(challengeId)
    {
        require(submissionId < _submissions[challengeId].length, "No such submission");
        Submission storage s = _submissions[challengeId][submissionId];
        require(
            s.status == SubmissionStatus.Pending || s.status == SubmissionStatus.Shortlisted,
            "Cannot accept"
        );

        Challenge storage c = _challenges[challengeId];
        uint256 amount = c.reward;
        address solver = s.solver;

        // effects before interaction
        s.status = SubmissionStatus.Accepted;
        c.status = ChallengeStatus.Completed;
        c.acceptedSubmissionId = submissionId;

        if (amount > 0) {
            (bool ok, ) = solver.call{value: amount}("");
            require(ok, "Reward transfer failed");
        }

        emit SolutionAccepted(challengeId, submissionId, solver, amount);
    }

    function cancelChallenge(uint256 challengeId)
        external
        nonReentrant
        challengeExists(challengeId)
        onlyCreator(challengeId)
        isActive(challengeId)
    {
        Challenge storage c = _challenges[challengeId];
        if (c.status == ChallengeStatus.InProgress) {
            require(
                c.deadline != 0 && block.timestamp > uint256(c.deadline) + REVIEW_GRACE,
                "Shortlisted: wait for deadline + grace"
            );
        }

        uint256 amount = c.reward;
        c.status = ChallengeStatus.Cancelled;

        if (amount > 0) {
            (bool ok, ) = msg.sender.call{value: amount}("");
            require(ok, "Refund failed");
        }

        emit ChallengeCancelled(challengeId, amount);
    }

    // ───────────────────────── reads ─────────────────────────
    // Split into "core" (fixed-size) and "text" (strings) getters so the front end
    // can decode them with a small ABI decoder.

    function challengeCount() external view returns (uint256) {
        return _challenges.length;
    }

    function getChallengeCore(uint256 id)
        external
        view
        challengeExists(id)
        returns (
            address creator,
            uint64 createdAt,
            uint64 deadline,
            uint8 status,
            uint256 reward,
            uint256 acceptedSubmissionId,
            uint256 submissionCount
        )
    {
        Challenge storage c = _challenges[id];
        return (
            c.creator,
            c.createdAt,
            c.deadline,
            uint8(c.status),
            c.reward,
            c.acceptedSubmissionId,
            _submissions[id].length
        );
    }

    function getChallengeText(uint256 id)
        external
        view
        challengeExists(id)
        returns (string memory title, string memory category, string memory details)
    {
        Challenge storage c = _challenges[id];
        return (c.title, c.category, c.details);
    }

    function getSubmissionCore(uint256 challengeId, uint256 submissionId)
        external
        view
        challengeExists(challengeId)
        returns (address solver, uint64 submittedAt, uint8 status)
    {
        require(submissionId < _submissions[challengeId].length, "No such submission");
        Submission storage s = _submissions[challengeId][submissionId];
        return (s.solver, s.submittedAt, uint8(s.status));
    }

    function getSubmissionContent(uint256 challengeId, uint256 submissionId)
        external
        view
        challengeExists(challengeId)
        returns (string memory)
    {
        require(submissionId < _submissions[challengeId].length, "No such submission");
        return _submissions[challengeId][submissionId].content;
    }
}
