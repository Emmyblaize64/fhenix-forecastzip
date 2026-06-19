/**
 * cofhe.ts
 *
 * Lazy singleton for the @cofhe/sdk client.
 * Import getCofheClient() in browser-only code.
 * Returns null on the server (SSR) or before the SDK initialises.
 *
 * Chain support: Ethereum Sepolia + Arbitrum Sepolia (matches wagmi config).
 */

import { createCofheConfig, createCofheClient } from "@cofhe/sdk/web";
import { sepolia as cofheSepolia, arbSepolia } from "@cofhe/sdk/chains";

type CofheClientInstance = ReturnType<typeof createCofheClient>;

let _instance: CofheClientInstance | null = null;

/**
 * Returns the shared CoFHE client instance.
 * Safe to call during SSR — returns null on the server.
 * On first browser call, creates the client with IndexedDB key storage.
 */
export function getCofheClient(): CofheClientInstance | null {
  if (typeof window === "undefined") return null;
  if (_instance) return _instance;

  const config = createCofheConfig({
    supportedChains: [cofheSepolia, arbSepolia],
  });

  _instance = createCofheClient(config);
  return _instance;
}
