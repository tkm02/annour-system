"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { errorText } from "@/components/common/states";
import DashboardLayout from "@/components/layout/dashboard-layout";
import SeminaristesTable from "@/components/seminaristes/seminaristes-table";
import { scientificApi, Seminariste } from "@/lib/api";

export default function SeminaristesPage() {
  const [seminaristes, setSeminaristes] = useState<Seminariste[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Chargement complet (pagination, tri et filtres côté client) ; `total` = total renvoyé par l'API
  const fetchSeminaristes = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await scientificApi.getSeminaristes(1, 10000);

      setSeminaristes(response.data);
      setTotal(response.total);
    } catch (err) {
      setError(errorText(err, "Erreur chargement séminaristes"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSeminaristes();
  }, [fetchSeminaristes]);

  const handleRefresh = () => {
    scientificApi.invalidateCache();
    fetchSeminaristes();
    toast.success("Liste actualisée");
  };

  return (
    <DashboardLayout>
      <SeminaristesTable
        seminaristes={seminaristes}
        total={total}
        loading={loading}
        error={error}
        onRefresh={handleRefresh}
        onRetry={fetchSeminaristes}
      />
    </DashboardLayout>
  );
}
