import { AdminOnly } from "@/components/AdminOnly";
import { AdminFeedback } from "@/components/feedback/AdminFeedback";

export default async function AdminFeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[] }>;
}) {
  const { id } = await searchParams;
  const parsedId =
    typeof id === "string" && /^[1-9]\d{0,9}$/.test(id) ? Number(id) : 0;
  const initialId =
    parsedId > 0 && parsedId <= 2147483647 ? parsedId : undefined;
  const path = initialId
    ? `/dashboard/feedback?id=${initialId}`
    : "/dashboard/feedback";

  return (
    <AdminOnly loginHref={`/login?next=${encodeURIComponent(path)}`}>
      <AdminFeedback key={initialId ?? "list"} initialId={initialId} />
    </AdminOnly>
  );
}
