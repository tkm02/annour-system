"use client"

// Diplômes et certificats An-Nour (lot 6, plan docs/taf/05_BADGES_DIPLOMES_PLAN.md) : un onglet par profil,
// A4 paysage, un document par page. Textes de l'édition : lib/edition.ts.
// Anciens gabarits (dont les attestations des donateurs) : /certificats/anciens.
import Link from "next/link"
import { useMemo } from "react"

import { PageHeader } from "@/components/common/page-header"
import { ImpressionDocuments, type Critere, type LigneDocument } from "@/components/documents/impression-documents"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useBlocageDocuments } from "@/hooks/use-blocage-documents"
import { useEdition } from "@/hooks/use-edition"
import { useListe } from "@/hooks/use-liste"
import { formateursApi, recensementCoApi, scientificApi, standsApi, type Seminariste } from "@/lib/api"
import { sansExpirees } from "@/lib/expiration-inscriptions"
import {
  codeEditionAnnee, diplomesExposant, diplomeFormateur, diplomeMembreCO, diplomeSeminariste, estPepiniere, identifiantCO,
  numerosStand,
  type DiplomeDonnees, type EditionTextes,
} from "@/lib/documents/donnees"
import { LIGNES_MAX } from "@/lib/documents/diplomes"
import { genererDiplomes, type Etape } from "@/lib/documents/generer"
import { toutesLesPages } from "@/lib/documents/sources"
import { EDITION } from "@/lib/edition"
import { niveauSeminaire } from "@/lib/niveaux"
import { qualiteLabel } from "@/lib/recensement-co"

const NOTES = [
  "A4 paysage, un document par page, rendu à 94 % (marges pour l'imprimante de bureau)",
  "Thème, organisation, signataire, ville et date : écran « Paramètres de l'édition » (super administrateur)",
  `Texte limité à ${LIGNES_MAX} lignes : un document plus long est signalé et non généré`,
  "Sans QR code de vérification tant que la page publique n'existe pas",
]

const chargerSeminaristes = async () => sansExpirees((await scientificApi.getSeminaristes(1, 10000)).data as Seminariste[])
const chargerCO = () => toutesLesPages((skip, limit) => recensementCoApi.list({ statut: "validee", skip, limit }))
const chargerFormateurs = async () => (await formateursApi.list()).data
const chargerStandsValides = () => toutesLesPages((skip, limit) => standsApi.list({ statut: "validee", skip, limit }))

async function generer(liste: DiplomeDonnees[], options: { etape: (e: Etape) => void }) {
  const { blob, refuses } = await genererDiplomes(liste, { etape: options.etape, signature: null })
  const n = refuses.length
  return {
    blob,
    avertissements: n
      ? [`${n} document${n > 1 ? "s" : ""} non généré${n > 1 ? "s" : ""} (texte de plus de ${LIGNES_MAX} lignes) : ${refuses.slice(0, 3).map((d) => d.nom).join(", ")}${n > 3 ? "…" : ""}`]
      : [],
  }
}

const CODE_EDITION = codeEditionAnnee(EDITION.annee)

const CRITERES_SEM: Critere[] = [
  { id: "niveau", libelle: "Niveau", tous: "Tous les niveaux" },
  { id: "dortoir", libelle: "Dortoir", tous: "Tous les dortoirs" },
]
const CRITERES_PEP: Critere[] = [{ id: "dortoir", libelle: "Dortoir", tous: "Tous les dortoirs" }]
const CRITERES_FORMATEURS: Critere[] = [{ id: "module", libelle: "Module", tous: "Tous les modules" }]
const CRITERES_EXPOSANTS: Critere[] = [{ id: "stand", libelle: "Stand", tous: "Tous les stands" }]
const CRITERES_CO: Critere[] = [
  { id: "commission", libelle: "Commission", tous: "Toutes les commissions" },
  { id: "qualite", libelle: "Qualité", tous: "Toutes les qualités" },
]

/** Choix de la signature (décision Q20) : la signature scannée attend sa mise à disposition sécurisée par l'API. */
function ChoixSignature() {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Signature</legend>
      <RadioGroup value="manuscrite" aria-label="Signature des diplômes">
        <div className="flex items-start gap-2">
          <RadioGroupItem value="manuscrite" id="signature-manuscrite" />
          <Label htmlFor="signature-manuscrite" className="font-normal leading-snug">Manuscrite ou cachet (ligne laissée vide)</Label>
        </div>
        <div className="flex items-start gap-2">
          <RadioGroupItem value="scannee" id="signature-scannee" disabled />
          <Label htmlFor="signature-scannee" className="font-normal leading-snug text-muted-foreground">
            Signature scannée — pas encore disponible
          </Label>
        </div>
      </RadioGroup>
    </fieldset>
  )
}

