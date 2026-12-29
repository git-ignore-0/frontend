"use client";

import { MantineProvider } from "@mantine/core";
import type { ReactNode } from "react";
import { nfvCssVariablesResolver, nfvTheme } from "../theme/theme";

export function NfvMantineProvider({ children }: { children: ReactNode }) {
  return (
    <MantineProvider
      theme={nfvTheme}
      cssVariablesResolver={nfvCssVariablesResolver}
      forceColorScheme="light"
    >
      {children}
    </MantineProvider>
  );
}
