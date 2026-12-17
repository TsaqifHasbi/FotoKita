import { redirect } from "next/navigation";
import AdminDashboardClient from "@/components/admin/AdminDashboardClient";
import { getFrameUsageAnalytics } from "@/lib/saas/frameAnalytics";
import {
  listPaymentMethods,
  listTransactionsForAdmin,
} from "@/lib/saas/paymentStore";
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
  const [summary, assets, users, frameAnalytics, paymentMethods, transactions] =
    await Promise.all([
      getAdminMetricsSummary(),
      assetsPromise,
      listProfilesForAdmin(""),
      getFrameUsageAnalytics(assetsPromise),
      listPaymentMethods(true),
      listTransactionsForAdmin(),
    ]);

  return (
    <AdminDashboardClient
      initialSummary={summary}
      initialAssets={assets}
      initialUsers={users}
      initialFrameAnalytics={frameAnalytics}
      initialPaymentMethods={paymentMethods}
      initialTransactions={transactions}
      currentAdminId={viewer.user.id}
    />
  );
}
