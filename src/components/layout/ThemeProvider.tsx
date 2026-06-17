"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import { type ThemeProviderProps } from "next-themes";
import { Web3Provider } from "./Web3Provider";

// Mount order:
//   NextThemesProvider  (provides resolvedTheme to Web3Provider's RainbowWrapper)
//   └─ Web3Provider     (wagmi + QueryClient + RainbowKit)
//      └─ children      (entire app)
export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return (
    <NextThemesProvider {...props}>
      <Web3Provider>{children}</Web3Provider>
    </NextThemesProvider>
  );
}
