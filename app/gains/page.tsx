import type { Metadata } from "next";
import Pied from "@/components/Pied";
import Gains from "@/components/Gains";

export const metadata: Metadata = { title: "Ce que ça rapporte, Paraphe" };
export default function Page() { return <><main id="contenu" data-heure="jour" className="page-gains"><Gains /></main><Pied /></>; }
