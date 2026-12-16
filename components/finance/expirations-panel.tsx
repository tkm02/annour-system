"use client"

import { Clock } from "lucide-react"

import { ErrorState, errorText } from "@/components/common/states"
import { useRemoteData } from "@/hooks/use-remote-data"
import { paymentsApi } from "@/lib/api"
import { listesExpiration } from "@/lib/expiration-inscriptions"
import { formatDate } from "@/lib/format"

const charger = () => paymentsApi.expirations()

/** Inscriptions impayées proches de l'expiration, et simulation tant que la règle est désactivée sur le serveur. */
export default function ExpirationsPanel({ version }: { version: number }) {
  const { data, error, reload } = useRemoteData(charger, version)

  if (error) {
    return <div className="mb-4"><ErrorState message={errorText(error, "Échéances de paiement indisponibles")} onRetry={reload} /></div>
  }
  if (!data) return null
  const listes = listesExpiration(data)
  if (data.actif && listes.length === 0) return null

  return (
    <section aria-labelledby="expirations-titre" className="mb-4 rounded-lg border border-border bg-card p-4">
      <h2 id="expirations-titre" className="flex items-center gap-2 text-sm font-semibold">
        <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" /> Échéances de paiement
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {data.actif
          ? `Une inscription impayée depuis ${data.delai_jours} jours expire et libère sa place de dortoir.`
          : `Expiration automatique après ${data.delai_jours} jours désactivée : aucune inscription n'expire. Aperçu de l'édition en cours :`}
      </p>
      {listes.length === 0 && <p className="mt-2 text-sm">Aucune inscription impayée proche de l&apos;échéance.</p>}
      <div className="mt-2 divide-y divide-border">
        {listes.map((liste) => (
          <details key={liste.cle} className="py-2">
            <summary className="cursor-pointer rounded py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              {liste.titre}
            </summary>
            <p className="mt-1 text-sm text-muted-foreground">{liste.aide}</p>
            <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto text-sm">
              {liste.lignes.map((ligne) => (
                <li key={ligne.matricule} className="flex flex-wrap justify-between gap-x-4">
                  <span>{ligne.nom} {ligne.prenom} <span className="font-mono text-xs text-muted-foreground">{ligne.matricule}</span></span>
                  <span className="text-muted-foreground">
                    {ligne.dortoir_name ?? ligne.dortoir_code}
                    {ligne.paiement_limite_at && ` · échéance ${formatDate(ligne.paiement_limite_at, true)}`}
                  </span>
                </li>
              ))}
            </ul>
            {liste.total > liste.lignes.length && (
              <p className="mt-1 text-xs text-muted-foreground">Seules les {liste.lignes.length} premières sont affichées.</p>
            )}
          </details>
        ))}
      </div>
    </section>
  )
}
