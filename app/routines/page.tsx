import type { Metadata } from "next";
import Pied from "@/components/Pied";
import Routines from "@/components/Routines";

export const metadata: Metadata = { title: "Routines, Paraphe", description: "Signez une délégation avec vos limites : Paraphe traite seul les factures, les relances et les rendez-vous, et ne vous montre que les exceptions." };
export default function Page() { return <><Routines /><Pied /></>; }
