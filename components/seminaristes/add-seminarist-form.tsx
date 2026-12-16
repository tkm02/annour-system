"use client"

import type React from "react"
import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { AlertCircle, CheckCircle2, Clock, Download, ExternalLink, Loader2, Plus, RefreshCw, Smartphone } from "lucide-react"

import Field from "@/components/common/field"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  ApiError, paiementWaveApi, registrationsApi, scientificApi,
  type Dortoir, type FieldErrors, type RegistrationCreated, type RegistrationsStatus, type SessionWave,
  type StaticMetadata, type StatutPaiementWave,
} from "@/lib/api"
import PDFGenerator, { type SeminaristData } from "@/lib/pdf-generator"
import { creerJetonFormulaire, formulaireExpire } from "@/lib/jeton-formulaire"
import { formatMontant } from "@/lib/format"
import { messageStatutWave } from "@/lib/paiement-wave"
import {
  COMMUNE_AUTRE, EMPTY_REGISTRATION_FORM, buildRegistrationPayload, computeAge, mapServerFieldErrors,
  validateRegistrationForm, type RegistrationFormValues,
} from "@/lib/registration"

type Mode = "public" | "admin"
type Registration = Omit<RegistrationCreated, "jeton_paiement">

// Interrogation du statut du paiement Wave tant qu'une session est ouverte
const INTERVALLE_STATUT_MS = 4000

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback

/** Met le focus (et fait défiler) sur le premier champ en erreur dans l'ordre du document (WCAG 3.3.1, 2.4.3). */
function focusPremierChampEnErreur(cles: string[]) {
  const champs = cles
    .map((cle) => document.getElementById(cle))
    .filter((el): el is HTMLElement => !!el)
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
  champs[0]?.focus()
  champs[0]?.scrollIntoView({ block: "center" })
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  )
}

