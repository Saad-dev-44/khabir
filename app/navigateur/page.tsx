import type { Metadata } from "next";
import Navigateur from "@/components/Navigateur";
import { actif } from "@/lib/navigateur/garde";

export const metadata: Metadata = { title: "Navigateur, Paraphe", description: "Ouvrez un site dans Paraphe, faites votre tâche une fois, enregistrez-la : il la refait quand vous voulez." };
export default function Page() { return <Navigateur ferme={!actif()} />; }
