import type React from "react"

import PersonPhoto from "@/components/common/person-photo"
import type { Bulletin } from "@/lib/api"
import { noteTexte, rangTexte, type IdentiteBulletin } from "@/lib/documents/bulletin"
import type { Edition } from "@/lib/edition"

/** Taille en % de la largeur du bulletin A5 (148,5 mm) : l'aperçu garde ses proportions à toutes les largeurs d'écran. */
const t = (mm: number): React.CSSProperties => ({ fontSize: `${(mm / 148.5) * 100}cqw` })

function Champ({ libelle, valeur }: { libelle: string; valeur?: string | null }) {
  return (
    <div className="min-w-0">
      <p className="text-[#5B6678]" style={t(2.4)}>{libelle}</p>
      <p className="truncate font-bold" style={t(3.3)}>{valeur || "Non renseigné"}</p>
    </div>
  )
}

/**
 * Aperçu « papier » du bulletin A5 portrait (couleurs fixes, jamais le thème) : mêmes valeurs que le PDF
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
    <div className="mx-auto w-full max-w-md [container-type:inline-size]">
      <div className="flex aspect-[148.5/210] w-full flex-col overflow-hidden rounded-sm border border-border bg-white p-[6cqw] text-[#1F2937] shadow-md">
        <div className="flex items-center justify-between gap-[2cqw]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/Logo_AEEMCI.jpeg" alt="AEEMCI" className="h-[9.4cqw] w-auto" />
          <p className="min-w-0 text-center font-semibold" style={t(2.6)}>{edition.nomOfficiel}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/ANNOUR.png" alt="An-Nour" className="h-[9.4cqw] w-auto" />
        </div>
        <div className="mt-[2cqw] border-b-[0.5cqw] border-[#004576] pb-[1.4cqw] text-center">
          <p className="font-extrabold text-[#004576]" style={t(5)}>BULLETIN DU SÉMINARISTE</p>
          <p className="font-semibold" style={t(2.6)}>{edition.libelle} · {edition.dates} · {edition.lieu}</p>
        </div>

        <div className="mt-[3cqw] flex gap-[3.4cqw]">
          <PersonPhoto url={photoUrl} sexe={identite.sexe} name={nom} tone="print"
            className="h-[22.9cqw] w-[17.5cqw] shrink-0 rounded-[1cqw] border-[#004576]" />
          <div className="grid min-w-0 flex-1 grid-cols-2 content-between gap-x-[3.4cqw]">
            <Champ libelle="Nom" valeur={identite.nom.toUpperCase()} />
            <Champ libelle="Matricule" valeur={identite.matricule} />
            <Champ libelle="Prénoms" valeur={identite.prenom} />
            <Champ libelle="Niveau au séminaire" valeur={bulletin.niveau ?? identite.niveau} />
            <Champ libelle="Contact du parent" valeur={identite.contact_parent} />
            <Champ libelle="N° du bulletin" valeur={bulletin.numero} />
          </div>
        </div>

        <table className="mt-[4cqw] w-full" style={t(3.2)}>
          <thead>
            <tr className="bg-[#004576] text-left text-white">
              <th scope="col" className="px-[2.4cqw] py-[1.2cqw]">Évaluation</th>
              <th scope="col" className="px-[2.4cqw] py-[1.2cqw] text-right">Note / 20</th>
              <th scope="col" className="px-[2.4cqw] py-[1.2cqw] text-right">Coefficient</th>
            </tr>
          </thead>
          <tbody>
            {bulletin.notes_retenues.map((n) => (
              <tr key={n.cle} className="border-b border-[#D9DEE5]">
                <td className="px-[2.4cqw] py-[1.4cqw]">{n.libelle}</td>
                <td className="px-[2.4cqw] py-[1.4cqw] text-right font-bold tabular-nums">{noteTexte(n.note)}</td>
                <td className="px-[2.4cqw] py-[1.4cqw] text-right tabular-nums">{n.coefficient}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-[3.4cqw] grid grid-cols-[44%_1fr_1fr] gap-[2.7cqw] text-center">
          <div className="rounded-[1.4cqw] bg-[#004576] py-[1.6cqw] text-white">
            <p style={t(2.6)}>Moyenne générale</p>
            <p className="font-extrabold" style={t(6.4)}>{noteTexte(bulletin.moyenne_generale)} / 20</p>
          </div>
          {[["Rang", rangTexte(bulletin.rang, bulletin.effectif_classe, identite.sexe)], ["Mention", bulletin.mention ?? "–"]].map(([libelle, valeur]) => (
            <div key={libelle} className="flex flex-col justify-center rounded-[1.4cqw] border border-[#D9DEE5] bg-[#F4F7FA] py-[1.6cqw]">
              <p className="text-[#5B6678]" style={t(2.5)}>{libelle}</p>
              <p className="font-bold text-[#004576]" style={t(3.8)}>{valeur}</p>
            </div>
          ))}
        </div>

        <div className="mt-auto ml-auto w-[42%] text-center">
          <p className="font-semibold" style={t(2.6)}>{edition.signataireTitre}</p>
          <p className="mt-[8cqw] font-bold" style={t(3.4)}>{edition.signataireNom}</p>
        </div>
      </div>
    </div>
  )
}
