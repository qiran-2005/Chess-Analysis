import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Game Review — Chess.com Style",
  description: "100% client-side chess game review with Stockfish analysis",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
