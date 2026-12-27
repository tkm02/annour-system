"use client"

import type React from "react"
import { useCallback, useEffect, useState } from "react"
import { Loader2, LogOut } from "lucide-react"
import { toast } from "sonner"

import Field from "@/components/common/field"
import { ErrorState, LoadingState, errorText } from "@/components/common/states"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { registrationsApi, scientificApi, type Dortoir, type Seminariste } from "@/lib/api"
import { NIVEAUX_CORAN } from "@/lib/evaluations"
import { NIVEAUX_SEMINAIRE } from "@/lib/niveaux"
import { MOTIF_MAX, PAR_LES_TESTS, corpsSortie, erreursSortie, type ErreursSortie, type SaisieSortie } from "@/lib/sortie-pepiniere"

/**
 * « Sortir de la Pépinière » (administration, décision du 2026-12-27) : nouveau dortoir, motif historisé, niveaux du
 * séminaire et de Coran facultatifs (par défaut, donnés par les tests). L'API refait tous les contrôles.
 */
export default function SortiePepiniereDialog({ seminariste, paiementVerifie, onClose, onDone }: {
  seminariste: Seminariste
  /** Niveaux proposés seulement si le paiement est vérifié (même règle que l'API) */
  paiementVerifie: boolean
  onClose: () => void
  onDone: () => void
}) {
  const [dortoirs, setDortoirs] = useState<Dortoir[] | null>(null)
  const [chargement, setChargement] = useState<string | null>(null)
  const [saisie, setSaisie] = useState<SaisieSortie>({ dortoir: "", niveau: PAR_LES_TESTS, coran: PAR_LES_TESTS, motif: "" })
  const [erreurs, setErreurs] = useState<ErreursSortie>({})
  const [apiError, setApiError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const charger = useCallback(() => {
    registrationsApi.getDortoirs(seminariste.sexe === "F" ? "F" : "M")
      .then((liste) => { setDortoirs(liste); setChargement(null) })
      .catch((err) => setChargement(errorText(err, "Dortoirs indisponibles")))
  }, [seminariste.sexe])
  useEffect(charger, [charger])

  const changer = (cle: keyof SaisieSortie) => (valeur: string) => {
    setSaisie((avant) => ({ ...avant, [cle]: valeur }))
    setErreurs((avant) => ({ ...avant, [cle]: undefined }))
  }

  const envoyer = async (event: React.FormEvent) => {
    event.preventDefault()
    const problemes = erreursSortie(saisie)
    setErreurs(problemes)
    setApiError(null)
    if (problemes.dortoir || problemes.motif) {
      document.getElementById(problemes.dortoir ? "sortie-dortoir" : "sortie-motif")?.focus()
      return
    }
    setBusy(true)
    try {
      const resultat = await scientificApi.sortirDeLaPepiniere(seminariste.matricule, corpsSortie(saisie))
      toast.success(`${seminariste.nom} ${seminariste.prenom} : ${resultat.dortoir_name ?? resultat.dortoir_code}`,
        { description: "Badge à réimprimer s'il l'était déjà." })
      onDone()
    } catch (err) {
      setApiError(errorText(err, "Opération impossible"))
      charger()   // places à jour (dortoir complet entre-temps)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(ouvert) => !ouvert && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sortir de la Pépinière</DialogTitle>
          <DialogDescription>{seminariste.nom} {seminariste.prenom} — {seminariste.matricule}</DialogDescription>
        </DialogHeader>
        {chargement ? <ErrorState message={chargement} onRetry={charger} />
          : !dortoirs ? <LoadingState label="Chargement des dortoirs…" />
            : (
              <form onSubmit={envoyer} className="space-y-4" noValidate>
                <Field id="sortie-dortoir" label="Nouveau dortoir *" error={erreurs.dortoir}>
                  {(p) => (
                    <Select value={saisie.dortoir} onValueChange={changer("dortoir")} disabled={busy}>
                      <SelectTrigger {...p} className="w-full"><SelectValue placeholder="Choisir un dortoir" /></SelectTrigger>
                      <SelectContent>
                        {dortoirs.map((d) => (
                          <SelectItem key={d.code} value={d.code} disabled={d.available <= 0}>
                            {d.name} ({d.available > 0 ? `${d.available} place${d.available > 1 ? "s" : ""}` : "complet"})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
                {paiementVerifie ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field id="sortie-niveau" label="Niveau du séminaire">
                      {(p) => (
                        <Select value={saisie.niveau} onValueChange={changer("niveau")} disabled={busy}>
                          <SelectTrigger {...p} className="w-full"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value={PAR_LES_TESTS}>Selon le test d&apos;entrée</SelectItem>
                            {NIVEAUX_SEMINAIRE.map((n) => <SelectItem key={n.valeur} value={n.valeur}>{n.libelle}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      )}
                    </Field>
                    <Field id="sortie-coran" label="Niveau de Coran">
                      {(p) => (
                        <Select value={saisie.coran} onValueChange={changer("coran")} disabled={busy}>
                          <SelectTrigger {...p} className="w-full"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value={PAR_LES_TESTS}>Selon le test de Coran</SelectItem>
                            {NIVEAUX_CORAN.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      )}
                    </Field>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Paiement non vérifié : les niveaux ne peuvent pas encore être fixés.</p>
                )}
                <Field id="sortie-motif" label="Motif *" error={erreurs.motif}>
                  {(p) => <Input {...p} aria-required maxLength={MOTIF_MAX} autoComplete="off" value={saisie.motif} disabled={busy}
                    placeholder="Niveau de connaissance du primaire" onChange={(e) => changer("motif")(e.target.value)} />}
                </Field>
                {apiError && <p className="text-sm text-destructive" role="alert">{apiError}</p>}
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Annuler</Button>
                  <Button type="submit" disabled={busy} className="gap-2">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      : <LogOut className="h-4 w-4" aria-hidden="true" />}
                    Sortir de la Pépinière
                  </Button>
                </DialogFooter>
              </form>
            )}
      </DialogContent>
    </Dialog>
  )
}
