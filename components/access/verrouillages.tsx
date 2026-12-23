"use client"

import { useCallback, useEffect, useState } from "react"
import { ShieldCheck } from "lucide-react"

import { DataTable, type Column } from "@/components/common/data-table"
import { EmptyState, errorText } from "@/components/common/states"
import { StatusBadge } from "@/components/common/status-badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { comptesApi, type Verrouillage } from "@/lib/api"
import { libelleFormulaire } from "@/lib/comptes"
import { formatDate } from "@/lib/format"

/**
 * Identités verrouillées sur les formulaires publics (B-33, super_admin) : consultation seule, le verrou tombe de
 * lui-même à « Fin du verrou ». Ni nom ni adresse IP : début de l'empreinte et nombre d'adresses distinctes.
 */
export default function Verrouillages() {
  const [items, setItems] = useState<Verrouillage[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  const charger = useCallback(async () => {
    try {
      setItems(await comptesApi.verrouillages())
      setErreur(null)
    } catch (err) {
      setErreur(errorText(err, "Verrouillages indisponibles"))
    }
  }, [])

  useEffect(() => { charger() }, [charger])

  const colonnes: Column<Verrouillage>[] = [
    { id: "formulaire", header: "Formulaire", cell: (v) => <StatusBadge tone="warning">{libelleFormulaire(v.formulaire)}</StatusBadge> },
    { id: "empreinte", header: "Empreinte", cell: (v) => `${v.empreinte}…`, className: "font-mono text-sm" },
    { id: "tentatives", header: "Tentatives", cell: (v) => v.tentatives, className: "tabular-nums" },
    { id: "ip", header: "Adresses IP", cell: (v) => v.adresses_ip, hideBelow: "lg", className: "tabular-nums" },
    { id: "derniere", header: "Dernière tentative", cell: (v) => formatDate(v.derniere_tentative, true), hideBelow: "lg", className: "whitespace-nowrap text-sm" },
    { id: "fin", header: "Fin du verrou", cell: (v) => formatDate(v.fin_verrou, true), className: "whitespace-nowrap text-sm" },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Verrouillages des formulaires publics</CardTitle>
      </CardHeader>
      <CardContent>
        <DataTable
          caption="Identités verrouillées en ce moment, de la plus récente à la plus ancienne"
          columns={colonnes}
          rows={items ?? []}
          getRowKey={(v) => `${v.formulaire}-${v.empreinte}`}
          loading={!items && !erreur}
          error={erreur}
          onRetry={() => { setErreur(null); setItems(null); charger() }}
          renderCard={(v) => (
            <div className="space-y-1.5 rounded-[18px] bg-card shadow-soft p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge tone="warning">{libelleFormulaire(v.formulaire)}</StatusBadge>
                <span className="font-mono text-xs">{v.empreinte}…</span>
              </div>
              <p>{v.tentatives} tentatives · {v.adresses_ip} adresse{v.adresses_ip > 1 ? "s" : ""} IP</p>
              <p className="text-xs text-muted-foreground">Fin du verrou : {formatDate(v.fin_verrou, true)}</p>
            </div>
          )}
          empty={<EmptyState icon={ShieldCheck} message="Aucune identité verrouillée en ce moment." />}
        />
      </CardContent>
    </Card>
  )
}
