"use client"

import { useState } from "react"
import { CheckCircle2, Loader2 } from "lucide-react"
import { toast } from "sonner"

import Field from "@/components/common/field"
import { errorText } from "@/components/common/states"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { usersApi } from "@/lib/api"
import { MOT_DE_PASSE_MIN } from "@/lib/mot-de-passe"
import { ORDRE_CHAMPS_COMPTE, erreursCompte, premierChampEnErreur, type ChampCompte, type ErreursChamps } from "@/lib/validation-comptes"
import { ROLES_ATTRIBUABLES, ROLE_LABELS } from "@/lib/roles"

interface CreateAccessModalProps {
  onClose: () => void
  onSuccess: () => void
}

export default function CreateAccessModal({ onClose, onSuccess }: CreateAccessModalProps) {
  const [formData, setFormData] = useState({
    email: "",
    username: "",
    password: "",
    nom: "",
    prenom: "",
    role: "scientifique",
  })
  // TAF lot 3 : par défaut, la personne choisit son mot de passe via le lien d'activation reçu par email
  const [definirMotDePasse, setDefinirMotDePasse] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // F-47 : erreurs par champ (noValidate), le message global reste pour les refus de l'API
  const [erreurs, setErreurs] = useState<ErreursChamps<ChampCompte>>({})
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validation de confort (la politique complète est vérifiée par l'API)
    const trouvees = erreursCompte({ ...formData, password: definirMotDePasse ? formData.password : "" },
      { motDePasseObligatoire: definirMotDePasse, motDePasseMin: MOT_DE_PASSE_MIN })
    setErreurs(trouvees)
    const premier = premierChampEnErreur(trouvees, ORDRE_CHAMPS_COMPTE)
    if (premier) {
      setError(null)
      document.getElementById(`acces-${premier}`)?.focus()
      return
    }

    try {
      setLoading(true)
      setError(null)

      const { password, ...sansMotDePasse } = formData
      const cree = await usersApi.createUser(definirMotDePasse ? { ...sansMotDePasse, password } : sansMotDePasse)
      if (cree.email_envoye === false) {
        toast.warning("Compte créé, mais l'email d'activation n'a pas pu être envoyé : renvoyez le lien depuis la liste.")
      } else if (cree.email_envoye) {
        toast.success(`Lien d'activation envoyé à ${cree.email}`)
      }

      setSuccess(true)

      // Fermer après 1.5 secondes
      setTimeout(() => {
        onSuccess()
      }, 1500)
    } catch (err) {
      setError(errorText(err, "Erreur lors de la création de l'utilisateur"))
    } finally {
      setLoading(false)
    }
  }

  const verrouille = loading || success
  const modifier = (champ: ChampCompte, valeur: string) => {
    setFormData({ ...formData, [champ]: valeur })
    if (erreurs[champ]) setErreurs({ ...erreurs, [champ]: undefined })
  }

  return (
    <Dialog open onOpenChange={(ouvert) => { if (!ouvert && !loading) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Créer un accès</DialogTitle>
          <DialogDescription>
            Compte du back-office pour un membre d&apos;une commission. Les champs marqués * sont obligatoires.
          </DialogDescription>
        </DialogHeader>

        {success && (
          <div role="status" className="flex items-center gap-2 rounded-md border border-success/20 bg-success-soft px-4 py-3 text-sm text-success-strong">
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Utilisateur créé avec succès.</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field id="acces-email" label="Email *" error={erreurs.email}>
            {(p) => (
              <Input {...p} placeholder="exemple@seminaire.com" type="email" autoComplete="off" required
                value={formData.email} disabled={verrouille}
                onChange={(e) => modifier("email", e.target.value)} />
            )}
          </Field>

          <Field id="acces-username" label="Nom d'utilisateur *" error={erreurs.username}>
            {(p) => (
              <Input {...p} placeholder="nom.utilisateur" autoComplete="off" required
                value={formData.username} disabled={verrouille}
                onChange={(e) => modifier("username", e.target.value)} />
            )}
          </Field>

          <div className="space-y-3 rounded-md border border-border p-3">
            <div className="flex items-start gap-2">
              <Checkbox id="acces-definir-mdp" className="mt-0.5" checked={definirMotDePasse} disabled={verrouille}
                aria-describedby="acces-definir-mdp-aide"
                onCheckedChange={(v) => setDefinirMotDePasse(v === true)} />
              <div className="space-y-1">
                <Label htmlFor="acces-definir-mdp">Définir le mot de passe moi-même</Label>
                <p id="acces-definir-mdp-aide" className="text-xs text-muted-foreground">
                  Par défaut, un lien d&apos;activation (72 h) est envoyé par email et la personne choisit son mot de passe.
                </p>
              </div>
            </div>
            {definirMotDePasse && (
              <Field id="acces-password" label="Mot de passe *" hint={`Minimum ${MOT_DE_PASSE_MIN} caractères`}
                error={erreurs.password}>
                {(p) => (
                  <Input {...p} type="password"
                    autoComplete="new-password" required minLength={MOT_DE_PASSE_MIN}
                    value={formData.password} disabled={verrouille}
                    onChange={(e) => modifier("password", e.target.value)} />
                )}
              </Field>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="acces-nom" label="Nom *" error={erreurs.nom}>
              {(p) => (
                <Input {...p} placeholder="Nom" required value={formData.nom} disabled={verrouille}
                  onChange={(e) => modifier("nom", e.target.value)} />
              )}
            </Field>
            <Field id="acces-prenom" label="Prénom *" error={erreurs.prenom}>
              {(p) => (
                <Input {...p} placeholder="Prénom" required value={formData.prenom} disabled={verrouille}
                  onChange={(e) => modifier("prenom", e.target.value)} />
              )}
            </Field>
          </div>

          <Field id="acces-role" label="Commission *">
            {(p) => (
              <Select value={formData.role} disabled={verrouille}
                onValueChange={(role) => setFormData({ ...formData, role })}>
                <SelectTrigger {...p} className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLES_ATTRIBUABLES.map((role) => (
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
                <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Création…</>
              ) : success ? (
                <><CheckCircle2 className="h-4 w-4" aria-hidden="true" />Créé</>
              ) : (
                "Créer"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
