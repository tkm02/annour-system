// lib/api.ts - VERSION UNIFIÉE MAMADOU 2025

import { EDITION, type ParametresEdition } from "./edition";
import type { EtatImpression, LotImpression, NouveauLot } from "./impressions";
import type { MotifSuppression } from "./suppression";
import type {
  Effectifs, FeuilleSeance, HistoriqueEvaluation, LigneEvaluation, Seance,
} from "./evaluations";

// URL de l'API configurable par environnement (voir .env.example). Jamais de repli sur l'API de production (F-17) :
// variable obligatoire en production (Vercel Production et Preview), API locale du Backend (port 8000) sinon.
const LOCAL_API_URL = "http://localhost:8000/api/v1";
export const MISSING_API_URL_MESSAGE =
  "Configuration incomplète : l'adresse de l'API (NEXT_PUBLIC_API_URL) n'est pas définie. Contactez l'administrateur.";

export function resolveApiBaseUrl(configured: string | undefined, nodeEnv: string | undefined): string | null {
  const url = configured?.trim();
  if (url) return url.replace(/\/+$/, "");
  return nodeEnv === "production" ? null : LOCAL_API_URL;
}

// Résolue au chargement mais vérifiée à chaque appel : le build (CI, prérendu) n'échoue pas sans la variable,
// seuls les appels réseau sont refusés avec un message explicite.
const API_BASE_URL = resolveApiBaseUrl(process.env.NEXT_PUBLIC_API_URL, process.env.NODE_ENV);

let cachedSeminaristes: any = null;

// ✅ INTERFACES PRINCIPALES
interface ApiResponse<T> {
  total: number;
  page: number;
  limit: number;
  data: T[];
}

export interface StaticMetadata {
  niveaux_academiques: Record<string, string[]>;
  communes: string[];
  dortoirs: Record<string, Array<{ code: string; name: string }>>;
}

// ✅ SEMINARISTE COMPLET
export interface Seminariste {
  id: string;
  matricule: string;
  nom: string;
  prenom: string;
  sexe: string;
  age: number;
  niveau_academique: string;
  niveau: string | null;              // ✅ NIVEAU TEST
  dortoir: string;
  photo_url: string | null;
  /** B-43 : photo envoyée par la famille (formulaire public), à vérifier avant l'impression du badge */
  photo_a_verifier?: boolean;
  payment_status?: string;            // en_attente, verifie, rejete, erreur, completed, rembourse, expiree
  /** Payée après expiration dans un dortoir complet, ou expirée : n'occupe aucune place */
  sans_place?: boolean;
  commune_habitation?: string;
  contact_parent?: string;
  contact_seminariste?: string;
  /** TAF lot 4 : null pour le rôle scientifique (données de santé réservées à admin / sante) */
  allergie?: string | null;
  antecedent_medical?: string | null;
  dortoir_code?: string;
  note_entree?: number | null;        // ✅ NOTE DU TEST D'ENTRÉE
  /** TAF lot 2 : matricule de l'inscription de l'édition précédente (absent tant que l'API ne le renvoie pas) */
  matricule_precedent?: string | null;
  /** TAF lot 2 : « inscrit(e) l'an dernier » déclaré sans correspondance complète, rattachement manuel attendu */
  reinscription_a_verifier?: boolean;
}

// ✅ CREATE SEMINARISTE
export interface CreateSeminariste {
  nom: string;
  prenom: string;
  sexe: string;
  age: number;
  commune_habitation: string;
  niveau_academique: string;
  dortoir_code: string;
  contact_parent: string;
  contact_seminariste: string;
  allergie: string;
  antecedent_medical: string;
}

// ✅ UPDATE SEMINARISTE
export interface UpdateSeminariste {
  nom?: string;
  prenom?: string;
  sexe?: string;
  age?: number;
  commune_habitation?: string;
  niveau_academique?: string;
  niveau?: string;
  dortoir_code?: string;
  contact_parent?: string;
  contact_seminariste?: string;
  allergie?: string;
  antecedent_medical?: string;
}

/** Sortie de la Pépinière (2026-12-27) : dortoir ordinaire, motif historisé, niveaux facultatifs. */
export interface SortiePepiniere {
  dortoir_code: string;
  motif: string;
  niveau?: string;
  coran_niveau?: string;
}

// ✅ TEST ENTRÉE
export interface TestScore {
  matricule: string;
  note: number;              // ✅ Changé de note_test → note
  niveau: string;            // ✅ Ajouté
  created_by?: string;       // ✅ Ajouté optionnel
}

// ✅ NOTES
export interface Note {
  id: string;
  matricule: string;
  nom_seminariste?: string | null;
  prenom_seminariste?: string | null;
  note: number;
  observation: string | null;
  type: string | null;    // peut être vide
  libelle: string | null; // "note1".."note4", peut être vide
  created_at: string;
  updated_at: string;
  created_by: string;
}

// ✅ BULLETINS
/** Note retenue par le serveur pour la moyenne (null : note manquante). */
export interface NoteBulletin {
  cle: string;
  libelle: string;
  note: number | null;
  coefficient: number;
}

export interface Bulletin {
  id: string;
  numero: string;
  matricule: string;
  nom_seminariste: string | null;
  prenom_seminariste: string | null;
  niveau: string | null;
  niveau_academique: string | null;
  annee_scolaire: string;
  moyenne_generale: number;
  total_coefficient: number;
  rang: number | null;
  effectif_classe: number | null;
  mention: string | null;
  observations: string | null;
  generated_at: string;
  generated_by: string;
  notes_retenues: NoteBulletin[];
  /** Une note a changé depuis la génération : la moyenne enregistrée n'est plus à jour. */
  a_recalculer: boolean;
}

export interface BulletinGenerate {
  matricule: string;
  annee_scolaire?: string;
  observations?: string;
}

export interface BulletinDetail {
  bulletin: Bulletin;
  notes: Note[];
  seminariste: Seminariste;
}

// ✅ USERS & AUTH
export interface User {
  id: string;
  username: string;
  email: string;
  nom: string;
  prenom: string;
  role: string;
  is_active: boolean;
  last_login?: string;
  created_at?: string;
  updated_at?: string;
  /** TAF lot 3 : compte créé sans mot de passe, lien d'activation pas encore utilisé */
  en_attente_activation?: boolean;
  personne_id?: string | null;
  activated_at?: string | null;
}

export interface CreateUserPayload {
  email: string;
  username: string;
  /** Facultatif (TAF lot 3) : sans mot de passe, le compte reste inactif et un lien d'activation est envoyé */
  password?: string;
  nom: string;
  prenom: string;
  role: string;
}

export interface CreatedUser extends User {
  /** Résultat de l'envoi du lien d'activation (null si un mot de passe a été fixé) */
  email_envoye?: boolean | null;
}

// ✅ COMPTES (TAF lot 3) : liens d'activation / réinitialisation, génération en lot, journal des connexions
export type UsageLien = "activation" | "reset";
/** Code renvoyé par l'API (400) quand un lien n'est pas utilisable */
export type EtatLien = "invalide" | "expire" | "utilise";

export interface VerificationLien {
  usage: UsageLien;
  username: string;
  prenom: string;
  expires_at: string;
}

export interface CompteCOApercu {
  participation_id: string;
  personne_id: string;
  nom: string;
  prenoms: string;
  commission: string;
  role: string | null;
  email: string | null;
  username: string | null;
  statut: "a_creer" | "ignore";
  motif: string | null;
}

export interface ApercuComptesCO {
  edition: string;
  a_creer: number;
  ignores: number;
  lignes: CompteCOApercu[];
}

export interface ResultatCompteCO {
  participation_id: string;
  nom: string;
  prenoms: string;
  username: string | null;
  user_id: string | null;
  statut: "cree" | "ignore" | "erreur";
  motif: string | null;
  email_envoye: boolean | null;
}

export interface RapportGenerationComptesCO {
  edition: string;
  crees: number;
  ignores: number;
  erreurs: number;
  emails_non_envoyes: number;
  resultats: ResultatCompteCO[];
}

export interface EnvoiLien {
  message: string;
  usage: UsageLien;
  email_envoye: boolean;
  expires_at: string;
}

export interface EvenementConnexion {
  id: string;
  type: string;
  user_id: string | null;
  username: string | null;
  acteur_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

/** Accès aux données de santé (TAF lot 4) : noms de champs seulement, jamais de valeur médicale. */
export interface AccesSante {
  id: string;
  action: string;
  /** Matricule, CO:<personne>, MEMBRECO:<id> ou * (liste) */
  cible: string;
  consultation_id: string | null;
  champs: string[];
  user_id: string;
  username: string;
  role: string;
  ip_address: string | null;
  created_at: string;
}

/** Identité verrouillée sur un formulaire public (B-33) : ni identité ni adresse IP en clair. */
export interface Verrouillage {
  /** 12 premiers caractères de l'empreinte de l'identité */
  empreinte: string;
  formulaire: "recensement_co" | "reinscription";
  tentatives: number;
  adresses_ip: number;
  premiere_tentative: string;
  derniere_tentative: string;
  fin_verrou: string;
}

// ✅ MEMBRE CO (Comité d'Organisation)
export interface MembreCO {
  id: string;
  nom: string;
  prenoms: string;
  contact: string;
  commission: string;
  statut: string;
  photo_url: string;
  allergies: string;
  antecedent_medical: string;
  created_at: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface LoginCredentials {
  identifier: string;
  password: string;
}

// ✅ ERREURS API — format serveur {"detail": texte | [{loc, msg}], "request_id"?}
export type FieldErrors = Record<string, string>;

export class ApiError extends Error {
  status: number;
  detail: unknown;
  /** Erreurs de validation 422 par champ, clé = chemin sans "body" (ex. "personalInfo.nom") */
  fieldErrors: FieldErrors;
  /** 429 : délai en secondes avant de réessayer (en-tête Retry-After) */
  retryAfter: number | null;
  /** 500 : identifiant à transmettre au support */
  requestId: string | null;
  /** Code d'erreur stable du serveur, à côté de `detail` (ex. "compte_desactive") */
  code: string | null;

