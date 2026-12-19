import { cn } from "@/lib/utils";

export function BrandLogo({ className }: { className?: string }) {
  return (
    <div className={cn("relative h-8 w-8 shrink-0", className)}>
      {/* biome-ignore lint/performance/noImgElement: Static vector brand logo served directly from public/. */}
      <img
        src="/favicon-dark.svg"
        alt="GUtv booker"
        className="h-full w-full object-contain dark:hidden"
      />
      {/* biome-ignore lint/performance/noImgElement: Static vector brand logo served directly from public/. */}
      <img
        src="/favicon-light.svg"
        alt="GUtv booker"
        className="hidden h-full w-full object-contain dark:block"
      />
    </div>
  );
}
