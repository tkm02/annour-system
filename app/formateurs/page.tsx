"use client"

import type React from "react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { GraduationCap, Loader2, Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import ConfirmDialog from "@/components/common/confirm-dialog"
import { DataTable, type Column } from "@/components/common/data-table"
import Field from "@/components/common/field"
import { FilterBar } from "@/components/common/filter-bar"
import { PageHeader } from "@/components/common/page-header"
import { EmptyState, errorText } from "@/components/common/states"
import { BoutonModeleFormateurs, ImportFormateurs } from "@/components/formateurs/import-formateurs"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { formateursApi, type Formateur, type FormateurSaisie } from "@/lib/api"
import { formatDate } from "@/lib/format"
import { countLabel, matchesSearch } from "@/lib/table"

type Errors = Record<string, string>
const VIDE: FormateurSaisie = { nom: "", prenoms: "", contact: "", titre: "", module: "", email: "" }
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Erreurs locales du formulaire (l'API revalide tout). */
function verifier(form: FormateurSaisie): Errors {
  const e: Errors = {}
  if (form.nom.trim().length < 2) e.nom = "Nom obligatoire (2 caractères au moins)"
  if (form.prenoms.trim().length < 2) e.prenoms = "Prénoms obligatoires (2 caractères au moins)"
  if (form.contact.trim().length < 3) e.contact = "Contact obligatoire"
  if (form.email && form.email.trim() && !EMAIL.test(form.email.trim())) e.email = "Adresse email invalide"
  return e
}

const nettoyer = (form: FormateurSaisie): FormateurSaisie => ({
  nom: form.nom.trim(), prenoms: form.prenoms.trim(), contact: form.contact.trim(),
  titre: form.titre?.trim() ?? "", module: form.module?.trim() ?? "", email: form.email?.trim() ?? "",
})

/** Champs du formulaire de formateur (création et modification). */
function ChampsFormateur({ prefixe, form, setForm, errors }: {
  prefixe: string
  form: FormateurSaisie
  setForm: (f: FormateurSaisie) => void
  errors: Errors
}) {
  const champ = (cle: keyof FormateurSaisie, label: string, max: number, hint?: string) => (
    <Field id={`${prefixe}-${cle}`} label={label} error={errors[cle]} hint={hint}>
      {(p) => <Input {...p} maxLength={max} value={form[cle] ?? ""} onChange={(e) => setForm({ ...form, [cle]: e.target.value })} />}
    </Field>
  )
  return (
    <>
      {champ("nom", "Nom *", 80)}
      {champ("prenoms", "Prénoms *", 120)}
      {champ("contact", "Téléphone *", 120, "10 chiffres, avec ou sans +225")}
      {champ("titre", "Titre", 30, "Dr, Imam, Ustaz… (imprimé devant le prénom)")}
      {champ("module", "Module enseigné", 120, "Imprimé sur le badge et le certificat")}
      {champ("email", "Email", 254)}
    </>
  )
}

/** Formateurs : ajout, import CSV / Excel, modification, suppression (scientifique, admin, super_admin). */
export default function FormateursPage() {
  const [items, setItems] = useState<Formateur[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<FormateurSaisie>(VIDE)
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [ajout, setAjout] = useState(false)
  const [toDelete, setToDelete] = useState<Formateur | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [toEdit, setToEdit] = useState<Formateur | null>(null)
  const [editForm, setEditForm] = useState<FormateurSaisie>(VIDE)
  const [editErrors, setEditErrors] = useState<Errors>({})
  const [editing, setEditing] = useState(false)
  const [search, setSearch] = useState("")
  const query = useDebouncedValue(search)

  const load = useCallback(async () => {
    setError(null)
    try {
      setItems((await formateursApi.list()).data)
    } catch (err) {
      setError(errorText(err, "Liste des formateurs indisponible"))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const local = verifier(form)
    setErrors(local)
    if (Object.keys(local).length) return
    setSaving(true)
    try {
      const saisie = nettoyer(form)
      const created = await formateursApi.create({ ...saisie, titre: saisie.titre || null, module: saisie.module || null, email: saisie.email || null })
      toast.success(`Formateur ${created.nom} ${created.prenoms} ajouté`)
      setForm(VIDE)
      setAjout(false)
      load()
    } catch (err) {
      setErrors({ _form: errorText(err, "Ajout impossible") })
    } finally {
      setSaving(false)
    }
  }

  const ouvrirModification = (f: Formateur) => {
    setToEdit(f)
    setEditErrors({})
    setEditForm({ nom: f.nom, prenoms: f.prenoms, contact: f.contact, titre: f.titre ?? "", module: f.module ?? "", email: f.email ?? "" })
  }

  const enregistrerModification = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!toEdit) return
    const local = verifier(editForm)
    setEditErrors(local)
    if (Object.keys(local).length) return
    setEditing(true)
    try {
      // Titre, module ou email vides : effacés par l'API
      await formateursApi.update(toEdit.id, nettoyer(editForm))
      toast.success("Formateur modifié")
      setToEdit(null)
      load()
    } catch (err) {
      setEditErrors({ _form: errorText(err, "Modification impossible") })
    } finally {
      setEditing(false)
    }
  }

  const remove = async () => {
    if (!toDelete) return
    setDeleting(true)
    try {
      await formateursApi.delete(toDelete.id)
      toast.success("Formateur supprimé")
      setToDelete(null)
      load()
    } catch (err) {
      toast.error(errorText(err, "Suppression impossible"))
    } finally {
      setDeleting(false)
    }
  }

  const filtered = useMemo(
    () => (items ?? []).filter((f) => matchesSearch(query, [f.nom, f.prenoms, f.contact, f.titre, f.module])),
    [items, query]
  )

  const nomComplet = (f: Formateur) => [f.titre, f.nom, f.prenoms].filter(Boolean).join(" ")

  const actions = (f: Formateur) => (
    <div className="flex justify-end gap-1">
      <Button size="icon" variant="ghost" aria-label={`Modifier ${f.nom} ${f.prenoms}`} onClick={() => ouvrirModification(f)}>
        <Pencil className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Button size="icon" variant="ghost" className="text-destructive hover:bg-destructive-soft hover:text-destructive"
        aria-label={`Supprimer ${f.nom} ${f.prenoms}`} onClick={() => setToDelete(f)}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  )

  const columns: Column<Formateur>[] = [
    { id: "nom", header: "Nom et prénoms", cell: (f) => <span className="font-medium">{nomComplet(f)}</span>, sortValue: (f) => `${f.nom} ${f.prenoms}` },
    { id: "module", header: "Module", cell: (f) => f.module || <span className="text-muted-foreground">—</span>, sortValue: (f) => f.module ?? "", hideBelow: "md" },
    { id: "contact", header: "Contact", cell: (f) => f.contact || "—" },
    { id: "date", header: "Ajouté le", cell: (f) => formatDate(f.created_at), sortValue: (f) => f.created_at, hideBelow: "lg" },
    { id: "actions", header: <span className="sr-only">Actions</span>, cell: actions, align: "right" },
  ]

  return (
    <DashboardLayout>
      <PageHeader title="Formateurs" description="Intervenants du séminaire : saisie, import d'une liste (Excel ou CSV), titre et module enseigné."
        actions={<>
          <BoutonModeleFormateurs />
          <ImportFormateurs onImporte={load} />
          <Button onClick={() => { setErrors({}); setAjout(true) }}><Plus aria-hidden="true" />Ajouter un formateur</Button>
        </>} />
      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchLabel="Rechercher un formateur"
        searchPlaceholder="Nom, prénoms, module ou contact…"
        onReset={() => setSearch("")}
        count={items ? countLabel(filtered.length, items.length, "formateur", "formateurs") : undefined}
      />
      <DataTable
        caption="Liste des formateurs"
        columns={columns}
        rows={filtered}
        getRowKey={(f) => String(f.id)}
        loading={!items && !error}
        error={error}
        onRetry={load}
        pageSize={25}
        initialSort={{ id: "nom", direction: "asc" }}
        empty={
          <EmptyState
            icon={GraduationCap}
            title={query ? "Aucun résultat" : "Aucun formateur"}
            message={query ? "Aucun formateur ne correspond à cette recherche." : "Ajoutez un formateur ou importez une liste."}
            action={query ? <Button variant="outline" onClick={() => setSearch("")}>Effacer la recherche</Button> : undefined}
          />
        }
        renderCard={(f) => (
          <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3">
            <div className="min-w-0">
              <p className="font-medium">{nomComplet(f)}</p>
              {f.module && <p className="text-sm">{f.module}</p>}
              <p className="text-sm text-muted-foreground">{f.contact || "—"}</p>
              <p className="text-xs text-muted-foreground">Ajouté le {formatDate(f.created_at)}</p>
            </div>
            {actions(f)}
          </div>
        )}
      />

      {/* Saisie conservée si la fenêtre est fermée par erreur : elle n'est vidée qu'après l'ajout */}
      <Dialog open={ajout} onOpenChange={(o) => !saving && setAjout(o)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Ajouter un formateur</DialogTitle>
            <DialogDescription>Les champs marqués d&apos;un astérisque (*) sont obligatoires.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <ChampsFormateur prefixe="formateur" form={form} setForm={setForm} errors={errors} />
            {errors._form && <p className="text-sm text-destructive" role="alert">{errors._form}</p>}
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setAjout(false)} disabled={saving}>Annuler</Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="animate-spin" aria-hidden="true" />}Ajouter le formateur
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!toEdit} onOpenChange={(o) => { if (!o) setToEdit(null) }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Modifier le formateur</DialogTitle>
            <DialogDescription>Un titre, un module ou un email vidé est effacé de la fiche.</DialogDescription>
          </DialogHeader>
          <form onSubmit={enregistrerModification} className="space-y-4" noValidate>
            <ChampsFormateur prefixe="modif-formateur" form={editForm} setForm={setEditForm} errors={editErrors} />
            {editErrors._form && <p className="text-sm text-destructive" role="alert">{editErrors._form}</p>}
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setToEdit(null)}>Annuler</Button>
              <Button type="submit" disabled={editing}>
                {editing && <Loader2 className="animate-spin" aria-hidden="true" />}
                Enregistrer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={!!toDelete} busy={deleting} onCancel={() => setToDelete(null)} onConfirm={remove}
        title={`Supprimer ${toDelete?.nom ?? ""} ${toDelete?.prenoms ?? ""} ?`}
        description="Le formateur sera définitivement retiré de la liste." />
    </DashboardLayout>
  )
}