  constructor(status: number, message: string, init: Partial<Pick<ApiError, "detail" | "fieldErrors" | "retryAfter" | "requestId" | "code">> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = init.detail ?? null;
    this.fieldErrors = init.fieldErrors ?? {};
    this.retryAfter = init.retryAfter ?? null;
    this.requestId = init.requestId ?? null;
    this.code = init.code ?? null;
  }
}

const DEFAULT_ERROR_MESSAGES: Record<number, string> = {
  400: "Requête invalide.",
  401: "Session expirée, veuillez vous reconnecter.",
  403: "Accès refusé.",
  404: "Ressource introuvable.",
  409: "Conflit avec des données existantes.",
  413: "Fichier trop volumineux (5 Mo maximum).",
  422: "Données invalides.",
};

const cleanValidationMessage = (msg: string) => msg.replace(/^Value error,\s*/i, "");

/** Construire une ApiError lisible à partir du statut, du corps et de l'en-tête Retry-After. */
export function buildApiError(status: number, bodyText: string, retryAfterHeader: string | null = null): ApiError {
  let body: any = null;
  try {
    body = bodyText ? JSON.parse(bodyText) : null;
  } catch {
    body = null;
  }
  const detail = body && typeof body === "object" ? body.detail : undefined;
  const requestId = body && typeof body.request_id === "string" ? body.request_id : null;
  const code = body && typeof body.code === "string" ? body.code : null;

  if (status === 429) {
    const seconds = Number.parseInt(retryAfterHeader ?? "", 10);
    const retryAfter = Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
    const message = retryAfter !== null
      ? `Trop de requêtes. Réessayez dans ${retryAfter} s.`
      : "Trop de requêtes. Réessayez dans quelques instants.";
    return new ApiError(status, message, { detail, retryAfter });
  }

  if (status >= 500) {
    const message = requestId
      ? `Erreur interne du serveur. Référence à transmettre au support : ${requestId}`
      : "Erreur interne du serveur. Veuillez réessayer plus tard.";
    return new ApiError(status, message, { detail, requestId });
  }

  if (Array.isArray(detail)) {
    const fieldErrors: FieldErrors = {};
    const lines: string[] = [];
    for (const item of detail) {
      const path = Array.isArray(item?.loc)
        ? item.loc.filter((part: unknown) => part !== "body").join(".")
        : "";
      const msg = cleanValidationMessage(String(item?.msg ?? "Valeur invalide"));
      if (path && !fieldErrors[path]) fieldErrors[path] = msg;
      lines.push(path ? `${path} : ${msg}` : msg);
    }
    return new ApiError(status, lines.join("\n") || DEFAULT_ERROR_MESSAGES[422], { detail, fieldErrors });
  }

  // Détail structuré {code, message} (ex. lien d'activation expiré, TAF lot 3)
  const structured = champTexte(detail, "message").trim();
  const message = typeof detail === "string" && detail.trim()
    ? detail
    : structured || (DEFAULT_ERROR_MESSAGES[status] ?? `Erreur ${status}.`);
  return new ApiError(status, message, { detail, code });
}

/** Valeur texte d'un champ d'un détail d'erreur objet ({code, message}) ; "" sinon. */
function champTexte(detail: unknown, champ: string): string {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return "";
  const valeur = (detail as Record<string, unknown>)[champ];
  return typeof valeur === "string" ? valeur : "";
}

/** État d'un lien refusé par l'API (400 {code}) ; null pour toute autre erreur. */
export function etatLien(error: unknown): EtatLien | null {
  if (!(error instanceof ApiError) || error.status !== 400) return null;
  const code = champTexte(error.detail, "code");
  return code === "invalide" || code === "expire" || code === "utilise" ? code : null;
}

// ✅ API REQUEST GÉNÉRIQUE
export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
  { session = true }: { session?: boolean } = {}
): Promise<T> {
  const response = await rawRequest(endpoint, options, session);
  return response.json();
}

/** Liste bornée (skip/limit) : contenu + total complet lu dans l'en-tête X-Total-Count. */
export async function apiRequestWithTotal<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ data: T[]; total: number }> {
  const response = await rawRequest(endpoint, options);
  const data = (await response.json()) as T[];
  const header = Number.parseInt(response.headers.get("X-Total-Count") ?? "", 10);
  return { data, total: Number.isFinite(header) ? header : data.length };
}

export const MAX_PAGE_SIZE = 1000;

/** Toutes les pages d'une liste skip/limit (au-delà de la borne serveur de 1 000 éléments). */
export async function fetchAllPages<T>(
  endpoint: string,
  params: Record<string, string | number | boolean | null | undefined> = {}
): Promise<T[]> {
  const all: T[] = [];
  let total = Infinity;
  for (let skip = 0; skip < total; skip += MAX_PAGE_SIZE) {
    const page = await apiRequestWithTotal<T>(`${endpoint}${toQuery({ ...params, skip, limit: MAX_PAGE_SIZE })}`);
    all.push(...page.data);
    total = page.total;
    if (page.data.length === 0) break;
  }
  return all;
}

/** Téléchargement authentifié (un lien <a href> n'enverrait pas le token). */
export async function apiBlob(endpoint: string): Promise<{ blob: Blob; filename: string | null }> {
  const response = await rawRequest(endpoint, { headers: { Accept: "*/*" } });
  return { blob: await response.blob(), filename: filenameFromContentDisposition(response.headers.get("Content-Disposition")) };
}

export function filenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1].trim());
    } catch {
      /* repli sur filename= */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain ? plain[1].trim() : null;
}

// ✅ ÉDITION CONSULTÉE (correctif du 2026-11-29)
// L'API limite listes, statistiques et finances à l'édition courante ; le super_admin peut consulter une édition
// passée (archive) avec ?edition=ANNOUR25. L'API refuse (403) cette demande à tout autre rôle : ce choix n'est
// qu'un confort d'affichage, jamais une protection.
const EDITION_PREFIX = "ANNOUR";
// Année de l'édition courante : source unique lib/edition.ts.
const EDITION_ANNEE = Number.parseInt(EDITION.annee, 10);
const codeEdition = (annee: number) => `${EDITION_PREFIX}${String(annee % 100).padStart(2, "0")}`;

/** Code de l'édition courante (préfixe des matricules), ex. ANNOUR26. */
export const EDITION_COURANTE = codeEdition(EDITION_ANNEE);
/** Éditions passées proposées au super_admin, de la plus récente à la plus ancienne. */
export const EDITIONS_ARCHIVES: readonly string[] = [codeEdition(EDITION_ANNEE - 1)];
/** Année affichée d'un code d'édition (ANNOUR25 → 2025). */
export const anneeEdition = (code: string) => `20${code.slice(-2)}`;

const EDITION_STORAGE_KEY = "editionConsultee";

/** Lectures (GET) acceptant ?edition= côté API (docs/features/edition-consultee.md du Backend). */
export const ROUTES_PAR_EDITION: ReadonlySet<string> = new Set([
  "/registrations", "/registrations/stats/global", "/admin/export/seminaristes.xlsx",
  "/scientific/seminaristes", "/scientific/notes", "/scientific/bulletins", "/scientific/stats/scientifiques",
  "/sante/consultations", "/sante/statistiques",
  "/finances/entrees", "/finances/sorties", "/finances/sorties-deleted", "/finances/dashboard", "/finances/rapports",
  "/finances/paiements", "/finances/sync/status", "/finances/wave/comparaison",
  "/terrain/evaluations", "/terrain/effectifs", "/presences/seances", "/tableau-de-bord/evolution",
  "/scientific/listes-classes",
  "/admin/feedback", "/admin/feedback/analytics",
]);

const sessionStore = () => (typeof sessionStorage !== "undefined" ? sessionStorage : null);

export const editionConsultee = {
  /** Édition passée choisie par le super_admin dans cet onglet ; null = édition courante. */
  get(): string | null {
    const code = sessionStore()?.getItem(EDITION_STORAGE_KEY) ?? null;
    const role = (authApi.getCurrentUser()?.role ?? "").trim().toLowerCase();
    return code && EDITIONS_ARCHIVES.includes(code) && role === "super_admin" ? code : null;
  },
  /** Choisir une archive (code) ou revenir à l'édition courante (null). */
  set(code: string | null) {
    const store = sessionStore();
    if (!store) return;
    if (code && EDITIONS_ARCHIVES.includes(code)) store.setItem(EDITION_STORAGE_KEY, code);
    else store.removeItem(EDITION_STORAGE_KEY);
    cachedSeminaristes = null;   // la liste en cache appartient à l'édition précédente
  },
};

/** Ajoute ?edition= aux lectures concernées quand une archive est consultée ; sinon renvoie l'adresse inchangée. */
export function withEdition(endpoint: string, method: string = "GET"): string {
  const code = editionConsultee.get();
  if (!code || method.toUpperCase() !== "GET") return endpoint;
  const separator = endpoint.indexOf("?");
  const path = separator === -1 ? endpoint : endpoint.slice(0, separator);
  if (!ROUTES_PAR_EDITION.has(path)) return endpoint;
  const params = new URLSearchParams(separator === -1 ? "" : endpoint.slice(separator + 1));
  if (params.has("edition")) return endpoint;
  params.set("edition", code);
  return `${path}?${params.toString()}`;
}

/** Paramètres de requête sans les valeurs vides. */
export function toQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") query.append(key, String(value));
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}

/** Valeurs modifiables de l'édition : tout compte connecté les lit, le super_admin seul les enregistre (API : 403). */
export type SaisieParametresEdition = Omit<ParametresEdition,
  "code" | "annee" | "dates" | "periode_longue" | "date_cloture" | "arrivee" | "nombre_jours">;

export interface ModificationParametre {
  champ: string;
  ancienne: string | null;
  nouvelle: string | null;
  par: string;
  created_at: string;
}

/** `edition` : archive à lire ou modifier (super_admin) ; absente = édition courante. */
export const editionsApi = {
  lire: (edition?: string | null) => apiRequest<ParametresEdition>(`/editions/parametres${toQuery({ edition })}`),
  enregistrer: (saisie: SaisieParametresEdition, edition?: string | null) =>
    apiRequest<ParametresEdition>(`/editions/parametres${toQuery({ edition })}`, {
      method: "PUT", body: JSON.stringify(saisie),
    }),
  historique: (edition?: string | null) =>
    apiRequest<ModificationParametre[]>(`/editions/parametres/historique${toQuery({ edition })}`),
};

// --- Partie 6 de la refonte (2026-12-17) : notifications et évolution du tableau de bord ---

export interface NotificationBackoffice {
  id: string;
  type: string;
  titre: string;
  message: string;
  /** Page du back-office accessible au rôle destinataire */
  lien: string | null;
  date: string;
  lue: boolean;
}

export interface RappelATraiter {
  cle: string;
  titre: string;
  message: string;
  nombre: number;
  lien: string;
}

export interface ListeNotifications {
  non_lues: number;
  notifications: NotificationBackoffice[];
  a_traiter: RappelATraiter[];
}

export const notificationsApi = {
  compteur: () => apiRequest<{ non_lues: number }>("/notifications/compteur"),
  lister: () => apiRequest<ListeNotifications>("/notifications"),
  marquerLue: (id: string) =>
    apiRequest<{ non_lues: number }>(`/notifications/${encodeURIComponent(id)}/lue`, { method: "POST" }),
  toutMarquerLu: () => apiRequest<{ non_lues: number }>("/notifications/lues", { method: "POST" }),
};

export type IndicateurEvolution = "total" | "garcons" | "filles" | "pepiniere";

export interface EvolutionIndicateurs {
  disponible: boolean;
  raison: string | null;
  edition_precedente: { code: string; numero: string | null; libelle: string } | null;
  date_reference: string | null;
  indicateurs: Record<IndicateurEvolution, { actuel: number; precedent: number }> | null;
}

/** Indicateurs agrégés de l'édition courante (comité managérial, super_admin) : totaux seulement. */
export interface IndicateursSeminaire {
  edition: string;
  effectifs: {
    total: number;
    garcons: number;
    filles: number;
    pepiniere: number;
    pepiniere_garcons: number;
    pepiniere_filles: number;
    par_niveau: Array<{ niveau: string; garcons: number; filles: number; total: number }>;
  };
  dortoirs: Array<{ code: string; nom: string; sexe: string; occupees: number; capacite: number }>;
  /** total : hors expirées ; par_statut : en_attente, verifie, verifie_historique, rejete, erreur, rembourse, expiree */
  inscriptions: { total: number; par_statut: Record<string, number> };
  /** Mêmes totaux que /finances/dashboard ; sorties en total seulement (catégories en texte libre). Absent d'une API
   *  antérieure à ce bloc (back-office déployé avant l'API) : la section est alors masquée. */
  finances?: {
    entrees: SommeFinanciere & { par_categorie: Record<string, SommeFinanciere> };
    sorties: SommeFinanciere;
    solde: number;
    devise: string;
  };
  evolution: EvolutionIndicateurs;
}

