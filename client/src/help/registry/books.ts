import type { HelpEntry } from "../types";

// Copy rules: one sentence, say what it does for the user, British English,
// no "click here", never restate the label.
const entries: HelpEntry[] = [
  // ── Books tab (dashboard entry-point) ──────────────────────────────────────
  {
    key: "dashboard.tab.books",
    scope: "feature",
    title: "Books",
    body: "Your financial hub: earnings, invoices, expenses, mileage, time and kit, with every part listed in the panel beside it.",
    audience: ["freelancer"],
    priority: 9,
    oncePerUser: true,
    minVisits: 2,
    maxVisits: 12,
    version: 2,
  },

  // ── Overview ───────────────────────────────────────────────────────────────
  {
    key: "books.section.overview",
    scope: "feature",
    title: "Overview",
    body: "Your tax year at a glance: earnings, expenses, profit and an estimate of the tax and National Insurance to put aside.",
    audience: ["freelancer"],
    priority: 8,
    oncePerUser: true,
    minVisits: 2,
    maxVisits: 12,
    version: 2,
    detail: {
      paragraphs: [
        "Overview is where Books opens. The tiles at the top show this tax year's earnings, expenses, profit and estimated tax and National Insurance; below them are your monthly profit and loss, where your money went, your Making Tax Digital quarters and, if you're VAT registered, your VAT return figures.",
        "Finding your way around: on a computer, every part of Books is listed in the navy panel on the left. Money in holds Earnings, Invoices and Clients; Money out holds Expenses and Mileage; Records holds Time, Kit register and Calendar. My Business and Import sit below them. On a phone or a narrow window the panel folds into one button at the top that names where you are; tap it to see the same list.",
        "Setting your business up happens in My Business, not here. While your business details are missing, an orange box on the Overview takes you there, because invoices can't be raised without them. The tax estimate uses the settings saved in My Business, under Tax settings.",
        "Tips and How to sit under the panel. Tips turns these hints on and off; How to opens this guide for whichever part of Books you're in.",
      ],
      canDo: [
        "Move to another part of Books from the panel, or from the button at the top on a phone",
        "Download your year-end workbook for your accountant",
        "Open My Business from the orange prompt or the VAT return's Settings button",
      ],
      seeAlso: ["books.section.business", "books.section.earnings"],
    },
  },

  // ── My Business ────────────────────────────────────────────────────────────
  {
    key: "books.business.details",
    scope: "field",
    title: "Business details",
    body: "Entered once, in My Business, and used on every invoice and on the workbook you send your accountant.",
    audience: ["freelancer"],
    version: 2,
    detail: {
      manualOrder: 10,
      paragraphs: [
        "Your trading name and address go at the top of every invoice, so you can't raise one until they're in. Until then the Overview shows an orange prompt that brings you here.",
        "Your UTR and company number are printed on invoices and on the year-end workbook. Turn on VAT registered and add your VAT number and the rate you charge to add VAT to every new invoice.",
      ],
    },
  },
  {
    key: "books.business.snapshot",
    scope: "field",
    body: "Each invoice keeps the details it was sent with, so correcting an old invoice means issuing a replacement.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.vat.summary",
    scope: "field",
    body: "VAT you charge belongs to HMRC and VAT you reclaim isn't a cost, so neither is in your profit. This is the VAT for the same tax year. The VAT return card below splits it into the quarters you file.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.business.vat",
    scope: "field",
    body: "Turning this on adds VAT to every new invoice; your earnings stay net because the VAT belongs to HMRC.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.business.vatScheme",
    scope: "field",
    body: "Your VAT scheme decides when VAT is due and which costs you can reclaim; your quarter pattern is on your VAT registration certificate.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.business.utr",
    scope: "field",
    body: "Your ten-digit Unique Taxpayer Reference from HMRC, printed on your invoices and the workbook.",
    audience: ["freelancer"],
    version: 1,
  },

  // ── Earnings ───────────────────────────────────────────────────────────────
  {
    key: "books.section.earnings",
    scope: "feature",
    title: "Earnings",
    body: "Every gig you've worked, with gross pay, tax-year totals and an Excel workbook you can send your accountant.",
    audience: ["freelancer"],
    priority: 8,
    oncePerUser: true,
    minVisits: 2,
    maxVisits: 12,
    version: 2,
    detail: {
      paragraphs: [
        "Earnings is the record of work you've done and what you were paid for it. Each line is one job: a date, a description, a client and a gross amount, with a status that tracks it from finished to paid.",
        "Jobs are grouped by month, newest first, and each month shows its own total. This list shows work dated today or earlier; upcoming jobs are in My jobs, above it, and move here once their date passes.",
        "The figures here feed your tax-year totals, the charts on the Overview and the tax estimate. Anything flagged for review is left out of those totals until you've checked it.",
        "Totals are in pounds. A job paid in another currency is listed here but not added to any total, because the books hold no exchange rate; Overview tells you how many there are. Record the sterling amount that reached your bank and it counts.",
      ],
      canDo: [
        "Filter the list by status, or show only the entries that need review or are in another currency",
        "Collapse a month you're not working in; it stays collapsed next time",
        "Select several jobs and change their status together",
        "Open any line to see the brief, hours, receipts, mileage and invoice for that job",
      ],
      cannotDo: [
        "See upcoming jobs in this list — they're in My jobs, above it, until their date passes",
      ],
    },
  },
  {
    key: "books.earnings.sync",
    scope: "action",
    title: "Sync",
    body: "Imports all your confirmed and completed EventLink bookings as expected earnings — no manual entry needed.",
    audience: ["freelancer"],
    priority: 7,
    oncePerUser: true,
    minVisits: 1,
    maxVisits: 10,
    version: 1,
    detail: {
      manualOrder: 20,
      paragraphs: [
        "Sync looks at every EventLink booking you've been hired for and makes sure each one is accounted for.",
      ],
      seeAlso: ["books.earnings.addJob"],
    },
  },
  {
    key: "books.earnings.logPayment",
    scope: "action",
    title: "Recording a payment",
    body: "Mark an expected earning as received so your outstanding total stays accurate.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      manualOrder: 40,
      paragraphs: [
        "Press the status badge on a line to change it. Choosing Paid asks for the date the money arrived and the amount, which defaults to the gross figure.",
        "The paid date matters more than the work date: your tax figures count income in the year you were paid, so a job worked in March and paid in April belongs to the April side of the tax year.",
        "If the client paid less than the gross — a deduction, a fee, a part payment — enter what actually arrived.",
      ],
      canDo: [
        "Set a paid date in the past",
        "Mark many jobs paid at once from the selection bar, using the work date, the end of the following month, or a date you choose",
        "Undo a bulk change from the notice that appears for 30 seconds afterwards",
      ],
      cannotDo: [
        "Change the status of a job linked to an invoice from here — mark the invoice paid in Invoices and the job follows",
      ],
      seeAlso: ["books.earnings.status"],
    },
  },

  // ── Expenses ───────────────────────────────────────────────────────────────
  {
    key: "books.section.expenses",
    scope: "feature",
    title: "Expenses",
    body: "Track deductible costs against each job so you're ready when HMRC asks.",
    audience: ["freelancer"],
    priority: 7,
    oncePerUser: true,
    minVisits: 3,
    maxVisits: 12,
    version: 1,
  },
  {
    key: "books.expenses.addExpense",
    scope: "action",
    body: "Record a business cost with a receipt photo; grouped by category for your tax return.",
    audience: ["freelancer"],
    version: 1,
  },

  // ── Mileage ────────────────────────────────────────────────────────────────
  {
    key: "books.section.mileage",
    scope: "feature",
    title: "Mileage",
    body: "Log business trips at the HMRC approved rate so you don't miss a deductible penny.",
    audience: ["freelancer"],
    priority: 6,
    oncePerUser: true,
    minVisits: 3,
    maxVisits: 12,
    version: 1,
  },
  {
    key: "books.mileage.addTrip",
    scope: "action",
    body: "Record a journey — enter the postcode pair and the mileage is calculated automatically.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.mileage.billable",
    scope: "field",
    body: "Mark this trip as billable if you plan to recharge the travel cost to the client. Billable trips appear in the work record your client can see — unmarked trips stay private.",
    audience: ["freelancer"],
    version: 1,
  },

  // ── Kit register ───────────────────────────────────────────────────────────
  {
    key: "books.section.kit",
    scope: "feature",
    title: "Kit register",
    body: "Your equipment, for insurance and proof of ownership. A purchase counts towards your tax through its linked expense.",
    audience: ["freelancer"],
    priority: 5,
    oncePerUser: true,
    minVisits: 4,
    maxVisits: 12,
    version: 2,
    detail: {
      paragraphs: [
        "The kit register is a list of what you own, not a tax calculation. It exists so you can prove a piece of equipment is yours and business kit — for an insurance claim, for a hire company, or for HMRC asking what a payment was for.",
        "Equipment does not depreciate for tax in the UK. Under cash basis you deduct what you paid in the year you paid it, as an ordinary expense, so the deduction comes from the expense record rather than from this list. That is why an item here shows whether it has an expense linked to it.",
        "Vehicles are the exception and are handled separately.",
      ],
      seeAlso: ["books.kit.addItem", "books.kit.recordExpense"],
    },
  },
  {
    key: "books.kit.addItem",
    scope: "action",
    body: "Add a piece of kit with what you paid for it, so you can prove it is yours and link it to the expense.",
    audience: ["freelancer"],
    version: 2,
    detail: {
      manualOrder: 10,
    },
  },

  // ── Invoices ───────────────────────────────────────────────────────────────
  {
    key: "books.section.invoices",
    scope: "feature",
    title: "Invoices",
    body: "Create, send and track invoices for every job, with the PDF built from the details you saved in My Business.",
    audience: ["freelancer"],
    priority: 9,
    oncePerUser: true,
    minVisits: 2,
    maxVisits: 12,
    version: 2,
    detail: {
      paragraphs: [
        "Each invoice shows its number, client, amount, dates and status. Where an invoice was made from a job, the job's name sits beside the number; press it to open that job's card.",
        "Your trading name, address, bank details, numbering, payment terms, logo and footer come from My Business, and Invoice settings takes you there. Until your business details are in, New invoice takes you there first.",
        "An invoice made from a job brings in that job's billable expenses and any overtime, as separate lines.",
      ],
      seeAlso: ["books.section.business", "books.section.time"],
    },
  },
  {
    key: "books.invoices.new",
    scope: "action",
    title: "New invoice",
    body: "Creates a draft invoice, numbered with the prefix set in My Business; fill in the client and line items.",
    audience: ["freelancer"],
    priority: 7,
    oncePerUser: true,
    minVisits: 1,
    maxVisits: 10,
    version: 2,
  },
  {
    key: "books.invoices.linkJob",
    scope: "feature",
    title: "Linked job",
    body: "Connecting an invoice to an EventLink booking lets you send it directly to the employer through messages.",
    audience: ["freelancer"],
    priority: 8,
    oncePerUser: true,
    minVisits: 1,
    maxVisits: 8,
    version: 1,
  },
  {
    key: "books.invoices.send",
    scope: "action",
    body: "Sends the invoice PDF to the employer via your EventLink message thread and emails them a notification.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.invoices.markPaid",
    scope: "action",
    body: "Records the invoice as settled so your outstanding total stays accurate.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.invoices.settings",
    scope: "feature",
    title: "Invoice settings",
    body: "Your bank details, numbering, payment terms, logo and footer are set once in My Business and used on every invoice you create.",
    audience: ["freelancer"],
    priority: 10,
    oncePerUser: true,
    minVisits: 1,
    maxVisits: 6,
    version: 2,
  },
  {
    key: "books.invoices.download",
    scope: "action",
    body: "Downloads the invoice as a PDF you can email or attach to a purchase order manually.",
    audience: ["freelancer"],
    version: 1,
  },

  // ── Sections added since 10 November ───────────────────────────────────────

  {
    key: "books.section.calendar",
    scope: "feature",
    title: "Calendar",
    body: "Every confirmed job on one grid, with the days you've marked unavailable, so you can see your year at a glance.",
    audience: ["freelancer"],
    priority: 8,
    oncePerUser: true,
    minVisits: 2,
    maxVisits: 12,
    version: 1,
  },
  {
    key: "books.section.time",
    scope: "feature",
    title: "Time",
    body: "Log the hours you actually worked on a job and any overtime is worked out for you, shown on the job and added to its invoice.",
    audience: ["freelancer"],
    priority: 7,
    oncePerUser: true,
    minVisits: 2,
    maxVisits: 12,
    version: 2,
    detail: {
      paragraphs: [
        "Time lists every job you've logged hours against, newest month first, with the hours worked and the overtime each one bills. The figures at the top are this tax year's hours and overtime.",
        "Press Log time, or any job in the list, to open its timesheet. Add each day with its start, finish and break. Under Overtime settings, enter the job's standard day and your overtime rate and save; the overtime is then worked out from the days you logged.",
        "If you agreed a different figure with the client, change the overtime hours and press Confirm overtime figure. The confirmed figure is what the job shows and new invoices bill; Use the logged hours instead goes back to the calculation. Press Done to close the timesheet; everything is saved as you go.",
      ],
      canDo: [
        "Log time against any job, past or upcoming",
        "Set a standard day and overtime rate for each job",
        "Confirm your own overtime figure instead of the calculated one",
      ],
      cannotDo: ["Change an invoice already raised; overtime is added to new invoices only"],
      seeAlso: ["books.section.invoices", "books.section.earnings"],
    },
  },
  {
    key: "books.section.clients",
    scope: "feature",
    title: "Clients",
    body: "Save a client's billing details once and every invoice to them is filled in for you.",
    audience: ["freelancer"],
    priority: 7,
    oncePerUser: true,
    minVisits: 2,
    maxVisits: 12,
    version: 1,
  },
  {
    key: "books.section.business",
    scope: "feature",
    title: "My Business",
    body: "Everything that sets your business up in one place: your details, your tax position and how your invoices look.",
    audience: ["freelancer"],
    priority: 7,
    oncePerUser: true,
    minVisits: 1,
    maxVisits: 8,
    version: 1,
    detail: {
      paragraphs: [
        "My Business is where you set your business up, once. It's in the navy panel beside Books, under Records; on a phone, tap the button at the top and choose it. The page has three parts, with links at the top to jump between them.",
        "Business details: who you are on every invoice, your UTR and company number, and whether you're VAT registered.",
        "Tax settings: your VAT scheme and quarters (if you're VAT registered), and the details the tax estimate on the Overview uses, such as other income, student loan and pension contributions.",
        "Invoice template: your bank details, how invoices are numbered, your payment terms, your logo and a footer note.",
        "Each part saves on its own. Changes apply to new invoices; invoices already issued keep the details they were sent with.",
        "The Invoice settings button in Invoices, and the Settings button on the VAT return, both bring you here.",
      ],
      canDo: [
        "Add or change your trading name, address and contact details",
        "Turn VAT registration on or off and choose your VAT scheme",
        "Set your bank details, invoice prefix and payment terms",
        "Upload a logo for your invoices",
      ],
      seeAlso: ["books.section.invoices", "books.section.overview"],
    },
  },
  {
    key: "books.nav.mobile",
    scope: "feature",
    title: "Books sections",
    body: "Shows which part of Books you're in; tap it to move to Earnings, Invoices, My Business or any other part.",
    audience: ["freelancer"],
    priority: 8,
    oncePerUser: true,
    minVisits: 1,
    maxVisits: 6,
    version: 1,
  },
  {
    key: "books.section.import",
    scope: "feature",
    title: "Import",
    body: "Bring in your existing records from QuickBooks, FreeAgent, Xero, a bank statement or your own spreadsheet.",
    audience: ["freelancer"],
    priority: 7,
    oncePerUser: true,
    minVisits: 1,
    maxVisits: 8,
    version: 1,
  },
  {
    key: "books.earnings.addJob",
    scope: "action",
    title: "Adding a job",
    body: "Records work you procured outside EventLink so it counts towards your earnings and tax estimate.",
    audience: ["freelancer"],
    version: 2,
    detail: {
      manualOrder: 10,
      paragraphs: [
        "Use this for anything you were booked for directly — a client who rang you, a cash job, a day for a crew you know. Give it a date, a description and the gross amount; a client and a job reference are optional but make it easier to invoice and find later.",
        "A job dated in the future goes into My Jobs as upcoming work. Once its date passes, it moves into Earnings.",
      ],
      canDo: [
        "Save the client's details once and pick them from the list next time",
        "Remove a job you added yourself if it's not going to happen",
      ],
      cannotDo: [
        "Add EventLink bookings by hand — Sync brings those in, and adding them yourself would count them twice",
      ],
      seeAlso: ["books.earnings.sync"],
    },
  },

  // ── Calendar ───────────────────────────────────────────────────────────────

  {
    key: "books.calendar.markAvailability",
    scope: "action",
    body: "Blocks out days you can't work, so your calendar reflects what you're actually free for.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.calendar.selectDays",
    scope: "action",
    title: "Mark several days",
    body: "Choose a run of days, or any days you like, and mark them free, maybe or busy in one go.",
    audience: ["freelancer"],
    priority: 7,
    oncePerUser: true,
    minVisits: 1,
    maxVisits: 6,
    version: 1,
  },
  {
    key: "books.calendar.connect",
    scope: "action",
    title: "Calendar sync",
    body: "Pushes your confirmed jobs to Google Calendar so they sit alongside the rest of your diary.",
    audience: ["freelancer"],
    version: 2,
  },

  // ── Job detail ─────────────────────────────────────────────────────────────

  {
    key: "books.job.detail",
    scope: "feature",
    title: "Everything about this job",
    body: "The brief, your hours, receipts, mileage and the invoice, all against the one booking.",
    audience: ["freelancer"],
    priority: 8,
    oncePerUser: true,
    minVisits: 1,
    maxVisits: 8,
    version: 1,
  },
  {
    key: "books.job.linkExpense",
    scope: "field",
    body: "Attaching an expense to a job keeps its receipts with the work, and lets you rebill it if the client agreed to cover it.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.job.overtime",
    scope: "feature",
    title: "Overtime",
    body: "Worked out from the hours you logged against the standard day — check it against your own agreement before invoicing, as overtime terms vary by client.",
    audience: ["freelancer"],
    version: 1,
  },

  // ── Earnings: statuses ─────────────────────────────────────────────────────

  {
    key: "books.earnings.status",
    scope: "field",
    title: "What these statuses mean",
    body: "Expected is work you've done but not billed, Invoiced is sent and waiting, Overdue is past its due date, and Paid is money received.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      manualOrder: 30,
      paragraphs: [
        "A job usually moves Expected → Invoiced → Paid. Overdue means an invoice has passed its due date without payment; it goes back to Paid once the money arrives.",
        "Your totals can be counted two ways. On cash basis only Paid work counts, in the year it was paid — work that's done but not yet received sits outside the total until it arrives. On accruals, a job counts once it's invoiced, whether or not you've been paid.",
      ],
      canDo: [
        "Change several statuses at once: tick the lines, or tick a month to select all of it, then pick a status in the bar that appears",
        "Filter the list to a single status from the menu in the section header",
      ],
      cannotDo: [
        "Change a job linked to an invoice from here — the invoice controls its status, and a bulk change skips those lines and tells you so",
        "Change more than 500 jobs in one go",
      ],
      seeAlso: ["books.earnings.logPayment"],
    },
  },
  {
    key: "books.earnings.needsReview",
    scope: "field",
    title: "Entries that need review",
    body: "The amount couldn't be read cleanly from the source — worth checking this one against your own records.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      manualOrder: 50,
      paragraphs: [
        "An amber dot on a line means it came in from an import and something about it was uncertain. Point at the dot to see why: the amount couldn't be read, the source had a range like £250–300, the amount came out as zero, or there was no date and one had to be assumed.",
        "Flagged lines are left out of your totals and the tax estimate until you've checked them, so an unchecked figure never quietly changes what you owe. The notice on the Overview says how many are waiting; pressing it shows just those lines.",
        "To clear one, open it, correct anything that's wrong and save — or, if it was right all along, select it and choose Mark as reviewed.",
      ],
      canDo: [
        "Show only flagged lines with the Needs review filter",
        "Mark several as reviewed at once from the selection bar",
        "Run Backfill on the Overview to clear lines from older imports that were flagged even though nothing was wrong with them",
      ],
      cannotDo: ["Include a flagged line in your totals before it's been reviewed"],
      seeAlso: ["books.section.import"],
    },
  },

  // ── Import ─────────────────────────────────────────────────────────────────

  {
    key: "books.import.dateFormat",
    scope: "field",
    title: "Why we ask",
    body: "03/04/2026 could be March or April depending on where the file came from, so we'd rather you told us than guessed wrong.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      manualOrder: 10,
    },
  },
  {
    key: "books.import.columnMapping",
    scope: "feature",
    title: "Columns are read for you",
    body: "We read your file's column headers automatically — date, description, amount, who it was with — so there is nothing to map. Check the rows on the next screen.",
    audience: ["freelancer"],
    version: 2,
    detail: {
      manualOrder: 20,
    },
  },
  {
    key: "books.import.review",
    scope: "feature",
    title: "Check before importing",
    body: "Nothing is saved until you confirm, and anything we weren't sure about is flagged for you to look at.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      manualOrder: 30,
    },
  },

  // ── Exports ────────────────────────────────────────────────────────────────

  {
    key: "books.export.workbook",
    scope: "action",
    title: "Year-end pack",
    body: "An Excel workbook with a summary, your HMRC quarters and a sheet per record type — the thing to send your accountant.",
    audience: ["freelancer"],
    version: 2,
    detail: {
      paragraphs: [
        "The pack opens on a summary of the tax year, followed by a sheet showing each MTD quarter and the year to date, then one sheet for each kind of record you keep: earnings, expenses, mileage, invoices and kit.",
        "The quarters sheet counts income by the date you were paid, not the date you worked. A quarter can therefore show less than the earnings sheet suggests for the same months, and work still waiting to be paid does not appear in it at all.",
        "Records in other currencies appear on their sheets but are not added to any total, and the Summary says how many were left out — so your accountant can see what still needs a sterling figure.",
        "There are no formulas anywhere in the file, so it opens the same way in Excel, Numbers, LibreOffice or Google Sheets, and you or your accountant can edit it without breaking anything.",
      ],
    },
  },

  // ── Invoices: correction ───────────────────────────────────────────────────

  {
    key: "books.invoices.correct",
    scope: "action",
    title: "Correcting a sent invoice",
    body: "Cancels the original and opens a copy you can fix, so your client's records and yours stay in step.",
    audience: ["freelancer"],
    version: 1,
  },

  // ── Kit linkage and undoing things (help registry update 2) ──────────────] = [
  // ── Kit ────────────────────────────────────────────────────────────────────

  {
    key: "books.kit.recordExpense",
    scope: "action",
    title: "Recording it as an expense",
    body: "Adds the purchase to your expenses so it counts towards your tax — the kit list alone does not.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      manualOrder: 20,
      paragraphs: [
        "Adding something to your kit register records that you own it. It does not record that you paid for it, and the two are separate on purpose: plenty of kit was a gift, came with a van, or was bought years before you went freelance.",
        'So when you add an item you bought, with a purchase price and a date, you are offered the matching expense in one click. Accept it and the expense is created and linked, and the item shows it has been recorded. Choose "No, already recorded" and you are not asked again — the right answer if you already entered the expense from the receipt, and the reason you are asked rather than told.',
        "Vehicles are deliberately left out of this. A car is not an ordinary expense: it usually goes through capital allowances, spread over several years at a rate that depends on its emissions, and claiming the full price in one year would normally overstate your deduction. Vans are treated differently and are often deductible outright. Because it depends on the vehicle, EventLink does not offer either as an expense — check with your accountant how to record it.",
      ],
      canDo: [
        "Mark a purchase as already recorded, so it is not entered twice",
        "See at a glance which kit has an expense behind it and which does not",
      ],
      cannotDo: [
        "Create the expense twice — once an item is linked or you have said no, you are not asked again",
        "Record a car or van this way",
      ],
      seeAlso: ["books.section.kit", "books.kit.sold"],
    },
  },
  {
    key: "books.kit.sold",
    scope: "action",
    body: "Records what you sold it for, which counts as income if you claimed the purchase.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      manualOrder: 30,
      paragraphs: [
        "Mark an item sold with the date and price, and you're offered the proceeds as income on that date. If you've already recorded the sale yourself, choose \"No, already recorded\" and you won't be asked again.",
      ],
    },
  },

  // ── Earnings ───────────────────────────────────────────────────────────────

  {
    key: "books.earnings.filterOrigin",
    scope: "field",
    body: "Narrows the list to EventLink jobs, records you imported, or ones you added yourself.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      manualOrder: 60,
    },
  },

  // ── Import ─────────────────────────────────────────────────────────────────

  {
    key: "books.import.rollback",
    scope: "action",
    title: "Rolling an import back",
    body: "Removes everything that import created and nothing else — recoverable for 30 days.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      manualOrder: 40,
      paragraphs: [
        "Every record an import creates is remembered against the file that created it, so rolling back takes out exactly those records and leaves everything else standing. Work you added by hand, EventLink bookings and anything from a different import are untouched.",
        "Before it happens you are told how many records will go, and — the part worth reading — how many of them you have edited since the import. Those are the ones carrying work the file never had: an amount you corrected, a receipt you attached, a job you linked. Rolling back takes that with them, which is usually a reason to fix the records rather than remove them.",
        "Nothing is destroyed straight away. Rolled-back records move to Recently removed and stay there for 30 days, so anything you took back by mistake can be restored rather than re-imported. After 30 days they are deleted for good.",
        "You can also download the affected records as a spreadsheet first, which is worth doing if you are not certain.",
      ],
      canDo: [
        "Roll back an import weeks later — the file stays in your import history",
        "Restore its records within 30 days if you change your mind",
        "Download the records before they go",
      ],
      cannotDo: [
        "Roll back part of an import — it is all of that file or none of it",
        "Recover a rolled-back import after 30 days",
      ],
      seeAlso: ["books.import.removed", "books.import.startAgain"],
    },
  },
  {
    key: "books.import.removed",
    scope: "feature",
    body: "Records taken out in the last 30 days, with what removed them — restore any of them from here.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      manualOrder: 50,
      paragraphs: [
        'Anything removed from your earnings or expenses lands here for 30 days: lines you deleted, imports you rolled back, records cleared by Start again — and the earnings line of a booking that was cancelled, marked "Booking cancelled". Restore one and it goes straight back into your totals.',
      ],
    },
  },
  {
    key: "books.import.startAgain",
    scope: "action",
    title: "Starting your books again",
    body: "Clears your records so you can begin from scratch — your EventLink work can be kept.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      manualOrder: 60,
      paragraphs: [
        "For when the problem is not one bad import but the state of everything. You choose how much of your earnings and expenses goes: everything; everything except your EventLink work; or only records that came from imports. Mileage, invoices and kit are not touched.",
        "The middle option is the usual one. Work booked through EventLink is the only part of your books the platform can rebuild for you, so keeping it costs you nothing and losing it means re-entering jobs that are still sitting in your bookings. Everything else was typed or imported, and only you have the original.",
        "As with a rollback, nothing is destroyed straight away — records move to Recently removed for 30 days. You are offered a workbook of everything first, and the confirmation asks you to type the word rather than click, because this is the one action in Books that touches records you have not looked at.",
      ],
      canDo: [
        "Keep your EventLink jobs and clear everything else",
        "Clear only what you imported and keep what you typed",
        "Download a full workbook before anything is cleared",
      ],
      cannotDo: [
        "Clear a single tab in isolation — remove those records from the tab itself",
        "Undo it after 30 days",
      ],
      seeAlso: ["books.import.rollback", "books.import.removed"],
    },
  },

  // ── Currency and country (help registry update, 17 Nov 2026) ─────────────

  {
    key: "books.overview.otherCurrency",
    scope: "feature",
    title: "Other currencies",
    body: "Totals and the tax estimate are in pounds, so records in other currencies are listed but not counted until you give the sterling amount.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      paragraphs: [
        "Your books work in pounds, because that is what HMRC taxes. A job paid in euros, or a cost paid in dollars, is kept and listed, but it is not added to your earnings, your expenses or the tax estimate — EventLink holds no exchange rate, and guessing one would put the wrong figure in front of HMRC.",
        "The figure HMRC wants is the sterling amount that actually reached or left your bank. Edit the record with that amount in pounds and it counts from then on. Use the buttons on the notice to see exactly which records are waiting.",
      ],
      canDo: [
        "See which earnings or expenses are in another currency, in one click",
        "Make one count by recording the sterling amount your bank received or paid",
      ],
      cannotDo: ["Convert currencies automatically — the books hold no exchange rate"],
      seeAlso: ["books.expenses.filterCurrency"],
    },
  },
  {
    key: "books.expenses.filterCurrency",
    scope: "field",
    body: "Show all expenses, only those in pounds, or only those in another currency — which are not counted until you record them in pounds.",
    audience: ["freelancer"],
    version: 1,
    detail: {
      manualOrder: 40,
    },
  },
  // Row-level controls shared across the Books tables (expenses, mileage,
  // earnings). Generic because the same icon button appears in each.
  {
    key: "books.row.edit",
    scope: "action",
    body: "Change this entry's details.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.row.remove",
    scope: "action",
    body: "Removes this entry from your books. It's archived, not destroyed, so closed periods stay as they were.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.row.history",
    scope: "action",
    body: "Shows what's changed on this entry, and when.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.receipt.add",
    scope: "action",
    body: "Snap or upload a receipt; it's kept with your records for the tax year.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.receipt.capture",
    scope: "action",
    body: "Add a photo of a receipt to this entry.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.receipt.viewFull",
    scope: "action",
    body: "Opens the receipt image full size.",
    audience: ["freelancer"],
    version: 1,
  },
  {
    key: "books.section.connections",
    scope: "feature",
    title: "Connected apps",
    body: "Authorise employers to pull your work record data via the EventLink API. Each connection is scoped — you choose what they can access.",
    audience: ["freelancer"],
    version: 1,
  },
];

export default entries;
