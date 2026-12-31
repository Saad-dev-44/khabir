import { useId } from "react";

export default function Tampon({ lignes, titre }: { lignes: [string, string]; titre?: string }) {
  const id = useId();
  return (
    <svg className="tampon" viewBox="0 0 150 150" {...(titre ? { role: "img", "aria-label": titre } : { "aria-hidden": true })}>
      <circle cx="75" cy="75" r="70" /><circle cx="75" cy="75" r="49" />
      <path id={id} d="M75 75m-55 0a55 55 0 1 1 110 0a55 55 0 1 1-110 0" className="arc" />
      <text className="tour"><textPath href={`#${id}`} startOffset="0" textLength="338">Paraphe scellé Paraphe scellé Paraphe scellé </textPath></text>
      <text x="75" y="71" textAnchor="middle">{lignes[0]}</text>
      <text x="75" y="91" textAnchor="middle">{lignes[1]}</text>
    </svg>
  );
}