export default function AddSeminaristForm({ mode = "admin" }: { mode?: Mode }) {
  const [values, setValues] = useState<RegistrationFormValues>(EMPTY_REGISTRATION_FORM)
  const [errors, setErrors] = useState<FieldErrors>({})

  const [status, setStatus] = useState<RegistrationsStatus | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [metadata, setMetadata] = useState<StaticMetadata | null>(null)
  const [metadataError, setMetadataError] = useState<string | null>(null)

  const [dortoirs, setDortoirs] = useState<Dortoir[]>([])
  const [dortoirsLoading, setDortoirsLoading] = useState(false)
  const [dortoirsError, setDortoirsError] = useState<string | null>(null)

  const [submitting, setSubmitting] = useState(false)

  // Après création : l'inscription existe en base (paiement en attente) ; seul le paiement Wave est relancé
  const [registration, setRegistration] = useState<Registration | null>(null)
  const [pdfDownloaded, setPdfDownloaded] = useState(false)
  // Paiement Wave (2026-12-14) : seule la réponse « paye » de l'API valide le paiement
  const [session, setSession] = useState<SessionWave | null>(null)
  const [paymentState, setPaymentState] = useState<StatutPaiementWave | null>(null)
  const [paid, setPaid] = useState(false)
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const [startingPayment, setStartingPayment] = useState(false)
  const [checking, setChecking] = useState(false)

  // Jeton de paiement : en mémoire de la page uniquement (jamais d'état persistant, de log ni d'impression)
  const tokenRef = useRef<string | null>(null)
  const paidRef = useRef(false)

  // Anti-robot du formulaire public (un administrateur connecté en est dispensé par l'API)
  const [jetonFormulaire] = useState(() => creerJetonFormulaire(registrationsApi.getJetonFormulaire))
  const champPiegeRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (mode === "public") jetonFormulaire.precharger()
  }, [mode, jetonFormulaire])

  const loadStatus = useCallback(async () => {
    setStatusError(null)
    try {
      setStatus(await registrationsApi.getStatus())
    } catch (error) {
      setStatusError(errorMessage(error, "Impossible de vérifier l'ouverture des inscriptions."))
    }
  }, [])

  const loadMetadata = useCallback(async () => {
    setMetadataError(null)
    try {
      setMetadata(await scientificApi.getStaticMetadata())
    } catch (error) {
      setMetadataError(errorMessage(error, "Impossible de charger les communes et niveaux."))
    }
  }, [])

  const loadDortoirs = useCallback(async (sexe: "M" | "F") => {
    setDortoirsLoading(true)
    setDortoirsError(null)
    try {
      const list = await registrationsApi.getDortoirs(sexe)
      setDortoirs(list.filter((d) => d.available > 0))
    } catch (error) {
      setDortoirs([])
      setDortoirsError(errorMessage(error, "Impossible de charger les dortoirs."))
    } finally {
      setDortoirsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadStatus()
    loadMetadata()
  }, [loadStatus, loadMetadata])

  useEffect(() => {
    if (values.sexe === "M" || values.sexe === "F") loadDortoirs(values.sexe)
    else setDortoirs([])
  }, [values.sexe, loadDortoirs])

  // Avertir avant de quitter tant que le matricule n'a pas été récupéré (fiche PDF)
  useEffect(() => {
    if (!registration || pdfDownloaded) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [registration, pdfDownloaded])

  const setField = <K extends keyof RegistrationFormValues>(field: K, value: RegistrationFormValues[K]) => {
    setValues((prev) => ({ ...prev, [field]: value }))
    setErrors((prev) => {
      if (!prev[field] && !prev._form) return prev
      const next = { ...prev }
      delete next[field]
      delete next._form
      return next
    })
  }

  const handleSexeChange = (sexe: "M" | "F") => {
    setValues((prev) => ({ ...prev, sexe, dortoirId: "", dortoirNom: "" }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next.sexe
      delete next.dortoirId
      return next
    })
  }

  const handleDortoirChange = (code: string) => {
    const dortoir = dortoirs.find((d) => d.code === code)
    setValues((prev) => ({ ...prev, dortoirId: code, dortoirNom: dortoir?.name ?? "" }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next.dortoirId
      return next
    })
  }

  const generatePdf = async (reg: Registration, paymentStatus: string) => {
    try {
      const data: SeminaristData = {
        matricule: reg.matricule,
        paymentStatus,
        personalInfo: {
          nom: reg.nom,
          prenom: reg.prenom,
          sexe: reg.sexe,
          age: reg.age,
          communeHabitation: reg.commune_habitation,
          niveauAcademique: reg.niveau_academique,
        },
        dormitoryInfo: { dortoir: reg.dortoir_name || values.dortoirNom || reg.dortoir_code, matricule: reg.matricule },
      }
      // Reçu v2 (lot 7) : QR du matricule généré par le générateur, aucune donnée de santé imprimée
      await PDFGenerator.generateRegistrationPDF(data)
      setPdfDownloaded(true)
    } catch {
      toast.error("La fiche PDF n'a pas pu être générée. Notez le matricule affiché et réessayez.")
    }
  }

  const confirmPaid = (reg: Registration) => {
    if (paidRef.current) return
    paidRef.current = true
    setPaid(true)
    tokenRef.current = null
    toast.success("Inscription et paiement validés")
    generatePdf(reg, "verifie")
  }

  // Seule la réponse « paye » de l'API valide le paiement
  const checkPayment = async (reg: Registration) => {
    const token = tokenRef.current
    if (!token || paidRef.current) return
    try {
      const state = await paiementWaveApi.statut(token)
      if (state.statut === "paye") confirmPaid(reg)
      else setPaymentState(state)
    } catch {
      // Réseau ou serveur momentanément indisponible : nouvel essai au prochain tour
    }
  }

  // Dernière version de checkPayment, appelée par la minuterie (sans relancer l'intervalle à chaque rendu)
  const checkRef = useRef(checkPayment)
  useEffect(() => {
    checkRef.current = checkPayment
  })

  // Attente du paiement : interrogation régulière tant qu'une session Wave est ouverte
  useEffect(() => {
    if (!registration || !session || paid) return
    const timer = setInterval(() => checkRef.current(registration), INTERVALLE_STATUT_MS)
    return () => clearInterval(timer)
  }, [registration, session, paid])

  const startPayment = async (reg: Registration) => {
    const token = tokenRef.current
    if (!token || startingPayment) return
    // Onglet ouvert pendant le clic (bloqué par le navigateur après un appel réseau), dirigé ensuite vers Wave
    let tab: Window | null = null
    try {
      tab = window.open("", "_blank")
      if (tab) tab.opener = null
    } catch {
      tab = null
    }
    setStartingPayment(true)
    setPaymentError(null)
    try {
      const created = await paiementWaveApi.creerSession(token)
      if (created.statut === "paye") {
        tab?.close()
        confirmPaid(reg)
        return
      }
      setSession(created)
      setPaymentState(null)
      if (tab && created.wave_launch_url) tab.location.href = created.wave_launch_url
    } catch (error) {
      tab?.close()
      setPaymentError(errorMessage(error, "Le paiement en ligne est momentanément indisponible."))
    } finally {
      setStartingPayment(false)
    }
  }

  const checkNow = async () => {
    if (!registration) return
    setChecking(true)
    try {
      await checkPayment(registration)
    } finally {
      setChecking(false)
    }
  }

  const handleCreateError = (error: unknown) => {
    if (error instanceof ApiError) {
      if (error.status === 422 && Object.keys(error.fieldErrors).length > 0) {
        setErrors(mapServerFieldErrors(error.fieldErrors))
        toast.error("Certains champs sont invalides")
        return
      }
      if (error.status === 409 && /complet/i.test(error.message) && (values.sexe === "M" || values.sexe === "F")) {
        setValues((prev) => ({ ...prev, dortoirId: "", dortoirNom: "" }))
        setErrors({ dortoirId: error.message })
        loadDortoirs(values.sexe)
        toast.error(error.message)
        return
      }
      if (error.status === 403) loadStatus()
    }
    const message = errorMessage(error, "L'inscription a échoué.")
    setErrors({ _form: message })
    toast.error(message)
  }

  const creerInscription = async () => {
    const payload = buildRegistrationPayload(values)
    if (mode !== "public") return registrationsApi.create(payload)
    const envoyer = (jeton: string | null) =>
      registrationsApi.create({
        ...payload,
        ...(jeton ? { jeton_formulaire: jeton } : {}),
        ...(champPiegeRef.current?.value ? { site_web: champPiegeRef.current.value } : {}),
      })
    try {
      return await envoyer(await jetonFormulaire.obtenir())
    } catch (error) {
      if (!formulaireExpire(error)) throw error
      return envoyer(await jetonFormulaire.obtenir({ renouveler: true }))
    }
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (submitting) return

    const localErrors = validateRegistrationForm(values)
    if (Object.keys(localErrors).length > 0) {
      setErrors(localErrors)
      toast.error("Veuillez corriger les champs signalés")
      // Focus sur le premier champ en erreur, dans l'ordre du formulaire (identifiant du champ = clé de l'erreur)
      setTimeout(() => focusPremierChampEnErreur(Object.keys(localErrors)))
      return
    }

    setSubmitting(true)
    setErrors({})
    try {
      // Créer l'inscription (une seule fois, paiement en attente) ; le paiement Wave se lance ensuite
      const created = await creerInscription()
      const { jeton_paiement, ...reg } = created
      tokenRef.current = jeton_paiement
      paidRef.current = false
      setRegistration(reg)
      setSession(null)
      setPaymentState(null)
      setPaid(false)
      setPaymentError(null)
      setPdfDownloaded(false)
    } catch (error) {
      handleCreateError(error)
    } finally {
      setSubmitting(false)
    }
  }

  const resetAll = () => {
    tokenRef.current = null
    paidRef.current = false
    setValues(EMPTY_REGISTRATION_FORM)
    setErrors({})
    setRegistration(null)
    setSession(null)
    setPaymentState(null)
    setPaid(false)
    setPaymentError(null)
    setPdfDownloaded(false)
    loadStatus()
  }

  // ===================== Rendus =====================

  if (mode === "public" && !status) {
    return (
      <Card className="border-border">
        <CardContent className="py-12 text-center space-y-4">
          {statusError ? (
            <>
              <p className="text-destructive">{statusError}</p>
              <Button variant="outline" onClick={loadStatus} className="gap-2">
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Réessayer
              </Button>
            </>
          ) : (
            <p className="text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Chargement…
            </p>
          )}
        </CardContent>
      </Card>
    )
  }

  if (mode === "public" && status && !status.open && !registration) {
    return (
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="text-xl font-bold text-secondary">Inscriptions closes</CardTitle>
          <CardDescription>
            Les inscriptions pour cette édition du séminaire sont terminées. Pour toute question, contactez
            l&apos;organisation.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  if (registration) {
    const statut = paid ? "verifie" : registration.payment_status
    const failed = paymentState?.statut === "echec" || paymentState?.statut === "expire"
    return (
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="text-xl font-bold text-secondary">Inscription enregistrée</CardTitle>
          <CardDescription>
            Matricule : <span className="font-mono font-semibold text-foreground">{registration.matricule}</span>
            {" — "}
            {registration.nom} {registration.prenom}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6" aria-live="polite">
          {paid ? (
            <Alert className="border-success/30 bg-success-soft text-success-strong">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Inscription et paiement validés</AlertTitle>
              <AlertDescription className="text-success-strong">Paiement Wave confirmé par le serveur.</AlertDescription>
            </Alert>
          ) : session ? (
            <Alert className={failed ? "border-destructive/30" : undefined} variant={failed ? "destructive" : "default"}>
              {failed ? <AlertCircle className="h-4 w-4" aria-hidden="true" /> : <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <AlertTitle>{failed ? "Le paiement n'a pas abouti" : "En attente de la confirmation de Wave"}</AlertTitle>
              <AlertDescription>
                {messageStatutWave(paymentState?.statut, paymentState?.message)} Le payeur valide le paiement sur la
                page Wave (application ou code QR) ; cet écran passe automatiquement à « validé ».
              </AlertDescription>
            </Alert>
          ) : (
            <Alert className="border-warning/30 bg-warning-soft text-warning-strong">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Paiement en attente</AlertTitle>
              <AlertDescription className="text-warning-strong">
                Lancez le paiement Wave ({status ? `${formatMontant(status.fee)}` : "tarif de l'édition"}).
                Paiement en espèces : à faire valider par la commission Finances (Finances › Paiements).
              </AlertDescription>
            </Alert>
          )}

          {paymentError && (
            <Alert variant="destructive" role="alert">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <AlertDescription>{paymentError}</AlertDescription>
            </Alert>
          )}

          {!paid && (
            <p className="text-sm text-muted-foreground">
              L&apos;inscription est déjà enregistrée : ne refaites pas l&apos;inscription, relancez seulement le paiement.
            </p>
          )}

          <div className="flex flex-col sm:flex-row flex-wrap gap-3">
            {!paid && (
              <>
                <Button type="button" className="gap-2" disabled={startingPayment} onClick={() => startPayment(registration)}>
                  {startingPayment ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Smartphone className="h-4 w-4" aria-hidden="true" />}
                  {session ? "Relancer le paiement Wave" : "Payer avec Wave"}
                </Button>
                {session?.wave_launch_url && (
                  <Button type="button" variant="outline" className="gap-2" asChild>
                    <a href={session.wave_launch_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-4 w-4" aria-hidden="true" /> Ouvrir la page Wave
                    </a>
                  </Button>
                )}
                {session && (
                  <Button type="button" variant="outline" className="gap-2" disabled={checking} onClick={checkNow}>
                    <RefreshCw className={checking ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden="true" /> Vérifier maintenant
                  </Button>
                )}
              </>
            )}
            <Button
              type="button"
              variant={paid ? "default" : "outline"}
              className="gap-2"
              onClick={() => generatePdf(registration, statut)}
            >
              <Download className="h-4 w-4" aria-hidden="true" /> Télécharger la fiche d&apos;inscription (PDF)
            </Button>
            <Button type="button" variant="outline" className="gap-2 sm:ml-auto" onClick={resetAll}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Nouvelle inscription
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  const age = computeAge(values.dateNaissance)
  const inputProps = (field: keyof RegistrationFormValues) => ({
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `${field}-error` : undefined,
  })

  return (
    <Card className="border-border">
      <CardHeader>
        <CardTitle className="text-xl font-bold text-secondary">
          {mode === "public" ? "INSCRIPTION AU SÉMINAIRE" : "Fiche d'inscription"}
        </CardTitle>
        <CardDescription>
          Frais d&apos;inscription{status ? ` : ${formatMontant(status.fee)}` : ""}, payés en ligne avec Wave
          juste après l&apos;enregistrement : le paiement est confirmé automatiquement.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {mode === "admin" && status && !status.open && (
          <Alert className="mb-6">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <AlertTitle>Inscriptions publiques closes</AlertTitle>
            <AlertDescription>Inscription tardive réservée à l&apos;administration.</AlertDescription>
          </Alert>
        )}
        {metadataError && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <AlertDescription className="flex flex-wrap items-center gap-3">
              {metadataError}
              <Button type="button" size="sm" variant="outline" onClick={loadMetadata}>Réessayer</Button>
            </AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-8" noValidate>
          {/* Informations générales */}
          <fieldset className="space-y-4" disabled={submitting}>
            <legend className="w-full font-semibold text-foreground border-b border-border pb-2">Informations générales</legend>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field id="nom" label="Nom *" error={errors.nom}>
                {(p) => <Input {...p} value={values.nom} maxLength={100} autoComplete="family-name"
                  onChange={(e) => setField("nom", e.target.value)} />}
              </Field>
              <Field id="prenom" label="Prénoms *" error={errors.prenom}>
                {(p) => <Input {...p} value={values.prenom} maxLength={100} autoComplete="given-name"
                  onChange={(e) => setField("prenom", e.target.value)} />}
              </Field>
              <div className="space-y-2">
                <Label htmlFor="dateNaissance">Date de naissance *</Label>
                <Input id="dateNaissance" type="date" value={values.dateNaissance}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setField("dateNaissance", e.target.value)} {...inputProps("dateNaissance")} />
                {age !== null && age >= 0 && !errors.dateNaissance && (
                  <p className="text-sm text-muted-foreground">{age} ans</p>
                )}
                <FieldError id="dateNaissance-error" message={errors.dateNaissance} />
              </div>
              <Field id="sexe" label="Sexe *" error={errors.sexe}>
                {(p) => (
                  <Select value={values.sexe} onValueChange={(v) => handleSexeChange(v as "M" | "F")}>
                    <SelectTrigger {...p} className="w-full">
                      <SelectValue placeholder="Sélectionner" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="M">Masculin</SelectItem>
                      <SelectItem value="F">Féminin</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <Field id="communeHabitation" label="Commune *" error={errors.communeHabitation}>
                {(p) => (
                  <Select value={values.communeHabitation} onValueChange={(v) => setField("communeHabitation", v)}>
                    <SelectTrigger {...p} className="w-full">
                      <SelectValue placeholder={metadata ? "Sélectionner" : "Chargement…"} />
                    </SelectTrigger>
                    <SelectContent>
                      {(metadata?.communes ?? []).map((commune) => (
                        <SelectItem key={commune} value={commune}>{commune}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
              {values.communeHabitation === COMMUNE_AUTRE && (
                <Field id="communeAutre" label="Préciser la commune *" error={errors.communeAutre}>
                  {(p) => <Input {...p} value={values.communeAutre} maxLength={100}
                    onChange={(e) => setField("communeAutre", e.target.value)} />}
                </Field>
              )}
              <Field id="niveauAcademique" label="Niveau d'étude *" error={errors.niveauAcademique}>
                {(p) => (
                  <Select value={values.niveauAcademique} onValueChange={(v) => setField("niveauAcademique", v)}>
                    <SelectTrigger {...p} className="w-full">
                      <SelectValue placeholder={metadata ? "Sélectionner" : "Chargement…"} />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(metadata?.niveaux_academiques ?? {}).map(([categorie, niveaux]) => (
                        <SelectGroup key={categorie}>
                          <SelectLabel>{categorie}</SelectLabel>
                          {niveaux.map((niveau) => (
                            <SelectItem key={niveau} value={niveau}>{niveau}</SelectItem>
                          ))}
                        </SelectGroup>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
            </div>
          </fieldset>

          {/* Coordonnées */}
          <fieldset className="space-y-4" disabled={submitting}>
            <legend className="w-full font-semibold text-foreground border-b border-border pb-2">Coordonnées</legend>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field id="contactParent" label="Contact d'un parent *" error={errors.contactParent}>
                {(p) => <Input {...p} type="tel" inputMode="tel" value={values.contactParent} maxLength={30}
                  placeholder="01 02 03 04 05" autoComplete="tel"
                  onChange={(e) => setField("contactParent", e.target.value)} />}
              </Field>
              <Field id="contactSeminariste" label="Contact du séminariste" error={errors.contactSeminariste}>
                {(p) => <Input {...p} type="tel" inputMode="tel" value={values.contactSeminariste} maxLength={30}
                  placeholder="Facultatif"
                  onChange={(e) => setField("contactSeminariste", e.target.value)} />}
              </Field>
            </div>
          </fieldset>

          {/* Dortoir */}
          <fieldset className="space-y-4" disabled={submitting}>
            <legend className="w-full font-semibold text-foreground border-b border-border pb-2">Dortoir</legend>
            <div className="space-y-2 md:w-1/2">
              <Label htmlFor="dortoirId">Dortoir *</Label>
              <Select
                value={values.dortoirId}
                onValueChange={handleDortoirChange}
                disabled={!values.sexe || dortoirsLoading || dortoirs.length === 0}
              >
                <SelectTrigger id="dortoirId" className="w-full" {...inputProps("dortoirId")}>
                  <SelectValue
                    placeholder={
                      !values.sexe ? "Choisir d'abord le sexe"
                        : dortoirsLoading ? "Chargement…"
                          : dortoirs.length === 0 && !dortoirsError ? "Aucune place disponible"
                            : "Sélectionner"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {dortoirs.map((d) => (
                    <SelectItem key={d.code} value={d.code}>
                      {d.name} — {d.available} place{d.available > 1 ? "s" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {dortoirsError && (
                <p className="text-sm text-destructive flex flex-wrap items-center gap-2">
                  {dortoirsError}
                  <Button type="button" size="sm" variant="outline"
                    onClick={() => (values.sexe === "M" || values.sexe === "F") && loadDortoirs(values.sexe)}>
                    Réessayer
                  </Button>
                </p>
              )}
              <FieldError id="dortoirId-error" message={errors.dortoirId} />
            </div>
          </fieldset>

          {/* Informations médicales */}
          <fieldset className="space-y-4" disabled={submitting}>
            <legend className="w-full font-semibold text-foreground border-b border-border pb-2">Informations médicales</legend>
            <div className="space-y-4">
              <Field id="antecedentMedical" label="Antécédents médicaux" error={errors.antecedentMedical}>
                {(p) => <Textarea {...p} value={values.antecedentMedical} maxLength={2000} rows={3}
                  placeholder="Laisser vide si aucun"
                  onChange={(e) => setField("antecedentMedical", e.target.value)} />}
              </Field>
              <Field id="allergie" label="Allergies" error={errors.allergie}>
                {(p) => <Textarea {...p} value={values.allergie} maxLength={2000} rows={3}
                  placeholder="Laisser vide si aucune"
                  onChange={(e) => setField("allergie", e.target.value)} />}
              </Field>
            </div>
          </fieldset>

          {mode === "public" && (
            /* Champ piège anti-robot : hors écran (et non display:none, que certains robots ignorent) */
            <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
              <label htmlFor="champ_controle_inscription">Laisser ce champ vide</label>
              <input ref={champPiegeRef} id="champ_controle_inscription" name="champ_controle_inscription" type="text"
                tabIndex={-1} autoComplete="off" data-lpignore="true" data-1p-ignore="" data-bwignore="" defaultValue="" />
            </div>
          )}

          {errors._form && (
            <Alert variant="destructive" role="alert">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <AlertDescription className="whitespace-pre-line">{errors._form}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2 sm:justify-end">
            {mode === "admin" && (
              <Button type="button" variant="outline" asChild>
                <Link href="/seminaristes">Annuler</Link>
              </Button>
            )}
            <Button type="submit" className="gap-2" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {submitting ? "Envoi en cours…" : mode === "public" ? "S'INSCRIRE" : "Ajouter le séminariste"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
