"use client"

import { BedDouble, ClipboardList, Sprout, User, UserRound, Users } from "lucide-react"

import DemographicsTable from "@/components/dashboard/demographics-table"
import { StatCard, StatGrid } from "@/components/common/stat-card"
import { StatusBadge } from "@/components/common/status-badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { IndicateursSeminaire } from "@/lib/api"
import { ligneEvolution } from "@/lib/evolution"
import { formatNombre, formatPourcentage, pluriel } from "@/lib/format"
import { lignesDortoirs, lignesStatuts, part, totalDortoirs } from "@/lib/pilotage"

const ETATS_DORTOIR = {
  complet: { libelle: "Complet", ton: "danger" },
  presque: { libelle: "Presque complet", ton: "warning" },
  disponible: { libelle: "Places disponibles", ton: "success" },
} as const

/** Vue en lecture seule du comité managérial : totaux de l'édition courante, sans lien ni action. */
export default function IndicateursSeminaireVue({ data }: { data: IndicateursSeminaire }) {
  const { effectifs, inscriptions } = data
  const n = formatNombre
  const dortoirs = lignesDortoirs(data.dortoirs)
  const places = totalDortoirs(dortoirs)
  const statuts = lignesStatuts(inscriptions.par_statut)

  return (
    <div className="space-y-6">
      <section className="space-y-3" aria-labelledby="titre-effectifs">
        <h2 id="titre-effectifs" className="text-base font-bold text-heading">Effectifs</h2>
        <StatGrid label="Effectifs (inscriptions vérifiées)">
          <StatCard label="Séminaristes" value={n(effectifs.total)} icon={Users} hint="Inscriptions vérifiées" />
          <StatCard label="Garçons" value={n(effectifs.garcons)} icon={User}
            hint={`${formatPourcentage(part(effectifs.garcons, effectifs.total))} · ${n(effectifs.pepiniere_garcons)} en Pépinière`} />
          <StatCard label="Filles" value={n(effectifs.filles)} icon={UserRound}
            hint={`${formatPourcentage(part(effectifs.filles, effectifs.total))} · ${n(effectifs.pepiniere_filles)} en Pépinière`} />
          <StatCard label="Pépinière" value={n(effectifs.pepiniere)} icon={Sprout} tone="brand"
            hint={`${pluriel(effectifs.pepiniere_garcons, "garçon", "garçons")} · ${pluriel(effectifs.pepiniere_filles, "fille", "filles")}`} />
        </StatGrid>
        <DemographicsTable rows={effectifs.par_niveau} />
      </section>

      <section className="space-y-3" aria-labelledby="titre-inscriptions">
        <h2 id="titre-inscriptions" className="text-base font-bold text-heading">Inscriptions</h2>
        <StatGrid label="Inscriptions">
          <StatCard label="Inscriptions" value={n(inscriptions.total)} icon={ClipboardList} hint="Hors expirées"
            evolution={ligneEvolution(data.evolution, "total")} />
          <StatCard label="Places occupées" value={n(places.occupees)} icon={BedDouble}
            hint={`sur ${n(places.capacite)} · ${formatPourcentage(places.taux)}`} />
        </StatGrid>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Inscriptions par statut</CardTitle></CardHeader>
            <CardContent>
              <table className="w-full text-sm">
                <caption className="sr-only">Nombre d&apos;inscriptions par statut de paiement</caption>
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th scope="col" className="py-2 pr-2 text-left font-semibold">Statut</th>
                    <th scope="col" className="py-2 pl-2 text-right font-semibold">Inscriptions</th>
                  </tr>
                </thead>
                <tbody>
                  {statuts.map((s) => (
                    <tr key={s.cle} className="border-b border-border last:border-0">
                      <th scope="row" className="py-2.5 pr-2 text-left font-medium">
                        <StatusBadge tone={s.ton}>{s.libelle}</StatusBadge>
                      </th>
                      <td className="py-2.5 pl-2 text-right font-semibold tabular-nums">{n(s.nombre)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Dortoirs</CardTitle></CardHeader>
            <CardContent>
              {dortoirs.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Aucun dortoir configuré.</p>
              ) : (
                <table className="w-full text-sm">
                  <caption className="sr-only">Places occupées par dortoir</caption>
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th scope="col" className="py-2 pr-2 text-left font-semibold">Dortoir</th>
                      <th scope="col" className="hidden px-2 py-2 text-left font-semibold sm:table-cell">État</th>
                      <th scope="col" className="py-2 pl-2 text-right font-semibold">Occupées</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dortoirs.map((d) => (
                      <tr key={d.code} className="border-b border-border last:border-0">
                        <th scope="row" className="py-2.5 pr-2 text-left font-medium">
                          {d.nom} <span className="text-xs font-normal text-muted-foreground">{d.sexe === "F" ? "Filles" : "Garçons"}</span>
                        </th>
                        <td className="hidden px-2 py-2.5 sm:table-cell">
                          <StatusBadge tone={ETATS_DORTOIR[d.etat].ton}>{ETATS_DORTOIR[d.etat].libelle}</StatusBadge>
                        </td>
                        <td className="py-2.5 pl-2 text-right tabular-nums">
                          <span className="font-semibold">{n(d.occupees)}</span> / {n(d.capacite)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  )
}
