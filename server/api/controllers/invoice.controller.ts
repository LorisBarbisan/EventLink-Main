import { fmtDate } from "@shared/dates";
import {
  businessIdErrors,
  normaliseCompanyNumber,
  normaliseUtr,
  normaliseVatNumber,
} from "@shared/business-ids";
import { invoiceAmounts, lineTotalPence } from "@shared/invoice-math";
import { addDays, ukDate, ukToday } from "@shared/job-dates";
import { formatSortCode, invoiceTotals, isVatRate } from "@shared/invoice-vat";
import { isVatScheme, isVatStagger, isFlatRateBp } from "@shared/vat-return";
import type { Request, Response } from "express";
import { storage } from "../../storage";
import { parseRateToPence, deriveQuantity } from "../utils/invoice-parsing";
import {
  renderInvoicePDF,
  storeInvoicePDF,
  renderBlankTemplatePDF,
  renderBlankTemplateDoc,
} from "../services/invoice-pdf.service";
import {
  linkInvoiceToEntry,
  recordInvoicePaid,
  unlinkInvoiceFromEntry,
  seedEntryFromBooking,
} from "../services/earnings.service";
import { buildInvoiceExtras } from "../services/invoice-extras.service";
import { ObjectStorageService } from "../utils/object-storage";
import {
  insertMessageSchema,
  bookings,
  earnings_entries,
  invoices as invoicesTable,
  jobs,
} from "@shared/schema";
import { db } from "../config/db";
import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { SITE_URL } from "../config/site";

// ── Billing profile ────────────────────────────────────────────────────────────

export async function getBillingProfile(req: Request, res: Response) {
  const user = (req as any).user;
  const profile = await storage.getBillingProfile(user.id);
  return res.json(profile ?? null);
}

export async function upsertBillingProfile(req: Request, res: Response) {
  const user = (req as any).user;
  const {
    trading_name,
    address_line1,
    address_line2,
    city,
    postcode,
    country,
    phone,
    email,
    utr,
    company_number,
    bank_account_name,
    bank_sort_code,
    bank_account_number,
    bank_iban,
    payment_terms_days,
    invoice_prefix,
    invoice_footer_note,
    vat_registered,
    vat_number,
    vat_rate_pct,
    vat_scheme,
    vat_stagger,
    vat_flat_rate_bp,
    logo_url,
  } = req.body;

  if (vat_rate_pct !== undefined && !isVatRate(Number(vat_rate_pct))) {
    return res.status(400).json({ error: "vat_rate_pct must be 20, 5 or 0" });
  }
  if (vat_scheme !== undefined && !isVatScheme(vat_scheme)) {
    return res.status(400).json({ error: "vat_scheme must be standard, cash or flat_rate" });
  }
  if (vat_stagger !== undefined && !isVatStagger(Number(vat_stagger))) {
    return res.status(400).json({ error: "vat_stagger must be 1, 2 or 3" });
  }
  if (
    vat_flat_rate_bp !== undefined &&
    vat_flat_rate_bp !== null &&
    !isFlatRateBp(Number(vat_flat_rate_bp))
  ) {
    return res.status(400).json({ error: "vat_flat_rate_bp must be between 1 and 1650 (16.5%)" });
  }

  // Shape checks on the numbers that go on invoices and to the accountant.
  // Only fields actually sent are checked, so a save of other details isn't
  // blocked by one it didn't touch.
  const idErrors = businessIdErrors({
    utr: typeof utr === "string" ? utr : null,
    company_number: typeof company_number === "string" ? company_number : null,
    vat_number: typeof vat_number === "string" ? vat_number : null,
  });
  const firstIdError = Object.values(idErrors)[0];
  if (firstIdError) {
    return res.status(400).json({ error: firstIdError, fields: idErrors });
  }

  // Validate payment_terms_days if present
  if (payment_terms_days !== undefined) {
    const n = Number(payment_terms_days);
    if (!Number.isInteger(n) || n < 0 || n > 365) {
      return res.status(400).json({ error: "payment_terms_days must be an integer 0–365" });
    }
  }

  // Never log or return raw bank details — accept but don't echo them.
  // Only fields actually sent are written: the Overview saves your business
  // details and the invoice setup saves bank and numbering, and neither may
  // blank the other's fields.
  const data: any = {};
  const textFields = {
    trading_name,
    address_line1,
    address_line2,
    city,
    postcode,
    country,
    phone,
    email,
    invoice_footer_note,
  };
  for (const [k, v] of Object.entries(textFields)) {
    if (v !== undefined) data[k] = typeof v === "string" ? v.trim() || null : v;
  }
  if (utr !== undefined) data.utr = normaliseUtr(utr);
  if (company_number !== undefined) data.company_number = normaliseCompanyNumber(company_number);
  if (bank_account_name !== undefined) data.bank_account_name = bank_account_name;
  if (bank_sort_code !== undefined)
    data.bank_sort_code = bank_sort_code ? formatSortCode(String(bank_sort_code)) : null;
  if (bank_account_number !== undefined) data.bank_account_number = bank_account_number;
  if (bank_iban !== undefined) data.bank_iban = bank_iban;
  if (payment_terms_days !== undefined) data.payment_terms_days = Number(payment_terms_days);
  if (invoice_prefix !== undefined) data.invoice_prefix = String(invoice_prefix).slice(0, 10);
  if (vat_registered !== undefined) data.vat_registered = Boolean(vat_registered);
  if (vat_number !== undefined) data.vat_number = normaliseVatNumber(vat_number);
  if (vat_rate_pct !== undefined) data.vat_rate_pct = Number(vat_rate_pct);
  if (vat_scheme !== undefined) data.vat_scheme = vat_scheme;
  if (vat_stagger !== undefined) data.vat_stagger = Number(vat_stagger);
  if (vat_flat_rate_bp !== undefined)
    data.vat_flat_rate_bp = vat_flat_rate_bp === null ? null : Number(vat_flat_rate_bp);
  if (logo_url !== undefined) data.logo_url = logo_url ?? null;

  const saved = await storage.upsertBillingProfile(user.id, data);
  return res.json(saved);
}

