import "@fontsource-variable/bodoni-moda/opsz.css";
import "@fontsource-variable/schibsted-grotesk";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Paraphe : il fait le travail, vous signez",
  description: "Un assistant qui fait vos tâches répétitives dans le navigateur, étape par étape, et attend votre accord avant chaque envoi.",
};
export const viewport: Viewport = { themeColor: "#0a1f19" };

export default function Racine({ children }: { children: ReactNode }) {
  return <html lang="fr"><body>{children}</body></html>;
}
