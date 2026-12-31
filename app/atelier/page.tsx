import type { Metadata } from "next";
import Atelier from "@/components/Atelier";

export const metadata: Metadata = { title: "Atelier, Paraphe" };
export default function Page() { return <main id="contenu"><h1 className="lecteur">Atelier</h1><Atelier /></main>; }
