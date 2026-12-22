"use client"

import { useCallback, useEffect, useState } from "react"
import dynamic from "next/dynamic"
import { Download, Edit, Loader2, LogOut, Mail, Plus, UserRound, Users } from "lucide-react"
import { toast } from "sonner"

import ComptesCOGenerator from "@/components/access/comptes-co-generator"
import ConnexionsJournal from "@/components/access/connexions-journal"
import SanteJournal from "@/components/access/sante-journal"
import Verrouillages from "@/components/access/verrouillages"
import ConfirmDialog from "@/components/common/confirm-dialog"
import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar } from "@/components/common/filter-bar"
import { PageHeader } from "@/components/common/page-header"
import Pager from "@/components/common/pager"
import { EmptyState, errorText } from "@/components/common/states"
import { StatusBadge, type StatusTone } from "@/components/common/status-badge"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAuth } from "@/contexts/auth-context"
import { comptesApi, usersApi, type User } from "@/lib/api"
import {
  LIBELLES_STATUT, actionLien, apresBascule, csvComptes, estCompteCourant, peutBasculer, statutCompte, type StatutCompte,
} from "@/lib/comptes"
import { normalizeRole, roleLabel } from "@/lib/roles"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { countLabel } from "@/lib/table"

const CreateAccessModal = dynamic(() => import("@/components/access/create-access-modal"), { ssr: false })
const EditAccessModal = dynamic(() => import("@/components/access/edit-access-modal"), { ssr: false })

const LIMIT = 10

const TON_STATUT: Record<StatutCompte, StatusTone> = { actif: "success", en_attente: "warning", desactive: "neutral" }

// Rôle : simple étiquette (texte foncé sur fond clair, jetons du thème) ; le super_admin est distingué
function classeRole(role: string) {
  return normalizeRole(role) === "super_admin"
    ? "border-primary/30 bg-accent text-accent-foreground"
    : "border-border bg-muted text-foreground"
}

/** NOM en majuscules, prénoms capitalisés */
function nomComplet(nom: string, prenom: string) {
  const prenoms = (prenom || "").split(" ").map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(" ")
  return `${(nom || "").toUpperCase()} ${prenoms}`.trim()
}

