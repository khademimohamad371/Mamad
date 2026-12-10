import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  const Factory = await ethers.getContractFactory("FlashArbitrageArbitrum");
  const contract = await Factory.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log("FlashArbitrageArbitrum deployed to:", address);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
