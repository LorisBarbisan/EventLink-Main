import { ukToday, ukDate } from "@shared/job-dates";
import { Request, Response } from "express";
import { db } from "../config/db";
import {
  quotes,
  quote_line_items,
  fms_invoices,
  fms_invoice_line_items,
  recruiter_profiles,
} from "../../../shared/schema";
import { eq, and, desc } from "drizzle-orm";

// ── Helpers ────────────────────────────────────────────────────────────────

function calcTotals(
  lines: { quantity: number; unitPrice: number }[],
  vatRate: number,
  discount = 0
) {
  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0) - discount;
  const vatAmount = Math.round((subtotal * vatRate) / 100);
  const total = subtotal + vatAmount;
  return { subtotal, vatAmount, total };
}

async function nextSequence(
  prefix: string,
  table: typeof quotes | typeof fms_invoices,
  field: "quoteNumber" | "invoiceNumber",
  employerId: number
): Promise<string> {
  const existing = await db
    .select({ num: (table as any)[field] })
    .from(table as any)
    .where(eq((table as any).employerId, employerId))
    .orderBy(desc((table as any).createdAt))
    .limit(1);
  const year = new Date().getFullYear();
  if (!existing.length) return `${prefix}-${year}-001`;
  const last = existing[0].num as string;
  const parts = last.split("-");
  const lastNum = parseInt(parts[parts.length - 1] || "0", 10);
  return `${prefix}-${year}-${String(lastNum + 1).padStart(3, "0")}`;
}

// ── QUOTES ─────────────────────────────────────────────────────────────────

export async function listQuotes(req: Request, res: Response) {
  const employerId = req.companyId ?? req.user!.id;
  const rows = await db
    .select()
    .from(quotes)
    .where(eq(quotes.employerId, employerId))
    .orderBy(desc(quotes.createdAt));
  return res.json(rows);
}

export async function getQuote(req: Request, res: Response) {
  const employerId = req.companyId ?? req.user!.id;
  const id = parseInt(req.params.id);
  const [quote] = await db
    .select()
    .from(quotes)
    .where(and(eq(quotes.id, id), eq(quotes.employerId, employerId)));
  if (!quote) return res.status(404).json({ error: "Quote not found" });
  const lines = await db.select().from(quote_line_items).where(eq(quote_line_items.quoteId, id));
  return res.json({ quote, lines });
}

export async function createQuote(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;
    const { lines = [], discount = 0, vatRate = 20, ...rest } = req.body;
    const quoteNumber = await nextSequence("QT", quotes, "quoteNumber", employerId);
    const totals = calcTotals(lines, vatRate, discount);
    const [quote] = await db
      .insert(quotes)
      .values({ ...rest, employerId, quoteNumber, discount, vatRate, ...totals })
      .returning();
    if (lines.length) {
      await db.insert(quote_line_items).values(
        lines.map((l: any, i: number) => ({
          quoteId: quote.id,
          description: l.description,
          quantity: l.quantity ?? 1,
          unitPrice: l.unitPrice ?? 0,
          total: (l.quantity ?? 1) * (l.unitPrice ?? 0),
          sortOrder: i,
        }))
      );
    }
    return res.status(201).json(quote);
  } catch (err: any) {
    console.error("createQuote error:", err.message);
    return res.status(500).json({ error: "Failed to create quote" });
  }
}

export async function updateQuote(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;
    const id = parseInt(req.params.id);
    const [existing] = await db
      .select()
      .from(quotes)
      .where(and(eq(quotes.id, id), eq(quotes.employerId, employerId)));
    if (!existing) return res.status(404).json({ error: "Quote not found" });

    const { lines, discount, vatRate, ...rest } = req.body;
    const vat = vatRate ?? existing.vatRate;
    const disc = discount ?? existing.discount ?? 0;

    let totals = {};
    if (lines !== undefined) {
      totals = calcTotals(lines, vat, disc);
      await db.delete(quote_line_items).where(eq(quote_line_items.quoteId, id));
      if (lines.length) {
        await db.insert(quote_line_items).values(
          lines.map((l: any, i: number) => ({
            quoteId: id,
            description: l.description,
            quantity: l.quantity ?? 1,
            unitPrice: l.unitPrice ?? 0,
            total: (l.quantity ?? 1) * (l.unitPrice ?? 0),
            sortOrder: i,
          }))
        );
      }
    }

    const [updated] = await db
      .update(quotes)
      .set({ ...rest, discount: disc, vatRate: vat, ...totals, updatedAt: new Date() })
      .where(eq(quotes.id, id))
      .returning();
    return res.json(updated);
  } catch (err: any) {
    console.error("updateQuote error:", err.message);
    return res.status(500).json({ error: "Failed to update quote" });
  }
}

