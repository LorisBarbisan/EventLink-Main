import { useQuery } from "@tanstack/react-query";
import { Camera, Monitor } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { MobileAvailability } from "./MobileAvailability";

/**
 * Books on a phone browser: the two things worth having away from a desk —
 * capturing receipts and marking availability on the calendar. The rest of
 * Books stays on the computer, and the note at the top says so first.
 */
export function BooksMobile() {
  const { data: count } = useQuery<{ count: number }>({
    queryKey: ["/api/receipts/unattached/count"],
  });
  const waiting = count?.count ?? 0;

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2.5 text-sm text-muted-foreground">
        <Monitor className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        Capture receipts here, file them later. Open EventLink on a computer for your full books.
      </p>

      <Link href="/capture">
        <Button className="h-14 w-full text-base">
          <Camera className="mr-2 h-5 w-5" /> Capture a receipt
        </Button>
      </Link>
      {waiting > 0 && (
        <p className="text-center text-sm text-muted-foreground">
          {waiting} receipt{waiting === 1 ? "" : "s"} waiting to be filed
        </p>
      )}

      <MobileAvailability />
    </div>
  );
}
