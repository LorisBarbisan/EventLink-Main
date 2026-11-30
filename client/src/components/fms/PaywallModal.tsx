import { Lock, CheckCircle2 } from "lucide-react";
import { useLocation } from "wouter";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface PaywallModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  featureName: string;
}

const HIGHLIGHTS = [
  "Availability enquiry system — replace WhatsApp round-robins",
  "Brief templates — send job briefs and track acknowledgements",
  "Booking calendar, calendar sync, and Excel export",
];

export function PaywallModal({ open, onOpenChange, featureName }: PaywallModalProps) {
  const [, setLocation] = useLocation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[480px]">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100">
              <Lock className="h-5 w-5 text-amber-600" />
            </div>
            <DialogTitle className="text-lg leading-snug">Unlock {featureName}</DialogTitle>
          </div>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          <p className="text-sm text-muted-foreground">
            This feature is part of EventLink FMS, available to Pro and Teams subscribers.
          </p>

          <ul className="space-y-2">
            {HIGHLIGHTS.map((h) => (
              <li key={h} className="flex items-start gap-2 text-sm">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                <span>{h}</span>
              </li>
            ))}
          </ul>

          <p className="text-xs italic text-muted-foreground">
            14-day free trial. No commitment. Cancel anytime.
          </p>
        </div>

        <div className="mt-2 flex gap-3">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="flex-1">
            Maybe later
          </Button>
          <Button
            onClick={() => {
              onOpenChange(false);
              setLocation("/pricing");
            }}
            className="flex-1 bg-orange-500 text-white hover:bg-orange-600"
          >
            Start Free Trial
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
