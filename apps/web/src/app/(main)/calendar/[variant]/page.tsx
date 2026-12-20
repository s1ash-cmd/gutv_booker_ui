import { notFound, permanentRedirect } from "next/navigation";
import { CalendarTimeline } from "@/components/calendar/CalendarTimeline";

export function generateStaticParams() {
  return ["new", "1"].map((variant) => ({ variant }));
}

export default async function CalendarVariantPage({
  params,
}: {
  params: Promise<{ variant: string }>;
}) {
  const { variant } = await params;
  if (variant === "1") permanentRedirect("/calendar/new");
  if (variant !== "new") notFound();
  return <CalendarTimeline />;
}