export async function deleteQuote(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;
    const id = parseInt(req.params.id);
    const deleted = await db
      .delete(quotes)
      .where(and(eq(quotes.id, id), eq(quotes.employerId, employerId)))
      .returning({ id: quotes.id });
    if (deleted.length === 0) return res.status(404).json({ error: "Quote not found" });
    return res.json({ success: true });
  } catch (err: any) {
    console.error("deleteQuote error:", err.message);
    return res.status(500).json({ error: "Failed to delete quote" });
  }
}

export async function sendQuote(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;
    const id = parseInt(req.params.id);
    const { randomBytes } = await import("crypto");
    const acceptanceToken = randomBytes(24).toString("hex");
    const [updated] = await db
      .update(quotes)
      .set({ status: "sent", sentAt: new Date(), acceptanceToken, updatedAt: new Date() })
      .where(and(eq(quotes.id, id), eq(quotes.employerId, employerId)))
      .returning();
    if (!updated) return res.status(404).json({ error: "Quote not found" });
    return res.json(updated);
  } catch (err: any) {
    console.error("sendQuote error:", err.message);
    return res.status(500).json({ error: "Failed to send quote" });
  }
}

// Public acceptance endpoint — requires the acceptance token generated on send
export async function acceptQuote(req: Request, res: Response) {
  try {
    const id = parseInt(req.params.id);
    const { name, token } = req.body;
    const realIp = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.ip ?? "";

    if (!token) return res.status(400).json({ error: "Acceptance token required" });

    const [quote] = await db.select().from(quotes).where(eq(quotes.id, id));
    if (!quote) return res.status(404).json({ error: "Quote not found" });

    if (quote.acceptanceToken !== token) {
      return res.status(403).json({ error: "Invalid acceptance token" });
    }

    const finalised: string[] = ["accepted", "declined", "expired"];
    if (finalised.includes(quote.status)) {
      return res.status(409).json({ error: `Quote is already ${quote.status}` });
    }

    await db
      .update(quotes)
      .set({
        status: "accepted",
        acceptedAt: new Date(),
        acceptedByName: name ?? null,
        acceptedByIp: realIp,
        updatedAt: new Date(),
      })
      .where(eq(quotes.id, id));
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: "Failed to accept quote" });
  }
}

// Convert accepted quote to invoice
export async function quoteToInvoice(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;
    const id = parseInt(req.params.id);
    const [quote] = await db
      .select()
      .from(quotes)
      .where(and(eq(quotes.id, id), eq(quotes.employerId, employerId)));
    if (!quote) return res.status(404).json({ error: "Quote not found" });
    if (!["sent", "accepted"].includes(quote.status ?? "")) {
      return res
        .status(400)
        .json({ error: "Only sent or accepted quotes can be converted to an invoice" });
    }

    const lines = await db.select().from(quote_line_items).where(eq(quote_line_items.quoteId, id));
    const invoiceNumber = await nextSequence("INV", fms_invoices, "invoiceNumber", employerId);
    const today = ukToday();
    const due = ukDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));

    const [invoice] = await db
      .insert(fms_invoices)
      .values({
        employerId,
        quoteId: id,
        bookingId: quote.bookingId,
        clientName: quote.clientName,
        clientEmail: quote.clientEmail,
        clientCompany: quote.clientCompany,
        clientAddress: quote.clientAddress,
        invoiceNumber,
        eventName: quote.eventName,
        eventDate: quote.eventDate,
        issueDate: today,
        dueDate: due,
        currency: quote.currency,
        subtotal: quote.subtotal,
        vatRate: quote.vatRate,
        vatAmount: quote.vatAmount,
        total: quote.total,
        notes: quote.notes,
        terms: quote.terms,
      })
      .returning();

    if (lines.length) {
      await db.insert(fms_invoice_line_items).values(
        lines.map((l) => ({
          invoiceId: invoice.id,
          description: l.description,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          total: l.total,
          sortOrder: l.sortOrder,
        }))
      );
    }

    return res.status(201).json(invoice);
  } catch (err: any) {
    console.error("quoteToInvoice error:", err.message);
    return res.status(500).json({ error: "Failed to convert quote to invoice" });
  }
}

// ── INVOICES ───────────────────────────────────────────────────────────────

export async function listInvoices(req: Request, res: Response) {
  const employerId = req.companyId ?? req.user!.id;
  const rows = await db
    .select()
    .from(fms_invoices)
    .where(eq(fms_invoices.employerId, employerId))
    .orderBy(desc(fms_invoices.createdAt));
  return res.json(rows);
}