export interface SommeFinanciere {
  nombre: number;
  montant: number;
}

export const tableauDeBordApi = {
  evolution: () => apiRequest<EvolutionIndicateurs>("/tableau-de-bord/evolution"),
  indicateurs: () => apiRequest<IndicateursSeminaire>("/tableau-de-bord/indicateurs"),
};

/** Code stable du Backend pour un compte désactivé (F-21, lot 3 de la dette) ; le texte reste lu pour l'API actuelle. */
export const ACCOUNT_DISABLED_CODE = "compte_desactive";
export const ACCOUNT_DISABLED_DETAIL = "Compte désactivé";

/** Vrai si l'erreur signale un compte désactivé (code stable, ou texte exact des API antérieures au code). */
export const estCompteDesactive = (error: ApiError) =>
  error.code === ACCOUNT_DISABLED_CODE || error.detail === ACCOUNT_DISABLED_DETAIL;

/** Fermer la session locale et revenir à la connexion (rechargement complet : l'état React est réinitialisé). */
function endSession() {
  authApi.logout();
  if (typeof window !== 'undefined' && window.location.pathname !== "/") {
    window.location.href = "/";
  }
}

/** `session` à false : appel public sans le jeton de session locale (et sans fermeture de session sur 401). */
async function rawRequest(endpoint: string, options: RequestInit = {}, session = true): Promise<Response> {
  if (!API_BASE_URL) throw new ApiError(0, MISSING_API_URL_MESSAGE);

  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = session ? authApi.getToken() : null;
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const config: RequestInit = { ...options, headers };

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${withEdition(endpoint, options.method)}`, config);
  } catch {
    throw new ApiError(0, "Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.");
  }

  // Token expiré, invalide ou compte supprimé : fermer la session et revenir à la connexion
  if (response.status === 401 && token) {
    endSession();
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    const error = buildApiError(response.status, errorText, response.headers.get("Retry-After"));
    // F-21 : compte désactivé pendant la session → même traitement que 401 (un 403 « Accès refusé » garde la session)
    if (response.status === 403 && token && estCompteDesactive(error)) {
      endSession();
    }
    throw error;
  }

  return response;
}

// ✅ INSCRIPTIONS (circuit public : création → envoi du reçu)
export interface Dortoir {
  code: string;
  name: string;
  capacity: number;
  current_count: number;
  available: number;
  gender: string;
}

export interface RegistrationPayload {
  personalInfo: {
    nom: string;
    prenom: string;
    sexe: "M" | "F";
    age: string;
    communeHabitation: string;
    communeAutre: string;
    niveauAcademique: string;
    contactParent: string;
    contactSeminariste: string;
    dateNaissance?: string;
  };
  dormitoryInfo: { dortoir: string; dortoirId: string };
  healthInfo: { allergie: string; antecedentMedical: string };
  // Plus de paymentInfo (2026-12-14) : le paiement se fait en ligne avec Wave après la création
  /** Formulaire public : jeton anti-robot (lib/jeton-formulaire.ts) et champ piège (absent s'il est vide) */
  jeton_formulaire?: string;
  site_web?: string;
}

export interface RegistrationCreated {
  matricule: string;
  nom: string;
  prenom: string;
  sexe: string;
  age: number;
  niveau_academique: string;
  commune_habitation: string;
  dortoir_code: string;
  dortoir_name?: string | null;
  allergie?: string | null;
  antecedent_medical?: string | null;
  payment_status: string;
  /** Jeton de paiement Wave (5 jours) : en mémoire uniquement, jamais journalisé ni stocké ; il ne permet que de
   * payer et de lire le statut du paiement de cette inscription */
  jeton_paiement: string;
}

// ✅ PAIEMENT WAVE (2026-12-14) — contrat : dépôt Backend, docs/features/PAIEMENT_WAVE.md
/** POST /paiements/wave/sessions : "ouvert" → payer sur wave_launch_url ; "paye" → déjà payé */
export interface SessionWave {
  statut: "ouvert" | "paye" | string;
  objet: "inscription" | "stand" | string;
  reference: string;
  montant: number;
  wave_launch_url: string | null;
  expire_at: string | null;
}

/** GET /paiements/wave/statut : seul "paye" signifie un paiement confirmé par le serveur */
export interface StatutPaiementWave {
  objet: "inscription" | "stand" | string;
  reference: string;
  montant: number;
  statut: "paye" | "en_attente" | "echec" | "expire" | "aucun" | string;
  message: string | null;
}

export const paiementWaveApi = {
  creerSession: (jetonPaiement: string) =>
    apiRequest<SessionWave>("/paiements/wave/sessions", {
      method: "POST",
      body: JSON.stringify({ jeton_paiement: jetonPaiement }),
    }),
  statut: (jetonPaiement: string) =>
    apiRequest<StatutPaiementWave>(`/paiements/wave/statut${toQuery({ jeton: jetonPaiement })}`),
};

export type StatutSessionWave = "ouvert" | "paye" | "echec" | "expire" | "rembourse" | "doublon" | "anomalie";

export interface SessionWaveFinance {
  id: string;
  objet: "inscription" | "stand";
  reference: string;
  montant: number;
  statut: StatutSessionWave | string;
  session_id: string;
  transaction_id: string | null;
  erreur: string | null;
  created_at: string;
  paye_at: string | null;
  expire_at: string | null;
  rembourse_par: string | null;
  rembourse_at: string | null;
}

export interface SoldeWave {
  montant: number;
  devise: string;
  consulte_at: string;
  source: "wave" | "cache";
  historique: { montant: number; consulte_at: string }[];
  /** Simulateur (testbed) : jamais un vrai solde */
  simulation: boolean;
}

export interface ImportReleveWave {
  du: string;
  au: string;
  nouvelles: number;
  mises_a_jour: number;
}

export type CasEcartWave =
  | "montant_different" | "absent_du_releve" | "paye_chez_wave_non_confirme" | "inconnu_en_base" | "doublon" | "anomalie";

export interface EcartWave {
  cas: CasEcartWave | string;
  paiement_id: string | null;
  objet: string | null;
  reference: string | null;
  session_id: string | null;
  statut: string | null;
  montant_base: number | null;
  montant_wave: number | null;
  transaction_id: string | null;
  date: string | null;
}

export interface AttenduWave {
  nombre: number;
  payees?: number;
  payes?: number;
  attendu: number;
  encaisse: number;
  reste: number;
}

export interface ComparaisonWave {
  edition: string;
  periode: { debut: string; fin: string | null };
  solde_wave: { montant: number; consulte_at: string } | null;
  solde_comptable: number;
  ecart_solde: number | null;
  comptabilite_wave: {
    entrees: number; sorties: number; par_categorie: Record<string, number>;
    /** Détail par catégorie (API du 2026-12-17 ; absent avant) */
    detail_categories?: Record<string, { operations: number; entrees: number; sorties: number }>;
  };
  releve: {
    operations: number;
    jours_importes: number;
    premier_jour: string | null;
    dernier_jour: string | null;
    entrees_brutes: number;
    frais: number;
    entrees_nettes: number;
    sorties: number;
    variation: number;
    par_type: Record<string, { nombre: number; montant: number; frais: number }>;
    dernier_solde_releve: number | null;
  };
  ecart_releve_compta: number;
  attendu: { inscriptions: AttenduWave; stands: AttenduWave };
  rapprochement: { sessions: number; rapproches: number; ecarts: EcartWave[] };
  controle_recus: { total: number; trouves: number; introuvables: string[]; fiable: boolean };
  /** Réservations de stand refusées après paiement : à rembourser par le super_admin */
  stands_a_rembourser?: {
    reference: string; entreprise: string; montant: number | null; paiement_id: string | null; montant_paye: number | null;
  }[];
  categorie_stand: string;
}

/** Back-office Wave : finances et super_admin (remboursement : super_admin seul) ; l'API applique les droits */
export const waveFinanceApi = {
  solde: (forcer = false) => apiRequest<SoldeWave>(`/finances/wave/solde${toQuery({ forcer: forcer || undefined })}`),
  importerReleve: (du: string, au: string) =>
    apiRequest<ImportReleveWave>("/finances/wave/releve/import", { method: "POST", body: JSON.stringify({ du, au }) }),
  comparaison: () => apiRequest<ComparaisonWave>("/finances/wave/comparaison"),
  sessions: (filtres: { statut?: string; objet?: string; reference?: string; page?: number; limit?: number } = {}) => {
    const limit = filtres.limit ?? 20;
    const skip = ((filtres.page ?? 1) - 1) * limit;
    return apiRequest<{ total: number; data: SessionWaveFinance[] }>(
      `/finances/wave/sessions${toQuery({ statut: filtres.statut, objet: filtres.objet, reference: filtres.reference, skip, limit })}`
    );
  },
  verifier: (id: string) =>
    apiRequest<SessionWaveFinance>(`/finances/wave/sessions/${encodeURIComponent(id)}/verifier`, { method: "POST" }),
  rembourser: (id: string, motif: string) =>
    apiRequest<SessionWaveFinance>(
      `/finances/wave/sessions/${encodeURIComponent(id)}/rembourser`,
      { method: "POST", body: JSON.stringify({ motif }) }
    ),
};

export interface RegistrationsStatus {
  open: boolean;
  fee: number;
}

export const registrationsApi = {
  getStatus: () => apiRequest<RegistrationsStatus>("/registrations/status"),

  /** Jeton anti-robot du formulaire public d'inscription */
  getJetonFormulaire: () =>
    apiRequest<{ ouvert: boolean; jeton_formulaire: string }>("/registrations/reinscription/configuration"),

  getDortoirs: (sexe: "M" | "F") =>
    apiRequest<Dortoir[]>(`/registrations/dortoirs?sexe=${encodeURIComponent(sexe)}`),

  create: (payload: RegistrationPayload) =>
    apiRequest<RegistrationCreated>("/registrations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

// ✅ SCIENTIFIC API - UNIFIÉ
export const scientificApi = {
  // 📊 SÉMINARISTES (CACHE 5min)
  // 📊 SÉMINARISTES (CACHE 5min)
  /** Tous les séminaristes sans leur santé (B-57 : badges, certificats) : aucune trace sans objet dans le journal santé.
   *  Inscriptions au paiement vérifié seulement : ni badge ni certificat sinon (décision du 2026-12-22). */
  getSeminaristesSansSante: () =>
    scientificApi.getSeminaristes(1, 10000, { sans_sante: "true", inscription: "verifiees" }),

  getSeminaristes: async (page = 1, limit = 100, filters?: any) => {
    // ✅ MODE "FETCH ALL" (Si limit > 100, on charge tout)
    if (limit > 100) {
      // Cache réservé à la liste complète sans filtre : une liste filtrée (ex. sans santé) ne doit ni le lire ni le remplir
      if (!filters && cachedSeminaristes && cachedSeminaristes.limit >= 10000) {
        return cachedSeminaristes;
      }
      
      // 1. Première page pour avoir le total
      const firstBatch = await apiRequest<ApiResponse<Seminariste>>(
        `/scientific/seminaristes?page=1&limit=100${filters ? '&' + new URLSearchParams(filters) : ''}`
      );
      
      let allData = [...firstBatch.data];
      const total = firstBatch.total;
      const totalPages = Math.ceil(total / 100);

      // 2. Charger le reste en parallèle
      if (totalPages > 1) {
        const promises = [];
        for (let p = 2; p <= totalPages; p++) {
          promises.push(
            apiRequest<ApiResponse<Seminariste>>(
              `/scientific/seminaristes?page=${p}&limit=100${filters ? '&' + new URLSearchParams(filters) : ''}`
            )
          );
        }
        
        const results = await Promise.all(promises);
        results.forEach(res => {
          allData = [...allData, ...res.data];
        });
      }

      const result = {
        total: total,
        page: 1,
        limit: total, // On indique que la limite est le total
        data: allData,
      };

      if (!filters) {
        cachedSeminaristes = result;
        setTimeout(() => { cachedSeminaristes = null; }, 5 * 60 * 1000);
      }
      return result;
    }

    // ✅ MODE PAGINATION SHANDARD (Max 100 par le backend)
    // Attention: Le backend rejette > 100, donc on s'assure de ne pas dépasser
    const safeLimit = Math.min(limit, 100);
    
    // Note: On ne cache PAS les pages individuelles pour éviter les bugs de pagination
    // sauf si on implémente un cache par clé (page+limit). 
    // Pour l'instant, on désactive le cache partiel pour la sécurité.
    
    const data = await apiRequest<ApiResponse<Seminariste>>(
      `/scientific/seminaristes?page=${page}&limit=${safeLimit}${filters ? '&' + new URLSearchParams(filters) : ''}`
    );
    return data;
  },
  // ✅ CRUD SÉMINARISTES
  createSeminariste: async (data: CreateSeminariste) => {
    return apiRequest<Seminariste>('/admin/seminaristes', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  updateSeminariste: async (matricule: string, data: Partial<UpdateSeminariste>) => {
    return apiRequest<Seminariste>(`/admin/seminaristes/${encodeURIComponent(matricule)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  /** 409 : hors Pépinière, dortoir complet, ou niveau fixé alors que le paiement n'est pas vérifié. */
  sortirDeLaPepiniere: async (matricule: string, data: SortiePepiniere) => {
    const reponse = await apiRequest<{ matricule: string; dortoir_code: string; dortoir_name: string | null }>(
      `/admin/seminaristes/${encodeURIComponent(matricule)}/sortie-pepiniere`,
      { method: "POST", body: JSON.stringify(data) });
    cachedSeminaristes = null;
    return reponse;
  },
  /** Nouveau lien personnel de paiement Wave (5 jours) : redonne sa place à une inscription expirée ; 409 si elle est
   * payée ou si son dortoir est complet, 503 si Wave est désactivé. POST : l'appel repousse la date limite. */
  lienPaiement: async (matricule: string) => {
    const reponse = await apiRequest<{ reference: string; lien: string }>(
      `/admin/seminaristes/${encodeURIComponent(matricule)}/lien-paiement`, { method: "POST" });
    cachedSeminaristes = null;   // le statut a pu changer (expirée → en attente)
    return reponse;
  },

  /** Motif obligatoire, journalisé par l'API ; 409 si le paiement est vérifié ou si des données sont liées (B-25). */
  deleteSeminariste: async (matricule: string, motif: MotifSuppression) => {
    const params = new URLSearchParams({ motif });
    return apiRequest(`/admin/seminaristes/${encodeURIComponent(matricule)}?${params}`, {
      method: 'DELETE',
    });
  },
  /** Administration et super_admin (403 sinon ; édition passée : super_admin seul) : ajoute ou remplace la photo,
   * recadrée et recompressée par le serveur ; l'ancienne photo de cette inscription est supprimée. */
  replacePhotoSeminariste: async (matricule: string, photo: File) => {
    const form = new FormData();
    form.append("photo", photo);
    const reponse = await apiRequest<{ matricule: string; photo_url: string; validated: boolean; message: string }>(
      `/registrations/${encodeURIComponent(matricule)}/photo`, { method: "POST", body: form });
    cachedSeminaristes = null;
    return reponse;
  },
  /** Administration et super_admin : retire la photo (409 s'il n'y en a pas ; photo de l'an dernier détachée seulement) */
  deletePhotoSeminariste: async (matricule: string) => {
    const reponse = await apiRequest<{ matricule: string; photo_url: null; message: string }>(
      `/registrations/${encodeURIComponent(matricule)}/photo`, { method: "DELETE" });
    cachedSeminaristes = null;
    return reponse;
  },
  // ✅ TEST D'ENTRÉE
   saveTestEntree: async (data: TestScore) => {
    
    // ✅ CONSTRUIRE URL AVEC QUERY PARAMS
    const params = new URLSearchParams({
      matricule: data.matricule,
      note: data.note.toString(),
      niveau: data.niveau,
    });
    
    return apiRequest(`/scientific/test-entree?${params.toString()}`, {
      method: 'POST',
      // ✅ PAS DE BODY (ou body vide)
    });
  },

  // 📝 NOTES (ancien modèle) : lecture seule. L'onglet Notes est retiré (2026-12-18) : les notes de l'édition 8.0 se
  // saisissent dans Évaluations, l'API refuse (409) toute écriture de l'ancien modèle pour cette édition.
  // F-A6 : le serveur borne la liste (1 000 max) et renvoie le total dans X-Total-Count
  getNotes: async (matricule?: string) => fetchAllPages<Note>('/scientific/notes', { matricule }),

  // 📈 STATS
  getScientificStats: () => apiRequest('/scientific/stats/scientifiques'),

  // 📜 BULLETINS
  // Signature et cachet : image protégée, à ne jamais copier dans public/ (dépôt public)
  getSignatureBulletins: async () => (await apiBlob('/scientific/bulletins/signature')).blob,
  generateBulletin: async (data: BulletinGenerate) => {
    return apiRequest<Bulletin>('/scientific/bulletins/generate', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  
  getBulletins: async (matricule?: string) => {
    const params = matricule ? `?matricule=${encodeURIComponent(matricule)}` : '';
    return apiRequest<Bulletin[]>(`/scientific/bulletins${params}`);
  },
  
  getBulletinByNumero: async (numero: string) => {
    return apiRequest<BulletinDetail>(`/scientific/bulletins/${encodeURIComponent(numero)}`);
  },

  // 📋 MÉTADONNÉES
  getStaticMetadata: async () => {
    return apiRequest<StaticMetadata>('/admin/static-metadata');
  },

  // 🔄 CACHE
  invalidateCache: () => {
    cachedSeminaristes = null;
  },
};

// ✅ DASHBOARD API
export const dashboardApi = {
  getDashboardData: async () => {
    const seminaristesResponse = await scientificApi.getSeminaristes(1, 10000);
    return {
      seminaristes: seminaristesResponse.data,
      total: seminaristesResponse.total,
    };
  },
};

// ✅ AUTH API
export const authApi = {
  login: async (credentials: LoginCredentials): Promise<LoginResponse> => {
    const response = await apiRequest<LoginResponse>("/admin/auth/login", {
      method: "POST",
      body: JSON.stringify({
        identifier: credentials.identifier,
        password: credentials.password,
      }),
    });
    
    if (typeof window !== 'undefined') {
      localStorage.setItem("authToken", response.access_token);
      localStorage.setItem("tokenType", response.token_type);
      localStorage.setItem("user", JSON.stringify(response.user));
    }
    return response;
  },

  logout: () => {
    // F-43 : le cache des séminaristes (santé comprise) n'est pas lié à l'utilisateur
    cachedSeminaristes = null;
    sessionStore()?.removeItem(EDITION_STORAGE_KEY);
    if (typeof window !== 'undefined') {
      localStorage.removeItem("authToken");
      localStorage.removeItem("tokenType");
      localStorage.removeItem("user");
    }
  },

  getCurrentUser: (): User | null => {
    if (typeof window === 'undefined') return null;
    const userStr = localStorage.getItem("user");
    return userStr ? JSON.parse(userStr) : null;
  },

  getToken: (): string | null => {
    return typeof window !== 'undefined' ? localStorage.getItem("authToken") : null;
  },

  isAuthenticated: (): boolean => !!authApi.getToken(),

  /** F-A3 : fermer les sessions sur tous les appareils, puis effacer la session locale */
  logoutAll: async () => {
    try {
      await apiRequest<{ message: string }>("/admin/auth/logout-all", { method: "POST" });
    } finally {
      authApi.logout();
    }
  },
};

// ✅ USERS API
export const usersApi = {
  // Le serveur pagine par skip/limit et renvoie le total dans X-Total-Count
  // `q` : chaque mot dans l'identifiant, l'email, le nom ou le prénom, sur tous les comptes (100 caractères au plus)
  getUsers: async (page = 1, limit = 100, filters: { role?: string; is_active?: boolean; q?: string } = {}) => {
    return apiRequestWithTotal<User>(
      `/admin/users${toQuery({ skip: (page - 1) * limit, limit, role: filters.role, is_active: filters.is_active, q: filters.q })}`
    );
  },

  /** Tous les comptes correspondant aux filtres (export, F-22), au-delà de la page affichée. */
  getAllUsers: async (filters: { role?: string; is_active?: boolean; q?: string } = {}) =>
    fetchAllPages<User>("/admin/users", { role: filters.role, is_active: filters.is_active, q: filters.q }),

  revokeSessions: async (id: string) => {
    return apiRequest<{ message: string }>(`/admin/users/${encodeURIComponent(id)}/revoke-sessions`, { method: "POST" });
  },
  
  createUser: async (userData: CreateUserPayload) => {
    return apiRequest<CreatedUser>("/admin/auth/register", {
      method: "POST",
      body: JSON.stringify(userData),
    });
  },
  
  updateUser: async (id: string, userData: Partial<CreateUserPayload>) => {
    return apiRequest<User>(`/admin/users/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(userData),
    });
  },
  
  toggleUserStatus: async (id: string, isActive: boolean) => {
    return apiRequest<{ message: string; user_id: string; is_active: boolean }>(`/admin/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    });
  },
};

// ✅ COMPTES API (TAF lot 3)
const postJson = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });
const PUBLIC = { session: false };

