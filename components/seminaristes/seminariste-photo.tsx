"use client"

import { useEffect, useRef, useState } from "react"
import { Camera, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Note } from "@/components/common/note"
import PersonPhoto from "@/components/common/person-photo"
import { errorText } from "@/components/common/states"
import { DoubleConfirm } from "@/components/recensement-co/co-decision-dialogs"
import { Avatar, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { scientificApi, type Seminariste } from "@/lib/api"
import { PHOTO_ACCEPT, photoErreur } from "@/lib/recensement-co"

type Pending = "remplacer" | "retirer" | null

/**
 * Photo d'un séminariste dans « Modifier le séminariste » (administration et super_admin, 2026-12-23).
 * Les actions sont immédiates et indépendantes du formulaire : double confirmation, puis envoi à l'API qui vérifie le
 * rôle et l'édition, recompresse la photo et supprime l'ancienne. L'affichage est mis à jour sans attendre la liste.
 */
export default function SeminaristePhoto({ seminariste, onChanged }: {
  seminariste: Seminariste
  /** Liste à recharger après un changement */
  onChanged: () => void
}) {
  // Photo affichée après une action (la liste rechargée la remplacera ensuite)
  const [local, setLocal] = useState<{ url: string | null; aVerifier: boolean } | null>(null)
  const url = local ? local.url : seminariste.photo_url
  const aVerifier = local ? local.aVerifier : !!(seminariste.photo_url && seminariste.photo_a_verifier)
  const [pending, setPending] = useState<Pending>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  // Photo choisie et son aperçu local (aucun envoi avant la double confirmation)
  const [choisie, setChoisie] = useState<{ file: File; apercu: string } | null>(null)
  const name = `${seminariste.nom} ${seminariste.prenom}`

  useEffect(() => {
    if (!choisie) return
    return () => URL.revokeObjectURL(choisie.apercu)
  }, [choisie])

  const choisir = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""   // re-choisir le même fichier relance le contrôle
    if (!file) return
    const erreur = photoErreur(file)
    if (erreur) {
      toast.error(erreur)
      return
    }
    setChoisie({ file, apercu: URL.createObjectURL(file) })
    setPending("remplacer")
  }

  const annuler = () => {
    setPending(null)
    setChoisie(null)
  }

  const executer = async (action: () => Promise<{ photo_url: string | null }>, succes: string, echec: string) => {
    setBusy(true)
    try {
      const { photo_url } = await action()
      // Photo de l'accueil ou retirée : plus rien à vérifier avant l'impression du badge
      setLocal({ url: photo_url, aVerifier: false })
      toast.success(succes)
      onChanged()
    } catch (err) {
      toast.error(errorText(err, echec))
    } finally {
      setBusy(false)
      setPending(null)
      setChoisie(null)
    }
  }

  return (
    <fieldset className="space-y-3">
      <legend className="mb-3 w-full border-b border-border pb-2 text-sm font-semibold text-foreground">Photo</legend>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <PersonPhoto url={url} sexe={seminariste.sexe} name={name} className="h-[120px] w-24 shrink-0" />
        <div className="min-w-0 space-y-2">
          {aVerifier && (
            <Note tone="warn" title="Photo à vérifier.">Envoyée par la famille : à contrôler avant l&apos;impression du badge.</Note>
          )}
          <div className="flex flex-wrap gap-2">
            <input ref={input} type="file" accept={PHOTO_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true"
              onChange={choisir} />
            <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={busy}
              onClick={() => input.current?.click()}>
              <Camera className="h-4 w-4" aria-hidden="true" /> {url ? "Changer" : "Ajouter"}
              <span className="sr-only"> la photo de {name}</span>
            </Button>
            {url && (
              <Button type="button" variant="outline" size="sm" disabled={busy}
                className="gap-1.5 text-destructive hover:text-destructive" onClick={() => setPending("retirer")}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Retirer<span className="sr-only"> la photo de {name}</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {pending === "retirer" && (
        <DoubleConfirm title={`Retirer la photo de ${name} ?`} busy={busy} onCancel={annuler}
          confirmLabel="Oui, retirer la photo"
          onConfirm={() => executer(() => scientificApi.deletePhotoSeminariste(seminariste.matricule),
            "Photo retirée", "Retrait de la photo impossible")}
          description={<p>La photo sera retirée et supprimée du stockage (une photo reprise de l&apos;an dernier est seulement détachée). La silhouette par défaut s&apos;affichera sur le badge.</p>}
          finalDescription={<p>La photo de {name} sera retirée. Cette action ne peut pas être annulée.</p>} />
      )}
      {pending === "remplacer" && choisie && (
        <DoubleConfirm title={url ? `Remplacer la photo de ${name} ?` : `Ajouter une photo à ${name} ?`}
          busy={busy} onCancel={annuler} confirmLabel={url ? "Oui, remplacer la photo" : "Oui, ajouter la photo"}
          onConfirm={() => executer(() => scientificApi.replacePhotoSeminariste(seminariste.matricule, choisie.file),
            "Photo enregistrée", "Envoi de la photo impossible")}
          description={<>
            <Avatar className="h-[120px] w-24 rounded-md border">
              <AvatarImage src={choisie.apercu} alt="Aperçu de la nouvelle photo" className="object-cover" />
            </Avatar>
            <p>La photo sera recadrée et recompressée par le serveur.{url ? " Elle remplacera la photo actuelle." : ""}</p>
          </>}
          finalDescription={<p>{url ? `La photo actuelle de ${name} sera remplacée. Cette action ne peut pas être annulée.` : `La photo sera ajoutée à ${name}.`}</p>} />
      )}
    </fieldset>
  )
}
