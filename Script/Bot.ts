import { ethers } from "ethers";

const RPC = process.env.ARBITRUM_RPC_URL!;
const PRIVATE_KEY = process.env.PRIVATE_KEY!;

const provider = new ethers.JsonRpcProvider(RPC);
const wallet = new ethers.Wallet(PRIVATE_KEY, provider);

const ARB_CONTRACT_ADDRESS = process.env.ARB_CONTRACT_ADDRESS!;

const ARB_ABI = [
  "function executeArbitrage((address,uint256,address,address,address,uint24,uint256)) external",
  "event ArbitrageExecuted(uint256 profit, address token)"
];

const UNISWAP_V3_ROUTER = "0xE592427A0AEce92De3Edee1F18E0157C05861564";
const CAMELOT_V2_ROUTER = "0xc873fEcbd354f5A56E00E710B90EF4201db2448d";
const WETH = "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1";
const USDC = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";

const POOL_ABI = [
  "function slot0() external view returns (uint160 sqrtPriceX96, int24 tick, uint16 oi, uint16 oc, uint16 ocn, uint8 fp, bool unlocked)"
];

// نمونه آدرس استخر Uniswap V3 WETH/USDC (fee 500)
const UNISWAP_POOL = "0xC6962004f452bE9203591991D15f6b388e09E8D0";

async function getUniswapPrice(poolAddress: string): Promise<number> {
  const pool = new ethers.Contract(poolAddress, POOL_ABI, provider);
  const slot0 = await pool.slot0();
  const sqrtPriceX96 = BigInt(slot0.sqrtPriceX96);
  // WETH (18 dec) / USDC (6 dec): price = (sqrtPriceX96^2 / 2^192) * 10^(18-6)
  const price = Number((sqrtPriceX96 * sqrtPriceX96) / (1n << 64n)) / 1e6 / 1e12;
  return price;
}

async function main() {
  const arbContract = new ethers.Contract(ARB_CONTRACT_ADDRESS, ARB_ABI, wallet);
  console.log("Bot started. Watching prices...");

  setInterval(async () => {
    try {
      const priceUni = await getUniswapPrice(UNISWAP_POOL);
      // اینجا باید قیمت Camelot از subgraph یا استخر V2 خوانده شود
      const priceCamelot = priceUni * 1.001; // مقدار placeholder برای تست

      const spread = Math.abs(priceUni - priceCamelot) / Math.min(priceUni, priceCamelot);
      console.log(`Uni: ${priceUni.toFixed(2)} | Camelot: ${priceCamelot.toFixed(2)} | Spread: ${(spread * 100).toFixed(3)}%`);

      const MIN_SPREAD = 0.003; // ۰.۳٪
      if (spread < MIN_SPREAD) return;

      const buyOnUni = priceUni < priceCamelot;
      const params = {
        tokenBorrow: WETH,
        amountBorrow: ethers.parseEther("1"),
        tokenOut: USDC,
        buyDexRouter: buyOnUni ? UNISWAP_V3_ROUTER : CAMELOT_V2_ROUTER,
        sellDexRouter: buyOnUni ? CAMELOT_V2_ROUTER : UNISWAP_V3_ROUTER,
        buyFee: 500,
        minProfit: ethers.parseEther("0.001"),
      };

      console.log("Opportunity detected, executing...");
      const tx = await arbContract.executeArbitrage(params, { gasLimit: 1_500_000 });
      const receipt = await tx.wait();
      console.log("Success:", receipt.hash);
    } catch (e: any) {
      console.log("Skipped (not profitable or reverted):", e.shortMessage || e.message);
    }
  }, 12_000);
}

main().catch(console.error);
