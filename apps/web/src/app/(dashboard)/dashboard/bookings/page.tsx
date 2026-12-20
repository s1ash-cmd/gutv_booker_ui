import { AdminOnly } from "@/components/AdminOnly";
import { BookingsList } from "@/components/bookings/BookingsList";

const allowedStatuses = new Set([
  "all",
  "Pending",
  "Approved",
  "Completed",
  "Cancelled",
]);

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const { status } = await searchParams;
  const initialStatus =
    typeof status === "string" && allowedStatuses.has(status)
      ? status
      : undefined;

  return (
    <AdminOnly>
      <BookingsList
        key={initialStatus ?? "all"}
        scope="all"
        initialStatus={initialStatus}
      />
    </AdminOnly>
  );
}
