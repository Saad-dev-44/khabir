import { versZip } from "./archive";
import { destination, type IdDestination } from "./catalogue";
import { versCsv } from "./csv";
import type { Resultat } from "./moteur";
import { type Ligne, estEmail, lireDate, lireHeure } from "./recette";
import { normaliser } from "./texte";

/** De vrais fichiers, faits uniquement avec ce qui a été signé. */

function base64(t: string): string {
  let s = "";
  for (const o of new TextEncoder().encode(t)) s += String.fromCharCode(o);
  return btoa(s);
}

/** Objet encodé par morceaux courts, comme le demande la RFC 2047, sans couper un caractère. */
function entete(t: string): string {
  const mots: string[] = [];
  let mot = "";
  for (const c of t.replace(/[\r\n]+/g, " ")) {
    if (new TextEncoder().encode(mot + c).length > 42) { mots.push(mot); mot = ""; }
    mot += c;
  }
  return [...mots, mot].map((m) => `=?UTF-8?B?${base64(m)}?=`).join("\r\n ");
}

/** Brouillon d'e-mail. « X-Unsent » demande à Outlook de l'ouvrir prêt à partir, pas comme un message reçu. */
export function versEml(l: Ligne): string {
  const a = l.destinataire ?? "";
  if (!estEmail(a)) throw new Error("Adresse e-mail non valable.");
  const corps = base64((l.texte ?? "").replace(/\r?\n/g, "\r\n")).replace(/.{76}/g, "$&\r\n");
  return [`To: ${a}`, `Subject: ${entete(l.objet ?? "")}`, "X-Unsent: 1", "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", corps, ""].join("\r\n");
}

/** Agenda iCalendar. L'heure reste celle du lieu où on l'ouvre, et la durée est fixée à une heure. */
export function versIcs(lignes: Ligne[], maintenant: Date): string {
  const deux = (n: number) => String(n).padStart(2, "0");
  const texte = (t: string) => t.replace(/\\/g, "\\\\").replace(/[;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  const plier = (l: string) => {
    let sortie = "";
    let taille = 0;
    for (const c of l) {
      const n = new TextEncoder().encode(c).length;
      if (taille + n > 73) { sortie += "\r\n "; taille = 1; }
      sortie += c; taille += n;
    }
    return sortie;
  };
  const tampon = maintenant.toISOString().replace(/[-:]|\.\d+/g, "");
  const evenements = lignes.flatMap((l, i) => {
    const d = lireDate(l.date ?? "");
    const h = lireHeure(l.heure ?? "");
    if (!d || !h) return [];
    const local = (t: Date) => `${t.getUTCFullYear()}${deux(t.getUTCMonth() + 1)}${deux(t.getUTCDate())}T${deux(t.getUTCHours())}${deux(t.getUTCMinutes())}00`;
    const debut = Date.UTC(d[0], d[1] - 1, d[2], h[0], h[1]);
    return ["BEGIN:VEVENT", `UID:${tampon}-${i}@paraphe.invalid`, `DTSTAMP:${tampon}`, `DTSTART:${local(new Date(debut))}`,
      `DTEND:${local(new Date(debut + 3_600_000))}`, `SUMMARY:${texte(`${l.objet ?? ""} (${l.personne ?? ""})`)}`, "END:VEVENT"];
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Paraphe//Demonstration//FR", ...evenements, "END:VCALENDAR", ""].map(plier).join("\r\n");
}

export interface Livrable { nom: string; type: string; contenu: string | Uint8Array<ArrayBuffer>; bouton: string; aide: string }

export function preparerLivrable(id: IdDestination, resultats: readonly Resultat[], maintenant = new Date()): Livrable | null {
  const faites = resultats.flatMap((r) => (r.etat === "faite" && r.contenu ? [{ nom: r.nom, contenu: r.contenu }] : []));
  if (!faites.length) return null;
  if (id === "messagerie") {
    return {
      nom: "brouillons-paraphe.zip", type: "application/zip", bouton: `Brouillons d'e-mails (${faites.length})`,
      aide: "Un fichier .eml par message signé. Il s'ouvre dans Outlook, Thunderbird ou Mail. C'est vous qui l'envoyez.",
      contenu: versZip(faites.map((f, i) => ({
        nom: `${String(i + 1).padStart(3, "0")}-${normaliser(f.nom).replace(/[^a-z0-9]+/g, "-").slice(0, 50) || "message"}.eml`, contenu: versEml(f.contenu),
      }))),
    };
  }
  if (id === "agenda") {
    return { nom: "rendez-vous-paraphe.ics", type: "text/calendar;charset=utf-8", bouton: `Rendez-vous pour l'agenda (${faites.length})`,
      aide: "À importer dans Google Agenda, Outlook ou Calendrier. Chaque rendez-vous dure une heure.", contenu: versIcs(faites.map((f) => f.contenu), maintenant) };
  }
  const champs = destination(id).champs;
  return { nom: "ecritures-paraphe.csv", type: "text/csv;charset=utf-8", bouton: `Écritures pour Excel (${faites.length})`,
    aide: "Un tableau à ouvrir dans Excel ou à importer dans votre logiciel comptable.",
    contenu: versCsv([champs.map((c) => c.libelle), ...faites.map((f) => champs.map((c) => f.contenu[c.id] ?? ""))]) };
}

export function telecharger(l: Pick<Livrable, "nom" | "type" | "contenu">) {
  const url = URL.createObjectURL(new Blob([l.contenu], { type: l.type }));
  const a = document.createElement("a");
  a.href = url; a.download = l.nom; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
