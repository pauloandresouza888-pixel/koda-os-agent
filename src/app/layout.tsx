import { AppShell } from "@/components/AppShell";
import { KodaProvider } from "@/components/KodaProvider";
import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "KODA — Agente de IA para seu Notebook",
  description:
    "Agente autônomo estilo Codex por voz e texto para programar jogos, controlar Blender, Roblox Studio, arquivos e programas do seu PC.",
  applicationName: "KODA AI",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "KODA AI",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#09090B",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`dark ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-[#09090B] text-[#F4F4F5] antialiased selection:bg-[#10B981]/30 selection:text-white overflow-x-hidden">
        <KodaProvider>
          <AppShell>{children}</AppShell>
        </KodaProvider>
      </body>
    </html>
  );
}
