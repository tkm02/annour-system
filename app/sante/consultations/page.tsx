import Link from "next/link"

import { PageHeader } from "@/components/common/page-header"
import ConsultationsTable from "@/components/health/consultations-table"
import DashboardLayout from "@/components/layout/dashboard-layout"

export default function ConsultationsPage() {
  return (
    <DashboardLayout>
      <PageHeader
        title="Consultations"
        description={
          <>
            Gestion des consultations médicales, des plus récentes aux plus anciennes. Pour créer une consultation,
            ouvrez la fiche du patient depuis la page{" "}
            <Link href="/sante/seminaristes" className="font-medium text-primary underline underline-offset-2">Séminaristes</Link>.
          </>
        }
      />
      <ConsultationsTable />
    </DashboardLayout>
  )
}
