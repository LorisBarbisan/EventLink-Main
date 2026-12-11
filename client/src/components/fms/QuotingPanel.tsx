/* eslint-disable jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions, jsx-a11y/label-has-associated-control */
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { format } from "date-fns";
import {
  Plus,
  Trash2,
  Send,
  FileText,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Pencil,
  Save,
  Building2,
  Calendar,
  MapPin,
  Mail,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

// ── Types ──────────────────────────────────────────────────────────────────

interface LineItem {
  id?: number;
  description: string;
  quantity: number;
  unitPrice: number; // pence
  total: number;
  sortOrder: number;
}

interface Quote {
  id: number;
  quoteNumber: string;
  clientName: string;
  clientEmail: string | null;
  clientCompany: string | null;
  clientAddress: string | null;
  eventName: string;
  eventDate: string | null;
  venueAddress: string | null;
  status: "draft" | "sent" | "accepted" | "declined" | "expired";
  validUntil: string | null;
  currency: string;
  subtotal: number;
  vatRate: number;
  vatAmount: number;
  total: number;
  discount: number | null;
  notes: string | null;
  terms: string | null;
  sentAt: string | null;
  acceptedAt: string | null;
  acceptedByName: string | null;
  bookingId: number | null;
  createdAt: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────

const fmt = (pence: number | null | undefined) => `£${((pence ?? 0) / 100).toFixed(2)}`;

const parsePounds = (v: string) => Math.round(parseFloat(v || "0") * 100);

const STATUS_STYLES: Record<Quote["status"], string> = {
  draft: "bg-gray-100 text-gray-600",
  sent: "bg-blue-100 text-blue-700",
  accepted: "bg-green-100 text-green-700",
  declined: "bg-red-100 text-red-600",
  expired: "bg-amber-100 text-amber-700",
};

const DEFAULT_TERMS = `Payment is due within 30 days of invoice date.
This quote is valid for 30 days from the date issued.
All prices are exclusive of VAT unless stated otherwise.`;

// ── Line Item Editor ───────────────────────────────────────────────────────

function LineEditor({
  lines,
  onChange,
}: {
  lines: LineItem[];
  onChange: (lines: LineItem[]) => void;
}) {
  const addLine = () =>
    onChange([
      ...lines,
      { description: "", quantity: 1, unitPrice: 0, total: 0, sortOrder: lines.length },
    ]);

  const updateLine = (i: number, field: keyof LineItem, raw: string) => {
    const updated = lines.map((l, idx) => {
      if (idx !== i) return l;
      const val = field === "description" ? raw : parsePounds(raw);
      const next = { ...l, [field]: field === "quantity" ? parseInt(raw || "1") : val };
      if (field === "quantity" || field === "unitPrice") {
        next.total = next.quantity * next.unitPrice;
      }
      return next;
    });
    onChange(updated);
  };

  const removeLine = (i: number) => onChange(lines.filter((_, idx) => idx !== i));

  return (
    <div className="space-y-2">
      {lines.map((line, i) => (
        <div key={i} className="grid grid-cols-12 items-center gap-1">
          <input
            className="col-span-6 min-h-[44px] rounded border px-2 py-1 text-sm"
            placeholder="Description"
            value={line.description}
            onChange={(e) => updateLine(i, "description", e.target.value)}
          />
          <input
            className="col-span-2 min-h-[44px] rounded border px-2 py-1 text-right text-sm"
            placeholder="Qty"
            type="number"
            min={1}
            value={line.quantity}
            onChange={(e) => updateLine(i, "quantity", e.target.value)}
          />
          <input
            className="col-span-2 min-h-[44px] rounded border px-2 py-1 text-right text-sm"
            placeholder="£/unit"
            value={line.unitPrice > 0 ? (line.unitPrice / 100).toFixed(2) : ""}
            onChange={(e) => updateLine(i, "unitPrice", e.target.value)}
          />
          <div className="col-span-1 text-right text-sm font-medium text-gray-600">
            {fmt(line.total)}
          </div>
          <button
            onClick={() => removeLine(i)}
            className="col-span-1 flex justify-center text-red-400 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      <button
        onClick={addLine}
        className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800"
      >
        <Plus className="h-4 w-4" /> Add line
      </button>
    </div>
  );
}

// ── Quote Form ─────────────────────────────────────────────────────────────

interface QuoteFormData {
  clientName: string;
  clientEmail: string;
  clientCompany: string;
  clientAddress: string;
  eventName: string;
  eventDate: string;
  venueAddress: string;
  validUntil: string;
  vatRate: number;
  discount: string; // pounds string
  notes: string;
  terms: string;
  lines: LineItem[];
}

const emptyForm = (): QuoteFormData => ({
  clientName: "",
  clientEmail: "",
  clientCompany: "",
  clientAddress: "",
  eventName: "",
  eventDate: "",
  venueAddress: "",
  validUntil: "",
  vatRate: 20,
  discount: "",
  notes: "",
  terms: DEFAULT_TERMS,
  lines: [{ description: "", quantity: 1, unitPrice: 0, total: 0, sortOrder: 0 }],
});

function quoteToForm(q: Quote, lines: LineItem[]): QuoteFormData {
  return {
    clientName: q.clientName,
    clientEmail: q.clientEmail ?? "",
    clientCompany: q.clientCompany ?? "",
    clientAddress: q.clientAddress ?? "",
    eventName: q.eventName,
    eventDate: q.eventDate ?? "",
    venueAddress: q.venueAddress ?? "",
    validUntil: q.validUntil ?? "",
    vatRate: q.vatRate,
    discount: q.discount ? (q.discount / 100).toFixed(2) : "",
    notes: q.notes ?? "",
    terms: q.terms ?? DEFAULT_TERMS,
    lines,
  };
}

function totalsFromForm(form: QuoteFormData) {
  const subtotal = form.lines.reduce((s, l) => s + l.total, 0) - parsePounds(form.discount);
  const vatAmount = Math.round((subtotal * form.vatRate) / 100);
  return { subtotal, vatAmount, total: subtotal + vatAmount };
}

// ── Quote Row ──────────────────────────────────────────────────────────────

function QuoteRow({
  quote,
  onEdit,
  onSend,
  onConvert,
  onDelete,
}: {
  quote: Quote;
  onEdit: () => void;
  onSend: () => void;
  onConvert: () => void;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { data: detail } = useQuery<{ quote: Quote; lines: LineItem[] }>({
    queryKey: ["/api/fms/quotes", quote.id, "detail"],
    queryFn: () => apiRequest(`/api/fms/quotes/${quote.id}`),
    enabled: expanded,
    staleTime: 30000,
  });

  const lines = detail?.lines ?? [];

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
      {/* Header row — click anywhere to expand */}
      <div
        className="flex cursor-pointer items-center gap-3 p-3 transition-colors hover:bg-gray-50"
        onClick={() => setExpanded(!expanded)}
      >
        <FileText className="h-5 w-5 flex-shrink-0 text-gray-400" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-gray-900">{quote.quoteNumber}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[quote.status]}`}
            >
              {quote.status}
            </span>
          </div>
          <p className="truncate text-sm text-gray-500">
            {quote.clientName}
            {quote.clientCompany && ` · ${quote.clientCompany}`}
            {" · "}
            {quote.eventName}
          </p>
          <p className="text-xs text-gray-400">
            {fmt(quote.total)} ·{" "}
            {quote.createdAt && format(new Date(quote.createdAt), "d MMM yyyy")}
          </p>
        </div>
        <div className="flex flex-shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {quote.status === "draft" && (
            <>
              <button
                onClick={onEdit}
                title="Edit"
                className="rounded p-1.5 text-gray-400 hover:text-blue-600"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                onClick={onSend}
                title="Mark as sent"
                className="rounded p-1.5 text-gray-400 hover:text-blue-600"
              >
                <Send className="h-4 w-4" />
              </button>
            </>
          )}
          {quote.status === "accepted" && (
            <button
              onClick={onConvert}
              className="flex items-center gap-1 rounded bg-green-600 px-2 py-1 text-xs text-white hover:bg-green-700"
            >
              <ArrowRight className="h-3 w-3" /> Invoice
            </button>
          )}
          <button
            onClick={onDelete}
            title="Delete"
            className="rounded p-1.5 text-gray-400 hover:text-red-500"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            onClick={() => setExpanded(!expanded)}
            className="rounded p-1.5 text-gray-400 hover:text-gray-700"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div className="space-y-4 border-t border-gray-100 bg-gray-50 p-4">
          {/* Client + Event info */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Client
              </h4>
              <p className="text-sm font-medium text-gray-900">{quote.clientName}</p>
              {quote.clientCompany && (
                <p className="flex items-center gap-1 text-sm text-gray-600">
                  <Building2 className="h-3 w-3" />
                  {quote.clientCompany}
                </p>
              )}
              {quote.clientEmail && (
                <p className="flex items-center gap-1 text-sm text-gray-600">
                  <Mail className="h-3 w-3" />
                  {quote.clientEmail}
                </p>
              )}
              {quote.clientAddress && (
                <p className="flex items-start gap-1 text-sm text-gray-500">
                  <MapPin className="mt-0.5 h-3 w-3 flex-shrink-0" />
                  {quote.clientAddress}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Event</h4>
              <p className="text-sm font-medium text-gray-900">{quote.eventName}</p>
              {quote.eventDate && (
                <p className="flex items-center gap-1 text-sm text-gray-600">
                  <Calendar className="h-3 w-3" />
                  {format(new Date(quote.eventDate), "d MMMM yyyy")}
                </p>
              )}
              {quote.venueAddress && (
                <p className="flex items-start gap-1 text-sm text-gray-500">
                  <MapPin className="mt-0.5 h-3 w-3 flex-shrink-0" />
                  {quote.venueAddress}
                </p>
              )}
              {quote.validUntil && (
                <p className="text-xs text-amber-600">
                  Valid until: {format(new Date(quote.validUntil), "d MMM yyyy")}
                </p>
              )}
            </div>
          </div>

          {/* Line items */}
          {lines.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Line Items
              </h4>
              <div className="overflow-hidden rounded border border-gray-200 bg-white">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50">
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">
                        Description
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">
                        Qty
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">
                        Unit
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l, i) => (
                      <tr key={i} className="border-b border-gray-100 last:border-0">
                        <td className="px-3 py-2 text-gray-800">{l.description}</td>
                        <td className="px-3 py-2 text-right text-gray-600">{l.quantity}</td>
                        <td className="px-3 py-2 text-right text-gray-600">{fmt(l.unitPrice)}</td>
                        <td className="px-3 py-2 text-right font-medium text-gray-900">
                          {fmt(l.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="space-y-0.5 border-t border-gray-200 bg-gray-50 px-3 py-2 text-right text-sm">
                  <div className="text-gray-500">
                    Subtotal:{" "}
                    <span className="font-medium text-gray-800">{fmt(quote.subtotal)}</span>
                  </div>
                  {quote.discount ? (
                    <div className="text-gray-500">
                      Discount:{" "}
                      <span className="font-medium text-gray-800">-{fmt(quote.discount)}</span>
                    </div>
                  ) : null}
                  <div className="text-gray-500">
                    VAT ({quote.vatRate}%):{" "}
                    <span className="font-medium text-gray-800">{fmt(quote.vatAmount)}</span>
                  </div>
                  <div className="text-base font-bold text-gray-900">Total: {fmt(quote.total)}</div>
                </div>
              </div>
            </div>
          )}

          {/* Notes / Terms */}
          {(quote.notes || quote.terms) && (
            <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              {quote.notes && (
                <div>
                  <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Notes
                  </h4>
                  <p className="whitespace-pre-line text-gray-600">{quote.notes}</p>
                </div>
              )}
              {quote.terms && (
                <div>
                  <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Terms
                  </h4>
                  <p className="whitespace-pre-line text-gray-600">{quote.terms}</p>
                </div>
              )}
            </div>
          )}

          {/* Acceptance info */}
          {quote.status === "accepted" && quote.acceptedAt && (
            <div className="rounded border border-green-200 bg-green-50 p-2 text-sm text-green-800">
              Accepted by <strong>{quote.acceptedByName || "client"}</strong> on{" "}
              {format(new Date(quote.acceptedAt), "d MMM yyyy")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main Panel ─────────────────────────────────────────────────────────────

export function QuotingPanel() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<QuoteFormData>(emptyForm());

  const { data: quotes = [], isLoading } = useQuery<Quote[]>({
    queryKey: ["/api/fms/quotes"],
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["/api/fms/quotes"] });

  const createMutation = useMutation({
    mutationFn: (data: any) =>
      apiRequest(`/api/fms/quotes`, { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => {
      invalidate();
      resetForm();
      toast({ title: "Quote created" });
    },
    onError: () => toast({ title: "Failed to create quote", variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) =>
      apiRequest(`/api/fms/quotes/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    onSuccess: () => {
      invalidate();
      resetForm();
      toast({ title: "Quote updated" });
    },
    onError: () => toast({ title: "Failed to update quote", variant: "destructive" }),
  });

  const sendMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/fms/quotes/${id}/send`, { method: "POST" }),
    onSuccess: () => {
      invalidate();
      toast({ title: "Quote marked as sent" });
    },
  });

  const convertMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/fms/quotes/${id}/to-invoice`, { method: "POST" }),
    onSuccess: () => {
      invalidate();
      qc.invalidateQueries({ queryKey: ["/api/fms/invoices"] });
      toast({ title: "Invoice created from quote" });
    },
    onError: () => toast({ title: "Failed to convert quote", variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/fms/quotes/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      toast({ title: "Quote deleted" });
    },
  });

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm());
  };

  const startEdit = async (quote: Quote) => {
    const data = await apiRequest(`/api/fms/quotes/${quote.id}`);
    setForm(quoteToForm(data.quote, data.lines));
    setEditingId(quote.id);
    setShowForm(true);
  };

  const submit = () => {
    const payload = {
      ...form,
      discount: parsePounds(form.discount),
    };
    if (editingId) {
      updateMutation.mutate({ id: editingId, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const totals = totalsFromForm(form);
  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Quotes</h2>
          <p className="text-sm text-gray-500">Create and send professional quotes to clients</p>
        </div>
        {!showForm && (
          <button
            onClick={() => {
              setShowForm(true);
              setEditingId(null);
              setForm(emptyForm());
            }}
            className="flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-orange-600"
          >
            <Plus className="h-4 w-4" /> New Quote
          </button>
        )}
      </div>

      {/* Form */}
      {showForm && (
        <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="font-semibold text-gray-900">{editingId ? "Edit Quote" : "New Quote"}</h3>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Client Name *</label>
              <input
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={form.clientName}
                onChange={(e) => setForm({ ...form, clientName: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Client Email</label>
              <input
                type="email"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={form.clientEmail}
                onChange={(e) => setForm({ ...form, clientEmail: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Client Company</label>
              <input
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={form.clientCompany}
                onChange={(e) => setForm({ ...form, clientCompany: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Client Address</label>
              <input
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={form.clientAddress}
                onChange={(e) => setForm({ ...form, clientAddress: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">
                Event / Project Name *
              </label>
              <input
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={form.eventName}
                onChange={(e) => setForm({ ...form, eventName: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Event Date</label>
              <input
                type="date"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={form.eventDate}
                onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">
                Venue / Location
              </label>
              <input
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={form.venueAddress}
                onChange={(e) => setForm({ ...form, venueAddress: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Valid Until</label>
              <input
                type="date"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={form.validUntil}
                onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
              />
            </div>
          </div>

          {/* Line items */}
          <div>
            <h4 className="mb-2 text-sm font-medium text-gray-700">Line Items</h4>
            <div className="mb-1 grid grid-cols-12 gap-1 text-xs font-medium text-gray-400">
              <div className="col-span-6">Description</div>
              <div className="col-span-2 text-right">Qty</div>
              <div className="col-span-2 text-right">Unit price</div>
              <div className="col-span-1 text-right">Total</div>
              <div className="col-span-1" />
            </div>
            <LineEditor lines={form.lines} onChange={(lines) => setForm({ ...form, lines })} />
          </div>

          {/* Financials */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">VAT Rate (%)</label>
              <input
                type="number"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={form.vatRate}
                onChange={(e) => setForm({ ...form, vatRate: parseInt(e.target.value || "20") })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Discount (£)</label>
              <input
                type="number"
                step="0.01"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={form.discount}
                onChange={(e) => setForm({ ...form, discount: e.target.value })}
              />
            </div>
          </div>

          {/* Totals preview */}
          <div className="space-y-1 rounded-lg bg-gray-50 p-3 text-right text-sm">
            <div className="text-gray-500">
              Subtotal: <span className="font-medium text-gray-900">{fmt(totals.subtotal)}</span>
            </div>
            <div className="text-gray-500">
              VAT ({form.vatRate}%):{" "}
              <span className="font-medium text-gray-900">{fmt(totals.vatAmount)}</span>
            </div>
            <div className="text-base font-bold text-gray-800">Total: {fmt(totals.total)}</div>
          </div>

          {/* Notes / Terms */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Notes</label>
              <textarea
                rows={3}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">
                Terms & Conditions
              </label>
              <textarea
                rows={3}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={form.terms}
                onChange={(e) => setForm({ ...form, terms: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              onClick={resetForm}
              className="rounded-lg border px-4 py-2 text-sm text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              onClick={submit}
              disabled={isSaving || !form.clientName || !form.eventName}
              className="flex items-center gap-1.5 rounded-lg bg-orange-500 px-4 py-2 text-sm text-white hover:bg-orange-600 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {isSaving ? "Saving…" : editingId ? "Update Quote" : "Save Quote"}
            </button>
          </div>
        </div>
      )}

      {/* Quote list */}
      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-gray-100" />
          ))}
        </div>
      ) : quotes.length === 0 ? (
        <div className="py-12 text-center text-gray-400">
          <FileText className="mx-auto mb-2 h-10 w-10 opacity-50" />
          <p className="text-sm">No quotes yet. Create your first quote above.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {quotes.map((q) => (
            <QuoteRow
              key={q.id}
              quote={q}
              onEdit={() => startEdit(q)}
              onSend={() => sendMutation.mutate(q.id)}
              onConvert={() => convertMutation.mutate(q.id)}
              onDelete={() => deleteMutation.mutate(q.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