export async function getInvoice(req: Request, res: Response) {
  const employerId = req.companyId ?? req.user!.id;
  const id = parseInt(req.params.id);
  const [invoice] = await db
    .select()
    .from(fms_invoices)
    .where(and(eq(fms_invoices.id, id), eq(fms_invoices.employerId, employerId)));
  if (!invoice) return res.status(404).json({ error: "Invoice not found" });
  const lines = await db
    .select()
    .from(fms_invoice_line_items)
    .where(eq(fms_invoice_line_items.invoiceId, id));
  // Fetch employer profile for invoice header
  const [profile] = await db
    .select()
    .from(recruiter_profiles)
    .where(eq(recruiter_profiles.user_id, employerId));
  return res.json({ invoice, lines, profile });
}

export async function createInvoice(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;
    const { lines = [], discount = 0, vatRate = 20, ...rest } = req.body;
    const invoiceNumber = await nextSequence("INV", fms_invoices, "invoiceNumber", employerId);
    const totals = calcTotals(lines, vatRate, discount);
    const [invoice] = await db
      .insert(fms_invoices)
      .values({ ...rest, employerId, invoiceNumber, vatRate, ...totals })
      .returning();
    if (lines.length) {
      await db.insert(fms_invoice_line_items).values(
        lines.map((l: any, i: number) => ({
          invoiceId: invoice.id,
          description: l.description,
          quantity: l.quantity ?? 1,
          unitPrice: l.unitPrice ?? 0,
          total: (l.quantity ?? 1) * (l.unitPrice ?? 0),
          sortOrder: i,
        }))
      );
    }
    return res.status(201).json(invoice);
  } catch (err: any) {
    console.error("createInvoice error:", err.message);
    return res.status(500).json({ error: "Failed to create invoice" });
  }
}

export async function updateInvoice(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;
    const id = parseInt(req.params.id);
    const [existing] = await db
      .select()
      .from(fms_invoices)
      .where(and(eq(fms_invoices.id, id), eq(fms_invoices.employerId, employerId)));
    if (!existing) return res.status(404).json({ error: "Invoice not found" });

    const { lines, vatRate, ...rest } = req.body;
    const vat = vatRate ?? existing.vatRate;

    let totals = {};
    if (lines !== undefined) {
      totals = calcTotals(lines, vat);
      await db.delete(fms_invoice_line_items).where(eq(fms_invoice_line_items.invoiceId, id));
      if (lines.length) {
        await db.insert(fms_invoice_line_items).values(
          lines.map((l: any, i: number) => ({
            invoiceId: id,
            description: l.description,
            quantity: l.quantity ?? 1,
            unitPrice: l.unitPrice ?? 0,
            total: (l.quantity ?? 1) * (l.unitPrice ?? 0),
            sortOrder: i,
          }))
        );
      }
    }

    const [updated] = await db
      .update(fms_invoices)
      .set({ ...rest, vatRate: vat, ...totals, updatedAt: new Date() })
      .where(eq(fms_invoices.id, id))
      .returning();
    return res.json(updated);
  } catch (err: any) {
    console.error("updateInvoice error:", err.message);
    return res.status(500).json({ error: "Failed to update invoice" });
  }
}

export async function markInvoicePaid(req: Request, res: Response) {
  const employerId = req.companyId ?? req.user!.id;
  const id = parseInt(req.params.id);
  const [updated] = await db
    .update(fms_invoices)
    .set({
      status: "paid",
      paidAt: new Date(),
      amountPaid: req.body.amountPaid ?? undefined,
      updatedAt: new Date(),
    })
    .where(and(eq(fms_invoices.id, id), eq(fms_invoices.employerId, employerId)))
    .returning();
  if (!updated) return res.status(404).json({ error: "Invoice not found" });
  return res.json(updated);
}

export async function deleteInvoice(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;
    const id = parseInt(req.params.id);
    const [deleted] = await db
      .delete(fms_invoices)
      .where(and(eq(fms_invoices.id, id), eq(fms_invoices.employerId, employerId)))
      .returning({ id: fms_invoices.id });
    if (!deleted) return res.status(404).json({ error: "Invoice not found" });
    return res.json({ success: true });
  } catch (err: any) {
    console.error("deleteInvoice error:", err.message);
    return res.status(500).json({ error: "Failed to delete invoice" });
  }
}

export async function sendInvoice(req: Request, res: Response) {
  const employerId = req.companyId ?? req.user!.id;
  const id = parseInt(req.params.id);
  const [updated] = await db
    .update(fms_invoices)
    .set({ status: "sent", sentAt: new Date(), updatedAt: new Date() })
    .where(and(eq(fms_invoices.id, id), eq(fms_invoices.employerId, employerId)))
    .returning();
  if (!updated) return res.status(404).json({ error: "Invoice not found" });
  return res.json(updated);
}
