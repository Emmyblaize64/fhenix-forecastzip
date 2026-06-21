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
const DEPLOYER_PK =
  process.env.DEPLOYER_PRIVATE_KEY ??
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

const ORACLE_PK =
  process.env.ORACLE_PRIVATE_KEY ?? DEPLOYER_PK;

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
      url: process.env.SEPOLIA_RPC_URL ?? "https://rpc.sepolia.org",
      chainId: 11155111,
      accounts: [DEPLOYER_PK, ORACLE_PK],
    },
    "arb-sepolia": {
      url: process.env.ARBITRUM_SEPOLIA_RPC_URL ?? "https://sepolia-rollup.arbitrum.io/rpc",
      chainId: 421614,
      accounts: [DEPLOYER_PK, ORACLE_PK],
    },
    "base-sepolia": {
      url: process.env.BASE_SEPOLIA_RPC_URL ?? "https://sepolia.base.org",
      chainId: 84532,
      accounts: [DEPLOYER_PK, ORACLE_PK],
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