export async function uploadBillingLogo(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { fileData, contentType } = req.body;

    if (!fileData || !contentType) {
      return res.status(400).json({ error: "fileData and contentType are required" });
    }

    const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];
    if (!allowedTypes.includes(contentType)) {
      return res.status(400).json({ error: "Only image files are allowed" });
    }

    const buffer = Buffer.from(fileData, "base64");
    if (buffer.length > 2 * 1024 * 1024) {
      return res.status(400).json({ error: "Logo must be under 2 MB" });
    }

    const { randomUUID } = await import("crypto");
    const ext = contentType.split("/")[1].replace("jpeg", "jpg");
    const objectKey = `logos/${user.id}/${randomUUID()}.${ext}`;

    try {
      await ObjectStorageService.uploadBuffer(objectKey, contentType, buffer);
    } catch (uploadError: any) {
      console.error("Logo upload to object storage failed:", uploadError?.message);
      return res.status(500).json({ error: "Failed to upload logo" });
    }

    // Delete old logo from storage if one existed
    const existing = await storage.getBillingProfile(user.id);
    if (existing?.logo_url && !existing.logo_url.startsWith("http")) {
      const oldLogo = existing.logo_url;
      ObjectStorageService.deleteObject(oldLogo).catch((err) =>
        console.error(`[invoices] deleting old logo ${oldLogo} failed (orphaned object):`, err)
      );
    }

    await storage.upsertBillingProfile(user.id, { logo_url: objectKey });
    return res.json({ logo_url: objectKey, url: `/api/billing-profile/logo` });
  } catch (error) {
    console.error("Upload billing logo error:", error);
    return res.status(500).json({ error: "Failed to upload logo" });
  }
}

export async function getBillingLogo(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const profile = await storage.getBillingProfile(user.id);
    if (!profile?.logo_url) {
      return res.status(404).json({ error: "No logo" });
    }
    // If stored as a full URL (legacy), redirect
    if (profile.logo_url.startsWith("http")) {
      return res.redirect(profile.logo_url);
    }
    const buffer = await ObjectStorageService.downloadObjectBuffer(profile.logo_url);
    const ext = profile.logo_url.split(".").pop() ?? "jpg";
    const mime = ext === "png" ? "image/png" : ext === "gif" ? "image/gif" : "image/jpeg";
    res.set({ "Content-Type": mime, "Cache-Control": "private, max-age=3600" });
    return res.send(buffer);
  } catch (error: any) {
    if (error?.name === "NoSuchKey" || error?.Code === "NoSuchKey") {
      return res.status(404).json({ error: "Logo not found" });
    }
    console.error("Get billing logo error:", error);
    return res.status(500).json({ error: "Failed to retrieve logo" });
  }
}

export async function getBlankTemplate(req: Request, res: Response) {
  const user = (req as any).user;
  const format = (req.query.format as string) === "doc" ? "doc" : "pdf";
  const profile = await storage.getBillingProfile(user.id);
  if (!profile) {
    return res.status(400).json({
      error: "Add your business details in Books → My Business before downloading a template",
    });
  }
  if (format === "doc") {
    const docxBuffer = await renderBlankTemplateDoc(profile);
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="invoice-template-${profile.invoice_prefix}.docx"`
    );
    return res.send(docxBuffer);
  }
  const pdf = await renderBlankTemplatePDF(profile);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="invoice-template-${profile.invoice_prefix}.pdf"`
  );
  return res.send(pdf);
}

// ── Invoice list / detail ─────────────────────────────────────────────────────

export async function listInvoices(req: Request, res: Response) {
  const user = (req as any).user;
  const { status } = req.query;
  const conditions: ReturnType<typeof eq>[] = [eq(invoicesTable.freelancer_id, user.id)];
  if (status) conditions.push(eq(invoicesTable.status as any, status as string));
  // The job (Books entry) each invoice is for: linked by the entry's invoice_id,
  // or for a booking invoice by the booking. Same lookup as recordInvoicePaid.
  const byInvoice = alias(earnings_entries, "entry_by_invoice");
  const byBooking = alias(earnings_entries, "entry_by_booking");
  const rows = await db
    .select({
      invoice: invoicesTable,
      bookingJobId: bookings.jobId,
      invEntryId: byInvoice.id,
      invEntryDesc: byInvoice.description,
      bookEntryId: byBooking.id,
      bookEntryDesc: byBooking.description,
    })
    .from(invoicesTable)
    .leftJoin(bookings, eq(bookings.id, invoicesTable.booking_id))
    .leftJoin(
      byInvoice,
      and(eq(byInvoice.invoice_id, invoicesTable.id), eq(byInvoice.freelancer_id, user.id))
    )
    .leftJoin(
      byBooking,
      and(eq(byBooking.booking_id, invoicesTable.booking_id), eq(byBooking.freelancer_id, user.id))
    )
    .where(and(...conditions))
    .orderBy(desc(invoicesTable.created_at));
  return res.json(
    rows.map(({ invoice, bookingJobId, invEntryId, invEntryDesc, bookEntryId, bookEntryDesc }) => ({
      ...invoice,
      job_id: invoice.job_id ?? bookingJobId ?? null,
      job_entry_id: invEntryId ?? bookEntryId ?? null,
      job_description: invEntryDesc ?? bookEntryDesc ?? null,
    }))
  );
}

