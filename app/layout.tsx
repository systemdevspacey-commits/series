import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "CineDrama · Minidramas verticais",
  description:
    "Descubra histórias em episódios verticais. Assista, salve suas séries e continue de onde parou.",
  icons: { icon: "/favicon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
