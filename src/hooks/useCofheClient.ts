"use client";

/**
 * useCofheClient
 *
 * React hook that manages the @cofhe/sdk client lifecycle.
 *
 * Behaviour:
 *  - On mount: subscribes to the singleton CoFHE client's state store.
 *  - When a wagmi wallet is connected: calls client.connect(publicClient, walletClient).
 *  - When chain or account changes: automatically reconnects.
 *  - On unmount / wallet disconnect: calls client.disconnect().
 *
 * Returns { client, connected, connecting } for use in form components.
 */

import { useEffect, useState } from "react";
import { usePublicClient, useWalletClient } from "wagmi";
import { getCofheClient } from "@/lib/cofhe";

export function useCofheClient() {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const chainId = publicClient?.chain?.id;
  const account = walletClient?.account?.address;

  // Subscribe to the client's internal connection state store.
  useEffect(() => {
    const client = getCofheClient();
    if (!client) return;

    // Hydrate from current snapshot immediately.
    const snap = client.getSnapshot();
    setConnected(snap.connected);
    setConnecting(snap.connecting);

    const unsub = client.subscribe((snapshot) => {
      setConnected(snapshot.connected);
      setConnecting(snapshot.connecting);
    });

    return unsub;
  }, []);

  // Drive connect / disconnect based on the wagmi wallet state.
  useEffect(() => {
    const client = getCofheClient();
    if (!client) return;

    if (!publicClient || !walletClient) {
      // Wallet disconnected — tear down CoFHE connection too.
      try { client.disconnect(); } catch { /* swallow */ }
      return;
    }

    // Connect CoFHE client to the current wagmi clients.
    // This fetches the FHE public key and sets up the chain context.
    client
      .connect(
        publicClient as Parameters<typeof client.connect>[0],
        walletClient as Parameters<typeof client.connect>[1]
      )
      .catch((err: unknown) => {
        console.error("[CoFHE] connect failed:", err);
      });

    return () => {
      try { client.disconnect(); } catch { /* swallow */ }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chainId, account]);

  return {
    client: getCofheClient(),
    connected,
    connecting,
  };
}
