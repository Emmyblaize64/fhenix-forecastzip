import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import {
  metaMaskWallet,
  rainbowWallet,
  walletConnectWallet,
  coinbaseWallet,
  injectedWallet,
} from "@rainbow-me/rainbowkit/wallets";
import { sepolia, arbitrumSepolia } from "viem/chains";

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
export const wagmiConfig = getDefaultConfig({
  appName: "Fhenix Forecast",
  projectId: WC_PROJECT_ID,
  chains: [sepolia, arbitrumSepolia],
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
  // Persist connection across page refreshes via localStorage
  ssr: true,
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
