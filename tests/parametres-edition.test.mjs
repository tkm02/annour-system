// Paramètres de l'édition : application des valeurs de l'API et formulaire du super_admin. Données fictives.
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const E = await import("../lib/edition.ts");
const S = await import("../lib/parametres-saisie.ts");
const { textesBadge, textesDiplome } = await import("../lib/documents/generer.ts");

const PARAMETRES = {
  code: "ANNOUR26", annee: 2026, nom_officiel: "Séminaire Fictif", numero: "8.0", libelle_affiche: "8ème édition",
  theme: "Thème fictif", sous_theme: null, date_debut: "2026-12-23", date_fin: "2026-12-29", heure_arrivee: "14:00",
  lieu: "Ville Fictive", ville_signature: "Ville Fictive", organisation: "Organisation fictive",
  signataire_nom: "Signataire Fictif", signataire_titre: "Titre fictif", telephones: ["0700000001", "0500000002"],
  site: "exemple.test", dates: "23 au 29 décembre 2026", periode_longue: "…", date_cloture: "29 décembre 2026",
  arrivee: "Mercredi 23 décembre à partir de 14h00", nombre_jours: 7, version: "2026-12-15T10:00:00Z",
};

test("valeurs du code : signataire et numéros décidés le 2026-12-15", () => {
  assert.equal(E.EDITION.signataireNom, "Cissé Bema");
  assert.equal(E.EDITION.telAccueil, "01 42 08 05 37 / 05 74 41 65 29 / 07 87 94 49 73");
});

test("paramètres d'une autre édition ignorés : jamais de textes 2025 sur un document 2026", () => {
  const avant = { ...E.EDITION };
  assert.equal(E.appliquerParametres({ ...PARAMETRES, annee: 2025 }), false);
  assert.equal(E.appliquerParametres(undefined), false);
  assert.deepEqual({ ...E.EDITION }, avant);
});

test("paramètres appliqués : documents, instantané du hook et abonnés à jour ; valeur absente conservée", () => {
  const instantane = E.instantaneEdition();
  let appels = 0;
  const arreter = E.abonnerEdition(() => { appels += 1; });
  assert.equal(E.appliquerParametres({ ...PARAMETRES, lieu: null, organisation: "  ", telephones: [] }), true);
  assert.equal(textesDiplome().signataireNom, "Signataire Fictif");
  assert.equal(textesDiplome().nomOfficiel, "Séminaire Fictif");
  assert.equal(textesDiplome().themeSousTitre, "");
  assert.equal(E.EDITION.lieu, "Bingerville");
  assert.match(E.EDITION.organisation, /AEEMCI/);
  assert.ok(textesBadge().telAccueil.startsWith("01 42"));
  assert.equal(E.EDITION.annee, "2026");
  assert.equal(E.EDITION.anneeScolaire, "AnNour26");
  assert.equal(appels, 1);
  arreter();
  assert.notEqual(E.instantaneEdition(), instantane);
  assert.equal(instantane.signataireNom, "Cissé Bema");
});

test("formulaire : aller-retour sans changement, puis changements lisibles", () => {
  const f = S.versFormulaire(PARAMETRES);
  assert.deepEqual(S.changements(PARAMETRES, f), []);
  assert.deepEqual(S.verifier(f, 2026), {});
  assert.deepEqual(S.versSaisie(f, "v").telephones, ["0700000001", "0500000002"]);
  f.telephones[0] = "+225 07 00 00 00 01"; // même numéro, autre écriture
  assert.deepEqual(S.changements(PARAMETRES, f), []);
  f.signataire_nom = "Autre Signataire";
  assert.deepEqual(S.changements(PARAMETRES, f),
    [{ libelle: "Nom du signataire", avant: "Signataire Fictif", apres: "Autre Signataire" }]);
});

test("formulaire : saisies refusées", () => {
  const base = S.versFormulaire(PARAMETRES);
  const cas = [
    [{ signataire_nom: " " }, "signataire_nom"], [{ numero: "huit" }, "numero"], [{ date_debut: "2025-12-23" }, "date_debut"],
    [{ date_fin: "2026-12-01" }, "date_fin"], [{ site: "https://annour.ci" }, "site"],
    [{ telephones: ["", "", ""] }, "telephones.0"], [{ telephones: ["12", "", ""] }, "telephones.0"],
    [{ telephones: ["0700000001", "+2250700000001", ""] }, "telephones.1"],
  ];
  for (const [modif, champ] of cas) assert.deepEqual(Object.keys(S.verifier({ ...base, ...modif }, 2026)), [champ], champ);
  assert.deepEqual(S.verifier({ ...base, sous_theme: "" }, 2026), {});
});

test("mention du back-office (partie 6) : facultative, appliquée à la barre, < et > refusés", () => {
  const base = S.versFormulaire(PARAMETRES);   // API antérieure : champ absent → vide
  assert.equal(base.mention_backoffice, "");
  assert.deepEqual(S.verifier(base, 2026), {});
  assert.equal(S.versSaisie(base, PARAMETRES.version).mention_backoffice, null);
  const saisie = { ...base, mention_backoffice: "  Back-office des comités " };
  assert.equal(S.versSaisie(saisie, PARAMETRES.version).mention_backoffice, "Back-office des comités");
  assert.deepEqual(Object.keys(S.verifier({ ...base, mention_backoffice: "<b>" }, 2026)), ["mention_backoffice"]);
  assert.equal(S.libelleChamp("mention_backoffice"), "Mention du back-office (facultatif)");
  E.appliquerParametres({ ...PARAMETRES, mention_backoffice: "Back-office des comités" });
  assert.equal(E.EDITION.mentionBackoffice, "Back-office des comités");
  E.appliquerParametres({ ...PARAMETRES, mention_backoffice: null });   // valeur absente : dernière connue gardée
  assert.equal(E.EDITION.mentionBackoffice, "Back-office des comités");
});

test("écran des paramètres : site, téléphones affichés, champs modifiés, facultatifs", () => {
  assert.equal(S.nettoyerSite("https://exemple.test"), "exemple.test");
  assert.equal(S.nettoyerSite("  HTTP://exemple.test"), "exemple.test");
  assert.equal(S.nettoyerSite("exemple.test"), "exemple.test");
  assert.equal(S.telephoneAffiche("+2250700000001"), "07 00 00 00 01");
  assert.equal(S.telephoneAffiche("0700"), "0700");
  assert.equal(S.libelleCourt("sous_theme"), "Sous-thème");
  assert.equal(S.estFacultatif("sous_theme"), true);
  assert.equal(S.estFacultatif("theme"), false);
  const f = S.versFormulaire(PARAMETRES);
  assert.deepEqual(S.clesModifiees(PARAMETRES, f), []);
  f.telephones[0] = "+225 07 00 00 00 01"; // même numéro, autre écriture : pas un changement
  assert.deepEqual(S.clesModifiees(PARAMETRES, f), []);
  f.theme = "Autre thème";
  f.telephones[2] = "0100000003";
  assert.deepEqual(S.clesModifiees(PARAMETRES, f), ["theme", "telephones"]);
});
