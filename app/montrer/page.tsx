import type { Metadata } from "next";
import Montrer from "@/components/Montrer";

export const metadata: Metadata = { title: "Montrer une tâche, Paraphe", description: "Faites une tâche une seule fois dans un site : Paraphe la comprend et la refait sur toutes les autres lignes." };
export default function Page() { return <Montrer />; }
