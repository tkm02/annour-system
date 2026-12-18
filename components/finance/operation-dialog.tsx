"use client"

import { useMemo, useState } from "react"
import { ArrowDownRight, ArrowUpRight, Banknote, Gift, Landmark, MoreHorizontal, ShoppingCart, Smartphone } from "lucide-react"
import { toast } from "sonner"

import { DateMaintenant } from "@/components/common/date-fields"
import Field, { FormGrid } from "@/components/common/field"
import { FormDialog } from "@/components/common/form-dialog"
import { Segmented } from "@/components/common/segmented"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { errorText } from "@/components/common/states"
import { ApiError, financeApi, type TransactionResponse } from "@/lib/api"
import {
  AUTRE_MODE, CATEGORIES_SORTIE, MODES_AUTRES, buildDon, buildSortie, buildVente, diffSortie, formaterSaisieMontant,
  groupeMode, validateEntree, validateSortie, type EntreeForm, type Errors, type SortieForm,
} from "@/lib/finance-forms"
import { formatNombre, isoToLocalInput } from "@/lib/format"

/** Type d'opération : « entree » laisse choisir Vente ou Don ; « vente » est le raccourci avec Ventes déjà choisi. */
export type TypeOperation = "entree" | "vente" | "don" | "sortie"

interface Formulaire {
  categorie: "vente" | "don"
  montant: string
  libelle: string
  donateur: string
  payeur: string
  description: string
  mode: string
  date: string
  categorieSortie: string
  beneficiaire: string
}

const MODES = [
  { value: "Espèces", label: "Espèces", icon: <Banknote aria-hidden="true" /> },
  { value: "Wave", label: "Wave", icon: <Smartphone aria-hidden="true" /> },
  { value: "Virement", label: "Virement", icon: <Landmark aria-hidden="true" /> },
  { value: AUTRE_MODE, label: "Autre", icon: <MoreHorizontal aria-hidden="true" /> },
]

function initial(type: TypeOperation, editing: TransactionResponse | null): Formulaire {
  const base: Formulaire = {
    categorie: type === "don" ? "don" : "vente", montant: "", libelle: "", donateur: "", payeur: "", description: "",
    mode: type === "don" ? "Wave" : "Espèces", date: "", categorieSortie: "", beneficiaire: "",
  }
  if (!editing) return base
  return {
    ...base,
    montant: formaterSaisieMontant(String(editing.montant).replace(".", ","), true),
    libelle: editing.libelle, mode: editing.mode_paiement, date: isoToLocalInput(editing.date_transaction),
    categorieSortie: editing.categorie, beneficiaire: editing.beneficiaire ?? "",
  }
}

const vide = (f: Formulaire) => !f.montant && !f.libelle && !f.donateur && !f.payeur && !f.description && !f.categorieSortie && !f.beneficiaire

/**
 * Fenêtre « Nouvelle vente / entrée / sortie » (guide des écrans métier, § 13.3) : un seul gabarit, le titre, l'icône
 * et la catégorie changent. Montant mis en forme à la frappe (« 5 000 ») avec l'unité dans le champ, mode de paiement
 * en choix exclusif, date « Maintenant ». Modification d'une sortie existante : même fenêtre, seuls les champs
 * changés sont envoyés. Le serveur revalide tout (montant entier, libellé, liste fermée des modes).
 * À monter à l'ouverture (`{type && <OperationDialog … />}`) : le formulaire part de son état initial.
 */