export const comptesApi = {
  // Parcours publics : le jeton vient du lien reçu par email (jamais stocké ni journalisé côté interface)
  // (revue de sécurité : le jeton de session d'un éventuel autre compte connecté n'est jamais joint)
  verifierLien: (jeton: string, usage: UsageLien) =>
    apiRequest<VerificationLien>("/admin/auth/jeton/verifier", postJson({ jeton, usage }), PUBLIC),
  activer: (jeton: string, password: string) =>
    apiRequest<{ message: string; username: string }>("/admin/auth/activation", postJson({ jeton, password }), PUBLIC),
  motDePasseOublie: (identifier: string) =>
    apiRequest<{ message: string }>("/admin/auth/mot-de-passe-oublie", postJson({ identifier }), PUBLIC),
  reinitialiser: (jeton: string, password: string) =>
    apiRequest<{ message: string; username: string }>("/admin/auth/reinitialisation", postJson({ jeton, password }),
      PUBLIC),

  // Gestion des accès (super_admin)
  apercuComptesCO: () => apiRequest<ApercuComptesCO>("/admin/comptes-co/apercu"),
  genererComptesCO: (participationIds?: string[]) =>
    apiRequest<RapportGenerationComptesCO>(
      "/admin/comptes-co/generer", postJson(participationIds ? { participation_ids: participationIds } : {})
    ),
  envoyerLien: (userId: string) =>
    apiRequest<EnvoiLien>(`/admin/comptes/${encodeURIComponent(userId)}/envoyer-lien`, { method: "POST" }),
  journal: (page = 1, limit = 50, filters: { type?: string; user_id?: string } = {}) =>
    apiRequestWithTotal<EvenementConnexion>(
      `/admin/comptes/journal${toQuery({ skip: (page - 1) * limit, limit, type: filters.type, user_id: filters.user_id })}`
    ),
  /** Journal des accès aux données de santé (super_admin seul, TAF lot 4) */
  journalSante: (page = 1, limit = 50, filters: { action?: string; role?: string; cible?: string } = {}) =>
    apiRequestWithTotal<AccesSante>(
      `/admin/comptes/journal-sante${toQuery({ skip: (page - 1) * limit, limit, ...filters })}`
    ),
  /** Identités verrouillées en ce moment sur les formulaires publics (super_admin, B-33) */
  verrouillages: () => apiRequest<Verrouillage[]>("/admin/comptes/verrouillages"),
};

