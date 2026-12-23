import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { initials } from "./nav";

/** A booked guest's picture: their own, else their business's site icon, else their initials. */
export function GuestAvatar({ bookingId, name, className }: { bookingId: string; name: string; className?: string }) {
  return (
    <Avatar size="lg" className={className}>
      <AvatarImage src={`/api/calls/${encodeURIComponent(bookingId)}/picture`} alt="" className="bg-[#fffefa] object-cover" />
      <AvatarFallback className={cn("bg-pw-hl text-xs font-bold text-pw-ink", className && "text-lg")}>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}