export default function DiplomesPage() {
  const blocage = useBlocageDocuments("diplomes")
  const { version, dates, ville } = useEdition()
  /** Textes de l'édition utilisés dans les textes des diplômes */
  const textes = useMemo<EditionTextes>(() => ({ version, dates, ville }), [version, dates, ville])
  const seminaristes = useListe(chargerSeminaristes, "Impossible de charger les séminaristes.")
  const co = useListe(chargerCO, "Impossible de charger les fiches CO validées.")
  const formateurs = useListe(chargerFormateurs, "Impossible de charger les formateurs.")
  const stands = useListe(chargerStandsValides, "Impossible de charger les réservations de stand validées.")

  const [lignesSem, lignesPep] = useMemo(() => {
    const sem: LigneDocument<DiplomeDonnees>[] = []
    const pep: LigneDocument<DiplomeDonnees>[] = []
    for (const s of seminaristes.donnees) {
      const ligne = {
        donnees: diplomeSeminariste(s, textes),
        identifiant: s.matricule,
        criteres: { niveau: niveauSeminaire(s.niveau)?.libelle ?? "Non classé", dortoir: s.dortoir ?? "" },
      }
      ;(estPepiniere(s) ? pep : sem).push(ligne)
    }
    return [sem, pep]
  }, [seminaristes.donnees, textes])

  const lignesCO = useMemo(() => co.donnees.map((p) => ({
    donnees: diplomeMembreCO(p, textes),
    identifiant: identifiantCO(p.id, CODE_EDITION),
    criteres: { commission: p.commission ?? "", qualite: p.qualite ? qualiteLabel(p.qualite) : "" },
  })), [co.donnees, textes])

  const lignesFormateurs = useMemo(() => formateurs.donnees.map((f) => ({
    donnees: diplomeFormateur(f, textes), identifiant: `FORM-${CODE_EDITION}-${f.id.slice(-6).toUpperCase()}`,
    criteres: { module: f.module ?? "" },
  })), [formateurs.donnees, textes])

  // un certificat par exposant de l'offre (titulaire, puis second exposant du grand stand)
  const lignesExposants = useMemo(() => stands.donnees.flatMap((r) => diplomesExposant(r, textes).map((donnees, i) => ({
    donnees, identifiant: i === 0 ? r.reference : `${r.reference}-E2`, criteres: { stand: numerosStand(r) },
  }))), [stands.donnees, textes])

  const commun = {
    type: "diplomes" as const, generer, blocage, notes: NOTES, options: <ChoixSignature />,
  }

  return (
    <DashboardLayout>
      <PageHeader
        title="Diplômes et certificats"
        description={`Édition ${EDITION.annee} : diplôme de fin de séminaire, diplôme de la Pépinière, certificats de reconnaissance (comité), d'honneur (formateurs) et de participation (exposants).`}
        actions={<Button variant="outline" asChild><Link href="/certificats/anciens">Anciens modèles</Link></Button>}
      />
      <Tabs defaultValue="seminaristes" className="space-y-6">
        <TabsList className="flex h-auto flex-wrap">
          <TabsTrigger value="seminaristes">Séminaristes ({lignesSem.length})</TabsTrigger>
          <TabsTrigger value="pepiniere">Pépinière ({lignesPep.length})</TabsTrigger>
          <TabsTrigger value="co">Comité ({lignesCO.length})</TabsTrigger>
          <TabsTrigger value="formateurs">Formateurs ({lignesFormateurs.length})</TabsTrigger>
          <TabsTrigger value="exposants">Exposants ({lignesExposants.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="seminaristes">
          <ImpressionDocuments {...commun} titre="Séminaristes" nomProfil="seminaristes"
            description="Diplôme de fin de séminaire, avec le niveau attribué au test d'entrée (sans mention)."
            lignes={lignesSem} chargement={seminaristes.chargement} erreur={seminaristes.erreur} onRecharger={seminaristes.recharger}
            criteres={CRITERES_SEM} />
        </TabsContent>
        <TabsContent value="pepiniere">
          <ImpressionDocuments {...commun} titre="Pépinière" nomProfil="pepiniere"
            description="Diplôme de la Pépinière, sans niveau ni mention."
            lignes={lignesPep} chargement={seminaristes.chargement} erreur={seminaristes.erreur} onRecharger={seminaristes.recharger}
            criteres={CRITERES_PEP} />
        </TabsContent>
        <TabsContent value="co">
          <ImpressionDocuments {...commun} titre="Comité d'organisation" nomProfil="comite"
            description="Certificat de reconnaissance des membres dont la fiche CO est validée : qualité et commission."
            lignes={lignesCO} chargement={co.chargement} erreur={co.erreur} onRecharger={co.recharger} criteres={CRITERES_CO} />
        </TabsContent>
        <TabsContent value="formateurs">
          <ImpressionDocuments {...commun} titre="Formateurs" nomProfil="formateurs"
            description="Certificat d'honneur des formateurs de l'édition, avec le module enseigné s'il est renseigné."
            lignes={lignesFormateurs} chargement={formateurs.chargement} erreur={formateurs.erreur} onRecharger={formateurs.recharger}
            criteres={CRITERES_FORMATEURS} />
        </TabsContent>
        <TabsContent value="exposants">
          <ImpressionDocuments {...commun} titre="Exposants" nomProfil="exposants"
            description="Certificat de participation de chaque exposant des réservations de stand validées (second exposant compris)."
            lignes={lignesExposants} chargement={stands.chargement} erreur={stands.erreur} onRecharger={stands.recharger}
            criteres={CRITERES_EXPOSANTS} />
        </TabsContent>
      </Tabs>
    </DashboardLayout>
  )
}