export function OperationDialog({ type, open, editing = null, onClose, onSaved }: {
  type: TypeOperation
  open: boolean
  editing?: TransactionResponse | null
  onClose: () => void
  onSaved: () => void
}) {
  const [f, setF] = useState<Formulaire>(() => initial(type, editing))
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const sortie = type === "sortie"
  const vente = !sortie && f.categorie === "vente"
  const set = <K extends keyof Formulaire>(k: K, v: Formulaire[K]) => setF((x) => ({ ...x, [k]: v }))
  const montantSansEspace = f.montant.replace(/\s/g, "")

  const titre = editing ? `Modifier la sortie ${editing.reference}` : sortie ? "Nouvelle sortie" : type === "vente" ? "Nouvelle vente" : type === "don" ? "Nouveau don" : "Nouvelle entrée"
  const sousTitre = sortie
    ? (editing ? "Seuls les champs modifiés sont enregistrés ; l'historique garde l'ancienne valeur." : "Enregistrée comme dépense de l'édition.")
    : `Enregistrée comme entrée dans la catégorie ${vente ? "Ventes" : "Dons"}.`

  const formEntree = (): EntreeForm => ({
    kind: f.categorie, montant: montantSansEspace, donateur: f.donateur, libelle: f.libelle, payeur: f.payeur,
    description: f.description, mode_paiement: f.mode, date_transaction: f.date,
  })
  const formSortie = (): SortieForm => ({
    categorie: f.categorieSortie, montant: montantSansEspace.replace(",", "."), libelle: f.libelle,
    beneficiaire: f.beneficiaire, mode_paiement: f.mode, date_transaction: f.date,
  })

  const enregistrer = async () => {
    const local = sortie ? validateSortie(formSortie()) : validateEntree(formEntree())
    if (f.mode === AUTRE_MODE) local.mode_paiement = "Choisissez le mode de paiement"
    setErrors(local)
    if (Object.keys(local).length) return
    setSaving(true)
    try {
      if (sortie && editing) {
        const update = diffSortie(editing, formSortie())
        if (Object.keys(update).length === 0) {
          toast("Aucune modification")
          return onClose()
        }
        await financeApi.updateSortie(editing.reference, update)
        toast.success("Sortie modifiée")
      } else if (sortie) {
        const cree = await financeApi.createSortie(buildSortie(formSortie()))
        toast.success(`Sortie enregistrée — ${cree.reference}`)
      } else {
        const form = formEntree()
        const cree = form.kind === "don" ? await financeApi.createDon(buildDon(form)) : await financeApi.createVente(buildVente(form))
        toast.success(`${form.kind === "don" ? "Don" : "Vente"} enregistré${form.kind === "don" ? "" : "e"} — ${cree.reference}`)
      }
      onSaved()
      onClose()
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        const mapped: Errors = {}
        for (const [path, msg] of Object.entries(err.fieldErrors)) {
          const cle = path.split(".").pop() || "_form"
          mapped[cle === "categorie" ? "categorie" : cle] = msg
        }
        setErrors(mapped)
      } else {
        setErrors({ _form: errorText(err, "Enregistrement impossible") })
      }
    } finally {
      setSaving(false)
    }
  }

  const groupe = groupeMode(f.mode)
  const autres = useMemo(() => MODES_AUTRES.map((m) => ({ value: m, label: m })), [])
  const Icone = sortie ? ArrowDownRight : type === "entree" ? ArrowUpRight : vente ? ShoppingCart : Gift

  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => { if (!o) onClose() }}
      icon={Icone}
      tone={sortie ? "danger" : "default"}
      title={titre}
      subtitle={sousTitre}
      submitLabel={editing ? "Enregistrer la modification" : sortie ? "Enregistrer la sortie" : vente ? "Enregistrer la vente" : "Enregistrer le don"}
      onSubmit={enregistrer}
      submitting={saving}
      dirty={!vide(f) && !editing}
    >
      {type === "entree" && (
        <Field id="op-categorie" label="Catégorie">
          {(p) => (
            <Segmented id={p.id} name="op-categorie" label="Catégorie de l'entrée" value={f.categorie}
              onChange={(v) => setF((x) => ({ ...x, categorie: v, mode: x.mode }))}
              options={[{ value: "vente", label: "Vente", icon: <ShoppingCart aria-hidden="true" /> }, { value: "don", label: "Don", icon: <Gift aria-hidden="true" /> }]} />
          )}
        </Field>
      )}
      <Field id="op-montant" label="Montant" error={errors.montant}>
        {(p) => (
          <div className="relative flex items-center">
            <Input {...p} autoFocus inputMode={sortie ? "decimal" : "numeric"} autoComplete="off" value={f.montant} placeholder="0"
              onChange={(e) => set("montant", formaterSaisieMontant(e.target.value, sortie))}
              className="h-[60px] pr-20 text-[26px] font-extrabold tabular-nums text-heading md:text-[26px]" />
            <span className="pointer-events-none absolute right-4 text-[13px] font-semibold text-muted-foreground" aria-hidden="true">FCFA</span>
          </div>
        )}
      </Field>
      {sortie ? (
        <FormGrid>
          <Field id="op-categorie-sortie" label="Catégorie" error={errors.categorie} hint="Dans la liste ou saisie libre">
            {(p) => (
              <>
                <Input {...p} list="op-categories-sortie" maxLength={100} value={f.categorieSortie} onChange={(e) => set("categorieSortie", e.target.value)} />
                <datalist id="op-categories-sortie">{CATEGORIES_SORTIE.map((c) => <option key={c} value={c} />)}</datalist>
              </>
            )}
          </Field>
          <Field id="op-beneficiaire" label="Bénéficiaire" optional error={errors.beneficiaire}>
            {(p) => <Input {...p} maxLength={200} value={f.beneficiaire} onChange={(e) => set("beneficiaire", e.target.value)} />}
          </Field>
          <Field id="op-libelle" label="Libellé" span error={errors.libelle}>
            {(p) => <Input {...p} maxLength={200} value={f.libelle} onChange={(e) => set("libelle", e.target.value)} />}
          </Field>
        </FormGrid>
      ) : vente ? (
        <FormGrid>
          <Field id="op-libelle" label="Libellé" span error={errors.libelle} hint="3 à 120 caractères">
            {(p) => <Input {...p} maxLength={120} value={f.libelle} onChange={(e) => set("libelle", e.target.value)} />}
          </Field>
          <Field id="op-payeur" label="Payeur" optional span error={errors.payeur}>
            {(p) => <Input {...p} maxLength={120} autoComplete="off" value={f.payeur} onChange={(e) => set("payeur", e.target.value)} />}
          </Field>
        </FormGrid>
      ) : (
        <Field id="op-donateur" label="Donateur" error={errors.donateur}>
          {(p) => <Input {...p} maxLength={200} value={f.donateur} onChange={(e) => set("donateur", e.target.value)} />}
        </Field>
      )}
      <Field id="op-mode" label="Mode de paiement" error={errors.mode_paiement}>
        {(p) => (
          <div className="space-y-2">
            <Segmented id={p.id} name="op-mode" label="Mode de paiement" value={groupe}
              onChange={(v) => set("mode", v === AUTRE_MODE ? (groupe === AUTRE_MODE ? f.mode : AUTRE_MODE) : v)} options={MODES} />
            {groupe === AUTRE_MODE && (
              <Select value={f.mode === AUTRE_MODE ? "" : f.mode} onValueChange={(v) => set("mode", v)}>
                <SelectTrigger aria-label="Autre mode de paiement" aria-invalid={f.mode === AUTRE_MODE && !!errors.mode_paiement}>
                  <SelectValue placeholder="Orange Money, MTN, Moov, chèque…" />
                </SelectTrigger>
                <SelectContent>{autres.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </div>
        )}
      </Field>
      <Field id="op-date" label="Date" error={errors.date_transaction}>
        {(p) => <DateMaintenant id={p.id} value={f.date} onChange={(v) => set("date", v)} label="date de l'opération" />}
      </Field>
      {!sortie && (
        <Field id="op-description" label="Description" optional>
          {(p) => <Textarea {...p} rows={2} maxLength={1000} value={f.description} onChange={(e) => set("description", e.target.value)} />}
        </Field>
      )}
      {errors._form && <p className="whitespace-pre-line text-sm text-destructive-strong" role="alert">{errors._form}</p>}
      {f.montant && !errors.montant && (
        <p className="sr-only" aria-live="polite">Montant : {formatNombre(Number(montantSansEspace.replace(",", ".")))} francs CFA</p>
      )}
    </FormDialog>
  )
}
