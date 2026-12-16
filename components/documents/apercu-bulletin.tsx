import type React from "react"

import PersonPhoto from "@/components/common/person-photo"
import type { Bulletin } from "@/lib/api"
import { noteTexte, rangTexte, type IdentiteBulletin } from "@/lib/documents/bulletin"
import type { Edition } from "@/lib/edition"

/** Taille en % de la largeur de la page (297 mm) : l'aperçu garde ses proportions à toutes les largeurs d'écran. */
const t = (mm: number): React.CSSProperties => ({ fontSize: `${(mm / 297) * 100}cqw` })

function Champ({ libelle, valeur }: { libelle: string; valeur?: string | null }) {
  return (
    <div className="min-w-0">
      <p className="text-[#5B6678]" style={t(2.9)}>{libelle}</p>
      <p className="truncate font-bold" style={t(4)}>{valeur || "Non renseigné"}</p>
    </div>
  )
}

/**
 * Aperçu « papier » du bulletin (couleurs fixes, jamais le thème) : mêmes valeurs que le PDF
 * (lib/documents/bulletin.ts), toutes fournies par le serveur.
 */
export function ApercuBulletin({ bulletin, identite, photoUrl, edition }: {
  bulletin: Bulletin
  identite: IdentiteBulletin
  photoUrl?: string | null
  edition: Edition
}) {
  const nom = `${identite.nom} ${identite.prenom ?? ""}`.trim()
  return (
    <div className="w-full [container-type:inline-size]">
      <div className="flex aspect-[297/210] w-full flex-col overflow-hidden rounded-sm border border-border bg-white p-[4cqw] text-[#1F2937] shadow-md">
        <div className="flex items-center justify-between gap-[2cqw] border-b-[0.35cqw] border-[#004576] pb-[1.2cqw]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/Logo_AEEMCI.jpeg" alt="AEEMCI" className="h-[6.6cqw] w-auto" />
          <div className="min-w-0 text-center">
            <p className="font-semibold" style={t(3.2)}>{edition.nomOfficiel}</p>
            <p className="font-extrabold text-[#004576]" style={t(6)}>BULLETIN DU SÉMINARISTE</p>
            <p className="font-semibold" style={t(2.9)}>{edition.libelle} · {edition.dates} · {edition.lieu}</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/ANNOUR.png" alt="An-Nour" className="h-[6.6cqw] w-auto" />
        </div>

        <div className="mt-[2cqw] flex gap-[2.5cqw]">
          <PersonPhoto url={photoUrl} sexe={identite.sexe} name={nom} tone="print"
            className="h-[14.5cqw] w-[11.1cqw] shrink-0 rounded-[0.7cqw] border-[#004576]" />
          <div className="grid min-w-0 flex-1 grid-cols-2 content-between gap-x-[2cqw]">
            <Champ libelle="Nom" valeur={identite.nom.toUpperCase()} />
            <Champ libelle="Matricule" valeur={identite.matricule} />
            <Champ libelle="Prénoms" valeur={identite.prenom} />
            <Champ libelle="Niveau au séminaire" valeur={bulletin.niveau ?? identite.niveau} />
            <Champ libelle="Contact du parent" valeur={identite.contact_parent} />
            <Champ libelle="N° du bulletin" valeur={bulletin.numero} />
          </div>
        </div>

        <div className="mt-[2.4cqw] grid min-h-0 flex-1 grid-cols-[58%_1fr] gap-[3cqw]">
          <table className="h-fit w-full" style={t(3.7)}>
            <thead>
              <tr className="bg-[#004576] text-left text-white">
                <th scope="col" className="px-[1.2cqw] py-[0.7cqw]">Évaluation</th>
                <th scope="col" className="px-[1.2cqw] py-[0.7cqw] text-right">Note / 20</th>
                <th scope="col" className="px-[1.2cqw] py-[0.7cqw] text-right">Coefficient</th>
              </tr>
            </thead>
            <tbody>
              {bulletin.notes_retenues.map((n) => (
                <tr key={n.cle} className="border-b border-[#D9DEE5]">
                  <td className="px-[1.2cqw] py-[0.8cqw]">{n.libelle}</td>
                  <td className="px-[1.2cqw] py-[0.8cqw] text-right font-bold tabular-nums">{noteTexte(n.note)}</td>
                  <td className="px-[1.2cqw] py-[0.8cqw] text-right tabular-nums">{n.coefficient}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-col gap-[1.2cqw] text-center">
            <div className="rounded-[0.8cqw] bg-[#004576] py-[1cqw] text-white">
              <p style={t(3)}>Moyenne générale</p>
              <p className="font-extrabold" style={t(8.5)}>{noteTexte(bulletin.moyenne_generale)} / 20</p>
            </div>
            <div className="grid grid-cols-2 gap-[1.2cqw]">
              {[["Rang", rangTexte(bulletin.rang, bulletin.effectif_classe, identite.sexe)], ["Mention", bulletin.mention ?? "–"]].map(([libelle, valeur]) => (
                <div key={libelle} className="rounded-[0.8cqw] border border-[#D9DEE5] bg-[#F4F7FA] py-[0.8cqw]">
                  <p className="text-[#5B6678]" style={t(2.8)}>{libelle}</p>
                  <p className="font-bold text-[#004576]" style={t(4.6)}>{valeur}</p>
                </div>
              ))}
            </div>
            <div className="mt-auto">
              <p className="font-semibold" style={t(2.9)}>{edition.signataireTitre}</p>
              <p className="mt-[2.5cqw] font-bold" style={t(3.8)}>{edition.signataireNom}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
