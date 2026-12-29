import { redirect } from "next/navigation";
import AdminDashboardClient from "@/components/admin/AdminDashboardClient";
import { getFrameUsageAnalytics } from "@/lib/saas/frameAnalytics";
import {
  getAdminIncomeSummary,
  listPaymentMethods,
  listTransactionsForAdmin,
} from "@/lib/saas/paymentStore";
import { readPromoSettings } from "@/lib/saas/promoStore";
import {
  getAdminMetricsSummary,
  getServerViewer,
  listCatalogAssets,
  listProfilesForAdmin,
} from "@/lib/saas/repository";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin Dashboard | FotoKita",
};

export default async function AdminPage() {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    redirect("/login?next=/admin");
  }
  if (!viewer.isAdmin) {
    redirect("/pricing?denied=admin");
  }

  const assetsPromise = listCatalogAssets(true);
  const [
    summary,
    assets,
    users,
    frameAnalytics,
    paymentMethods,
    transactions,
    promoSettings,
    incomeSummary,
  ] = await Promise.all([
    getAdminMetricsSummary(),
    assetsPromise,
    listProfilesForAdmin(""),
    getFrameUsageAnalytics(assetsPromise),
    listPaymentMethods(true),
    listTransactionsForAdmin(),
    readPromoSettings(),
    getAdminIncomeSummary(),
  ]);

  return (
    <AdminDashboardClient
      initialSummary={summary}
      initialAssets={assets}
      initialUsers={users}
      initialFrameAnalytics={frameAnalytics}
      initialPaymentMethods={paymentMethods}
      initialTransactions={transactions}
      initialPromoSettings={promoSettings}
      initialIncome={incomeSummary}
      currentAdminId={viewer.user.id}
    />
  );
}