export async function getInvoice(req: Request, res: Response) {
  const user = (req as any).user;
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  const invoice = await storage.getInvoice(id);
  if (!invoice) return res.status(404).json({ error: "Not found" });
  if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });
  return res.json(invoice);
}

// ── Generate from booking ─────────────────────────────────────────────────────

export async function createInvoiceFromBooking(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const bookingId = parseInt(req.params.bookingId);
    if (isNaN(bookingId)) return res.status(400).json({ error: "Invalid booking id" });

    const [bookingRow] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);
    if (!bookingRow) return res.status(404).json({ error: "Booking not found" });
    if (bookingRow.freelancerId !== user.id) return res.status(403).json({ error: "Forbidden" });

    const existing = await storage.getInvoiceByBooking(bookingId);
    if (existing)
      return res
        .status(409)
        .json({ error: "Invoice already exists for this booking", invoiceId: existing.id });

    // Load related data
    const [billingProfile, jobRows] = await Promise.all([
      storage.getBillingProfile(user.id),
      db.select().from(jobs).where(eq(jobs.id, bookingRow.jobId)).limit(1),
    ]);
    const job = jobRows[0] ?? null;
    const booking = bookingRow;

    if (!billingProfile) {
      return res.status(422).json({
        error: "Add your business details in Books → My Business before creating an invoice",
        code: "NO_BILLING_PROFILE",
      });
    }

    const recruiterProfile = await storage.getRecruiterProfile(booking.employerId);
    const employerUser = await storage.getUser(booking.employerId);

    // Parse rate
    const rateRaw = booking.agreedRate ?? job?.rate ?? null;
    const parsed = parseRateToPence(rateRaw);

    // Derive quantity
    const qty = job ? deriveQuantity(job) : { quantity: 1, unit: "job" as const, confident: false };

    const unitPence = parsed.pence;
    const totalPence = unitPence != null ? lineTotalPence(qty.quantity, unitPence) : null;

    const lineItem = {
      description: job?.title ?? "Freelance services",
      quantity: qty.quantity,
      // When the rate couldn't be parsed, the price is 0 and `confident` is
      // false, which the invoice flags as "estimated" for the freelancer to fix.
      unit_price_pence: unitPence ?? 0,
      unit: qty.unit,
      total_pence: totalPence ?? 0,
      confident: parsed.confident && qty.confident,
      rate_raw: parsed.raw,
    };

    // Build from / to details
    const fromDetails = {
      name:
        billingProfile.trading_name ?? `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim(),
      address_line1: billingProfile.address_line1,
      address_line2: billingProfile.address_line2,
      city: billingProfile.city,
      postcode: billingProfile.postcode,
      country: billingProfile.country,
      email: billingProfile.email,
      phone: billingProfile.phone,
      utr: billingProfile.utr,
    };

    const toDetails = {
      company: recruiterProfile?.company_name ?? "",
      name: recruiterProfile?.contact_name ?? employerUser?.email ?? "",
      email: employerUser?.email ?? null,
    };

    const today = ukToday();
    const dueDate = addDays(today, billingProfile.payment_terms_days);
    const currency = booking.currency ?? job?.currency ?? "GBP";

    // Fold in the booking's billable extras: expenses flagged for the client
    // and not yet rebilled, plus any overtime from logged time. The base rate
    // line stays first; invoiceAmounts prices every line and totals them.
    const extras = await buildInvoiceExtras({
      freelancerId: user.id,
      bookingId,
      currency,
      billingProfile,
    });
    const amounts = invoiceAmounts([lineItem, ...extras.lines], billingProfile);

    // Allocate number inside transaction
    const invoiceNumber = await storage.allocateInvoiceNumber(billingProfile.id);

    const invoice = await storage.createInvoice({
      freelancer_id: user.id,
      booking_id: bookingId,
      invoice_number: invoiceNumber,
      status: "draft",
      from_details: fromDetails as any,
      to_details: toDetails as any,
      line_items: amounts.lines as any,
      currency,
      subtotal_pence: amounts.subtotal_pence,
      vat_pence: amounts.vat_pence,
      total_pence: amounts.total_pence,
      issue_date: today,
      due_date: dueDate,
    });

    // Mark the folded-in expenses rebilled so a later invoice can't double-bill
    // them. Non-fatal: the booking already has an invoice now, so a re-run is
    // blocked by the duplicate check above regardless.
    if (extras.rebilledExpenseIds.length) {
      await Promise.all(
        extras.rebilledExpenseIds.map((id) =>
          storage
            .updateExpense(id, user.id, { rebilled: true })
            .catch((err) => console.error(`marking expense ${id} rebilled failed:`, err))
        )
      );
    }

    // Ensure earnings entry exists for this booking, then link it to the invoice (non-blocking)
    if (job)
      seedEntryFromBooking(booking, job).catch((err) =>
        console.error(`seedEntryFromBooking failed for booking ${booking.id}:`, err)
      );
    linkInvoiceToEntry(invoice).catch((err) =>
      console.error(`linkInvoiceToEntry failed for invoice ${invoice.id}:`, err)
    );

    // Generate initial PDF
    try {
      const pdfBuffer = await renderInvoicePDF({ invoice, billingProfile });
      const pdfKey = await storeInvoicePDF(user.id, invoice.id, pdfBuffer);
      await storage.updateInvoice(invoice.id, { pdf_key: pdfKey });
      (invoice as any).pdf_key = pdfKey;
    } catch (pdfErr) {
      console.error("PDF generation failed (non-fatal):", pdfErr);
    }

    const lowConfidence = !lineItem.confident;
    return res.status(201).json({ invoice, lowConfidence });
  } catch (err) {
    console.error("createInvoiceFromBooking error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// ── Blank invoice ─────────────────────────────────────────────────────────────

export async function createBlankInvoice(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const billingProfile = await storage.getBillingProfile(user.id);
    if (!billingProfile) {
      return res.status(422).json({
        error: "Add your business details in Books → My Business first",
        code: "NO_BILLING_PROFILE",
      });
    }

    const today = ukToday();
    const dueDate = addDays(today, billingProfile.payment_terms_days);
    const invoiceNumber = await storage.allocateInvoiceNumber(billingProfile.id);

    const fromDetails = {
      name:
        billingProfile.trading_name ?? `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim(),
    };

    const invoice = await storage.createInvoice({
      freelancer_id: user.id,
      invoice_number: invoiceNumber,
      status: "draft",
      from_details: fromDetails as any,
      to_details: {} as any,
      line_items: [] as any,
      currency: "GBP",
      subtotal_pence: 0,
      vat_pence: 0,
      total_pence: 0,
      issue_date: today,
      due_date: dueDate,
    });

    return res.status(201).json(invoice);
  } catch (err) {
    console.error("createBlankInvoice error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// ── Edit draft ────────────────────────────────────────────────────────────────

export async function updateInvoice(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

    const invoice = await storage.getInvoice(id);
    if (!invoice) return res.status(404).json({ error: "Not found" });
    if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });
    if (invoice.status !== "draft")
      return res.status(409).json({
        error:
          "Only draft invoices can be edited. To correct a sent invoice, cancel it and create a new one.",
      });

    const {
      booking_id,
      job_id,
      from_details,
      to_details,
      line_items,
      currency,
      subtotal_pence,
      vat_pence,
      total_pence,
      issue_date,
      due_date,
      po_number,
      notes,
    } = req.body;
    const updates: any = {};
    if (booking_id !== undefined)
      updates.booking_id = booking_id === null ? null : Number(booking_id);
    if (job_id !== undefined) updates.job_id = job_id === null ? null : Number(job_id);
    if (from_details !== undefined) updates.from_details = from_details;
    if (to_details !== undefined) updates.to_details = to_details;
    if (line_items !== undefined) updates.line_items = line_items;
    if (currency !== undefined) updates.currency = currency;
    // VAT and total are always worked out here from the net subtotal and the
    // rate in invoice settings — never taken from the client.
    void vat_pence;
    void total_pence;
    if (Array.isArray(line_items)) {
      // The lines decide the amounts: each line rounded to the penny, the
      // subtotal their sum, VAT on the subtotal. The client's own subtotal
      // and total are ignored.
      const a = invoiceAmounts(line_items, await storage.getBillingProfile(user.id));
      updates.line_items = a.lines;
      updates.subtotal_pence = a.subtotal_pence;
      updates.vat_pence = a.vat_pence;
      updates.total_pence = a.total_pence;
    } else if (subtotal_pence !== undefined) {
      const net = Math.max(0, Math.round(Number(subtotal_pence) || 0));
      const t = invoiceTotals(net, await storage.getBillingProfile(user.id));
      updates.subtotal_pence = net;
      updates.vat_pence = t.vat_pence;
      updates.total_pence = t.total_pence;
    }
    if (issue_date !== undefined) updates.issue_date = issue_date;
    if (due_date !== undefined) updates.due_date = due_date;
    if (po_number !== undefined) updates.po_number = po_number || null;
    if (notes !== undefined) updates.notes = notes;

    const updated = await storage.updateInvoice(id, updates);

    // Regenerate PDF on edit
    if (updated) {
      try {
        const billingProfile = await storage.getBillingProfile(user.id);
        if (billingProfile) {
          const pdfBuffer = await renderInvoicePDF({ invoice: updated, billingProfile });
          const pdfKey = await storeInvoicePDF(user.id, id, pdfBuffer);
          await storage.updateInvoice(id, { pdf_key: pdfKey });
        }
      } catch (pdfErr) {
        console.error("PDF regeneration failed (non-fatal):", pdfErr);
      }
    }

    return res.json(updated);
  } catch (err) {
    console.error("updateInvoice error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// ── PDF download ──────────────────────────────────────────────────────────────

export async function getInvoicePDF(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

    const invoice = await storage.getInvoice(id);
    if (!invoice) return res.status(404).json({ error: "Not found" });
    if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });

    // Always regenerate and stream directly — avoids R2 CORS issues on redirect
    const billingProfile = await storage.getBillingProfile(user.id);
    if (!billingProfile) return res.status(422).json({ error: "Billing profile not set up" });
    const earningsEntry = invoice.booking_id
      ? await storage.getEarningsEntryByBooking(invoice.booking_id)
      : await storage.getEarningsEntryByInvoice(invoice.id);
    const pdfBuffer = await renderInvoicePDF({
      invoice,
      billingProfile,
      jobRef: (earningsEntry as any)?.job_ref ?? null,
    });
    // Store in background (non-blocking)
    storeInvoicePDF(user.id, id, pdfBuffer)
      .then((key) => storage.updateInvoice(id, { pdf_key: key }))
      .catch((e) => console.error("PDF store failed (non-fatal):", e));
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${invoice.invoice_number}.pdf"`,
    });
    return res.send(pdfBuffer);
  } catch (err) {
    console.error("getInvoicePDF error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// ── Message draft ─────────────────────────────────────────────────────────────

export async function getMessageDraft(req: Request, res: Response) {
  const user = (req as any).user;
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const invoice = await storage.getInvoice(id);
  if (!invoice) return res.status(404).json({ error: "Not found" });
  if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });

  const to = (invoice.to_details as any) ?? {};
  const fromName = ((invoice.from_details as any) ?? {}).name ?? "the freelancer";
  const clientName = to.company_name ?? to.contact_name ?? "there";
  const currency = invoice.currency ?? "GBP";
  const total =
    invoice.total_pence != null ? formatMoney(invoice.total_pence, currency) : "(amount TBC)";
  const dueStr = invoice.due_date
    ? `due ${fmtDate(invoice.due_date)}`
    : "payment due as per our terms";

  const lineItems: any[] = Array.isArray(invoice.line_items) ? invoice.line_items : [];
  const eventDesc = lineItems[0]?.description ?? "the services provided";

  let payment = "";
  if (invoice.notes) payment = `\n\nPayment details and terms are included in the attached PDF.`;

  const text = `Hi ${clientName},

Please find attached invoice ${invoice.invoice_number} for ${eventDesc} — ${total}, ${dueStr}.

If you have any questions please don't hesitate to get in touch.${payment}

Thanks,
${fromName}`;

  return res.json({ text });
}

