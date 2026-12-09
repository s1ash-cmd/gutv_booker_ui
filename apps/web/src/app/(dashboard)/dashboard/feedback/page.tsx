import { AdminOnly } from "@/components/AdminOnly";
import { AdminFeedback } from "@/components/feedback/AdminFeedback";

export default function AdminFeedbackPage() {
  return (
    <AdminOnly>
      <AdminFeedback />
    </AdminOnly>
  );
}
