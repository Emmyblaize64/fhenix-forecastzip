"use client";

import "@rainbow-me/rainbowkit/styles.css";
import { RainbowKitProvider, darkTheme, lightTheme } from "@rainbow-me/rainbowkit";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { wagmiConfig } from "@/lib/wagmi";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

const DARK_THEME = darkTheme({
  accentColor: "#05e7db",
  accentColorForeground: "#00263d",
  borderRadius: "medium",
  fontStack: "system",
  overlayBlur: "small",
});

const LIGHT_THEME = lightTheme({
  accentColor: "#039c95",
  accentColorForeground: "white",
  borderRadius: "medium",
  fontStack: "system",
  overlayBlur: "small",
});

function RainbowWrapper({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  // Always render RainbowKitProvider so hooks inside children (useConnectModal,
  // useAccount, etc.) always have a valid context. Default to dark until the
  // client has hydrated and we know the real theme.
  const rbkTheme = mounted && resolvedTheme === "light" ? LIGHT_THEME : DARK_THEME;

  return (
    <RainbowKitProvider
      theme={rbkTheme}
      appInfo={{
        appName: "Fhenix Forecast",
        learnMoreUrl: "https://fhenix.io",
      }}
      locale="en-US"
      showRecentTransactions={false}
    >
      {children}
    </RainbowKitProvider>
  );
}

export function Web3Provider({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowWrapper>{children}</RainbowWrapper>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
