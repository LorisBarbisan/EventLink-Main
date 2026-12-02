import { useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  CreditCard,
  Loader2,
  FileText,
  ExternalLink,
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
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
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
    mutationFn: () => apiRequest("/api/subscription/portal", { method: "POST" }),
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

  const ManageButton = ({ label = "Manage Subscription" }: { label?: string }) => (
    <Button
      onClick={() => portalMutation.mutate()}
      disabled={portalMutation.isPending}
      variant="outline"
    >
      {portalMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
      {label}
    </Button>
  );

  const InvoiceHistory = () => {
    const invoices = invoiceData?.invoices ?? [];
    if (!invoices.length) return null;
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Payment History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 pt-0">
          {invoices.map((inv) => (
            <div key={inv.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">{formatDate(inv.date)}</span>
              <span className="font-medium">{formatAmount(inv.amountPaid, inv.currency)}</span>
              <span
                className={
                  inv.status === "paid"
                    ? "text-green-600"
                    : inv.status === "open"
                      ? "text-amber-600"
                      : "text-muted-foreground"
                }
              >
                {inv.status ?? "—"}
              </span>
              {(inv.pdfUrl || inv.hostedUrl) && (
                <a
                  href={inv.pdfUrl ?? inv.hostedUrl ?? "#"}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto flex items-center gap-1 text-xs text-orange-500 hover:underline"
                >
                  <FileText className="h-3 w-3" />
                  PDF
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    );
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="space-y-3 p-6">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-72" />
          <Skeleton className="h-9 w-40" />
        </CardContent>
      </Card>
    );
  }

  // NOT SUBSCRIBED
  if (!sub || (!sub.subscribed && sub.status !== "past_due" && sub.status !== "canceled")) {
    return (
      <Card>
        <CardContent className="space-y-4 p-6 text-center">
          <CreditCard className="mx-auto h-12 w-12 text-muted-foreground" />
          <div>
            <p className="text-lg font-semibold">
              You&apos;re not currently subscribed to EventLink FMS
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Start your 14-day free trial to unlock all crew management features.
            </p>
          </div>
          <Button
            onClick={() => setLocation("/fms-pricing")}
            className="bg-orange-500 hover:bg-orange-600"
          >
            Start Free Trial
          </Button>
        </CardContent>
      </Card>
    );
  }

  // TRIALING
  if (sub.status === "trialing") {
    const trialDays = daysUntil(sub.trialEndsAt);
    const daysLabel =
      trialDays === null
        ? ""
        : trialDays === 0
          ? "ends today"
          : `${trialDays} day${trialDays === 1 ? "" : "s"} left`;
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              <Badge className="border-0 bg-green-100 text-green-700">Free Trial Active</Badge>
              {trialDays !== null && (
                <Badge className="border-0 bg-blue-100 text-blue-700">{daysLabel}</Badge>
              )}
            </div>
            <div>
              <p className="font-semibold">
                {planName(sub.tier)} trial — ends {formatDate(sub.trialEndsAt)}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                After this date your card will be charged {planPrice(sub.tier, sub.interval)}{" "}
                {intervalLabel(sub.interval)}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <ManageButton />
              <Button
                variant="outline"
                size="sm"
                onClick={() => portalMutation.mutate()}
                disabled={portalMutation.isPending}
              >
                Change plan
              </Button>
            </div>
          </CardContent>
        </Card>
        <InvoiceHistory />
      </div>
    );
  }

  // ACTIVE
  if (sub.status === "active") {
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex flex-wrap items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              <Badge className="border-0 bg-green-100 text-green-700">
                {planName(sub.tier)} — {planPrice(sub.tier, sub.interval)}{" "}
                {intervalLabel(sub.interval)}
              </Badge>
              {sub.cancelAtPeriodEnd && (
                <Badge className="border-0 bg-amber-100 text-amber-700">
                  Cancels {formatDate(sub.currentPeriodEnd)}
                </Badge>
              )}
            </div>
            {sub.cancelAtPeriodEnd ? (
              <p className="text-sm text-muted-foreground">
                Your subscription will not renew. You have full access until{" "}
                {formatDate(sub.currentPeriodEnd)}.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Next billing date:{" "}
                {sub.currentPeriodEnd ? (
                  <strong>{formatDate(sub.currentPeriodEnd)}</strong>
                ) : (
                  <span className="italic">shown after next billing event</span>
                )}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <ManageButton />
              <Button
                variant="outline"
                size="sm"
                onClick={() => portalMutation.mutate()}
                disabled={portalMutation.isPending}
              >
                Change plan
              </Button>
            </div>
          </CardContent>
        </Card>
        <InvoiceHistory />
      </div>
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
        <Card className="border-red-200">
          <CardContent className="space-y-4 p-6">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              <Badge className="border-0 bg-red-100 text-red-700">Payment Failed</Badge>
              {graceDays !== null && graceDays > 0 && (
                <Badge className="border-0 bg-amber-100 text-amber-700">
                  Access ends in {graceDays} day{graceDays === 1 ? "" : "s"}
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Your last payment failed. Please update your payment method to maintain access.
              {graceDays !== null && graceDays > 0 && (
                <>
                  {" "}
                  You still have{" "}
                  <strong>
                    {graceDays} day{graceDays === 1 ? "" : "s"}
                  </strong>{" "}
                  of access while we retry.
                </>
              )}
            </p>
            <Button
              onClick={() => portalMutation.mutate()}
              disabled={portalMutation.isPending}
              className="bg-red-600 hover:bg-red-700"
            >
              {portalMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Update Payment Method
            </Button>
          </CardContent>
        </Card>
        <InvoiceHistory />
      </div>
    );
  }

  // CANCELED
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex items-center gap-2">
            <XCircle className="h-5 w-5 text-gray-400" />
            <Badge variant="secondary">Subscription Cancelled</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Your subscription has ended. Resubscribe to regain FMS access.
          </p>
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
