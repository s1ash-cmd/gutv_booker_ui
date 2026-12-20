import { AdminOnly } from "@/components/AdminOnly";
import { AdminFeedback } from "@/components/feedback/AdminFeedback";
import type { FeedbackStatus } from "@/lib/feedbackApi";

const allowedStatuses = new Set<FeedbackStatus>([
  "NEW",
  "IN_PROGRESS",
  "CLOSED",
]);

export default async function AdminFeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{
    id?: string | string[];
    status?: string | string[];
  }>;
}) {
  const { id, status } = await searchParams;
  const parsedId =
    typeof id === "string" && /^[1-9]\d{0,9}$/.test(id) ? Number(id) : 0;
  const initialId =
    parsedId > 0 && parsedId <= 2147483647 ? parsedId : undefined;
  const initialStatus =
    typeof status === "string" && allowedStatuses.has(status as FeedbackStatus)
      ? (status as FeedbackStatus)
      : undefined;
  const path = initialId
    ? `/dashboard/feedback?id=${initialId}`
    : initialStatus
      ? `/dashboard/feedback?status=${initialStatus}`
      : "/dashboard/feedback";

  return (
    <AdminOnly loginHref={`/login?next=${encodeURIComponent(path)}`}>
      <AdminFeedback
        key={`${initialId ?? "list"}:${initialStatus ?? "all"}`}
        initialId={initialId}
        initialStatus={initialStatus}
      />
    </AdminOnly>
  );
}