// ✅ FEEDBACK API
export interface Feedback {
  id: string;
  sexe: string;
  nom: string;
  note_globale: number;
  qualite_nourriture: number;
  confort_dortoirs: number;
  qualite_formations: number;
  qualite_contenu: number;
  note_organisation: number;
  duree_appropriee: boolean;
  recommande: boolean;
  points_apprecies: string;
  suggestions: string;
  created_at: string;
}

export interface FeedbackAnalytics {
  total_responses: number;
  moyenne_globale: number;
  moyenne_organisation: number;
  moyenne_nourriture: number;
  moyenne_dortoirs: number;
  moyenne_formations: number;
  moyenne_contenu: number;
  repartition_sexe: Record<string, number>;
  repartition_note_globale: Record<string, number>;
  pourcentage_duree_ok: number;
  pourcentage_recommande: number;
  derniers_points_apprecies: string[];
  dernieres_suggestions: string[];
}

export const feedbackApi = {
  getAnalytics: async () => {
    return apiRequest<FeedbackAnalytics>("/admin/feedback/analytics");
  },

  getAll: async (page = 1, limit = 50, filters?: { sexe?: string; recommande?: boolean }) => {
    const queryParams = new URLSearchParams({
      skip: ((page - 1) * limit).toString(),
      limit: limit.toString(),
    });

    if (filters?.sexe) queryParams.append("sexe", filters.sexe);
    if (filters?.recommande !== undefined) queryParams.append("recommande", filters.recommande.toString());

    return apiRequest<{ total: number; data: Feedback[] }>(`/admin/feedback?${queryParams.toString()}`);
  },

  getOne: async (id: string) => {
    return apiRequest<Feedback>(`/admin/feedback/${encodeURIComponent(id)}`);
  },

  delete: async (id: string) => {
    return apiRequest(`/admin/feedback/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
};

// ✅ CO API (Comité d'Organisation)
export type MembreCOUpdate = Partial<Pick<MembreCO, "nom" | "prenoms" | "contact" | "commission" | "statut" | "allergies" | "antecedent_medical">>;

export const coApi = {
  getMembresCO: async (filters: { commission?: string; statut?: string; skip?: number; limit?: number } = {}) => {
    return apiRequest<{ total: number; data: MembreCO[] }>(`/admin/membres-co${toQuery(filters)}`);
  },
  updateMembreCO: async (id: string, data: MembreCOUpdate) => {
    return apiRequest<MembreCO>(`/admin/membres-co/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(data) });
  },
  deleteMembreCO: async (id: string) => {
    return apiRequest<{ message: string }>(`/admin/membres-co/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
};

// ✅ RECENSEMENT CO (édition en cours, rôle admin) — contrat : Backend docs/features/recensement-co.md
// Qualités selon la commission : `qualites_par_commission` de /co/configuration (Backend QUALITES_PAR_COMMISSION)
export type QualiteCO = "membre" | "responsable" | "responsable_adjoint" | "manager_general" | "manager_general_adjoint";
export type StatutFicheCO = "soumise" | "a_verifier" | "validee" | "rejetee";
export type TypeMembreCO = "ancien" | "nouveau";
export type SexeCO = "M" | "F";

/** Ligne de liste (sans données médicales) ; dates ISO 8601, champs `null` possibles (fiches 2025 incomplètes). */
export interface ParticipationCOListe {
  id: string;
  personne_id: string;
  nom: string;
  prenoms: string;
  sexe: string | null;
  date_naissance: string | null;
  telephone: string | null;
  email: string | null;
  photo_url: string | null;
  commission: string;
  qualite: string | null; // null : commission sans qualité (Secrétaire Régional, Président de Sous-Comité, Superviseur)
  type: string;
  statut_fiche: string;
  soumise_at: string | null;
  validee_at: string | null;
}

export interface HistoriqueParticipationCO {
  edition: string | null;
  commission: string;
  qualite: string | null;
}

/** Détail (avec santé ; chaque lecture est journalisée côté serveur). */
export interface ParticipationCODetail extends ParticipationCOListe {
  allergies: string | null;
  antecedents_medicaux: string | null;
  consentement_at: string | null;
  validee_par: string | null;
  motif_rejet: string | null;
  historique: HistoriqueParticipationCO[];
}

/** PATCH : champs partiels de la fiche (`date_naissance` au format AAAA-MM-JJ). */
export interface ParticipationCOUpdate {
  nom?: string;
  prenoms?: string;
  date_naissance?: string;
  sexe?: SexeCO;
  telephone?: string;
  email?: string;
  commission?: string;
  qualite?: QualiteCO;
  allergies?: string;
  antecedents_medicaux?: string;
}

export interface StatsCO {
  edition: string;
  total: number;
  par_statut: Record<string, number>;
  par_commission: Record<string, number>;
  par_type: Record<string, number>;
  par_sexe: Record<string, number>;
  cas_a_verifier: number;
}

export interface CandidatCorrespondanceCO {
  personne_id: string;
  nom: string;
  prenoms: string;
  telephones: string[];
  email: string | null;
  date_naissance: string | null;
  /** « ANNOUR25 : Santé » */
  commissions: string[];
  /** Ajout annoncé par le Backend (comparaison visuelle) : absent tant que l'API ne le renvoie pas */
  photo_url?: string | null;
  /** Ajout annoncé par le Backend : sexe actuel de la personne connue (null ou absent = non communiqué) */
  sexe?: SexeCO | null;
}

export interface CorrespondanceCO {
  id: string;
  motif: string;
  statut: string;
  created_at: string;
  fiche: ParticipationCOListe;
  candidats: CandidatCorrespondanceCO[];
  resolution: string | null;
}

export interface ResolutionCorrespondanceCO {
  decision: "fusion" | "nouveau";
  personne_id?: string;
}

export type RaisonIgnoreeCO = "deja_validee" | "rejetee" | "cas_ouvert" | "introuvable";

export interface ResultatValidationLotCO {
  validees: string[];
  ignorees: Array<{ id: string; raison: RaisonIgnoreeCO }>;
}

export interface DecisionFicheCO {
  message: string;
  id: string;
  statut_fiche: string;
}

/** Configuration publique du formulaire : commissions actives (valeurs acceptées par le PATCH) et qualités. */
export interface ConfigurationCO {
  ouvert: boolean;
  edition: { code: string; libelle: string } | null;
  commissions: string[];
  commissions_precedentes: string[];
  qualites: Array<{ code: string; libelle: string }>;
  /** Libellé de commission → codes de qualité proposés ([] : commission sans qualité) ; absent : API antérieure */
  qualites_par_commission?: Record<string, string[]>;
}

type QueryParams = Record<string, string | number | boolean | null | undefined>;

export const recensementCoApi = {
  getConfiguration: () => apiRequest<ConfigurationCO>("/co/configuration"),
  getStats: () => apiRequest<StatsCO>("/admin/co/stats"),
  /** Paramètres déjà construits (filtres + skip/limit) : voir buildListParams de lib/recensement-co.ts */
  list: (params: QueryParams) =>
    apiRequest<{ total: number; data: ParticipationCOListe[] }>(`/admin/co/participations${toQuery(params)}`),
  get: (id: string) => apiRequest<ParticipationCODetail>(`/admin/co/participations/${encodeURIComponent(id)}`),
  update: (id: string, data: ParticipationCOUpdate) =>
    apiRequest<ParticipationCODetail>(`/admin/co/participations/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  validate: (id: string) =>
    apiRequest<DecisionFicheCO>(`/admin/co/participations/${encodeURIComponent(id)}/valider`, { method: "POST" }),
  /** Validation en lot (500 fiches au plus) : seules les fiches « soumise » sans cas ouvert sont validées */
  validateBatch: (ids: string[]) =>
    apiRequest<ResultatValidationLotCO>("/admin/co/participations/valider-lot", {
      method: "POST",
      body: JSON.stringify({ participation_ids: ids }),
    }),
  reject: (id: string, motif: string) =>
    apiRequest<DecisionFicheCO>(`/admin/co/participations/${encodeURIComponent(id)}/rejeter`, {
      method: "POST",
      body: JSON.stringify({ motif }),
    }),
  /** super_admin seul (403 sinon) : retire un email erroné (409 si la commission donne accès au back-office) */
  deleteEmail: (id: string) =>
    apiRequest<ParticipationCODetail>(`/admin/co/participations/${encodeURIComponent(id)}/email`, { method: "DELETE" }),
  /** Administration et super_admin (édition active ; 2026-12-23) : remplace la photo (recompressée côté serveur,
   * l'ancienne est supprimée) */
  replacePhoto: (id: string, photo: File) => {
    const form = new FormData()
    form.append("photo", photo)
    return apiRequest<ParticipationCODetail>(`/admin/co/participations/${encodeURIComponent(id)}/photo`, {
      method: "PUT",
      body: form,
    })
  },
  /** Administration et super_admin : retire la photo (409 si la fiche n'en a pas) */
  deletePhoto: (id: string) =>
    apiRequest<ParticipationCODetail>(`/admin/co/participations/${encodeURIComponent(id)}/photo`, { method: "DELETE" }),
  /** Cas à vérifier : tableau + total dans X-Total-Count */
  listCorrespondances: (params: { statut?: "ouverte" | "resolue"; skip?: number; limit?: number } = {}) =>
    apiRequestWithTotal<CorrespondanceCO>(`/admin/co/correspondances${toQuery({ statut: "ouverte", ...params })}`),
  resolve: (id: string, data: ResolutionCorrespondanceCO) =>
    apiRequest<{ message: string; decision: string; participation_id: string }>(
      `/admin/co/correspondances/${encodeURIComponent(id)}/resoudre`,
      { method: "POST", body: JSON.stringify(data) }
    ),
  /** Export CSV / Excel authentifié (sans données médicales) ; paramètres : buildExportParams */
  export: (params: QueryParams) => apiBlob(`/admin/co/export${toQuery(params)}`),
  /**
   * Données de l'export PDF : toutes les fiches filtrées, sans pagination ni données médicales ; l'extraction est
   * journalisée par l'API (`action=exporter format=pdf`). Paramètres : buildFilterParams.
   */
  exportFiches: (params: QueryParams) =>
    apiRequest<{ total: number; data: ParticipationCOListe[] }>(`/admin/co/export/fiches${toQuery(params)}`),
};

// ✅ ADMINISTRATION : export, sessions
export const adminApi = {
  /** F-A2 : export Excel (données médicales exclues côté serveur) */
  exportSeminaristesXlsx: () => apiBlob("/admin/export/seminaristes.xlsx"),
  /** TAF lot 2 (admin) : lier une inscription à celle de l'édition précédente, ou délier avec null (404 / 409) ; corps de réponse non spécifié par le contrat : l'écran recharge la liste */
  setReinscription: (matricule: string, matriculePrecedent: string | null) =>
    apiRequest<unknown>(`/admin/seminaristes/${encodeURIComponent(matricule)}/reinscription`, {
      method: "PATCH",
      body: JSON.stringify({ matricule_precedent: matriculePrecedent }),
    }),
};

// ✅ VISITEURS (admin)
export interface Visiteur {
  id: string;
  nom: string;
  prenom: string;
  contact: string;
  created_at: string;
}

export const visiteursApi = {
  list: (page = 1, limit = 20, search?: string) =>
    apiRequest<{ total: number; data: Visiteur[] }>(`/visiteurs${toQuery({ skip: (page - 1) * limit, limit, search })}`),
  get: (id: string) => apiRequest<Visiteur>(`/visiteurs/${encodeURIComponent(id)}`),
  delete: (id: string) => apiRequest<{ message: string }>(`/visiteurs/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

// ✅ FORMATEURS (scientifique, admin)
export interface Formateur {
  id: string;
  nom: string;
  prenoms: string;
  contact: string;
  /** Lot 6 : titre (Dr, Imam…), module enseigné, email, photo (facultatifs) */
  titre?: string | null;
  module?: string | null;
  email?: string | null;
  photo_url?: string | null;
  created_at: string;
}

export interface FormateurSaisie {
  nom: string;
  prenoms: string;
  contact: string;
  titre?: string | null;
  module?: string | null;
  email?: string | null;
}

/** Rapport d'import de formateurs (aperçu ou confirmation) */
export interface RapportImportFormateurs {
  total: number;
  valides: Array<{ ligne: number; nom: string; prenoms: string; telephone: string; titre: string | null; module: string | null; email: string | null }>;
  erreurs: Array<{ ligne: number; messages: string[] }>;
  doublons: Array<{ ligne: number; nom: string; motif: string }>;
  confirme: boolean;
  crees: number;
}

export const formateursApi = {
  list: () => apiRequest<{ total: number; data: Formateur[] }>("/scientific/formateurs"),
  create: (data: FormateurSaisie) =>
    apiRequest<Formateur>("/scientific/formateurs", { method: "POST", body: JSON.stringify(data) }),
  get: (id: string) => apiRequest<Formateur>(`/scientific/formateurs/${encodeURIComponent(id)}`),
  /** Champs envoyés seulement ; titre, module ou email vides = effacés */
  update: (id: string, data: Partial<FormateurSaisie>) =>
    apiRequest<Formateur>(`/scientific/formateurs/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(data) }),
  delete: (id: string) =>
    apiRequest<{ message: string }>(`/scientific/formateurs/${encodeURIComponent(id)}`, { method: "DELETE" }),
  /** Import CSV / Excel : `confirmer = false` → aperçu sans enregistrement */
  importer: (fichier: File, confirmer: boolean) => {
    const form = new FormData();
    form.append("fichier", fichier);
    return apiRequest<RapportImportFormateurs>(`/scientific/formateurs/import${toQuery({ confirmer })}`, {
      method: "POST",
      body: form,
    });
  },
  modele: () => apiBlob("/scientific/formateurs/modele.xlsx"),
};

