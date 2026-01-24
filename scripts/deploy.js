const hre = require("hardhat");

async function main() {
  console.log("Deploying ZK Contracts...");

  // 1. Deploy Verifier
  const Verifier = await hre.ethers.getContractFactory("Groth16Verifier");
  const verifier = await Verifier.deploy();
  await verifier.waitForDeployment();
  const verifierAddress = await verifier.getAddress();
  console.log("Groth16Verifier deployed to:", verifierAddress);

  // 2. Deploy Main Contract
  const AgeVerification = await hre.ethers.getContractFactory("AgeVerificationZKP");
  const ageContext = await AgeVerification.deploy(verifierAddress);
  await ageContext.waitForDeployment();
  const ageAddress = await ageContext.getAddress();
  console.log("AgeVerificationZKP deployed to:", ageAddress);

  // Save Config for Frontend
  const fs = require('fs');
  const config = `NEXT_PUBLIC_CONTRACT_ADDRESS=${ageAddress}\n`;

  // Append or write to .env.local
  // For now just log it clearly
  console.log("\nUpdate your .env.local with:");
  console.log(config);

  // Attempt verification on Etherscan (only if on Sepolia)
  if (hre.network.name === "sepolia") {
    console.log("Waiting for block confirmations to verify...");
    // await ageContext.deploymentTransaction().wait(5); 
    // await hre.run("verify:verify", { address: ageAddress, constructorArguments: [verifierAddress] });
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
