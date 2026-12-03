import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { BusinessDetailsCard } from "@/components/BusinessDetailsCard";
import { VatSchemeSettings } from "@/components/VatReturnCard";

/**
 * My Business: everything that sets the business up, in one place.
 *   1. Business details — who you are on every invoice (and VAT registration)
 *   2. Tax settings     — VAT scheme and quarters, and the tax-estimate inputs
 *   3. Invoice template — bank details, numbering, terms, logo, footer
 *
 * All three write the same billing profile (PUT /api/billing-profile), each
 * sending only its own fields, so every field is edited in exactly one place.
 */

const PANELS = [
  { id: "business-details", label: "Business details" },
  { id: "tax-settings", label: "Tax settings" },
  { id: "invoice-template", label: "Invoice template" },
] as const;

export function MyBusinessSection({ taxSettings }: { taxSettings: ReactNode }) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">My Business</h1>
        <p className="text-sm text-muted-foreground">
          Set your business up once. Your invoices, VAT figures and tax estimate all use these
          details.
        </p>
        <nav aria-label="On this page" className="mt-3 flex flex-wrap gap-2">
          {PANELS.map((p) => (
            <a
              key={p.id}
              href={`#${p.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(p.id)?.scrollIntoView({ behavior: "smooth" });
              }}
              className="rounded-lg border bg-background px-3 py-1.5 text-sm font-medium shadow-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {p.label}
            </a>
          ))}
        </nav>
      </div>

      <section id="business-details" aria-label="Business details" className="scroll-mt-4">
        <BusinessDetailsCard variant="page" />
      </section>

      <section id="tax-settings" aria-label="Tax settings" className="scroll-mt-4 space-y-4">
        <VatSchemeSettings />
        {taxSettings}
      </section>

      <section id="invoice-template" aria-label="Invoice template" className="scroll-mt-4">
        <InvoiceTemplatePanel />
      </section>
    </div>
  );
}

interface TemplateProfile {
  logo_url: string | null;
  bank_account_name: string | null;
  bank_sort_code: string | null;
  bank_account_number: string | null;
  bank_iban: string | null;
  payment_terms_days: number;
  invoice_prefix: string;
  invoice_footer_note: string | null;
}

const EMPTY_TEMPLATE = {
  logo_url: "",
  bank_account_name: "",
  bank_sort_code: "",
  bank_account_number: "",
  bank_iban: "",
  payment_terms_days: "30",
  invoice_prefix: "INV",
  invoice_footer_note: "",
};
type TemplateForm = typeof EMPTY_TEMPLATE;

function toTemplateForm(p: TemplateProfile | null | undefined): TemplateForm {
  if (!p) return EMPTY_TEMPLATE;
  return {
    logo_url: p.logo_url ?? "",
    bank_account_name: p.bank_account_name ?? "",
    bank_sort_code: p.bank_sort_code ?? "",
    bank_account_number: p.bank_account_number ?? "",
    bank_iban: p.bank_iban ?? "",
    payment_terms_days: String(p.payment_terms_days ?? 30),
    invoice_prefix: p.invoice_prefix ?? "INV",
    invoice_footer_note: p.invoice_footer_note ?? "",
  };
}

/**
 * What only invoices need: how to pay you, how invoices are numbered, when
 * they're due, and how they look. Identity and address live in Business
 * details; this panel sends only its own fields.
 */
function InvoiceTemplatePanel() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: profile, isLoading } = useQuery<TemplateProfile | null>({
    queryKey: ["/api/billing-profile"],
    queryFn: () => apiRequest("/api/billing-profile"),
  });
  const [form, setForm] = useState<TemplateForm>(EMPTY_TEMPLATE);
  const [logoUploading, setLogoUploading] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isLoading) setForm(toTemplateForm(profile));
  }, [profile, isLoading]);

  const set = (k: keyof TemplateForm, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: () =>
      apiRequest("/api/billing-profile", {
        method: "PUT",
        body: JSON.stringify({
          bank_account_name: form.bank_account_name.trim() || null,
          bank_sort_code: form.bank_sort_code.trim() || null,
          bank_account_number: form.bank_account_number.trim() || null,
          bank_iban: form.bank_iban.trim() || null,
          payment_terms_days: parseInt(form.payment_terms_days, 10) || 30,
          invoice_prefix: form.invoice_prefix.trim() || "INV",
          invoice_footer_note: form.invoice_footer_note.trim() || null,
          logo_url: form.logo_url || null,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/billing-profile"] });
      toast({ title: "Invoice template saved" });
    },
    onError: (err: unknown) =>
      toast({
        title: "Couldn't save the invoice template",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      }),
  });

  const uploadLogo = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      toast({ title: "Logo must be under 2 MB", variant: "destructive" });
      return;
    }
    setLogoUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const token = localStorage.getItem("auth_token");
      const res = await fetch("/api/billing-profile/logo", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ fileData: base64, contentType: file.type }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      set("logo_url", data.logo_url);
      queryClient.invalidateQueries({ queryKey: ["/api/billing-profile"] });
      toast({ title: "Logo uploaded" });
    } catch {
      toast({ title: "Logo upload failed", variant: "destructive" });
    } finally {
      setLogoUploading(false);
    }
  };

  return (
    <Card className="overflow-hidden">
      <div className="border-l-4 border-slate-500 bg-slate-50/50 px-5 py-3 dark:bg-slate-900/40">
        <h2 data-help="books.invoices.settings" className="font-semibold">
          Invoice template
        </h2>
        <p className="text-xs text-muted-foreground">
          How clients pay you, how invoices are numbered, and how they look. Changes apply to new
          invoices.
        </p>
      </div>
      <CardContent className="py-4">
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <fieldset className="space-y-3">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Bank details
            </legend>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-account-name">Account name</Label>
              <Input
                id="tpl-account-name"
                value={form.bank_account_name}
                onChange={(e) => set("bank_account_name", e.target.value)}
                placeholder="Jane Smith"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tpl-sort-code">Sort code</Label>
                <Input
                  id="tpl-sort-code"
                  value={form.bank_sort_code}
                  onChange={(e) => set("bank_sort_code", e.target.value)}
                  placeholder="12-34-56"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tpl-account-number">Account number</Label>
                <Input
                  id="tpl-account-number"
                  value={form.bank_account_number}
                  onChange={(e) => set("bank_account_number", e.target.value)}
                  placeholder="12345678"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-iban">IBAN (international)</Label>
              <Input
                id="tpl-iban"
                value={form.bank_iban}
                onChange={(e) => set("bank_iban", e.target.value)}
                placeholder="GB29 NWBK 6016 1331 9268 19"
              />
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Numbering and terms
            </legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tpl-prefix">Invoice prefix</Label>
                <Input
                  id="tpl-prefix"
                  value={form.invoice_prefix}
                  onChange={(e) => set("invoice_prefix", e.target.value)}
                  placeholder="INV"
                  maxLength={8}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tpl-terms">Payment terms (days)</Label>
                <Input
                  id="tpl-terms"
                  type="number"
                  min={0}
                  max={365}
                  value={form.payment_terms_days}
                  onChange={(e) => set("payment_terms_days", e.target.value)}
                />
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Look
            </legend>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-logo">Logo</Label>
              <input
                id="tpl-logo"
                ref={logoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadLogo(file);
                  e.target.value = "";
                }}
              />
              {form.logo_url ? (
                <div className="flex items-center gap-3">
                  <img
                    src={
                      form.logo_url.startsWith("http")
                        ? form.logo_url
                        : `/api/billing-profile/logo?t=${Date.now()}`
                    }
                    alt="Your invoice logo"
                    className="max-h-12 rounded border border-border object-contain"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={logoUploading}
                    onClick={() => logoInputRef.current?.click()}
                  >
                    Replace
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => set("logo_url", "")}
                  >
                    Remove
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={logoUploading}
                  onClick={() => logoInputRef.current?.click()}
                >
                  {logoUploading ? "Uploading…" : "Upload logo"}
                </Button>
              )}
              <p className="text-xs text-muted-foreground">
                Optional. JPEG, PNG or WebP, max 2 MB. Appears at the top of your invoices. A
                removed logo goes when you save.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-footer">Footer note</Label>
              <Textarea
                id="tpl-footer"
                value={form.invoice_footer_note}
                onChange={(e) => set("invoice_footer_note", e.target.value)}
                placeholder="e.g. Please quote the invoice number on your bank transfer."
                rows={2}
              />
            </div>
          </fieldset>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setForm(toTemplateForm(profile))}
              disabled={save.isPending}
            >
              Undo changes
            </Button>
            <Button type="submit" disabled={save.isPending || isLoading}>
              {save.isPending ? "Saving…" : "Save invoice template"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
