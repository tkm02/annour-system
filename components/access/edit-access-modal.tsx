"use client"

import { useState } from "react"
import { CheckCircle2, Loader2 } from "lucide-react"

import Field from "@/components/common/field"
import { errorText } from "@/components/common/states"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { usersApi, type CreateUserPayload } from "@/lib/api"
import { MOT_DE_PASSE_MIN } from "@/lib/mot-de-passe"
import { ORDRE_CHAMPS_COMPTE, erreursCompte, premierChampEnErreur, type ChampCompte, type ErreursChamps } from "@/lib/validation-comptes"
import { ROLES_ATTRIBUABLES, ROLE_LABELS, normalizeRole } from "@/lib/roles"

interface EditAccessModalProps {
  user: {
    id: string
    username: string
    email: string
    nom: string
    prenom: string
    role: string
  }
  onClose: () => void
  onSuccess: () => void
}

export default function EditAccessModal({ user, onClose, onSuccess }: EditAccessModalProps) {
  const [formData, setFormData] = useState({
    email: user.email,
    username: user.username,
    nom: user.nom,
    prenom: user.prenom,
    role: normalizeRole(user.role),
    password: "", // Optionnel pour la modification
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // F-47 : erreurs par champ (noValidate), le message global reste pour les refus de l'API
  const [erreurs, setErreurs] = useState<ErreursChamps<ChampCompte>>({})
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Politique commune (TAF lot 3) ; les autres règles sont vérifiées par l'API
    const trouvees = erreursCompte(formData, { motDePasseObligatoire: false, motDePasseMin: MOT_DE_PASSE_MIN })
    setErreurs(trouvees)
    const premier = premierChampEnErreur(trouvees, ORDRE_CHAMPS_COMPTE)
    if (premier) {
      setError(null)
      document.getElementById(`acces-modif-${premier}`)?.focus()
      return
    }

    try {
      setLoading(true)
      setError(null)

      // Ne pas envoyer le password s'il est vide
      const updateData: Partial<CreateUserPayload> = {
        email: formData.email,
        username: formData.username,
        nom: formData.nom,
        prenom: formData.prenom,
        role: formData.role,
      }

      if (formData.password) {
        updateData.password = formData.password
      }

      await usersApi.updateUser(user.id, updateData)

      setSuccess(true)

      setTimeout(() => {
        onSuccess()
      }, 1500)
    } catch (err) {
      setError(errorText(err, "Erreur lors de la modification"))
    } finally {
      setLoading(false)
    }
  }

  const verrouille = loading || success
  const modifier = (champ: ChampCompte, valeur: string) => {
    setFormData({ ...formData, [champ]: valeur })
    if (erreurs[champ]) setErreurs({ ...erreurs, [champ]: undefined })
  }
  // Un super_admin garde son rôle ; ce rôle n'est jamais proposé pour un autre compte
  const roles = formData.role === "super_admin" ? (["super_admin"] as const) : ROLES_ATTRIBUABLES

  return (
    <Dialog open onOpenChange={(ouvert) => { if (!ouvert && !loading) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Modifier l&apos;accès</DialogTitle>
          <DialogDescription>
            Compte <span className="font-mono">{user.username}</span>. Laissez le mot de passe vide pour ne pas le changer.
          </DialogDescription>
        </DialogHeader>

        {success && (
          <div role="status" className="flex items-center gap-2 rounded-md border border-success/20 bg-success-soft px-4 py-3 text-sm text-success-strong">
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Utilisateur modifié avec succès.</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field id="acces-modif-email" label="Email" error={erreurs.email}>
            {(p) => (
              <Input {...p} type="email" autoComplete="off" required value={formData.email} disabled={verrouille}
                onChange={(e) => modifier("email", e.target.value)} />
            )}
          </Field>

          <Field id="acces-modif-username" label="Nom d'utilisateur" error={erreurs.username}>
            {(p) => (
              <Input {...p} autoComplete="off" required value={formData.username} disabled={verrouille}
                onChange={(e) => modifier("username", e.target.value)} />
            )}
          </Field>

          <Field id="acces-modif-password" label="Nouveau mot de passe (optionnel)" error={erreurs.password}>
            {(p) => (
              <Input {...p} placeholder="Laisser vide pour ne pas changer" type="password" autoComplete="new-password"
                value={formData.password} disabled={verrouille}
                onChange={(e) => modifier("password", e.target.value)} />
            )}
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="acces-modif-nom" label="Nom" error={erreurs.nom}>
              {(p) => (
                <Input {...p} required value={formData.nom} disabled={verrouille}
                  onChange={(e) => modifier("nom", e.target.value)} />
              )}
            </Field>
            <Field id="acces-modif-prenom" label="Prénom" error={erreurs.prenom}>
              {(p) => (
                <Input {...p} required value={formData.prenom} disabled={verrouille}
                  onChange={(e) => modifier("prenom", e.target.value)} />
              )}
            </Field>
          </div>

          <Field id="acces-modif-role" label="Commission">
            {(p) => (
              <Select value={formData.role} disabled={verrouille}
                onValueChange={(role) => setFormData({ ...formData, role })}>
                <SelectTrigger {...p} className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {roles.map((role) => (
                    <SelectItem key={role} value={role}>{ROLE_LABELS[role].toUpperCase()}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>

          {error && (
            <p role="alert" className="rounded-md border border-destructive/20 bg-destructive-soft px-4 py-3 text-sm text-destructive-strong">
              <strong className="font-semibold">Erreur : </strong>{error}
            </p>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={verrouille}>
              Annuler
            </Button>
            <Button type="submit" disabled={verrouille} className="min-w-[120px]">
              {loading ? (
                <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Modification…</>
              ) : success ? (
                <><CheckCircle2 className="h-4 w-4" aria-hidden="true" />Modifié</>
              ) : (
                "Modifier"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
