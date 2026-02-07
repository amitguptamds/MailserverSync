import React from "react";

import "./globals.css";

// This root layout is intentionally minimal.
// All locale-dependent rendering is handled in app/[locale]/layout.tsx
// so that client-side locale changes cause a proper re-render.
export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
