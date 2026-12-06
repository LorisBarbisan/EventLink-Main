import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  Clock,
  Receipt,
  Car,
  FileText,
  ChevronDown,
  ChevronUp,
  Loader2,
  CheckCircle2,
  HelpCircle,
  AlertCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";
import { format } from "date-fns";

interface WorkRecordHourEntry {
  id: number;
  workDate: string;
  startTime: string;
  finishTime: string;
  breakMinutes: number;
  notes: string | null;
}

interface WorkRecordExpense {
  id: number;
  description: string;
  expenseDate: string;
  netAmountPence: number;
  vatAmountPence: number;
  supplier: string | null;
  rebilled: boolean;
}

interface WorkRecordInvoice {
  id: number;
  invoiceNumber: string;
  status: "draft" | "sent" | "paid" | "overdue" | "cancelled";
  subtotalPence: number;
  vatPence: number;
  totalPence: number;
  issueDate: string | null;
  dueDate: string | null;
  sentAt: string | null;
  paidAt: string | null;
  paidAmountPence: number | null;
  poNumber: string | null;
  pdfKey: string | null;
  currency: string;
}

interface BlockApproval {
  block: "hours" | "expenses" | "mileage";
  status: "approved" | "queried";
  approvedValue: number | null;
  approvedAt: string | null;
  queriedAt: string | null;
  queriedNote: string | null;
}

interface WorkRecord {
  bookingId: number;
  hours: {
    entries: WorkRecordHourEntry[];
    summary: { dayCount: number; totalMinutes: number };
  };
  expenses: {
    items: WorkRecordExpense[];
    totalPence: number;
  };
  mileage: {
    items: {
      id: number;
      tripDate: string;
      fromPlace: string;
      toPlace: string;
      miles: number;
      amountPence: number;
      purpose: string;
    }[];
    totalMiles: number;
    totalPence: number;
  };
  invoice: WorkRecordInvoice | null;
  approvals: Record<string, BlockApproval>;
}

function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatPence(pence: number, currency = "GBP"): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(pence / 100);
}

const INVOICE_STATUS: Record<string, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-gray-100 text-gray-600 border-gray-200" },
  sent: { label: "Sent", className: "bg-blue-100 text-blue-700 border-blue-200" },
  paid: { label: "Paid", className: "bg-green-100 text-green-700 border-green-200" },
  overdue: { label: "Overdue", className: "bg-red-100 text-red-700 border-red-200" },
  cancelled: { label: "Cancelled", className: "bg-gray-100 text-gray-500 border-gray-200" },
};

