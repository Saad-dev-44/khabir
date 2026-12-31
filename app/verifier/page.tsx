import type { Metadata } from "next";
import Pied from "@/components/Pied";
import Verifier from "@/components/Verifier";

export const metadata: Metadata = { title: "Vérifier un procès-verbal, Paraphe", description: "Savoir si un procès-verbal Paraphe a été modifié depuis son sceau." };

export default function Page() { return <><main id="contenu" className="page-verifier"><Verifier /></main><Pied /></>; }
