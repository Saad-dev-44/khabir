/** Une cellule qui commence par = + - @ serait exécutée comme une formule par Excel : on la neutralise. */
function cellule(v: string): string {
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV pour Excel français : point-virgule, UTF-8 avec marque d'ordre. */
export function versCsv(lignes: string[][]): string {
  return "\uFEFF" + lignes.map((l) => l.map(cellule).join(";")).join("\r\n") + "\r\n";
}
