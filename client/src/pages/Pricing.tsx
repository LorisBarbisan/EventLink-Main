import { useState } from "react";
import { useLocation } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { CheckCircle2, Loader2, ArrowRight } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { FMS_PLANS, monthsSavedYearly, type BillingInterval, type FmsTier } from "@/lib/fms-plans";

const PRO_FEATURES = [
  "Availability enquiry system",
  "Brief templates and delivery",
  "Booking calendar",
  "Google Calendar and Outlook sync",
  "Excel and CSV export",
  "IR35 guidance (coming soon)",
];

const TEAMS_FEATURES = [
  "Everything in Pro",
  "Up to 10 team members",
  "Shared crew pool",
  "Team availability calendar",
];

const FAQ = [
  {
    q: "Can I cancel anytime?",
    a: "Yes. Cancel before your trial ends and you won't be charged.",
  },
  {
    q: "What payment methods do you accept?",
    a: "All major credit and debit cards via Stripe.",
  },
  {
    q: "What happens after the free trial?",
    a: "Your card is charged automatically at the end of 14 days.",
  },
  {
    q: "Is my team's data secure?",
    a: "Yes. EventLink uses bank-grade encryption via Stripe.",
  },
  {
    q: "Do freelancers need to subscribe?",
    a: "No. Freelancers always use EventLink for free.",
  },
  {
    q: "Can I switch between monthly and yearly?",
    a: "Yes. Change your billing period at any time from Manage Subscription in My Company.",
  },
];