// ✅ RÉSERVATIONS DE STAND (lot 6) : admin et super_admin ; badges supplémentaires : super_admin seul
export type StatutReservationStand = "en_attente" | "validee" | "refusee";

export interface ReservationStand {
  id: string;
  reference: string;
  nom_prenoms: string;
  entreprise: string;
  domaine: string;
  domaine_precision: string | null;
  telephone: string;
  email: string | null;
  /** Offre (décisions du 2026-12-07) ; null pour une demande de test antérieure aux offres */
  offre: "petit" | "grand" | null;
  prix: number | null;
  sexe: "M" | "F" | null;
  exposant2_nom_prenoms: string | null;
  exposant2_sexe: "M" | "F" | null;
  description: string;
  electricite: boolean;
  reglement_version: string | null;
  reglement_at: string | null;
  logo_url: string | null;
  statut: StatutReservationStand;
  stands_attribues: string[];
  badges_supplementaires: number;
  motif_refus: string | null;
  decision_par: string | null;
  decision_at: string | null;
  created_at: string;
  /** Paiement Wave à l'envoi du formulaire (2026-12-14) : null (ancienne demande) ou "non_paye" = non payé ;
   * "a_rembourser" = refusée après paiement (remboursement super_admin) ; "rembourse" après remboursement */
  statut_paiement: "non_paye" | "paye" | "a_rembourser" | "rembourse" | null;
  paye_at: string | null;
  transaction_id: string | null;
}

export interface FiltresStands {
  statut?: StatutReservationStand;
  domaine?: string;
  /** Chaque mot dans les exposants, l'enseigne, le téléphone, la référence ou le numéro de stand */
  q?: string;
  offre?: "petit" | "grand";
  paiement?: "paye" | "non_paye" | "a_rembourser";
}

// Registre des impressions de badges (administration, super_admin ; docs/features/impressions-badges.md)
export const impressionsApi = {
  /** Badges déjà imprimés (impressions non annulées) ; un badge absent n'a jamais été imprimé */
  etats: () => apiRequest<{ edition: string; etats: EtatImpression[] }>("/admin/impressions"),
  lots: (params: { profil?: string; limit?: number } = {}) =>
    apiRequest<{ edition: string; lots: LotImpression[] }>(`/admin/impressions/lots${toQuery({ ...params })}`),
  /** 409 (code « deja_imprimes ») si un badge est déjà imprimé et que `reimpression` est faux */
  enregistrer: (lot: NouveauLot) =>
    apiRequest<LotImpression>("/admin/impressions/lots", { method: "POST", body: JSON.stringify(lot) }),
  annuler: (id: string, motif: string) =>
    apiRequest<LotImpression>(`/admin/impressions/lots/${encodeURIComponent(id)}/annuler`, {
      method: "POST",
      body: JSON.stringify({ motif }),
    }),
};

