// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

interface IGroth16Verifier {
    function verifyProof(
        uint[2] calldata _pA,
        uint[2][2] calldata _pB,
        uint[2] calldata _pC,
        uint[4] calldata _pubSignals
    ) external view returns (bool);
}

/**
 * @title AgeVerificationZKP
 * @notice Real ZK-SNARK Age Verification using Groth16
 */
contract AgeVerificationZKP {
    IGroth16Verifier public verifier;

    event ProofSubmitted(address indexed user, uint256 timestamp);

    struct ProofData {
        uint256 timestamp;
        bool verified;
    }

    mapping(address => ProofData) public userProofs;

    constructor(address _verifier) {
        verifier = IGroth16Verifier(_verifier);
    }

    function submitProof(
        uint[2] calldata _pA,
        uint[2][2] calldata _pB,
        uint[2] calldata _pC,
        uint[4] calldata _pubSignals
    ) external {
        // _pubSignals = [proofValid, ageCommitment, documentHash, timestamp]
        // We verify the proof against the Verifier contract
        require(verifier.verifyProof(_pA, _pB, _pC, _pubSignals), "Invalid ZK Proof");

        // Verify public signal constraints if needed (e.g. proofValid == 1)
        // signal[0] is usually output. Check your circuit.
        // Assuming signal[0] is proofValid (must be 1)
        require(_pubSignals[0] == 1, "Proof logic failed");

        // Use timestamp from signals to prevent replay/old proofs?
        // _pubSignals[3] is timestamp
        require(_pubSignals[3] <= block.timestamp + 300, "Future timestamp");
        require(_pubSignals[3] >= block.timestamp - 1 hours, "Proof expired");

        userProofs[msg.sender] = ProofData({
            timestamp: block.timestamp,
            verified: true
        });

        emit ProofSubmitted(msg.sender, block.timestamp);
    }

    function isUserVerified(address user) external view returns (bool) {
        return userProofs[user].verified;
    }
}
