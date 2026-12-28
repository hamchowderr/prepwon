import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/** Details that open beside the page, which stays as it is. `trigger` is the button that opens them, unless `open` is set from elsewhere; `footer` stays in view under them. */
export function SidePanel({
  trigger,
  title,
  footer,
  className,
  children,
  ...sheet
}: { trigger?: React.ReactNode; title: React.ReactNode; footer?: React.ReactNode; className?: string; children: React.ReactNode } & Pick<React.ComponentProps<typeof Sheet>, "open" | "defaultOpen" | "onOpenChange">) {
  return (
    <Sheet {...sheet}>
      {trigger && <SheetTrigger asChild>{trigger}</SheetTrigger>}
      <SheetContent aria-describedby={undefined} className="w-full gap-0 border-pw-line bg-pw-surface text-pw-ink sm:max-w-[34rem]">
        <SheetTitle className="border-b border-pw-line py-4 pr-12 pl-5 text-lg text-pw-ink">{title}</SheetTitle>
        <div className={cn("scrollbar-hide flex min-h-0 grow flex-col gap-4 overflow-y-auto p-5", className)}>{children}</div>
        {footer && <div className="flex flex-wrap items-center gap-2 border-t border-pw-line px-5 py-4">{footer}</div>}
      </SheetContent>
    </Sheet>
  );
}
