"use client"

// Badges An-Nour (lot 6, plan docs/taf/05_BADGES_DIPLOMES_PLAN.md) : un onglet par profil, données réelles de
// l'édition courante (CO = fiches validées), planches A4 de 4 badges recto / verso. Anciens gabarits : /badges/anciens.
import Link from "next/link"
import { useMemo, useState } from "react"
import { Hash, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/common/page-header"
import { errorText } from "@/components/common/states"
import { ImpressionDocuments, type Critere, type LigneDocument } from "@/components/documents/impression-documents"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useBlocageDocuments } from "@/hooks/use-blocage-documents"
import { useFiltresUrl } from "@/hooks/use-filtres-url"
import { useListe } from "@/hooks/use-liste"
import { formateursApi, recensementCoApi, scientificApi, standsApi, visiteursApi, type Formateur, type Seminariste } from "@/lib/api"
import { sansExpirees } from "@/lib/expiration-inscriptions"
import {
  badgeFormateur, badgeMembreCO, badgesExposant, badgeSeminariste, badgesVisiteursVierges, badgeVisiteur, codeEditionAnnee,
  estPepiniere, nomFichier, numerosStand, type BadgeDonnees,
} from "@/lib/documents/donnees"
import { genererBadges, telecharger, type Etape } from "@/lib/documents/generer"
import { toutesLesPages } from "@/lib/documents/sources"
import { EDITION } from "@/lib/edition"
import { niveauSeminaire } from "@/lib/niveaux"
import { qualiteLabel } from "@/lib/recensement-co"

const NOTES = [
  "A4 portrait : 4 badges par page (96 × 139 mm), traits de coupe",
  "Page verso en miroir : imprimer en recto-verso, bord long, taille réelle (100 %)",
  "QR code : matricule (séminaristes, Pépinière) ou identifiant du profil",
  "Aucune donnée de santé ni téléphone personnel",
]


const chargerSeminaristes = async () => sansExpirees((await scientificApi.getSeminaristes(1, 10000)).data as Seminariste[])
const chargerCO = () => toutesLesPages((skip, limit) => recensementCoApi.list({ statut: "validee", skip, limit }))
const chargerFormateurs = async () => (await formateursApi.list()).data
const chargerStandsValides = () => toutesLesPages((skip, limit) => standsApi.list({ statut: "validee", skip, limit }))
const chargerVisiteurs = () => toutesLesPages((skip, limit) => visiteursApi.list(skip / limit + 1, limit))

async function genererAvecAvertissements(liste: BadgeDonnees[], options: { intercalaires: boolean; etape: (e: Etape) => void }) {
  const { blob, photosIllisibles } = await genererBadges(liste, options)
  const n = photosIllisibles.length
  return {
    blob,
    avertissements: n ? [`${n} photo${n > 1 ? "s" : ""} n'${n > 1 ? "ont" : "a"} pas pu être chargée${n > 1 ? "s" : ""} : avatar gris imprimé à la place.`] : [],
  }
}

// Profil affiché gardé dans l'adresse (décision D1)
const PROFILS = ["seminaristes", "pepiniere", "co", "formateurs", "exposants", "visiteurs"] as const
const DEFAUTS = { profil: "seminaristes" }
const AUTORISES = { profil: PROFILS }

const CRITERES_SEM: Critere[] = [
  { id: "niveau", libelle: "Niveau", tous: "Tous les niveaux" },
  { id: "dortoir", libelle: "Dortoir", tous: "Tous les dortoirs" },
]
const CRITERES_PEP: Critere[] = [{ id: "dortoir", libelle: "Dortoir", tous: "Tous les dortoirs" }]
const CRITERES_FORMATEURS: Critere[] = [{ id: "module", libelle: "Module", tous: "Tous les modules" }]
const CRITERES_EXPOSANTS: Critere[] = [
  { id: "stand", libelle: "Stand", tous: "Tous les stands" },
  { id: "type", libelle: "Badge", tous: "Tous les badges" },
]
const CRITERES_CO: Critere[] = [
  { id: "commission", libelle: "Commission", tous: "Toutes les commissions" },
  { id: "qualite", libelle: "Qualité", tous: "Toutes les qualités" },
]

