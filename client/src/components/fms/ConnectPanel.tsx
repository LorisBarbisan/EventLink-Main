import { useState } from "react";
import { ExternalLink, ChevronDown, ChevronUp, Zap, Workflow } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ApiKeysPanel } from "./ApiKeysPanel";
import { WebhooksPanel } from "./WebhooksPanel";

const ZAPIER_TEMPLATES = [
  {
    title: "New booking → Google Sheets row",
    desc: "Every confirmed booking is logged as a new row in your spreadsheet automatically.",
    url: "https://zapier.com/apps/eventlink/integrations/google-sheets",
    tags: ["Bookings", "Spreadsheets"],
  },
  {
    title: "New booking → Google Calendar event",
    desc: "Create a calendar event for every booking so your schedule stays in sync.",
    url: "https://zapier.com/apps/eventlink/integrations/google-calendar",
    tags: ["Bookings", "Calendar"],
  },
  {
    title: "Booking status change → Slack message",
    desc: "Get a Slack notification whenever a booking is confirmed, briefed, or completed.",
    url: "https://zapier.com/apps/eventlink/integrations/slack",
    tags: ["Bookings", "Notifications"],
  },
  {
    title: "New booking → Xero invoice",
    desc: "Automatically draft an invoice in Xero when a booking is confirmed.",
    url: "https://zapier.com/apps/eventlink/integrations/xero",
    tags: ["Bookings", "Finance"],
  },
];

const MAKE_TEMPLATES = [
  {
    title: "Sync bookings to Airtable",
    desc: "Mirror your EventLink bookings into an Airtable base for custom reporting.",
    url: "https://www.make.com/en/integrations/eventlink",
    tags: ["Bookings", "Database"],
  },
  {
    title: "New message → email notification",
    desc: "Forward crew messages from EventLink to your inbox or team email.",
    url: "https://www.make.com/en/integrations/eventlink",
    tags: ["Messages", "Email"],
  },
];

export function ConnectPanel() {
  const [showDev, setShowDev] = useState(false);

  return (
    <div className="space-y-8">
      {/* ── Header ── */}
      <div>
        <h3 className="text-base font-semibold">Connect to other apps</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Automatically sync bookings, crew, and messages with the tools you already use — no coding
          required.
        </p>
      </div>

      {/* ── Zapier ── */}
      <div className="rounded-2xl border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/10">
            <Zap className="h-5 w-5 text-orange-500" />
          </div>
          <div>
            <p className="font-semibold">Zapier</p>
            <p className="text-xs text-muted-foreground">
              Connect EventLink to 7,000+ apps in minutes
            </p>
          </div>
          <Badge variant="secondary" className="ml-auto text-xs">
            Recommended
          </Badge>
        </div>

        <p className="mt-4 text-sm text-muted-foreground">
          Zapier lets you build automated workflows (&ldquo;Zaps&rdquo;) between EventLink and your
          other tools — no developer needed. Choose a template below or start from scratch.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {ZAPIER_TEMPLATES.map((t) => (
            <a
              key={t.title}
              href={t.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col gap-1.5 rounded-xl border bg-background p-4 transition-colors hover:border-orange-400/50 hover:bg-orange-500/5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium leading-snug">{t.title}</p>
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/50 group-hover:text-orange-500" />
              </div>
              <p className="text-xs text-muted-foreground">{t.desc}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {t.tags.map((tag) => (
                  <Badge key={tag} variant="outline" className="text-[10px]">
                    {tag}
                  </Badge>
                ))}
              </div>
            </a>
          ))}
        </div>

        <a
          href="https://zapier.com/apps/eventlink/integrations"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-orange-500 hover:underline"
        >
          Browse all Zapier templates
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* ── Make ── */}
      <div className="rounded-2xl border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10">
            <Workflow className="h-5 w-5 text-purple-500" />
          </div>
          <div>
            <p className="font-semibold">Make (formerly Integromat)</p>
            <p className="text-xs text-muted-foreground">
              Visual workflow builder for more complex automations
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm text-muted-foreground">
          Make offers a drag-and-drop scenario builder. Great for multi-step flows, conditional
          logic, or connecting several apps at once.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {MAKE_TEMPLATES.map((t) => (
            <a
              key={t.title}
              href={t.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col gap-1.5 rounded-xl border bg-background p-4 transition-colors hover:border-purple-400/50 hover:bg-purple-500/5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium leading-snug">{t.title}</p>
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/50 group-hover:text-purple-500" />
              </div>
              <p className="text-xs text-muted-foreground">{t.desc}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {t.tags.map((tag) => (
                  <Badge key={tag} variant="outline" className="text-[10px]">
                    {tag}
                  </Badge>
                ))}
              </div>
            </a>
          ))}
        </div>

        <a
          href="https://www.make.com/en/integrations/eventlink"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-purple-500 hover:underline"
        >
          Browse all Make templates
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* ── How it works ── */}
      <div className="rounded-2xl border border-dashed p-5">
        <p className="text-sm font-medium">How does this work?</p>
        <ol className="mt-3 space-y-2 text-sm text-muted-foreground">
          <li className="flex gap-2">
            <span className="font-semibold text-foreground">1.</span>
            Sign up for a free Zapier or Make account (both have free tiers).
          </li>
          <li className="flex gap-2">
            <span className="font-semibold text-foreground">2.</span>
            Search for &ldquo;EventLink&rdquo; and pick a trigger &mdash; like &ldquo;New
            Booking&rdquo; or &ldquo;Booking Status Changed&rdquo;.
          </li>
          <li className="flex gap-2">
            <span className="font-semibold text-foreground">3.</span>
            Choose what should happen next — add a row to Google Sheets, send a Slack message,
            create a calendar event, and so on.
          </li>
          <li className="flex gap-2">
            <span className="font-semibold text-foreground">4.</span>
            Turn it on. EventLink will push updates automatically every time something happens.
          </li>
        </ol>
      </div>

      {/* ── Developer tools (collapsed by default) ── */}
      <div className="border-t pt-6">
        <button
          className="flex w-full items-center justify-between text-sm font-medium text-muted-foreground hover:text-foreground"
          onClick={() => setShowDev((v) => !v)}
        >
          <span>Developer tools — API keys &amp; webhooks</span>
          {showDev ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        <p className="mt-1 text-xs text-muted-foreground">
          For companies with an in-house developer or using a custom crew management system.
        </p>

        {showDev && (
          <div className="mt-6 space-y-10">
            <ApiKeysPanel />
            <div className="border-t pt-8">
              <WebhooksPanel />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
