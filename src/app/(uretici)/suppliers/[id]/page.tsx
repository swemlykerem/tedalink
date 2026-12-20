import { SessionPage } from "@/components/shell/SessionShell";
import SupplierDetailPage from "@/features/suppliers/SupplierDetailPage";

export default function SupplierRoute({ params }: { params: Promise<{ id: string }> }) {
  return <SessionPage><SupplierDetailPage params={params} /></SessionPage>;
}
