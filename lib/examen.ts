import { EXAMEN } from "@/evaluation/phrases";
import { compter, noter } from "@/evaluation/noter";
import { repondreLocalement } from "./assistant-local";

/** Recalculé à chaque mise en ligne : les pages ne peuvent pas afficher une vieille note. */
export const NOTES = EXAMEN.map((p) => noter(p, repondreLocalement(p.demande, { recette: null, bilan: null }).recette));
export const NOTE = compter(NOTES);
