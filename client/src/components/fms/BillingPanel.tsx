import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  CreditCard,
  Loader2,
  FileText,
  ExternalLink,
  ArrowRightLeft,
  Ban,
  Users,
  Calendar,
  BarChart2,
} from "lucide-react";
import { planName, planPrice, intervalLabel } from "@/lib/fms-plans";

interface SubStatus {
  subscribed: boolean;
  tier: "pro" | "teams" | null;
  interval: "month" | "year" | null;
  status: "trialing" | "active" | "past_due" | "canceled" | "incomplete" | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  pastDueSince: string | null;
}

interface StripeInvoice {
  id: string;
  date: number;
  amountPaid: number;
  currency: string;
  status: string | null;
  pdfUrl: string | null;
  hostedUrl: string | null;
}

function formatDate(iso: string | number | null | undefined): string {
  if (!iso) return "";
  const d = typeof iso === "number" ? new Date(iso * 1000) : new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

function formatAmount(amountPence: number, currency: string): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amountPence / 100);
}

export function BillingPanel() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);

  const { data: sub, isLoading } = useQuery<SubStatus>({
    queryKey: ["/api/subscription/status"],
    queryFn: () => apiRequest("/api/subscription/status"),
  });

  const { data: invoiceData } = useQuery<{ invoices: StripeInvoice[] }>({
    queryKey: ["/api/subscription/invoices"],
    queryFn: () => apiRequest("/api/subscription/invoices"),
    enabled: !!(sub?.subscribed || sub?.status === "past_due" || sub?.status === "canceled"),
  });

  const portalMutation = useMutation({
    mutationFn: (flow?: "payment_method_update" | "subscription_cancel") =>
      apiRequest("/api/subscription/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: flow ? JSON.stringify({ flow }) : undefined,
      }),
    onSuccess: (data: any) => {
      if (data?.url) window.location.href = data.url;
    },
    onError: () => toast({ title: "Could not open billing portal", variant: "destructive" }),
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("subscribed") === "true") {
      toast({
        title: `Welcome to EventLink ${planName(sub?.tier ?? null)}!`,
        description: "Your 14-day free trial has started.",
      });
      const url = new URL(window.location.href);
      url.searchParams.delete("subscribed");
      window.history.replaceState({}, "", url.toString());
    }
  }, [sub]);

  const openPortalFlow = (flow?: "payment_method_update" | "subscription_cancel") =>
    portalMutation.mutate(flow);
  const isPortalPending = portalMutation.isPending;

  const InvoiceHistory = () => {
    const invoices = invoiceData?.invoices ?? [];
    if (!invoices.length) return null;
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">Payment History</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="divide-y divide-border">
            {invoices.map((inv) => (
              <div key={inv.id} className="flex items-center gap-3 py-3 text-sm">
                <span className="w-28 shrink-0 text-muted-foreground">{formatDate(inv.date)}</span>
                <span className="flex-1 font-medium">
                  {formatAmount(inv.amountPaid, inv.currency)}
                </span>
                <span
                  className={`text-xs font-medium capitalize ${
                    inv.status === "paid"
                      ? "text-green-600"
                      : inv.status === "open"
                        ? "text-amber-600"
                        : "text-muted-foreground"
                  }`}
                >
                  {inv.status ?? "—"}
                </span>
                {(inv.pdfUrl || inv.hostedUrl) && (
                  <a
                    href={inv.pdfUrl ?? inv.hostedUrl ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-xs text-orange-500 hover:underline"
                  >
                    <FileText className="h-3 w-3" />
                    PDF
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="space-y-4 p-6">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-64" />
            <div className="flex gap-2 pt-2">
              <Skeleton className="h-9 w-36" />
              <Skeleton className="h-9 w-36" />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // NOT SUBSCRIBED
  if (!sub || (!sub.subscribed && sub.status !== "past_due" && sub.status !== "canceled")) {
    return (
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-orange-50 to-amber-50 p-8 text-center dark:from-orange-950/20 dark:to-amber-950/20">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-orange-100 dark:bg-orange-900/40">
            <CreditCard className="h-7 w-7 text-orange-500" />
          </div>
          <h3 className="text-lg font-semibold">No active subscription</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Start your 14-day free trial — no card required until the trial ends.
          </p>
          <Button
            onClick={() => setLocation("/fms-pricing")}
            className="mt-5 bg-orange-500 hover:bg-orange-600"
          >
            View Plans &amp; Start Free Trial
          </Button>
        </div>
      </Card>
    );
  }

  // PAST DUE
  if (sub.status === "past_due") {
    const graceDays = daysUntil(
      sub.pastDueSince
        ? new Date(new Date(sub.pastDueSince).getTime() + 14 * 24 * 60 * 60 * 1000).toISOString()
        : null
    );
    return (
      <div className="space-y-4">
        <Card className="overflow-hidden border-red-200 dark:border-red-800">
          <div className="bg-red-50 px-6 py-4 dark:bg-red-950/20">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              <span className="font-semibold text-red-700 dark:text-red-400">Payment failed</span>
              {graceDays !== null && graceDays > 0 && (
                <Badge className="ml-auto border-0 bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                  {graceDays} day{graceDays === 1 ? "" : "s"} of access remaining
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-red-600 dark:text-red-400">
              Your last payment could not be processed. Update your payment method to keep your
              subscription active.
            </p>
          </div>
          <CardContent className="p-6">
            <Button
              onClick={() => openPortalFlow("payment_method_update")}
              disabled={isPortalPending}
              className="bg-red-600 hover:bg-red-700"
            >
              {isPortalPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <CreditCard className="mr-2 h-4 w-4" />
              Update Payment Method
            </Button>
          </CardContent>
        </Card>
        <InvoiceHistory />
      </div>
    );
  }

  // CANCELED
  if (sub.status === "canceled") {
    return (
      <div className="space-y-4">
        <Card className="overflow-hidden">
          <div className="bg-muted/40 px-6 py-4">
            <div className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-muted-foreground" />
              <span className="font-semibold">Subscription cancelled</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Your access has ended. Resubscribe any time to regain full FMS access.
            </p>
          </div>
          <CardContent className="p-6">
            <Button
              onClick={() => setLocation("/fms-pricing")}
              className="bg-orange-500 hover:bg-orange-600"
            >
              Resubscribe
            </Button>
          </CardContent>
        </Card>
        <InvoiceHistory />
      </div>
    );
  }

  // TRIALING or ACTIVE
  const isTrialing = sub.status === "trialing";
  const trialDays = isTrialing ? daysUntil(sub.trialEndsAt) : null;

  return (
    <div className="space-y-4">
      {/* Plan overview card */}
      <Card className="overflow-hidden">
        <div className="flex items-start justify-between gap-4 bg-gradient-to-br from-slate-50 to-gray-50 px-6 py-5 dark:from-slate-900/40 dark:to-gray-900/40">
          <div>
            {isTrialing ? (
              <div className="flex items-center gap-2">
                <Badge className="border-0 bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300">
                  Free Trial
                </Badge>
                {trialDays !== null && (
                  <Badge className="border-0 bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                    {trialDays === 0
                      ? "Ends today"
                      : `${trialDays} day${trialDays === 1 ? "" : "s"} left`}
                  </Badge>
                )}
              </div>
            ) : sub.cancelAtPeriodEnd ? (
              <Badge className="border-0 bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                Cancels {formatDate(sub.currentPeriodEnd)}
              </Badge>
            ) : (
              <div className="flex items-center gap-1.5 text-sm text-green-600 dark:text-green-400">
                <CheckCircle2 className="h-4 w-4" />
                <span className="font-medium">Active</span>
              </div>
            )}
            <p className="mt-2 text-2xl font-bold tracking-tight">
              EventLink FMS {planName(sub.tier)}
            </p>
            <p className="text-sm text-muted-foreground">
              {planPrice(sub.tier, sub.interval)} {intervalLabel(sub.interval)}
            </p>
          </div>
        </div>

        <CardContent className="divide-y divide-border p-0">
          {/* Billing date row */}
          <div className="flex items-center justify-between px-6 py-4 text-sm">
            <span className="text-muted-foreground">
              {isTrialing
                ? "Trial ends"
                : sub.cancelAtPeriodEnd
                  ? "Access until"
                  : "Next billing date"}
            </span>
            <span className="font-medium">
              {isTrialing ? (
                formatDate(sub.trialEndsAt) || "—"
              ) : sub.currentPeriodEnd ? (
                formatDate(sub.currentPeriodEnd)
              ) : (
                <span className="italic text-muted-foreground">shown after first charge</span>
              )}
            </span>
          </div>

          {isTrialing && (
            <div className="flex items-center justify-between px-6 py-4 text-sm">
              <span className="text-muted-foreground">Charges after trial</span>
              <span className="font-medium">
                {planPrice(sub.tier, sub.interval)} {intervalLabel(sub.interval)}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Actions card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">
            Manage Subscription
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 pt-0 sm:grid-cols-2 lg:grid-cols-3">
          {/* Change plan → in-app pricing page */}
          <button
            onClick={() => setLocation("/fms-pricing")}
            className="flex items-center gap-3 rounded-lg border border-border bg-background p-4 text-left transition-colors hover:bg-muted/50"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-900/30">
              <ArrowRightLeft className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="text-sm font-medium">Change plan</p>
              <p className="text-xs text-muted-foreground">
                Upgrade, downgrade or switch billing cycle
              </p>
            </div>
          </button>

          {/* Payment method → Stripe portal (payment_method_update flow) */}
          <button
            onClick={() => openPortalFlow("payment_method_update")}
            disabled={isPortalPending}
            className="flex items-center gap-3 rounded-lg border border-border bg-background p-4 text-left transition-colors hover:bg-muted/50 disabled:opacity-50"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-50 dark:bg-orange-900/30">
              <CreditCard className="h-4 w-4 text-orange-500" />
            </div>
            <div>
              <p className="text-sm font-medium">Payment method</p>
              <p className="text-xs text-muted-foreground">Add or update your card details</p>
            </div>
          </button>

          {/* Cancel → in-app confirmation dialog first */}
          {!sub?.cancelAtPeriodEnd && (
            <button
              onClick={() => setCancelDialogOpen(true)}
              className="flex items-center gap-3 rounded-lg border border-border bg-background p-4 text-left transition-colors hover:bg-muted/50"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted">
                <Ban className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm font-medium">Cancel subscription</p>
                <p className="text-xs text-muted-foreground">Cancel at end of current period</p>
              </div>
            </button>
          )}
        </CardContent>
        {isPortalPending && (
          <div className="flex items-center gap-2 border-t border-border px-6 py-3 text-sm text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Opening billing portal…
          </div>
        )}
      </Card>

      <InvoiceHistory />

      {/* Cancel confirmation dialog */}
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl">We&apos;re sad to see you go</DialogTitle>
            <DialogDescription asChild>
              <div className="mt-2 space-y-4 text-sm text-foreground">
                <p className="text-muted-foreground">
                  Cancelling will end your access to EventLink FMS at the end of your current
                  billing period. Here&apos;s what you&apos;ll lose:
                </p>
                <ul className="space-y-2">
                  {[
                    { icon: Users, text: "Your crew roster and all saved contacts" },
                    { icon: Calendar, text: "Booking calendar, history and scheduling tools" },
                    { icon: BarChart2, text: "Analytics, IR35 records and payment history" },
                  ].map(({ icon: Icon, text }) => (
                    <li key={text} className="flex items-start gap-2">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" />
                      <span className="text-muted-foreground">{text}</span>
                    </li>
                  ))}
                </ul>
                <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                  Your data is kept for 90 days after cancellation — you can resubscribe any time to
                  pick up where you left off.
                </p>
              </div>
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setCancelDialogOpen(false)}>
              Keep my subscription
            </Button>
            <Button
              variant="destructive"
              disabled={isPortalPending}
              onClick={() => {
                setCancelDialogOpen(false);
                openPortalFlow("subscription_cancel");
              }}
            >
              {isPortalPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Continue cancelling
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