function ComptesListe({ rechargement }: { rechargement: number }) {
  const { user: courant } = useAuth()
  const [recherche, setRecherche] = useState("")
  // Recherche côté serveur sur tous les comptes (et non plus la seule page affichée)
  const terme = useDebouncedValue(recherche.trim(), 350).slice(0, 100)
  const [users, setUsers] = useState<User[] | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [erreur, setErreur] = useState<string | null>(null)
  const [enBascule, setEnBascule] = useState<string | null>(null)
  const [aModifier, setAModifier] = useState<User | null>(null)
  const [aDesactiver, setADesactiver] = useState<User | null>(null)
  const [aFermer, setAFermer] = useState<User | null>(null)
  const [fermeture, setFermeture] = useState(false)
  const [aRelancer, setARelancer] = useState<User | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const charger = useCallback(async () => {
    try {
      const { data, total: nombre } = await usersApi.getUsers(page, LIMIT, { q: terme || undefined })
      setErreur(null)
      setUsers(data)
      setTotal(nombre)
    } catch (err) {
      setErreur(errorText(err, "Erreur lors du chargement des comptes"))
      setUsers([])
    }
  }, [page, terme])

  useEffect(() => { charger() }, [charger, rechargement])

  /** Bascule activé / désactivé ; renvoie false en cas d'échec (l'API refuse sa propre désactivation : 409). */
  const basculer = async (user: User) => {
    setEnBascule(user.id)
    try {
      const apres = apresBascule(user, await usersApi.toggleUserStatus(user.id, !user.is_active))
      setUsers((liste) => liste?.map((u) => (u.id === user.id ? apres : u)) ?? null)
      toast.success(apres.en_attente_activation && !user.en_attente_activation
        ? `Compte ${user.username} débloqué : en attente d'activation, renvoyez le lien si besoin`
        : apres.is_active ? `Compte ${user.username} réactivé` : `Compte ${user.username} désactivé`)
      return true
    } catch (err) {
      toast.error(errorText(err, "Modification du statut impossible"))
      return false
    } finally {
      setEnBascule(null)
    }
  }

  // F-19 : la désactivation passe par une confirmation ; la réactivation reste directe
  const demanderBascule = (user: User) => {
    if (user.is_active) setADesactiver(user)
    else basculer(user)
  }

  const confirmerDesactivation = async () => {
    if (!aDesactiver) return
    if (await basculer(aDesactiver)) setADesactiver(null)
  }

  const fermerSessions = async () => {
    if (!aFermer) return
    setFermeture(true)
    try {
      await usersApi.revokeSessions(aFermer.id)
      toast.success(`Sessions de ${aFermer.username} fermées`)
      setAFermer(null)
    } catch (err) {
      toast.error(errorText(err, "Fermeture des sessions impossible"))
    } finally {
      setFermeture(false)
    }
  }

  const envoyerLien = async () => {
    if (!aRelancer) return
    setEnvoi(true)
    try {
      const resultat = await comptesApi.envoyerLien(aRelancer.id)
      if (resultat.email_envoye) toast.success(`${resultat.message} à ${aRelancer.email}`)
      else toast.warning(resultat.message)
      setARelancer(null)
    } catch (err) {
      toast.error(errorText(err, "Envoi du lien impossible"))
    } finally {
      setEnvoi(false)
    }
  }

  // F-22 : tous les comptes de la recherche en cours (toutes les pages), pas seulement la page affichée
  const [exportEnCours, setExportEnCours] = useState(false)
  const exporter = async () => {
    setExportEnCours(true)
    try {
      const comptes = await usersApi.getAllUsers({ q: terme || undefined })
      if (comptes.length === 0) {
        toast.warning("Aucun compte à exporter")
        return
      }
      const blob = new Blob([csvComptes(comptes, roleLabel)], { type: "text/csv;charset=utf-8;" })
      const url = window.URL.createObjectURL(blob)
      const lien = document.createElement("a")
      lien.href = url
      lien.download = `comptes-${new Date().toISOString().split("T")[0]}.csv`
      document.body.appendChild(lien)
      lien.click()
      document.body.removeChild(lien)
      window.URL.revokeObjectURL(url)
      toast.success(`${comptes.length} compte${comptes.length > 1 ? "s" : ""} exporté${comptes.length > 1 ? "s" : ""}`)
    } catch (err) {
      toast.error(errorText(err, "Export des comptes impossible"))
    } finally {
      setExportEnCours(false)
    }
  }

  const affiches = users ?? []
  const chercher = (valeur: string) => { setRecherche(valeur); setPage(1) }
  const relance = aRelancer ? actionLien(aRelancer) : null

  const badgeRole = (u: User) => (
    <Badge variant="outline" className={classeRole(u.role)}>{roleLabel(u.role).toUpperCase()}</Badge>
  )
  const badgeStatut = (u: User) => {
    const statut = statutCompte(u)
    return <StatusBadge tone={TON_STATUT[statut]}>{LIBELLES_STATUT[statut]}</StatusBadge>
  }
  const marqueCourant = (u: User) => estCompteCourant(u, courant)
    ? <StatusBadge tone="info" icon={UserRound}>Vous</StatusBadge>
    : null

  // `vue` distingue les identifiants de la vue cartes (mobile) et de la vue tableau, rendues toutes les deux
  const actions = (u: User, vue: "carte" | "table") => {
    const action = actionLien(u)
    const bascule = peutBasculer(u, courant)
    const raisonId = `bascule-${vue}-${u.id}`
    return (
      <div className="flex items-center justify-end gap-1">
        <Button variant="ghost" size="icon" onClick={() => setAModifier(u)} disabled={enBascule === u.id}
          aria-label={`Modifier ${u.username}`} title="Modifier">
          <Edit className="h-4 w-4" aria-hidden="true" />
        </Button>
        {action && (
          <Button variant="ghost" size="icon" onClick={() => setARelancer(u)} disabled={enBascule === u.id}
            aria-label={`${action.libelle} — ${u.username}`} title={action.libelle}>
            <Mail className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
        <Button variant="ghost" size="icon" onClick={() => setAFermer(u)} disabled={enBascule === u.id}
          aria-label={`Fermer les sessions de ${u.username}`} title="Fermer les sessions">
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Switch checked={u.is_active} onCheckedChange={() => demanderBascule(u)}
          disabled={enBascule === u.id || !bascule.possible}
          aria-label={u.is_active ? `Désactiver ${u.username}` : `Réactiver ${u.username}`}
          aria-describedby={bascule.raison ? raisonId : undefined}
          title={bascule.raison ?? (u.is_active ? "Désactiver le compte" : "Réactiver le compte")}
          className="ml-1 data-[state=checked]:bg-success" />
        {bascule.raison && <span id={raisonId} className="sr-only">{bascule.raison}</span>}
        {enBascule === u.id && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden="true" />}
      </div>
    )
  }

  const colonnes: Column<User>[] = [
    { id: "role", header: "Rôle", cell: badgeRole },
    {
      id: "username", header: "Nom d'utilisateur",
      cell: (u) => (
        <span className="inline-flex items-center gap-2">
          <span className="font-mono text-sm">{u.username}</span>{marqueCourant(u)}
        </span>
      ),
    },
    { id: "email", header: "Email", cell: (u) => <span className="text-sm">{u.email}</span>, hideBelow: "xl" },
    { id: "nom", header: "Nom complet", cell: (u) => nomComplet(u.nom, u.prenom) || "—", hideBelow: "xl" },
    { id: "statut", header: "Statut", cell: badgeStatut },
    { id: "actions", header: <span className="sr-only">Actions</span>, cell: (u) => actions(u, "table"), align: "right" },
  ]

  return (
    <Card>
      <CardContent>
        <FilterBar
          search={recherche}
          onSearchChange={chercher}
          searchLabel="Rechercher un compte"
          searchPlaceholder="Rechercher un compte (nom, identifiant, email)"
          onReset={() => chercher("")}
          count={users && !erreur ? countLabel(total, total, "compte", "comptes") : undefined}
          actions={(
            <Button variant="outline" className="gap-2" onClick={exporter}
              disabled={!users || users.length === 0 || exportEnCours} aria-busy={exportEnCours || undefined}>
              {exportEnCours
                ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                : <Download className="h-4 w-4" aria-hidden="true" />}
              {terme ? "Exporter la recherche (CSV)" : "Exporter tous les comptes (CSV)"}
            </Button>
          )}
        />

        <DataTable
          caption="Comptes du back-office"
          columns={colonnes}
          rows={affiches}
          getRowKey={(u) => u.id}
          loading={!users && !erreur}
          error={erreur}
          onRetry={() => { setErreur(null); setUsers(null); charger() }}
          empty={
            <EmptyState
              icon={Users}
              title={terme ? "Aucun résultat" : "Aucun compte"}
              message={terme ? "Aucun compte ne correspond à votre recherche." : "Aucun compte enregistré."}
              action={terme ? <Button variant="outline" onClick={() => chercher("")}>Effacer la recherche</Button> : undefined}
            />
          }
          renderCard={(u) => (
            <div className="space-y-2 rounded-[18px] bg-card shadow-soft p-3">
              <div className="min-w-0">
                <p className="font-medium">{nomComplet(u.nom, u.prenom) || "—"}</p>
                <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <span className="font-mono">{u.username}</span>{marqueCourant(u)}
                </p>
                <p className="break-all text-xs text-muted-foreground">{u.email}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">{badgeRole(u)}{badgeStatut(u)}</div>
              {actions(u, "carte")}
            </div>
          )}
        />
        <Pager page={page} limit={LIMIT} total={total} onPageChange={(p) => { setUsers(null); setPage(p) }} disabled={!users} />
      </CardContent>

      {aModifier && (
        <EditAccessModal user={aModifier} onClose={() => setAModifier(null)}
          onSuccess={() => { setAModifier(null); charger() }} />
      )}
      <ConfirmDialog open={!!aDesactiver} title={`Désactiver le compte ${aDesactiver?.username ?? ""} ?`}
        description="La personne ne pourra plus se connecter au back-office tant que le compte n'est pas réactivé."
        confirmLabel="Désactiver" busy={!!aDesactiver && enBascule === aDesactiver.id}
        onConfirm={confirmerDesactivation} onCancel={() => setADesactiver(null)} />
      <ConfirmDialog open={!!aFermer} title={`Fermer les sessions de ${aFermer?.username ?? ""} ?`}
        description="Toutes les sessions ouvertes de ce compte seront fermées ; la personne devra se reconnecter."
        confirmLabel="Fermer les sessions" busy={fermeture} onConfirm={fermerSessions} onCancel={() => setAFermer(null)} />
      <ConfirmDialog open={!!aRelancer} tone="default" title={`${relance?.libelle ?? ""} — ${aRelancer?.username ?? ""}`}
        description={`${relance?.confirmation ?? ""} Destinataire : ${aRelancer?.email ?? ""}.`}
        confirmLabel="Envoyer" busy={envoi} onConfirm={envoyerLien} onCancel={() => setARelancer(null)} />
    </Card>
  )
}

export default function AccessManagementPage() {
  const [creation, setCreation] = useState(false)
  const [rechargement, setRechargement] = useState(0)
  const recharger = () => setRechargement((n) => n + 1)

  return (
    <DashboardLayout>
      <PageHeader
        title="Gestion des accès"
        actions={(
          <Button className="gap-2" onClick={() => setCreation(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />Créer un accès
          </Button>
        )}
      />
      <Tabs defaultValue="comptes" className="space-y-4">
        <TabsList className="h-auto w-full flex-wrap sm:w-fit">
          <TabsTrigger value="comptes">Comptes</TabsTrigger>
          <TabsTrigger value="generation">Générer les comptes CO</TabsTrigger>
          <TabsTrigger value="journal">Journal des connexions</TabsTrigger>
          <TabsTrigger value="journal-sante">Accès aux données de santé</TabsTrigger>
          <TabsTrigger value="verrouillages">Verrouillages</TabsTrigger>
        </TabsList>
        <TabsContent value="comptes"><ComptesListe rechargement={rechargement} /></TabsContent>
        <TabsContent value="generation"><ComptesCOGenerator onGenere={recharger} /></TabsContent>
        <TabsContent value="journal"><ConnexionsJournal /></TabsContent>
        <TabsContent value="journal-sante"><SanteJournal /></TabsContent>
        <TabsContent value="verrouillages"><Verrouillages /></TabsContent>
      </Tabs>

      {creation && (
        <CreateAccessModal onClose={() => setCreation(false)} onSuccess={() => { setCreation(false); recharger() }} />
      )}
    </DashboardLayout>
  )
}