// ── Send through messaging ────────────────────────────────────────────────────

export async function sendInvoiceViaMessage(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

    const invoice = await storage.getInvoice(id);
    if (!invoice) return res.status(404).json({ error: "Not found" });
    if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });
    if (invoice.status !== "draft") return res.status(409).json({ error: "Invoice already sent" });

    const { message: bodyText } = req.body;
    if (!bodyText || typeof bodyText !== "string" || !bodyText.trim()) {
      return res.status(400).json({ error: "message body is required" });
    }

    // Resolve recipient
    let recipientUserId: number;
    if (invoice.booking_id) {
      const [bRow] = await db
        .select()
        .from(bookings)
        .where(eq(bookings.id, invoice.booking_id))
        .limit(1);
      if (!bRow) return res.status(422).json({ error: "Booking not found" });
      recipientUserId = bRow.employerId;
    } else {
      const explicit = parseInt(req.body.recipient_user_id);
      if (isNaN(explicit))
        return res
          .status(400)
          .json({ error: "recipient_user_id required for invoices without a booking" });
      const recipient = await storage.getUser(explicit);
      if (!recipient) return res.status(404).json({ error: "Recipient user not found" });
      recipientUserId = explicit;
    }

    // Get or create conversation
    const conversation = await storage.getOrCreateConversation(user.id, recipientUserId);

    // Create the message
    const msgData = {
      conversation_id: conversation.id,
      sender_id: user.id,
      content: bodyText.trim(),
      is_read: false,
      is_system_message: false,
    };
    const parsed = insertMessageSchema.safeParse(msgData);
    if (!parsed.success) return res.status(400).json({ error: "Invalid message data" });
    const message = await storage.sendMessage(parsed.data);

    // Resolve PDF buffer — generate on the fly for blank invoices that have no stored PDF
    let pdfBuffer: Buffer | null = null;
    try {
      if (!invoice.pdf_key) {
        console.log(`[invoice-send] no pdf_key for invoice ${invoice.id}, generating now`);
        const billingProfile = await storage.getBillingProfile(user.id);
        if (!billingProfile) {
          console.warn(`[invoice-send] no billing profile for user ${user.id}, skipping PDF`);
        } else {
          pdfBuffer = await renderInvoicePDF({ invoice, billingProfile });
          console.log(`[invoice-send] PDF rendered, size=${pdfBuffer.length}, storing...`);
          try {
            const freshKey = await storeInvoicePDF(user.id, invoice.id, pdfBuffer);
            await storage.updateInvoice(invoice.id, { pdf_key: freshKey });
            (invoice as any).pdf_key = freshKey;
            console.log(`[invoice-send] PDF stored, key=${freshKey}`);
          } catch (storeErr) {
            console.error("[invoice-send] PDF storage failed (buffer still in memory):", storeErr);
            // pdfBuffer is still usable for the email attachment even if storage failed
          }
        }
      } else {
        console.log(
          `[invoice-send] downloading existing PDF for invoice ${invoice.id}, key=${invoice.pdf_key}`
        );
        pdfBuffer = await ObjectStorageService.downloadObjectBuffer(invoice.pdf_key);
        console.log(`[invoice-send] PDF downloaded, size=${pdfBuffer.length}`);
      }
    } catch (pdfErr) {
      console.error("[invoice-send] PDF resolution failed:", pdfErr);
    }

    // Cache the buffer for the email regardless of whether it was stored in object storage
    const PDF_EMAIL_CAP = 8 * 1024 * 1024;
    if (pdfBuffer && pdfBuffer.length <= PDF_EMAIL_CAP) {
      (message as any)._pdfAttachment = {
        content: pdfBuffer.toString("base64"),
        filename: `${invoice.invoice_number}.pdf`,
        type: "application/pdf",
        disposition: "attachment" as const,
      };
    }

    // Attach the PDF to the message row (needs an object_path, so only when stored)
    if (pdfBuffer && invoice.pdf_key) {
      try {
        await storage.createMessageAttachment({
          message_id: message.id,
          object_path: invoice.pdf_key,
          original_filename: `${invoice.invoice_number}.pdf`,
          file_type: "application/pdf",
          file_size: pdfBuffer.length,
          scan_status: "safe" as const,
          moderation_status: "approved" as const,
        });
        console.log(`[invoice-send] message attachment row created for message ${message.id}`);
      } catch (attachErr) {
        console.error("[invoice-send] createMessageAttachment failed:", attachErr);
      }
    } else {
      console.warn(
        `[invoice-send] skipping message attachment row: pdfBuffer=${!!pdfBuffer}, pdf_key=${invoice.pdf_key}`
      );
    }

    // Websocket push + in-app notification + email — mirrors the message controller path
    try {
      const recipient = await storage.getUser(recipientUserId);
      const freelancerProfile = await storage.getFreelancerProfile(user.id);
      const senderName = freelancerProfile
        ? `${freelancerProfile.first_name ?? ""} ${freelancerProfile.last_name ?? ""}`.trim() ||
          user.email
        : user.email;

      // 1. WebSocket — instant delivery to recipient and sender
      try {
        const { wsService } = await import("../websocket/websocketService.js");
        wsService.broadcastNewMessage(
          recipientUserId,
          message,
          { first_name: null, last_name: null, company_name: null },
          conversation.id
        );
        wsService.broadcastConversationUpdated(recipientUserId, conversation.id);
        // Sender only needs a conversation-list refresh, not a "new message" notification
        wsService.broadcastConversationUpdated(user.id, conversation.id);
      } catch (wsErr) {
        console.error("Invoice WS broadcast failed (non-fatal):", wsErr);
      }

      // 2. In-app notification
      try {
        await storage.createNotification({
          user_id: recipientUserId,
          type: "new_message",
          title: "Invoice received",
          message: `${senderName} sent you invoice ${invoice.invoice_number}`,
          related_entity_type: "message",
          related_entity_id: message.id,
          action_url: `/dashboard?tab=messages&conversation=${conversation.id}`,
          metadata: JSON.stringify({ sender_id: user.id, conversation_id: conversation.id }),
        });
      } catch (notifErr) {
        console.error("Invoice notification creation failed (non-fatal):", notifErr);
      }

      // 3. Email — bypass the email_messages preference gate for invoice sends
      //    (financial document, not a chat message — recipient must receive it)
      if (recipient) {
        try {
          const { sendEmail } = await import("../utils/emailService");
          const tmpl = await import("../utils/emailTemplates");
          const conversationUrl = `${SITE_URL}/dashboard?tab=messages&conversationId=${conversation.id}`;

          // Resolve job title for the email body
          let jobTitle: string | undefined;
          try {
            const jobId =
              invoice.job_id ??
              (invoice.booking_id
                ? (
                    await db
                      .select({ jobId: bookings.jobId })
                      .from(bookings)
                      .where(eq(bookings.id, invoice.booking_id))
                      .limit(1)
                  )[0]?.jobId
                : null);
            if (jobId) {
              const [jobRow] = await db
                .select({ title: jobs.title })
                .from(jobs)
                .where(eq(jobs.id, jobId))
                .limit(1);
              jobTitle = jobRow?.title;
            }
          } catch {
            /* non-fatal */
          }

          const { subject, html } = tmpl.invoiceNotificationEmail({
            recipientName: recipient.email,
            senderName,
            invoiceNumber: invoice.invoice_number,
            jobTitle,
            conversationUrl,
          });
          const pdfAtt = (message as any)._pdfAttachment;
          console.log(
            `[invoice-send] sending email to ${recipient.email}, pdfAtt=${!!pdfAtt}, subject="${subject}"`
          );
          await sendEmail({
            to: recipient.email,
            subject,
            html,
            ...(pdfAtt ? { attachments: [pdfAtt] } : {}),
          });
          console.log(`[invoice-send] ✅ email sent to ${recipient.email}`);
        } catch (emailErr: any) {
          console.error(
            `[invoice-send] ❌ email to ${recipient?.email} FAILED:`,
            emailErr?.message ?? emailErr,
            emailErr?.response?.body ?? ""
          );
        }
      }
    } catch (outerErr) {
      console.error("Invoice post-send notifications failed (non-fatal):", outerErr);
    }

    // Mark invoice sent
    const sentInvoice = await storage.markInvoiceSent(id, message.id, false);
    if (sentInvoice)
      linkInvoiceToEntry(sentInvoice).catch((err) =>
        console.error(`linkInvoiceToEntry failed for invoice ${id}:`, err)
      );

    return res.json({ messageId: message.id, conversationId: conversation.id });
  } catch (err) {
    console.error("sendInvoiceViaMessage error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// ── Mark sent externally ──────────────────────────────────────────────────────

export async function markSentExternally(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
    const invoice = await storage.getInvoice(id);
    if (!invoice) return res.status(404).json({ error: "Not found" });
    if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });
    if (invoice.status !== "draft") return res.status(409).json({ error: "Invoice already sent" });
    const updated = await storage.markInvoiceSent(id, 0, true);
    if (updated)
      linkInvoiceToEntry(updated).catch((err) =>
        console.error(`linkInvoiceToEntry failed for invoice ${id}:`, err)
      );
    return res.json(updated);
  } catch (err) {
    console.error("markSentExternally error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// ── Mark paid ─────────────────────────────────────────────────────────────────

export async function markInvoicePaid(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
    const invoice = await storage.getInvoice(id);
    if (!invoice) return res.status(404).json({ error: "Not found" });
    if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });
    if (invoice.status === "paid" || invoice.status === "cancelled") {
      return res.status(409).json({ error: `Invoice is already ${invoice.status}` });
    }
    const { amount_pence, paid_date } = req.body;
    const paidAt = paid_date ? new Date(paid_date) : undefined;
    const updated = await storage.markInvoicePaid(id, amount_pence, paidAt);
    if (updated)
      recordInvoicePaid(updated).catch((err) =>
        console.error(`recordInvoicePaid failed for invoice ${id}:`, err)
      );
    return res.json(updated);
  } catch (err) {
    console.error("markInvoicePaid error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// ── Cancel ─────────────────────────────────────────────────────────────────────

// ── Manual status override ────────────────────────────────────────────────────
// Lets the freelancer manually set any status — needed when invoicing external
// clients (download PDF, send by email, then mark as Sent here).

export async function setInvoiceStatus(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

    const VALID = ["draft", "sent", "overdue", "paid", "cancelled"] as const;
    const { status } = req.body as { status?: unknown };
    if (!VALID.includes(status as (typeof VALID)[number])) {
      return res.status(400).json({ error: `status must be one of: ${VALID.join(", ")}` });
    }

    const invoice = await storage.getInvoice(id);
    if (!invoice) return res.status(404).json({ error: "Not found" });
    if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });

    const updates: Record<string, unknown> = { status };
    if (status === "paid" && !invoice.paid_at) updates.paid_at = new Date();
    if (status === "sent" && !invoice.sent_at) {
      updates.sent_at = new Date();
      updates.marked_sent_externally = true;
    }

    const updated = await storage.updateInvoice(id, updates);
    if (updated && status === "sent")
      linkInvoiceToEntry(updated).catch((err) =>
        console.error(`linkInvoiceToEntry failed for invoice ${id}:`, err)
      );
    if (updated && status === "paid")
      recordInvoicePaid(updated).catch((err) =>
        console.error(`recordInvoicePaid failed for invoice ${id}:`, err)
      );
    return res.json(updated);
  } catch (err) {
    console.error("setInvoiceStatus error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

export async function cancelInvoice(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
    const invoice = await storage.getInvoice(id);
    if (!invoice) return res.status(404).json({ error: "Not found" });
    if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });
    if (invoice.status === "paid")
      return res.status(409).json({ error: "Cannot cancel a paid invoice" });
    const updated = await storage.updateInvoice(id, { status: "cancelled" });
    unlinkInvoiceFromEntry(id).catch((err) =>
      console.error(`unlinkInvoiceFromEntry failed for invoice ${id}:`, err)
    );
    return res.json(updated);
  } catch (err) {
    console.error("cancelInvoice error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

/**
 * POST /api/invoices/:id/correct
 *
 * Creates a correction draft:
 * - Cancels the original invoice (unless already cancelled)
 * - Clears payment fields from the linked earnings entry so the correction can re-link
 * - Creates a new draft with the same details and a new invoice number
 * - Sets replaces_invoice_id on the new draft
 */
export async function correctInvoice(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
    const original = await storage.getInvoice(id);
    if (!original) return res.status(404).json({ error: "Not found" });
    if (original.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });
    if (original.status === "draft")
      return res
        .status(409)
        .json({ error: "Draft invoices do not need a correction — edit them directly" });

    // Cancel the original and clear the earnings entry link
    if (original.status !== "cancelled") {
      await storage.updateInvoice(id, { status: "cancelled" });
      unlinkInvoiceFromEntry(id, { replacedBy: true }).catch((err) =>
        console.error(`unlinkInvoiceFromEntry (correction) failed for invoice ${id}:`, err)
      );
    }

    const billingProfile = await storage.getBillingProfile(user.id);
    if (!billingProfile)
      return res
        .status(422)
        .json({ error: "Billing profile not found", code: "NO_BILLING_PROFILE" });

    const invoiceNumber = await storage.allocateInvoiceNumber(billingProfile.id);

    const correction = await storage.createInvoice({
      freelancer_id: user.id,
      booking_id: original.booking_id ?? undefined,
      invoice_number: invoiceNumber,
      status: "draft",
      from_details: original.from_details as any,
      to_details: original.to_details as any,
      line_items: original.line_items as any,
      currency: original.currency,
      subtotal_pence: original.subtotal_pence,
      vat_pence: original.vat_pence,
      total_pence: original.total_pence,
      issue_date: ukToday(),
      due_date: original.due_date ?? undefined,
      notes: original.notes ?? undefined,
      po_number: original.po_number ?? undefined,
      replaces_invoice_id: id,
    });

    return res.status(201).json(correction);
  } catch (err) {
    console.error("correctInvoice error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

export async function archiveInvoice(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
    const invoice = await storage.getInvoice(id);
    if (!invoice) return res.status(404).json({ error: "Not found" });
    if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });
    if (invoice.status === "draft")
      return res.status(409).json({ error: "Delete drafts rather than archiving them" });
    const updated = await storage.updateInvoice(id, { archived: true } as any);
    return res.json(updated);
  } catch (err) {
    console.error("archiveInvoice error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

export async function unarchiveInvoice(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
    const invoice = await storage.getInvoice(id);
    if (!invoice) return res.status(404).json({ error: "Not found" });
    if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });
    const updated = await storage.updateInvoice(id, { archived: false } as any);
    return res.json(updated);
  } catch (err) {
    console.error("unarchiveInvoice error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// ── Reminder draft ────────────────────────────────────────────────────────────

const REMINDER_TONES: Record<string, string> = {
  due_soon:
    "This is a friendly reminder that the invoice above is due in 3 days. Please let me know if you have any questions.",
  overdue_1:
    "I hope all is well. I wanted to flag that invoice {{number}} became due yesterday. If payment has already been sent, please disregard this message. If not, could you let me know when I can expect it?",
  overdue_7:
    "I'm following up on invoice {{number}}, which is now 7 days overdue. Could you please confirm a payment date so I can update my records?",
  overdue_14:
    "Invoice {{number}} remains unpaid, now 14 days past the due date. I'd be grateful if you could arrange payment or get in touch to discuss any issues.",
  final:
    "Invoice {{number}} is now 30 days overdue. I am writing to formally request payment in accordance with the agreed terms. If payment is not received within the next 7 days I will need to consider next steps.\n\n(Note: Under the Late Payment of Commercial Debts (Interest) Act 1998, statutory interest may be applicable on overdue amounts. Whether to pursue this is your decision — this is information, not legal advice.)",
};

export async function getReminderDraft(req: Request, res: Response) {
  const user = (req as any).user;
  const id = parseInt(req.params.id);
  const stage = req.query.stage as string;
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  if (!REMINDER_TONES[stage]) return res.status(400).json({ error: "Invalid stage" });

  const invoice = await storage.getInvoice(id);
  if (!invoice) return res.status(404).json({ error: "Not found" });
  if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });

  const to = (invoice.to_details as any) ?? {};
  const clientName = to.company_name ?? to.contact_name ?? "there";
  const fromDetails = (invoice.from_details as any) ?? {};
  const fromName = fromDetails.name ?? user.email;
  const currency = invoice.currency ?? "GBP";
  const total = invoice.total_pence != null ? formatMoney(invoice.total_pence, currency) : "";

  const tone = REMINDER_TONES[stage].replace(/\{\{number\}\}/g, invoice.invoice_number);

  const text = `Hi ${clientName},

Re: Invoice ${invoice.invoice_number}${total ? ` — ${total}` : ""}${invoice.due_date ? ` (due ${fmtDate(invoice.due_date)})` : ""}

${tone}

Thanks,
${fromName}`;

  return res.json({ text, stage });
}

export async function recordReminderAction(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

    const { stage, action, message_id } = req.body;
    const validStages = ["due_soon", "overdue_1", "overdue_7", "overdue_14", "final"];
    const validActions = ["sent", "copied", "dismissed", "snoozed"];
    if (!validStages.includes(stage)) return res.status(400).json({ error: "Invalid stage" });
    if (!validActions.includes(action)) return res.status(400).json({ error: "Invalid action" });

    const invoice = await storage.getInvoice(id);
    if (!invoice) return res.status(404).json({ error: "Not found" });
    if (invoice.freelancer_id !== user.id) return res.status(403).json({ error: "Forbidden" });

    const reminder = await storage.recordReminder({
      invoice_id: id,
      stage,
      action,
      message_id: message_id ?? null,
    });
    return res.json(reminder);
  } catch (err) {
    console.error("recordReminderAction error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// ── Export CSV ─────────────────────────────────────────────────────────────────

export async function exportInvoicesCSV(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { from, to } = req.query as { from?: string; to?: string };

    let list = await storage.getInvoicesByFreelancer(user.id);

    if (from) list = list.filter((inv) => inv.issue_date && inv.issue_date >= from);
    if (to) list = list.filter((inv) => inv.issue_date && inv.issue_date <= to);

    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Invoices");

    ws.columns = [
      { header: "Invoice Number", key: "number", width: 18 },
      { header: "Issue Date", key: "issue_date", width: 14 },
      { header: "Due Date", key: "due_date", width: 14 },
      { header: "Client", key: "client", width: 30 },
      { header: "Description", key: "description", width: 40 },
      { header: "Currency", key: "currency", width: 10 },
      { header: "Net", key: "net", width: 14 },
      { header: "VAT", key: "vat", width: 14 },
      { header: "Gross", key: "gross", width: 14 },
      { header: "Paid Date", key: "paid_date", width: 14 },
      { header: "Status", key: "status", width: 12 },
    ];

    for (const inv of list) {
      const to_d = (inv.to_details as any) ?? {};
      const lineItems: any[] = Array.isArray(inv.line_items) ? inv.line_items : [];
      const desc = lineItems
        .map((l: any) => l.description)
        .filter(Boolean)
        .join("; ");
      ws.addRow({
        number: inv.invoice_number,
        issue_date: inv.issue_date ?? "",
        due_date: inv.due_date ?? "",
        client: to_d.company_name ?? to_d.contact_name ?? "",
        description: desc,
        currency: inv.currency,
        net: inv.subtotal_pence / 100,
        vat: (inv.vat_pence ?? 0) / 100,
        gross: inv.total_pence / 100,
        paid_date: inv.paid_at ? ukDate(inv.paid_at) : "",
        status: inv.status,
      });
    }

    // Style header row
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1B2A4A" } };
    headerRow.alignment = { vertical: "middle" };
    headerRow.height = 20;

    // Format money columns as number
    ["net", "vat", "gross"].forEach((col) => {
      ws.getColumn(col).numFmt = "#,##0.00";
    });

    // Freeze header row + auto-filter
    ws.views = [{ state: "frozen", ySplit: 1 }];
    ws.autoFilter = { from: "A1", to: "K1" };

    // Alternate row shading
    ws.eachRow((row, rowNum) => {
      if (rowNum > 1 && rowNum % 2 === 0) {
        row.eachCell((cell) => {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF9FAFB" } };
        });
      }
    });

    res.set({
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="invoices.xlsx"',
    });
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("exportInvoicesCSV error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function formatMoney(pence: number, currency: string): string {
  const amount = pence / 100;
  const symbol =
    currency === "GBP" ? "£" : currency === "USD" ? "$" : currency === "EUR" ? "€" : `${currency} `;
  return `${symbol}${amount.toLocaleString("en-GB", { minimumFractionDigits: 2 })}`;
}
