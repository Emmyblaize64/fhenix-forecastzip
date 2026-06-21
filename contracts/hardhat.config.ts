import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import "@nomicfoundation/hardhat-ethers";
import "@cofhe/hardhat-plugin";          // replaces: fhenix-hardhat-plugin + fhenix-hardhat-network
import "hardhat-contract-sizer";
import "hardhat-gas-reporter";
import "solidity-coverage";
import "./tasks/oracle";
import * as dotenv from "dotenv";

dotenv.config();

// ─── Private keys ────────────────────────────────────────────
// The deployer wallet can double as the oracle wallet for local testing
// and testnet deployments — no on-chain restriction prevents this.
// Set ORACLE_PRIVATE_KEY only when you want a dedicated oracle address
// (recommended for mainnet / production).

/**
 * Normalise and validate a raw private key string.
 * Accepts: 64-char hex  OR  0x + 64-char hex.
 * Returns the normalised `0x<64-char-hex>` form, or null if invalid.
 */
function normalizeKey(raw: string): string | null {
  const hex = raw.trim().replace(/^0x/i, "");
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) return null;
  return `0x${hex.toLowerCase()}`;
}

/**
 * Build the accounts array for testnet networks.
 * Returns an empty array (no accounts) if DEPLOYER_PRIVATE_KEY is absent or
 * not a valid 64-char hex key — this prevents Hardhat from failing at config
 * load time; the deploy will fail at runtime with a clear "no accounts" error.
 */
function testnetAccounts(): string[] {
  const raw = process.env.DEPLOYER_PRIVATE_KEY;
  if (!raw) return [];
  const deployer = normalizeKey(raw);
  if (!deployer) {
    console.warn(
      "\n⚠  DEPLOYER_PRIVATE_KEY is not a valid private key (expected 64 hex characters).\n" +
      "   Testnet deployment will not work until a valid key is set.\n"
    );
    return [];
  }
  const oracleRaw = process.env.ORACLE_PRIVATE_KEY;
  const oracle = oracleRaw ? (normalizeKey(oracleRaw) ?? deployer) : deployer;
  return [deployer, oracle];
}

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.28",             // CoFHE contracts require 0.8.28
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
      viaIR: true,
      // Explicitly pinned to cancun: verified against a real CoFHE project's
      // compile log ("Compiled N Solidity files successfully (evm target: cancun)").
      // Hardhat's own default for solc >=0.8.20 is the more conservative "paris"
      // (to protect chains without PUSH0 support), which could silently produce
      // different bytecode than what CoFHE's contracts/coprocessor expect.
      evmVersion: "cancun",
    },
  },

  // @cofhe/hardhat-plugin auto-injects:
  //   hardhat   — local mock network (mocks deployed automatically)
  //   eth-sepolia
  //   arb-sepolia
  //   base-sepolia
  // Override only if you need custom RPC URLs.
  networks: {
    hardhat: {
      chainId: 31337,
    },
    "eth-sepolia": {
      url: process.env.SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com",
      chainId: 11155111,
      accounts: testnetAccounts(),
    },
    "arb-sepolia": {
      url: process.env.ARBITRUM_SEPOLIA_RPC_URL ?? "https://sepolia-rollup.arbitrum.io/rpc",
      chainId: 421614,
      accounts: testnetAccounts(),
    },
    "base-sepolia": {
      url: process.env.BASE_SEPOLIA_RPC_URL ?? "https://sepolia.base.org",
      chainId: 84532,
      accounts: testnetAccounts(),
    },
  },

  // CoFHE-specific plugin config
  cofhe: {
    logMocks: true,              // log FHE ops during tests
    gasWarning: true,
    mocksDeployVerbosity: "v",
  },

  gasReporter: {
    enabled: process.env.REPORT_GAS === "true",
    currency: "USD",
    outputFile: "gas-report.txt",
    noColors: true,
  },

  contractSizer: {
    alphaSort: true,
    runOnCompile: false,
    disambiguatePaths: false,
  },

  typechain: {
    outDir: "typechain-types",
    target: "ethers-v6",
  },

  paths: {
    sources:   "./contracts",
    tests:     "./test",
    cache:     "./cache",
    artifacts: "./artifacts",
  },
};

export default config;