export default function BadgesPage() {
  const edition = codeEditionAnnee(EDITION.annee)
  const blocage = useBlocageDocuments("badges")
  const { valeurs: f, modifier } = useFiltresUrl(DEFAUTS, AUTORISES)
  const seminaristes = useListe(chargerSeminaristes, "Impossible de charger les séminaristes.")
  const co = useListe(chargerCO, "Impossible de charger les fiches CO validées.")
  const formateurs = useListe(chargerFormateurs, "Impossible de charger les formateurs.")
  const visiteurs = useListe(chargerVisiteurs, "Impossible de charger les visiteurs.")
  const stands = useListe(chargerStandsValides, "Impossible de charger les réservations de stand validées.")

  const [lignesSem, lignesPep] = useMemo(() => {
    const sem: LigneDocument<BadgeDonnees>[] = []
    const pep: LigneDocument<BadgeDonnees>[] = []
    for (const s of seminaristes.donnees) {
      const ligne = {
        donnees: badgeSeminariste(s),
        identifiant: s.matricule,
        criteres: { niveau: niveauSeminaire(s.niveau)?.libelle ?? "Non classé", dortoir: s.dortoir ?? "" },
      }
      ;(estPepiniere(s) ? pep : sem).push(ligne)
    }
    return [sem, pep]
  }, [seminaristes.donnees])

  const lignesCO = useMemo(() => co.donnees.map((p) => {
    const donnees = badgeMembreCO(p, edition)
    return { donnees, identifiant: donnees.identifiant, criteres: { commission: p.commission ?? "", qualite: p.qualite ? qualiteLabel(p.qualite) : "" } }
  }), [co.donnees, edition])

  const lignesFormateurs = useMemo(() => formateurs.donnees.map((f: Formateur) => {
    const donnees = badgeFormateur(f, edition)
    return { donnees, identifiant: donnees.identifiant, criteres: { module: f.module ?? "" } }
  }), [formateurs.donnees, edition])

  // exposants : badge du titulaire, du second exposant (grand stand), puis badges non nominatifs supplémentaires
  const lignesExposants = useMemo(() => stands.donnees.flatMap((r) => badgesExposant(r, edition).map((donnees, i) => ({
    donnees, identifiant: donnees.identifiant,
    criteres: {
      stand: numerosStand(r),
      type: i === 0 ? "Titulaire" : donnees.cle.endsWith("-exposant2") ? "Second exposant" : "Non nominatif",
    },
  }))), [stands.donnees, edition])

  // numéros des visiteurs nominatifs : ordre d'inscription (001, 002…)
  const lignesVisiteurs = useMemo(() => [...visiteurs.donnees]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((v, i) => {
      const donnees = badgeVisiteur(v, i + 1, edition)
      return { donnees, identifiant: donnees.identifiant, criteres: {} }
    }), [visiteurs.donnees, edition])

  const commun = { type: "badges" as const, generer: genererAvecAvertissements, blocage, notes: NOTES }

  return (
    <DashboardLayout>
      <PageHeader
        title="Badges"
        description={`Édition ${EDITION.annee} : badges par profil, imprimés par planches A4 de 4 badges recto / verso.`}
        actions={<Button variant="outline" asChild><Link href="/badges/anciens">Anciens modèles</Link></Button>}
      />
      <Tabs value={f.profil} onValueChange={(profil) => modifier({ profil })} className="space-y-6">
        <TabsList className="flex h-auto flex-wrap">
          <TabsTrigger value="seminaristes">Séminaristes ({lignesSem.length})</TabsTrigger>
          <TabsTrigger value="pepiniere">Pépinière ({lignesPep.length})</TabsTrigger>
          <TabsTrigger value="co">Comité ({lignesCO.length})</TabsTrigger>
          <TabsTrigger value="formateurs">Formateurs ({lignesFormateurs.length})</TabsTrigger>
          <TabsTrigger value="exposants">Exposants ({lignesExposants.length})</TabsTrigger>
          <TabsTrigger value="visiteurs">Visiteurs ({lignesVisiteurs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="seminaristes">
          <ImpressionDocuments {...commun} titre="Séminaristes" nomProfil="seminaristes"
            description="Inscrits de l'édition, hors Pépinière. Niveau (pastille de couleur) et dortoir ; QR code = matricule."
            lignes={lignesSem} chargement={seminaristes.chargement} erreur={seminaristes.erreur} onRecharger={seminaristes.recharger}
            criteres={CRITERES_SEM} />
        </TabsContent>
        <TabsContent value="pepiniere">
          <ImpressionDocuments {...commun} titre="Pépinière" nomProfil="pepiniere"
            description="Enfants des dortoirs Pépinière (garçons et filles) : dortoir seul, consignes adaptées au verso ; QR code = matricule."
            lignes={lignesPep} chargement={seminaristes.chargement} erreur={seminaristes.erreur} onRecharger={seminaristes.recharger}
            criteres={CRITERES_PEP} />
        </TabsContent>
        <TabsContent value="co">
          <ImpressionDocuments {...commun} titre="Comité d'organisation" nomProfil="comite"
            description="Fiches du recensement CO validées pour l'édition : commission et qualité."
            lignes={lignesCO} chargement={co.chargement} erreur={co.erreur} onRecharger={co.recharger} criteres={CRITERES_CO} />
        </TabsContent>
        <TabsContent value="formateurs">
          <ImpressionDocuments {...commun} titre="Formateurs" nomProfil="formateurs"
            description="Formateurs de l'édition : titre, module enseigné (tuile) et photo si elle est enregistrée."
            lignes={lignesFormateurs} chargement={formateurs.chargement} erreur={formateurs.erreur} onRecharger={formateurs.recharger}
            criteres={CRITERES_FORMATEURS} />
        </TabsContent>
        <TabsContent value="exposants">
          <ImpressionDocuments {...commun} titre="Exposants" nomProfil="exposants"
            description="Réservations de stand validées : un badge au nom de chaque exposant de l'offre (titulaire, puis second exposant du grand stand, avec le logo) et un badge « Exposant » par badge supplémentaire."
            lignes={lignesExposants} chargement={stands.chargement} erreur={stands.erreur} onRecharger={stands.recharger}
            criteres={CRITERES_EXPOSANTS} />
        </TabsContent>
        <TabsContent value="visiteurs" className="space-y-6">
          <ImpressionDocuments {...commun} titre="Visiteurs inscrits" nomProfil="visiteurs"
            description="Visiteurs du formulaire en ligne, numérotés par ordre d'inscription : numéro, nom et prénoms."
            lignes={lignesVisiteurs} chargement={visiteurs.chargement} erreur={visiteurs.erreur} onRecharger={visiteurs.recharger}
            criteres={[]} />
          <BadgesVierges edition={edition} premierLibre={lignesVisiteurs.length + 1} blocage={!!blocage} />
        </TabsContent>
      </Tabs>
    </DashboardLayout>
  )
}

/** Série de badges visiteurs vierges numérotés (remis à l'accueil). */
function BadgesVierges({ edition, premierLibre, blocage }: { edition: string; premierLibre: number; blocage: boolean }) {
  const [debut, setDebut] = useState("")
  const [fin, setFin] = useState("")
  const [etape, setEtape] = useState<Etape | null>(null)
  const a = Number.parseInt(debut || String(premierLibre), 10)
  const b = Number.parseInt(fin || String(premierLibre + 39), 10)
  const valide = Number.isInteger(a) && Number.isInteger(b) && a >= 1 && b >= a && b - a < 500

  async function generer() {
    if (!valide || blocage) return
    try {
      const liste = badgesVisiteursVierges(a, b, edition)
      const { blob } = await genererBadges(liste, { etape: setEtape })
      telecharger(blob, nomFichier("badges", "visiteurs-vierges", `${a}-${b}`))
      toast.success(`${liste.length} badge${liste.length > 1 ? "s" : ""} vierge${liste.length > 1 ? "s" : ""} générés`)
    } catch (e) {
      toast.error(errorText(e, "La génération du PDF a échoué."))
    } finally {
      setEtape(null)
    }
  }

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-base">Badges visiteurs vierges</CardTitle>
        <CardDescription>
          Numéro seul, sans nom : pour les visiteurs qui n&apos;ont pas rempli le formulaire. Les numéros proposés suivent
          ceux des visiteurs inscrits ; 500 badges au plus par fichier.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <label className="text-sm font-medium" htmlFor="vierge-debut">Du numéro</label>
          <Input id="vierge-debut" type="number" min={1} inputMode="numeric" className="w-full sm:w-32"
            placeholder={String(premierLibre)} value={debut} onChange={(e) => setDebut(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium" htmlFor="vierge-fin">Au numéro</label>
          <Input id="vierge-fin" type="number" min={1} inputMode="numeric" className="w-full sm:w-32"
            placeholder={String(premierLibre + 39)} value={fin} onChange={(e) => setFin(e.target.value)} />
        </div>
        <Button onClick={generer} disabled={!valide || blocage || etape !== null}>
          {etape ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Hash aria-hidden="true" />}
          {valide ? `Télécharger ${b - a + 1} badges vierges (PDF)` : "Numéros invalides"}
        </Button>
        {etape && <p className="text-sm text-muted-foreground" role="status">{etape.libelle}…</p>}
      </CardContent>
    </Card>
  )
}