function ApprovalControls({
  bookingId,
  block,
  approval,
  currentValue,
}: {
  bookingId: number;
  block: "hours" | "expenses" | "mileage";
  approval: BlockApproval | undefined;
  currentValue: number;
}) {
  const qc = useQueryClient();
  const [queryMode, setQueryMode] = useState(false);
  const [note, setNote] = useState("");

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: [`/api/bookings/${bookingId}/work-record`] });

  const approveMut = useMutation({
    mutationFn: () =>
      apiRequest(`/api/bookings/${bookingId}/work-record/${block}/approve`, { method: "POST" }),
    onSuccess: () => {
      invalidate();
      setQueryMode(false);
    },
  });

  const queryMut = useMutation({
    mutationFn: () =>
      apiRequest(`/api/bookings/${bookingId}/work-record/${block}/query`, {
        method: "POST",
        body: JSON.stringify({ note }),
      }),
    onSuccess: () => {
      invalidate();
      setQueryMode(false);
      setNote("");
    },
  });

  const isApproved = approval?.status === "approved";
  const isQueried = approval?.status === "queried";

  // Drift: show a warning when the current value differs from what was approved.
  // approved_value=null means "approved with no data yet" — no drift warning.
  const hasDrift =
    isApproved &&
    approval.approvedValue !== null &&
    approval.approvedValue !== undefined &&
    approval.approvedValue !== currentValue;

  function formatValue(v: number) {
    if (block === "hours") return formatMinutes(v);
    return formatPence(v);
  }

  return (
    <div className="border-t px-4 py-3" data-help={`fms.booking.work-record.${block}.approval`}>
      {isApproved && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-sm text-green-700 dark:text-green-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Approved {formatValue(approval.approvedValue ?? currentValue)}
              {approval.approvedAt ? ` on ${format(new Date(approval.approvedAt), "d MMM")}` : ""}
            </span>
          </div>
          {hasDrift && (
            <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>Now {formatValue(currentValue)} — re-approve to update</span>
            </div>
          )}
        </div>
      )}

      {isQueried && !isApproved && (
        <div className="flex items-start gap-2 text-sm">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-medium text-amber-700 dark:text-amber-400">Queried</p>
            {approval.queriedNote && (
              <p className="mt-0.5 text-muted-foreground">{approval.queriedNote}</p>
            )}
          </div>
        </div>
      )}

      {queryMode ? (
        <div className="mt-2 flex flex-col gap-2">
          <Textarea
            data-help={`fms.booking.work-record.${block}.query-note`}
            placeholder="Describe the query…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            className="text-sm"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={!note.trim() || queryMut.isPending}
              onClick={() => queryMut.mutate()}
            >
              {queryMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Send query"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setQueryMode(false);
                setNote("");
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className={`flex gap-2 ${isApproved || isQueried ? "mt-2" : ""}`}>
          <Button
            size="sm"
            variant={isApproved ? "outline" : "default"}
            disabled={approveMut.isPending}
            onClick={() => approveMut.mutate()}
            data-help={`fms.booking.work-record.${block}.approve`}
          >
            {approveMut.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <>
                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                {isApproved ? "Re-approve" : "Approve"}
              </>
            )}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setQueryMode(true)}
            data-help={`fms.booking.work-record.${block}.query`}
          >
            <HelpCircle className="mr-1.5 h-3.5 w-3.5" />
            Query
          </Button>
        </div>
      )}
    </div>
  );
}

