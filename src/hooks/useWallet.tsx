"use client";

/**
 * useWallet — thin adapter over wagmi so every existing page/component
 * that calls useWallet() keeps working without any changes.
 *
 * Exposes the same shape as the old mock hook:
 *   { address, isConnected, displayAddress, connect, disconnect }
 *
 * `connect` opens the RainbowKit modal.
 * `disconnect` calls wagmi's disconnect + clears the cached connector.
 */

import { useAccount, useDisconnect, useEnsName } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { truncateAddress } from "@/lib/utils";

export interface WalletHookResult {
  /** Raw checksummed address or null */
  address: string | null;
  /** True when a wallet is connected */
  isConnected: boolean;
  /** ENS name if resolved, otherwise truncated address, otherwise null */
  displayAddress: string | null;
  /** Opens the RainbowKit connect modal */
  connect: () => void;
  /** Disconnects the active connector */
  disconnect: () => void;
  /** Chain ID the wallet is currently on */
  chainId: number | undefined;
  /** True while wagmi is reconnecting from storage on page load */
  isReconnecting: boolean;
}

export function useWallet(): WalletHookResult {
  const { address, isConnected, isReconnecting, chainId } = useAccount();
  const { disconnect: wagmiDisconnect } = useDisconnect();
  const { openConnectModal } = useConnectModal();

  // Attempt ENS reverse lookup (returns undefined on testnets — that's fine)
  const { data: ensName } = useEnsName({
    address: address as `0x${string}` | undefined,
    chainId: 1, // Always resolve ENS on mainnet
    query: { enabled: Boolean(address) },
  });

  const displayAddress = address
    ? ensName ?? truncateAddress(address, 4)
    : null;

  const connect = () => {
    openConnectModal?.();
  };

  const disconnect = () => {
    wagmiDisconnect();
  };

  return {
    address: address ?? null,
    isConnected,
    displayAddress,
    connect,
    disconnect,
    chainId,
    isReconnecting,
  };
}
