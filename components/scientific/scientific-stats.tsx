"use client";

import { BookOpen, ClipboardList, GraduationCap, Users } from "lucide-react";

import { StatCard, StatGrid, StatGridSkeleton } from "@/components/common/stat-card";
import { ErrorState, errorText } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useRemoteData } from "@/hooks/use-remote-data";
import { evaluationsApi } from "@/lib/api";
import { MENTIONS, formatNote, tonMention } from "@/lib/evaluations";
import { formatNombre } from "@/lib/format";

const n = (value: number | undefined) => formatNombre(value ?? 0);

/**
 * Indicateurs de la commission scientifique, calculés par le serveur sur les évaluations 8.0 (GET /terrain/effectifs) :
 * l'ancien tableau des notes (Note 1 à 10) est retiré le 2026-12-18, les notes se saisissent dans Évaluations.
 */
export default function ScientificStats() {
  const { data: e, error, loading, reload } = useRemoteData(evaluationsApi.effectifs);

  if (error) return <ErrorState message={errorText(error, "Indicateurs indisponibles.")} onRetry={reload} />;
  if (loading && !e) return <StatGridSkeleton count={4} />;
  if (!e) return null;

  const moyenne = e.moyenne_generale ?? null;
  return (
    <div className="space-y-6">
      <StatGrid label="Indicateurs scientifiques" className="xl:grid-cols-4">
        <StatCard label="Séminaristes évalués" value={n(e.total)} icon={Users} href="/attributions"
          hint={`${n(e.classes)} classé(s)${e.pepiniere ? ` · Pépinière : ${n(e.pepiniere)}, sans test` : ""}`} />
        <StatCard label="Tests d'entrée" value={n(e.tests_entree)} icon={ClipboardList} tone="success"
          hint={`${n(e.tests_coran)} test(s) de Coran · ${n(e.tests_sortie)} test(s) de sortie`} />
        <StatCard label="Moyennes complètes" value={n(e.moyennes)} icon={GraduationCap} tone="success" href="/bulletins"
          hint="Bulletins possibles" />
        <StatCard label="Moyenne générale" value={moyenne === null ? "—" : formatNote(moyenne)} icon={BookOpen}
          tone="brand" hint="Moyenne des moyennes complètes, sur 20" />
      </StatGrid>

      <Card className="gap-3 py-4">
        <CardHeader className="px-4">
          <CardTitle className="text-base">Répartition par mention</CardTitle>
        </CardHeader>
        <CardContent className="px-4">
          {e.moyennes === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucune moyenne complète pour le moment : il faut le test d&apos;entrée, la conduite et le test de sortie.
            </p>
          ) : (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-5">
              {MENTIONS.map((mention) => (
                <div key={mention} className="flex items-center justify-between gap-2 border-b border-border pb-1.5">
                  <dt><StatusBadge tone={tonMention(mention)} icon={null}>{mention}</StatusBadge></dt>
                  <dd className="font-semibold tabular-nums text-foreground">{n(e.mentions[mention])}</dd>
                </div>
              ))}
            </dl>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