function SectionHeader({
  icon,
  label,
  summary,
  expanded,
  onToggle,
  hasData,
}: {
  icon: React.ReactNode;
  label: string;
  summary: React.ReactNode;
  expanded: boolean;
  onToggle: () => void;
  hasData: boolean;
}) {
  return (
    <button
      onClick={hasData ? onToggle : undefined}
      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${hasData ? "cursor-pointer hover:bg-muted/50" : "cursor-default"}`}
      aria-expanded={expanded}
    >
      <span className="text-muted-foreground">{icon}</span>
      <span className="flex-1 text-sm font-medium">{label}</span>
      <span className="text-sm text-muted-foreground">{summary}</span>
      {hasData && (
        <span className="ml-1 text-muted-foreground">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      )}
    </button>
  );
}

interface Props {
  bookingId: number;
}

export function BookingWorkRecord({ bookingId }: Props) {
  const [hoursOpen, setHoursOpen] = useState(false);
  const [expensesOpen, setExpensesOpen] = useState(false);
  const [mileageOpen, setMileageOpen] = useState(false);

  const { data, isLoading, isError } = useQuery<WorkRecord>({
    queryKey: [`/api/bookings/${bookingId}/work-record`],
    queryFn: () => apiRequest(`/api/bookings/${bookingId}/work-record`),
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-6 text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        <span className="text-sm">Loading work record…</span>
      </div>
    );
  }

  if (isError || !data) {
    return <p className="px-4 py-3 text-sm text-muted-foreground">Work record unavailable.</p>;
  }

  const { hours, expenses, mileage, invoice, approvals } = data;
  const hasHours = hours.entries.length > 0;
  const hasExpenses = expenses.items.length > 0;
  const hasMileage = mileage.items.length > 0;
  const hasInvoice = !!invoice;

  const isEmpty = !hasHours && !hasExpenses && !hasMileage && !hasInvoice;

  if (isEmpty) {
    return (
      <p className="px-4 py-3 text-sm text-muted-foreground">
        No hours, expenses, mileage or invoice logged for this booking yet.
      </p>
    );
  }

  return (
    <div className="divide-y divide-border rounded-md border" data-help="fms.booking.work-record">
      {/* Hours */}
      <div>
        <SectionHeader
          icon={<Clock className="h-4 w-4" />}
          label="Hours"
          summary={
            hasHours
              ? `${hours.summary.dayCount} day${hours.summary.dayCount !== 1 ? "s" : ""} · ${formatMinutes(hours.summary.totalMinutes)}`
              : "Not logged"
          }
          expanded={hoursOpen}
          onToggle={() => setHoursOpen((v) => !v)}
          hasData={hasHours}
        />
        {hoursOpen && hasHours && (
          <div className="border-t px-4 pb-3">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 text-left font-normal">Date</th>
                  <th className="py-2 text-left font-normal">Start</th>
                  <th className="py-2 text-left font-normal">Finish</th>
                  <th className="py-2 text-left font-normal">Break</th>
                  <th className="py-2 text-right font-normal">Worked</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {hours.entries.map((e) => {
                  const [sH, sM] = e.startTime.split(":").map(Number);
                  const [fH, fM] = e.finishTime.split(":").map(Number);
                  const worked = fH * 60 + fM - (sH * 60 + sM) - e.breakMinutes;
                  return (
                    <tr key={e.id}>
                      <td className="py-1.5 text-left">
                        {format(new Date(e.workDate), "EEE d MMM")}
                      </td>
                      <td className="py-1.5">{e.startTime}</td>
                      <td className="py-1.5">{e.finishTime}</td>
                      <td className="py-1.5">{e.breakMinutes > 0 ? `${e.breakMinutes}m` : "—"}</td>
                      <td className="py-1.5 text-right font-medium">
                        {worked > 0 ? formatMinutes(worked) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t text-xs font-semibold">
                  <td colSpan={4} className="pt-2 text-muted-foreground">
                    Total
                  </td>
                  <td className="pt-2 text-right">{formatMinutes(hours.summary.totalMinutes)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {hasHours && (
          <ApprovalControls
            bookingId={bookingId}
            block="hours"
            approval={approvals?.hours}
            currentValue={hours.summary.totalMinutes}
          />
        )}
      </div>

      {/* Expenses */}
      <div>
        <SectionHeader
          icon={<Receipt className="h-4 w-4" />}
          label="Expenses"
          summary={
            hasExpenses
              ? `${expenses.items.length} billable · ${formatPence(expenses.totalPence)}`
              : "None billable"
          }
          expanded={expensesOpen}
          onToggle={() => setExpensesOpen((v) => !v)}
          hasData={hasExpenses}
        />
        {expensesOpen && hasExpenses && (
          <div className="border-t px-4 pb-3">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 text-left font-normal">Date</th>
                  <th className="py-2 text-left font-normal">Description</th>
                  <th className="py-2 text-right font-normal">Net</th>
                  <th className="py-2 text-right font-normal">VAT</th>
                  <th className="py-2 text-right font-normal">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {expenses.items.map((e) => (
                  <tr key={e.id}>
                    <td className="py-1.5">{format(new Date(e.expenseDate), "d MMM")}</td>
                    <td className="py-1.5">
                      {e.description}
                      {e.supplier && (
                        <span className="ml-1 text-xs text-muted-foreground">({e.supplier})</span>
                      )}
                    </td>
                    <td className="py-1.5 text-right">{formatPence(e.netAmountPence)}</td>
                    <td className="py-1.5 text-right">
                      {e.vatAmountPence > 0 ? formatPence(e.vatAmountPence) : "—"}
                    </td>
                    <td className="py-1.5 text-right font-medium">
                      {formatPence(e.netAmountPence + e.vatAmountPence)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t text-xs font-semibold">
                  <td colSpan={4} className="pt-2 text-muted-foreground">
                    Total
                  </td>
                  <td className="pt-2 text-right">{formatPence(expenses.totalPence)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {hasExpenses && (
          <ApprovalControls
            bookingId={bookingId}
            block="expenses"
            approval={approvals?.expenses}
            currentValue={expenses.totalPence}
          />
        )}
      </div>

      {/* Mileage */}
      <div>
        <SectionHeader
          icon={<Car className="h-4 w-4" />}
          label="Mileage"
          summary={
            hasMileage
              ? `${mileage.totalMiles} miles · ${formatPence(mileage.totalPence)}`
              : "None billable"
          }
          expanded={mileageOpen}
          onToggle={() => setMileageOpen((v) => !v)}
          hasData={hasMileage}
        />
        {mileageOpen && hasMileage && (
          <div className="border-t px-4 pb-3">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 text-left font-normal">Date</th>
                  <th className="py-2 text-left font-normal">Route</th>
                  <th className="py-2 text-right font-normal">Miles</th>
                  <th className="py-2 text-right font-normal">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {mileage.items.map((m) => (
                  <tr key={m.id}>
                    <td className="py-1.5">{format(new Date(m.tripDate), "d MMM")}</td>
                    <td className="py-1.5">
                      {m.fromPlace} → {m.toPlace}
                    </td>
                    <td className="py-1.5 text-right">{m.miles}</td>
                    <td className="py-1.5 text-right font-medium">{formatPence(m.amountPence)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t text-xs font-semibold">
                  <td colSpan={2} className="pt-2 text-muted-foreground">
                    Total
                  </td>
                  <td className="pt-2 text-right">{mileage.totalMiles} mi</td>
                  <td className="pt-2 text-right">{formatPence(mileage.totalPence)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {hasMileage && (
          <ApprovalControls
            bookingId={bookingId}
            block="mileage"
            approval={approvals?.mileage}
            currentValue={mileage.totalPence}
          />
        )}
      </div>

      {/* Invoice */}
      <div>
        <div className="flex items-center gap-3 px-4 py-3">
          <FileText className="h-4 w-4 text-muted-foreground" />
          <span className="flex-1 text-sm font-medium">Invoice received</span>
          {hasInvoice ? (
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className={`border text-xs ${INVOICE_STATUS[invoice!.status]?.className ?? ""}`}
              >
                {INVOICE_STATUS[invoice!.status]?.label ?? invoice!.status}
              </Badge>
              <span className="text-sm font-semibold">
                {formatPence(invoice!.totalPence, invoice!.currency)}
              </span>
            </div>
          ) : (
            <span className="text-sm text-muted-foreground">Not raised</span>
          )}
        </div>
        {hasInvoice && (
          <div className="border-t px-4 pb-3">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Number</dt>
                <dd className="font-medium">{invoice!.invoiceNumber}</dd>
              </div>
              {invoice!.issueDate && (
                <div>
                  <dt className="text-xs text-muted-foreground">Issued</dt>
                  <dd>{format(new Date(invoice!.issueDate), "d MMM yyyy")}</dd>
                </div>
              )}
              {invoice!.dueDate && (
                <div>
                  <dt className="text-xs text-muted-foreground">Due</dt>
                  <dd>{format(new Date(invoice!.dueDate), "d MMM yyyy")}</dd>
                </div>
              )}
              {invoice!.poNumber && (
                <div>
                  <dt className="text-xs text-muted-foreground">PO number</dt>
                  <dd>{invoice!.poNumber}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-muted-foreground">Subtotal</dt>
                <dd>{formatPence(invoice!.subtotalPence, invoice!.currency)}</dd>
              </div>
              {invoice!.vatPence > 0 && (
                <div>
                  <dt className="text-xs text-muted-foreground">VAT</dt>
                  <dd>{formatPence(invoice!.vatPence, invoice!.currency)}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-muted-foreground">Total</dt>
                <dd className="font-semibold">
                  {formatPence(invoice!.totalPence, invoice!.currency)}
                </dd>
              </div>
              {invoice!.paidAt && invoice!.paidAmountPence != null && (
                <div className="col-span-2 sm:col-span-3">
                  <dt className="text-xs text-muted-foreground">Paid</dt>
                  <dd>
                    {formatPence(invoice!.paidAmountPence, invoice!.currency)} on{" "}
                    {format(new Date(invoice!.paidAt), "d MMM yyyy")}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