export default function Pricing() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { user } = useAuth();

  const [billingInterval, setBillingInterval] = useState<BillingInterval>("month");

  const checkoutMutation = useMutation({
    mutationFn: (vars: { tier: FmsTier; interval: BillingInterval }) =>
      apiRequest("/api/subscription/checkout", {
        method: "POST",
        body: JSON.stringify(vars),
      }),
    onSuccess: (data: any) => {
      if (data?.url) window.location.href = data.url;
    },
    onError: () => toast({ title: "Could not start checkout", variant: "destructive" }),
  });

  const handleCta = (tier: FmsTier) => {
    if (!user) {
      setLocation(`/auth?redirect=/pricing`);
      return;
    }
    checkoutMutation.mutate({ tier, interval: billingInterval });
  };

  const perLabel = billingInterval === "year" ? "/year" : "/month";
  const proSaving = monthsSavedYearly("pro");

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <button onClick={() => setLocation("/")} className="text-xl font-bold text-[#1E3A5F]">
            EventLink
          </button>
          <div className="flex items-center gap-3">
            {user ? (
              <Button variant="outline" size="sm" onClick={() => setLocation("/dashboard")}>
                Dashboard
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => setLocation("/auth")}>
                Sign In
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-16">
        {/* Hero */}
        <div className="mb-14 text-center">
          <h1 className="mb-4 text-4xl font-bold text-[#1E3A5F]">Unlock the EventLink FMS</h1>
          <p className="mx-auto max-w-xl text-lg text-muted-foreground">
            The complete crew management system for UK event professionals.
          </p>
          <p className="mt-3 text-sm font-medium text-orange-600">
            14-day free trial — no commitment, cancel anytime.
          </p>
        </div>

        {/* Billing period */}
        <div className="mb-10 flex justify-center">
          <div
            role="radiogroup"
            aria-label="Billing period"
            className="inline-flex items-center gap-1 rounded-xl border bg-white p-1 shadow-sm"
          >
            <button
              type="button"
              role="radio"
              aria-checked={billingInterval === "month"}
              onClick={() => setBillingInterval("month")}
              className={`rounded-lg px-5 py-2 text-sm font-medium transition-colors ${
                billingInterval === "month"
                  ? "bg-orange-500 text-white shadow-sm"
                  : "text-[#1E3A5F] hover:bg-orange-50"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={billingInterval === "year"}
              onClick={() => setBillingInterval("year")}
              className={`flex items-center gap-2 rounded-lg px-5 py-2 text-sm font-medium transition-colors ${
                billingInterval === "year"
                  ? "bg-orange-500 text-white shadow-sm"
                  : "text-[#1E3A5F] hover:bg-orange-50"
              }`}
            >
              Yearly
              {proSaving > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    billingInterval === "year"
                      ? "bg-white/20 text-white"
                      : "bg-green-100 text-green-700"
                  }`}
                >
                  {proSaving} months free
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Pricing Cards */}
        <div className="mb-16 grid gap-8 md:grid-cols-2">
          {/* Pro Card */}
          <div className="flex flex-col rounded-2xl border-2 border-orange-500 bg-white p-8 shadow-sm">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-bold text-[#1E3A5F]">Pro</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Up to 3 users · 14-day free trial
                </p>
              </div>
              <Badge className="shrink-0 border-0 bg-orange-100 text-orange-700">
                Most Popular
              </Badge>
            </div>
            <div className="mb-6">
              <span className="text-4xl font-bold">
                {FMS_PLANS.pro.price[billingInterval].display}
              </span>
              <span className="text-muted-foreground">{perLabel}</span>
              {billingInterval === "year" && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {FMS_PLANS.pro.price.month.display} per month, billed yearly
                </p>
              )}
            </div>
            <ul className="mb-8 flex-1 space-y-3">
              {PRO_FEATURES.map((f) => (
                <li key={f} className="flex items-center gap-2 text-sm">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-orange-500" />
                  {f}
                </li>
              ))}
            </ul>
            <Button
              size="lg"
              className="w-full gap-2 bg-orange-500 text-white hover:bg-orange-600"
              onClick={() => handleCta("pro")}
              disabled={checkoutMutation.isPending}
            >
              {checkoutMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  Start Free Trial
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </div>

          {/* Teams Card */}
          <div className="flex flex-col rounded-2xl border border-[#1E3A5F] bg-white p-8 shadow-sm">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-bold text-[#1E3A5F]">Teams</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Up to 10 users · 14-day free trial
                </p>
              </div>
              <Badge className="shrink-0 border-0 bg-[#1E3A5F]/10 text-[#1E3A5F]">
                For growing teams
              </Badge>
            </div>
            <div className="mb-6">
              <span className="text-4xl font-bold">
                {FMS_PLANS.teams.price[billingInterval].display}
              </span>
              <span className="text-muted-foreground">{perLabel}</span>
              {billingInterval === "year" && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {FMS_PLANS.teams.price.month.display} per month, billed yearly
                </p>
              )}
            </div>
            <ul className="mb-8 flex-1 space-y-3">
              {TEAMS_FEATURES.map((f) => (
                <li key={f} className="flex items-center gap-2 text-sm">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1E3A5F]" />
                  {f}
                </li>
              ))}
            </ul>
            <Button
              size="lg"
              className="w-full gap-2 bg-[#1E3A5F] text-white hover:bg-[#16304f]"
              onClick={() => handleCta("teams")}
              disabled={checkoutMutation.isPending}
            >
              {checkoutMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  Start Free Trial
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Sign in nudge */}
        <p className="mb-12 text-center text-sm text-muted-foreground">
          Already subscribed?{" "}
          <button
            onClick={() => setLocation("/auth")}
            className="font-medium text-orange-600 hover:underline"
          >
            Sign in to access your dashboard.
          </button>
        </p>

        {/* FAQ */}
        <div className="mx-auto max-w-2xl">
          <h2 className="mb-8 text-center text-2xl font-bold text-[#1E3A5F]">
            Frequently Asked Questions
          </h2>
          <Accordion type="single" collapsible className="space-y-2">
            {FAQ.map((item, i) => (
              <AccordionItem key={i} value={`faq-${i}`} className="rounded-lg border bg-white px-4">
                <AccordionTrigger className="text-left text-sm font-medium">
                  {item.q}
                </AccordionTrigger>
                <AccordionContent className="text-sm text-muted-foreground">
                  {item.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </main>
    </div>
  );
}