export const standsApi = {
  list: (params: FiltresStands & { skip?: number; limit?: number } = {}) =>
    apiRequest<{ total: number; data: ReservationStand[] }>(`/admin/stands${toQuery({ ...params })}`),
  get: (id: string) => apiRequest<ReservationStand>(`/admin/stands/${encodeURIComponent(id)}`),
  valider: (id: string, stands: string[]) =>
    apiRequest<ReservationStand>(`/admin/stands/${encodeURIComponent(id)}/valider`, {
      method: "POST",
      body: JSON.stringify({ stands }),
    }),
  refuser: (id: string, motif: string) =>
    apiRequest<ReservationStand>(`/admin/stands/${encodeURIComponent(id)}/refuser`, {
      method: "POST",
      body: JSON.stringify({ motif }),
    }),
  /** Changer d'offre recalcule le prix ; le grand stand exige un second exposant complet (422 sinon) */
  corriger: (id: string, data: Partial<Pick<ReservationStand, "offre" | "nom_prenoms" | "sexe" | "exposant2_nom_prenoms" | "exposant2_sexe" | "entreprise" | "telephone" | "email" | "electricite">>) =>
    apiRequest<ReservationStand>(`/admin/stands/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(data) }),
  /** super_admin seul (l'API refuse les autres rôles) */
  badgesSupplementaires: (id: string, nombre: number) =>
    apiRequest<ReservationStand>(`/admin/stands/${encodeURIComponent(id)}/badges`, {
      method: "PATCH",
      body: JSON.stringify({ badges_supplementaires: nombre }),
    }),
  exporter: (params: FiltresStands & { format?: "xlsx" | "csv" } = {}) =>
    apiBlob(`/admin/stands/export${toQuery({ ...params })}`),
  /** Lien personnel de paiement Wave d'une demande non payée et non refusée (paiement non abouti à l'envoi du
   * formulaire), à renvoyer à l'exposant ; 503 si Wave désactivé */
  lienPaiement: (id: string) =>
    apiRequest<{ reference: string; lien: string }>(`/admin/stands/${encodeURIComponent(id)}/lien-paiement`),
};

// ✅ BULLETINS (F-A4) : liste paginée et recalcul
export interface RecalculResult {
  annee_scolaire: string;
  bulletins: number;
  moyennes_modifiees: number;
  rangs_modifies: number;
  incomplets: string[];
}

export const bulletinsApi = {
  list: (filters: { matricule?: string; annee_scolaire?: string; page?: number; limit?: number } = {}) => {
    const limit = filters.limit ?? 1000;
    const skip = ((filters.page ?? 1) - 1) * limit;
    return apiRequestWithTotal<Bulletin>(
      `/scientific/bulletins${toQuery({ matricule: filters.matricule, annee_scolaire: filters.annee_scolaire, skip, limit })}`
    );
  },
  recalculer: (anneeScolaire: string) =>
    apiRequest<RecalculResult>(`/scientific/bulletins/recalculer${toQuery({ annee_scolaire: anneeScolaire })}`, { method: "POST" }),
};

// ✅ PAIEMENTS DES INSCRIPTIONS (F-F6, rôles finances et admin)
export type PaymentStatus = "en_attente" | "verifie" | "rejete" | "erreur" | "completed" | "rembourse" | "expiree";

export interface PaiementListItem {
  matricule: string;
  nom: string;
  prenom: string;
  sexe: string;
  dortoir_code: string;
  dortoir_name: string | null;
  transaction_id: string | null;
  payment_status: PaymentStatus | string;
  payment_message: string | null;
  /** "wave" (paiement en ligne), "ocr" / "manuel" (anciens reçus, validation Finances) ; null si non payé */
  payment_method?: string | null;
  registration_date: string;
  /** Après cette date, l'inscription impayée expire ; null : elle n'expire pas */
  paiement_limite_at?: string | null;
  /** Payée après expiration, dortoir complet : à replacer ou à rembourser */
  sans_place?: boolean;
}

/** GET /finances/paiements/expirations : échéances de l'édition en cours ; simulation si la règle est désactivée */
export interface ExpirationsInscriptions {
  actif: boolean;
  depuis: string | null;
  simulation: boolean;
  delai_jours: number;
  total_echues: number;
  total_bientot: number;
  total_sans_place: number;
  echues: PaiementListItem[];
  bientot: PaiementListItem[];
  sans_place: PaiementListItem[];
}

export interface PaymentHistoryEntry {
  id: string;
  matricule: string;
  statut: string;
  methode: string;
  transaction_id: string | null;
  score: number | null;
  motif: string | null;
  verified_by: string;
  created_at: string;
}

export interface PaymentDetail {
  matricule: string;
  nom_prenoms: string;
  /** Frais d'inscription (FCFA), fixés par l'API et repris dans l'entrée financière */
  montant: number;
  statut: string;
  message: string | null;
  methode: string | null;
  verified_by: string | null;
  verified_at: string | null;
  transaction_id: string | null;
  historique: PaymentHistoryEntry[];
}

export interface PaymentDecision {
  decision: "verifie" | "rejete";
  /** Mode réellement encaissé, repris dans l'entrée Finance ; en espèces, aucun ID de transaction */
  mode_paiement?: string;
  transaction_id?: string;
  motif: string;
}

export const paymentsApi = {
  list: (filters: { statut?: string; search?: string; page?: number; limit?: number } = {}) =>
    apiRequest<ApiResponse<PaiementListItem>>(
      `/finances/paiements${toQuery({ statut: filters.statut, search: filters.search, page: filters.page ?? 1, limit: filters.limit ?? 20 })}`
    ),
  expirations: () => apiRequest<ExpirationsInscriptions>("/finances/paiements/expirations"),
  get: (matricule: string) => apiRequest<PaymentDetail>(`/registrations/${encodeURIComponent(matricule)}/paiement`),
  decide: (matricule: string, decision: PaymentDecision) =>
    apiRequest<{ matricule: string; statut: string; message: string }>(
      `/registrations/${encodeURIComponent(matricule)}/paiement`,
      { method: "PATCH", body: JSON.stringify(decision) }
    ),
};

// ✅ FINANCES (F-F1, rôles finances et admin)
export interface TransactionResponse {
  id: string;
  reference: string;
  type: "ENTREE" | "SORTIE" | string;
  categorie: string;
  montant: number;
  devise?: string | null;
  libelle: string;
  description: string | null;
  beneficiaire: string | null;
  payeur: string | null;
  matricule: string | null;
  nom_seminariste?: string | null;
  mode_paiement: string;
  numero_compte: string | null;
  piece_justificative: string | null;
  statut: string;
  date_transaction: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  deleted_reason: string | null;
}

export interface PaginatedEntrees extends ApiResponse<TransactionResponse> {
  total_montant: number;
}

export interface PaginatedTransactions extends ApiResponse<TransactionResponse> {
  total_entrees: number;
  total_sorties: number;
  solde_periode: number;
}

export interface CountAmount {
  count: number;
  montant: number;
}

export interface DashboardFinance {
  inscriptions: CountAmount;
  dons: CountAmount;
  ventes: CountAmount;
  /** Réservations de stand payées en ligne (catégorie « Stand ») ; absent d'une API antérieure */
  stands?: CountAmount;
  autres_entrees: CountAmount;
  sorties: CountAmount;
  total_entrees: number;
  total_sorties: number;
  solde: number;
  transactions_recentes: Array<Pick<TransactionResponse,
    "reference" | "type" | "categorie" | "montant" | "libelle" | "date_transaction" | "mode_paiement" | "nom_seminariste">>;
  repartition_entrees: Record<string, number>;
  repartition_sorties: Record<string, number>;
  /** Nombre d'opérations et montant par catégorie (API du 2026-12-17) ; absents d'une API antérieure */
  entrees_par_categorie?: Record<string, CountAmount>;
  sorties_par_categorie?: Record<string, CountAmount>;
}

export type TypeRapport = "mensuel" | "trimestriel" | "annuel" | "personnalise";

export interface RapportResponse {
  id: string;
  numero: string;
  titre: string;
  periode_debut: string;
  periode_fin: string;
  type_rapport: TypeRapport | string;
  total_entrees: number;
  total_sorties: number;
  solde: number;
  nb_transactions: number;
  pdf_url: string | null;
  generated_by: string;
  generated_at: string;
  commentaires: string | null;
}

export interface RapportDetail {
  rapport: RapportResponse;
  transactions_entrees: TransactionResponse[];
  transactions_sorties: TransactionResponse[];
  repartition_categories: Record<string, unknown>;
}

export interface AuditLogResponse {
  id: string;
  transaction_id: string;
  action: string;
  field_changed: string | null;
  old_value: string | null;
  new_value: string | null;
  modified_by: string;
  modified_at: string;
  ip_address: string | null;
  user_agent: string | null;
}

export interface SyncStatus {
  total_registrations: number;
  synced_count: number;
  not_synced_count: number;
  sync_percentage: number;
  total_amount: number;
}

export interface DonCreate {
  montant: number;
  donateur: string;
  description?: string;
  mode_paiement?: string;
  date_transaction?: string;
}

export interface VenteCreate {
  montant: number;
  libelle: string;
  /** Facultatif, texte libre (2026-12-17) */
  payeur?: string;
  description?: string;
  mode_paiement?: string;
  date_transaction?: string;
}

export interface SortieCreate {
  categorie: string;
  montant: number;
  libelle: string;
  beneficiaire?: string | null;
  mode_paiement?: string;
  date_transaction?: string;
}

export type SortieUpdate = Partial<SortieCreate>;

export const financeApi = {
  getDashboard: () => apiRequest<DashboardFinance>("/finances/dashboard"),

  // Entrées
  getEntrees: (filters: { page?: number; limit?: number; categorie?: string; date_debut?: string; date_fin?: string; search?: string } = {}) =>
    apiRequest<PaginatedEntrees>(`/finances/entrees${toQuery({ ...filters, page: filters.page ?? 1, limit: filters.limit ?? 20 })}`),
  getEntree: (reference: string) => apiRequest<TransactionResponse>(`/finances/entrees/${encodeURIComponent(reference)}`),
  createDon: (data: DonCreate) =>
    apiRequest<TransactionResponse>("/finances/entrees/don", { method: "POST", body: JSON.stringify(data) }),
  createVente: (data: VenteCreate) =>
    apiRequest<TransactionResponse>("/finances/entrees/vente", { method: "POST", body: JSON.stringify(data) }),

  // Sorties
  getSorties: (filters: { page?: number; limit?: number; categorie?: string; date_debut?: string; date_fin?: string; search?: string } = {}) =>
    apiRequest<PaginatedTransactions>(`/finances/sorties${toQuery({ ...filters, page: filters.page ?? 1, limit: filters.limit ?? 20 })}`),
  createSortie: (data: SortieCreate) =>
    apiRequest<TransactionResponse>("/finances/sorties", { method: "POST", body: JSON.stringify(data) }),
  updateSortie: (reference: string, data: SortieUpdate) =>
    apiRequest<TransactionResponse>(`/finances/sorties/${encodeURIComponent(reference)}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteSortie: (reference: string, deletedReason: string) =>
    apiRequest<{ message: string }>(`/finances/sorties/${encodeURIComponent(reference)}`, {
      method: "DELETE",
      body: JSON.stringify({ deleted_reason: deletedReason }),
    }),
  getDeletedSorties: (page = 1, limit = 20) =>
    apiRequest<ApiResponse<TransactionResponse>>(`/finances/sorties-deleted${toQuery({ page, limit })}`),
  restoreSortie: (reference: string) =>
    apiRequest<{ message: string }>(`/finances/sorties/${encodeURIComponent(reference)}/restore`, { method: "POST" }),
  getAudit: (reference: string) => apiRequest<AuditLogResponse[]>(`/finances/audit/${encodeURIComponent(reference)}`),

  // Rapports
  generateRapport: (data: { titre: string; periode_debut: string; periode_fin: string; type_rapport: TypeRapport; commentaires?: string }) =>
    apiRequest<RapportResponse>("/finances/rapports/generate", { method: "POST", body: JSON.stringify(data) }),
  getRapports: (filters: { type_rapport?: string; annee?: number; page?: number; limit?: number } = {}) => {
    const limit = filters.limit ?? 20;
    return apiRequestWithTotal<RapportResponse>(
      `/finances/rapports${toQuery({ type_rapport: filters.type_rapport, annee: filters.annee, skip: ((filters.page ?? 1) - 1) * limit, limit })}`
    );
  },
  getRapport: (numero: string) => apiRequest<RapportDetail>(`/finances/rapports/${encodeURIComponent(numero)}`),

  // Synchronisation : lecture seule (F-F7 : pas de synchronisation complète, jamais de montant_inscription)
  getSyncStatus: () => apiRequest<SyncStatus>("/finances/sync/status"),
};

// ✅ SANTÉ (rôles sante et admin)
/** Séminariste, membre du CO ou formateur : les champs propres à un autre type sont à null (lib/patient.ts). */
export interface FicheMedicale {
  patient: {
    /** Absent avec une API antérieure au 2026-12-21 : séminariste */
    type?: "seminariste" | "co" | "formateur";
    /** Matricule, ou référence du badge (CO-…, FORM-…) */
    matricule: string;
    nom_prenoms: string;
    niveau: string | null;
    sexe: string | null;
    date_naissance: string | null;
    age: number | null;
    dortoir: string | null;
    dortoir_code: string | null;
    niveau_scolaire: string | null;
    photo_url: string | null;
    telephone?: string | null;
    commission?: string | null;
    qualite?: string | null;
    module?: string | null;
  };
  informations_medicales: {
    contact_parent: string | null;
    allergies: string | null;
    antecedents_medicaux: string | null;
  };
  nombre_consultations: number;
  /** Médicaments apportés ni arrêtés ni terminés (2026-12-21) */
  medicaments_en_cours?: number;
}

export interface InformationsMedicalesUpdate {
  contact_parent?: string;
  allergies?: string | null;
  antecedents_medicaux?: string | null;
  date_naissance?: string;
}

export interface Consultation {
  id: string;
  /** Matricule, ou référence du badge (CO-…, FORM-…) */
  matricule: string;
  type_patient?: "seminariste" | "co" | "formateur";
  date_consultation: string;
  medecin_responsable_id: string;
  medecin_responsable: string | null;
  motif_consultation: string;
  observations_diagnostic: string;
  traitement_prescrit: string;
  notes_medicales_supplementaires: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  patient_nom_prenoms?: string | null;
  patient_sexe?: string | null;
}

export interface ConsultationCreate {
  date_consultation: string;
  motif_consultation: string;
  observations_diagnostic: string;
  traitement_prescrit: string;
  notes_medicales_supplementaires?: string | null;
  medecin_responsable_id?: string;
}

export type ConsultationUpdate = Partial<ConsultationCreate>;

export interface StatistiquesSante {
  total_seminaristes: number;
  seminaristes_par_sexe: { M: number; F: number };
  total_consultations: number;
  consultations_aujourdhui: number;
  patients_consultes: number;
  consultations_par_sexe: { M: number; F: number };
  consultations_par_type?: { seminariste: number; co: number; formateur: number };
  patients_avec_allergies: number;
  patients_avec_antecedents: number;
  consultations_7_derniers_jours: { date: string; nombre: number }[];
  /** Médicaments apportés (2026-12-21) ; prises manquées d'hier et d'aujourd'hui */
  medicaments_en_cours?: number;
  patients_sous_traitement?: number;
  prises_manquees?: number;
}

// Médicaments apportés et suivi des prises (2026-12-21) : règles et libellés dans lib/traitements.ts
export type MomentPrise = "matin" | "midi" | "soir" | "coucher";
export type StatutPrise = "donnee" | "refusee" | "non_donnee";
export type EtatPrise = StatutPrise | "a_venir" | "a_donner" | "manquee";
export type StatutTraitement = "actif" | "arrete" | "termine";
type TypePatient = "seminariste" | "co" | "formateur";

export interface PriseMedicament {
  id: string;
  traitement_id: string;
  jour: string;
  moment: MomentPrise | null;
  statut: StatutPrise;
  motif: string | null;
  observation: string | null;
  administree_le: string;
  saisie_differee: boolean;
  par_nom: string;
  annulee: boolean;
  annulee_par: string | null;
  annulee_le: string | null;
  motif_annulation: string | null;
  created_at: string;
}

export interface PatientTraitement {
  type: TypePatient;
  identifiant: string;
  nom_prenoms: string | null;
  sexe: string | null;
  groupe: string;
  allergies: string | null;
}

export interface TraitementApporte {
  id: string;
  patient: string;
  type_patient: TypePatient;
  nom: string;
  forme: string;
  dosage: string | null;
  quantite_remise: string | null;
  dose: string;
  moments: MomentPrise[];
  date_debut: string;
  date_fin: string | null;
  si_besoin: boolean;
  condition: string | null;
  intervalle_min_heures: number | null;
  max_par_jour: number | null;
  consignes: string | null;
  ordonnance_presentee: boolean;
  garde: "infirmerie" | "patient";
  statut: StatutTraitement;
  motif_arret: string | null;
  arrete_par: string | null;
  arrete_le: string | null;
  restitue_le: string | null;
  restitue_a: string | null;
  quantite_restante: string | null;
  restitue_par: string | null;
  saisi_par: string;
  modifie_par: string | null;
  created_at: string;
  posologie_modifiable: boolean;
  aujourdhui: { moment: MomentPrise; heure: string; etat: EtatPrise; prise: PriseMedicament | null }[];
  prises_du_jour: number;
  derniere_prise_le: string | null;
  prises_manquees: number;
  prises: PriseMedicament[] | null;
  /** Liste du back-office seulement */
  patient_info?: PatientTraitement;
}

export interface LigneTournee {
  patient: PatientTraitement;
  traitement_id: string;
  nom: string;
  forme: string;
  dosage: string | null;
  dose: string;
  consignes: string | null;
  jour: string;
  moment: MomentPrise;
  heure: string;
  etat: EtatPrise;
  prise: PriseMedicament | null;
}

export interface Tournee {
  jour: string;
  moment: MomentPrise | null;
  data: LigneTournee[];
  compteurs: Record<EtatPrise, number>;
}

export const santeApi = {
  getStatistiques: () => apiRequest<StatistiquesSante>("/sante/statistiques"),
  getFiche: (matricule: string) =>
    apiRequest<FicheMedicale>(`/sante/patients/${encodeURIComponent(matricule)}/fiche-medicale`),
  updateInformations: (matricule: string, data: InformationsMedicalesUpdate) =>
    apiRequest<FicheMedicale>(`/sante/patients/${encodeURIComponent(matricule)}/informations-medicales`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  getPatientConsultations: (matricule: string, page = 1, limit = 20) =>
    apiRequest<ApiResponse<Consultation>>(`/sante/patients/${encodeURIComponent(matricule)}/consultations${toQuery({ page, limit })}`),
  createConsultation: (matricule: string, data: ConsultationCreate) =>
    apiRequest<Consultation>(`/sante/patients/${encodeURIComponent(matricule)}/consultations`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  getConsultations: (filters: { page?: number; limit?: number; search?: string } = {}) =>
    apiRequest<ApiResponse<Consultation>>(`/sante/consultations${toQuery({ page: filters.page ?? 1, limit: filters.limit ?? 20, search: filters.search })}`),
  getConsultation: (id: string) => apiRequest<Consultation>(`/sante/consultations/${encodeURIComponent(id)}`),
  updateConsultation: (id: string, data: ConsultationUpdate) =>
    apiRequest<Consultation>(`/sante/consultations/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(data) }),
  /** F-S6 : seule source autorisée pour le PDF (export tracé côté serveur) */
  exportConsultation: (id: string) =>
    apiRequest<{ fiche: FicheMedicale; consultation: Consultation }>(`/sante/consultations/${encodeURIComponent(id)}/export`),
  /** Seule source autorisée pour le PDF de la fiche complète (export tracé côté serveur) */
  exportFiche: (matricule: string) =>
    apiRequest<{ fiche: FicheMedicale; consultations: Consultation[] }>(`/sante/patients/${encodeURIComponent(matricule)}/fiche-medicale/export`),
  // Médicaments apportés (2026-12-21) : lecture pour sante et l'administration ; écriture : commission Santé seule
  getTraitements: (filtres: { page?: number; limit?: number; search?: string; statut?: StatutTraitement; manquees?: boolean } = {}) =>
    apiRequest<ApiResponse<TraitementApporte>>(`/sante/traitements${toQuery({
      page: filtres.page ?? 1, limit: filtres.limit ?? 20, search: filtres.search, statut: filtres.statut,
      manquees: filtres.manquees ? "true" : undefined })}`),
  getPatientTraitements: (matricule: string, historique = false) =>
    apiRequest<{ jour: string; data: TraitementApporte[] }>(
      `/sante/patients/${encodeURIComponent(matricule)}/traitements${historique ? "?historique=true" : ""}`),
  getTraitement: (id: string) => apiRequest<TraitementApporte>(`/sante/traitements/${encodeURIComponent(id)}`),
  arreterTraitement: (id: string, motif: string) =>
    apiRequest<TraitementApporte>(`/sante/traitements/${encodeURIComponent(id)}/arreter`, {
      method: "POST", body: JSON.stringify({ motif }) }),
  restituerTraitement: (id: string, data: { remis_a: string; quantite_restante?: string | null }) =>
    apiRequest<TraitementApporte>(`/sante/traitements/${encodeURIComponent(id)}/restituer`, {
      method: "POST", body: JSON.stringify(data) }),
  annulerPrise: (id: string, motif: string) =>
    apiRequest<PriseMedicament>(`/sante/prises/${encodeURIComponent(id)}/annuler`, {
      method: "POST", body: JSON.stringify({ motif }) }),
  /** Toutes les prises attendues d'un jour (fiche papier du jour) */
  getTournee: (jour?: string) => apiRequest<Tournee>(`/sante/prises/tournee${toQuery({ jour })}`),
  /** Médecins sélectionnables par un admin : comptes actifs de rôle sante */
  getMedecins: () => usersApi.getUsers(1, 1000, { role: "sante", is_active: true }).then((r) => r.data),
};

// ✅ EXPORTS


// ============================================
// LOT 7 — ÉVALUATIONS 8.0 ET PRÉSENCES (types et règles : lib/evaluations.ts)
// ============================================

/** Listes de classes à afficher (GET /scientific/listes-classes) : identité minimale, inscriptions vérifiées. */
export type TypeListeClasses = "niveau" | "coran";
export interface EleveListeClasse { matricule: string; nom: string; prenom: string }
export interface ListeClasse { classe: string; effectif: number; seminaristes: EleveListeClasse[] }
export interface ListesClasses {
  edition: string;
  type: TypeListeClasses;
  classes: ListeClasse[];
  /** Inscriptions vérifiées sans classe (test pas encore passé) : comptées, non listées */
  non_classes: number;
}

export const evaluationsApi = {
  /** Tableau des évaluations (notes, conduite calculée, moyenne) ; filtres et pagination côté serveur. */
  list: (params: { page?: number; limit?: number; search?: string; niveau?: string; statut?: string } = {}) =>
    apiRequest<{ total: number; page: number; limit: number; data: LigneEvaluation[] }>(
      `/terrain/evaluations${toQuery(params)}`),
  effectifs: () => apiRequest<Effectifs>("/terrain/effectifs"),
  /** Listes de classes par niveau (Pépinière à part) ou par classe de Coran ; export journalisé par l'API. */
  listesClasses: (type: TypeListeClasses, classe?: string) =>
    apiRequest<ListesClasses>(`/scientific/listes-classes${toQuery({ type, classe })}`),
  historique: (matricule: string) =>
    apiRequest<HistoriqueEvaluation[]>(`/terrain/seminaristes/${encodeURIComponent(matricule)}/historique`),
  /** Note entière 0–20 ; le serveur attribue le niveau (barème, âge, équilibre A/B). Motif exigé pour corriger. */
  saisirTestEntree: (matricule: string, note: number, motif?: string) =>
    apiRequest<{ niveau: string; ancien_niveau: string | null; test_entree: number; age_declare: boolean }>(
      `/terrain/seminaristes/${encodeURIComponent(matricule)}/test-entree`,
      { method: "PUT", body: JSON.stringify(motif ? { note, motif } : { note }) }),
  saisirTestSortie: (matricule: string, note: number, motif?: string) =>
    apiRequest<{ test_sortie: number }>(`/terrain/seminaristes/${encodeURIComponent(matricule)}/test-sortie`,
      { method: "PUT", body: JSON.stringify(motif ? { note, motif } : { note }) }),
  ajusterConduite: (matricule: string, points: number, motif: string) =>
    apiRequest(`/terrain/seminaristes/${encodeURIComponent(matricule)}/conduite/ajustements`,
      { method: "POST", body: JSON.stringify({ points, motif }) }),
};

export const presencesApi = {
  seances: (statut?: string) => apiRequest<Seance[]>(`/presences/seances${toQuery({ statut })}`),
  feuille: (id: string) => apiRequest<FeuilleSeance>(`/presences/seances/${encodeURIComponent(id)}`),
  creer: (data: { libelle: string; date: string; creneau: string; niveaux: string[] }) =>
    apiRequest<Seance>("/presences/seances", { method: "POST", body: JSON.stringify(data) }),
  modifier: (id: string, data: { libelle?: string; statut?: "ouverte" | "cloturee" }) =>
    apiRequest<Seance>(`/presences/seances/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(data) }),
  justifier: (id: string, matricule: string, motif: string) =>
    apiRequest(`/presences/seances/${encodeURIComponent(id)}/justifications/${encodeURIComponent(matricule)}`,
      { method: "PUT", body: JSON.stringify({ motif }) }),
  retirerJustification: (id: string, matricule: string) =>
    apiRequest(`/presences/seances/${encodeURIComponent(id)}/justifications/${encodeURIComponent(matricule)}`,
      { method: "DELETE" }),
  annulerPresence: (id: string, matricule: string) =>
    apiRequest(`/presences/seances/${encodeURIComponent(id)}/presences/${encodeURIComponent(matricule)}`,
      { method: "DELETE" }),
};

export default {
  evaluationsApi,
  presencesApi,
  scientificApi,
  dashboardApi,
  authApi,
  usersApi,
  comptesApi,
  feedbackApi,
  coApi,
  recensementCoApi,
  registrationsApi,
  adminApi,
  visiteursApi,
  formateursApi,
  standsApi,
  impressionsApi,
  paiementWaveApi,
  waveFinanceApi,
  bulletinsApi,
  paymentsApi,
  financeApi,
  santeApi,
};
