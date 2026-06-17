"use client";

import "@rainbow-me/rainbowkit/styles.css";
import { RainbowKitProvider, darkTheme, lightTheme } from "@rainbow-me/rainbowkit";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { wagmiConfig } from "@/lib/wagmi";

// QueryClient lives outside the component so it is never re-created on render
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Keep data fresh for 30 seconds — reasonable for chain reads
      staleTime: 30_000,
      // Retry once on network errors
      retry: 1,
    },
  },
});

// ─── RainbowKit theme mapped to next-themes value ─────────
function RainbowWrapper({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // Avoid SSR flash: render nothing until client hydration is done
  useEffect(() => setMounted(true), []);
  if (!mounted) return <>{children}</>;

  const rbkTheme =
    resolvedTheme === "dark"
      ? darkTheme({
          accentColor: "#05e7db",          // brand cyan
          accentColorForeground: "#00263d", // brand navy — required for contrast on light cyan
          borderRadius: "medium",
          fontStack: "system",
          overlayBlur: "small",
        })
      : lightTheme({
          accentColor: "#039c95",          // deeper cyan-700 for light-mode contrast
          accentColorForeground: "white",
          borderRadius: "medium",
          fontStack: "system",
          overlayBlur: "small",
        });

  return (
    <RainbowKitProvider
      theme={rbkTheme}
      appInfo={{
        appName: "Fhenix Forecast",
        learnMoreUrl: "https://fhenix.io",
      }}
      // Locale is optional; defaults to en-US
      locale="en-US"
      // Show testnet badge in the connect modal
      showRecentTransactions={false}
    >
      {children}
    </RainbowKitProvider>
  );
}

// ─── Root Web3 provider ────────────────────────────────────
// Mount order matters:
//   WagmiProvider (config + storage)
//   └─ QueryClientProvider (data fetching)
//      └─ RainbowWrapper (theme-aware modal)
//         └─ app children
export function Web3Provider({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowWrapper>{children}</RainbowWrapper>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
