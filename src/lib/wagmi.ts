import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import {
  metaMaskWallet,
  rainbowWallet,
  walletConnectWallet,
  coinbaseWallet,
  injectedWallet,
} from "@rainbow-me/rainbowkit/wallets";
import { sepolia, arbitrumSepolia } from "viem/chains";
import { http, fallback } from "wagmi";

// ─────────────────────────────────────────────────────────────
//  CoFHE network support
//
//  Fhenix migrated from standalone Fhenix L1 testnets (Helium,
//  Frontier — both now retired) to a coprocessor model: CoFHE
//  contracts deploy on standard public EVM testnets and call out
//  to the Fhenix Threshold Network for FHE operations.
//
//  Supported networks (per @cofhe/hardhat-plugin and CoFHE docs):
//    - Ethereum Sepolia   (chainId 11155111)
//    - Arbitrum Sepolia   (chainId 421614)
//    - Base Sepolia       (chainId 84532) — add if needed
//
//  These are viem's built-in chain definitions — no custom Chain
//  object needed, since they're standard public testnets.
// ─────────────────────────────────────────────────────────────

export { sepolia, arbitrumSepolia };

// ─── WalletConnect project ID ─────────────────────────────
// Create a free project at https://cloud.walletconnect.com
// Set NEXT_PUBLIC_WC_PROJECT_ID in .env.local
const WC_PROJECT_ID =
  process.env.NEXT_PUBLIC_WC_PROJECT_ID ?? "YOUR_WALLETCONNECT_PROJECT_ID";

// ─── Wagmi config ─────────────────────────────────────────
//
// Explicit transports are required because viem's built-in Sepolia
// default RPC (rpc.sepolia.org) is currently returning 404, which
// causes all useReadContract hooks to fail silently and return
// undefined data (showing empty states instead of live on-chain data).
// Using publicnode.com + drpc.org as a fallback pair for resilience.
export const wagmiConfig = getDefaultConfig({
  appName: "Fhenix Forecast",
  projectId: WC_PROJECT_ID,
  chains: [sepolia, arbitrumSepolia],
  transports: {
    [sepolia.id]: fallback([
      http("https://ethereum-sepolia-rpc.publicnode.com"),
      http("https://sepolia.drpc.org"),
      http("https://1rpc.io/sepolia"),
    ]),
    [arbitrumSepolia.id]: fallback([
      http("https://sepolia-rollup.arbitrum.io/rpc"),
      http("https://arbitrum-sepolia.drpc.org"),
    ]),
  },
  wallets: [
    {
      groupName: "Recommended",
      wallets: [metaMaskWallet, injectedWallet],
    },
    {
      groupName: "More",
      wallets: [rainbowWallet, coinbaseWallet, walletConnectWallet],
    },
  ],
});

// ─── Supported chain IDs (for wrong-network detection) ────
export const COFHE_SUPPORTED_CHAIN_IDS = [sepolia.id, arbitrumSepolia.id] as const;

export function isCofheSupportedChain(chainId: number | undefined): boolean {
  return chainId !== undefined &&
    (COFHE_SUPPORTED_CHAIN_IDS as readonly number[]).includes(chainId);
}

// ─── Explorer URL helpers ──────────────────────────────────
// Both chains use standard Etherscan-family explorers, already
// registered in viem's chain definitions — no custom URL building needed.
export function getExplorerAddressUrl(address: string, chainId?: number): string {
  const chain = chainId === arbitrumSepolia.id ? arbitrumSepolia : sepolia;
  const base = chain.blockExplorers?.default.url ?? "https://sepolia.etherscan.io";
  return `${base}/address/${address}`;
}

export function getExplorerTxUrl(txHash: string, chainId?: number): string {
  const chain = chainId === arbitrumSepolia.id ? arbitrumSepolia : sepolia;
  const base = chain.blockExplorers?.default.url ?? "https://sepolia.etherscan.io";
  return `${base}/tx/${txHash}`;
}
