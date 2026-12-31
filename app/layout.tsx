import "@fontsource-variable/familjen-grotesk";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Khabir : dites la tâche, signez le résultat",
  description: "Un assistant qui fait vos tâches répétitives dans le navigateur, étape par étape, et attend votre accord avant chaque envoi.",
};
export const viewport: Viewport = { themeColor: "#d9e6dc" };

export default function Racine({ children }: { children: ReactNode }) {
  return <html lang="fr"><body>{children}</body></html>;
}
