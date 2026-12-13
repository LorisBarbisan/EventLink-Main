import { useState } from "react";
import { ExternalLink, ChevronDown, ChevronUp, Zap, Workflow, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ApiKeysPanel } from "./ApiKeysPanel";
import { WebhooksPanel } from "./WebhooksPanel";

const ZAPIER_EXAMPLES = [
  "New booking → row in Google Sheets",
  "Booking status change → Slack message",
  "New booking → Google Calendar event",
  "New booking → Xero draft invoice",
];

const MAKE_EXAMPLES = [
  "New booking → Airtable record",
  "Crew message received → email to your inbox",
  "Booking completed → notify your accountant",
];

export function ConnectPanel() {
  const [showDev, setShowDev] = useState(false);

  return (
    <div className="space-y-8">
      {/* ── Header ── */}
      <div>
        <h3 className="text-base font-semibold">Connect to other apps</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Automatically push bookings, crew updates, and messages to the tools you already use — no
          coding required.
        </p>
      </div>

      {/* ── How it works ── */}
      <div className="rounded-2xl border bg-muted/40 p-5">
        <p className="text-sm font-medium">How it works</p>
        <ol className="mt-3 space-y-3 text-sm text-muted-foreground">
          <li className="flex gap-3">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-xs font-semibold text-foreground">
              1
            </span>
            <span>
              Go to{" "}
              <a
                href="https://zapier.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline-offset-2 hover:underline"
              >
                zapier.com
              </a>{" "}
              or{" "}
              <a
                href="https://make.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline-offset-2 hover:underline"
              >
                make.com
              </a>{" "}
              and create a free account.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-xs font-semibold text-foreground">
              2
            </span>
            <span>
              Create a new Zap (or Scenario) and choose{" "}
              <strong className="text-foreground">Webhooks by Zapier</strong> (or{" "}
              <strong className="text-foreground">Webhooks</strong> in Make) as the trigger. Select{" "}
              <em>Catch Hook</em>. Zapier/Make will give you a unique URL.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-xs font-semibold text-foreground">
              3
            </span>
            <span>
              Paste that URL into the <strong className="text-foreground">Webhooks</strong> section
              below (expand &ldquo;Developer tools&rdquo;), choose which events to send, and save.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-xs font-semibold text-foreground">
              4
            </span>
            <span>
              Back in Zapier/Make, choose what happens next — add a spreadsheet row, send a Slack
              message, create a calendar event, whatever you need. Turn it on.
            </span>
          </li>
        </ol>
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
              Connect to 7,000+ apps with no-code workflows
            </p>
          </div>
          <Badge variant="secondary" className="ml-auto text-xs">
            Recommended
          </Badge>
        </div>

        <p className="mt-4 text-sm text-muted-foreground">
          Zapier&rsquo;s free plan covers most small-company use cases. Use{" "}
          <strong className="text-foreground">Webhooks by Zapier</strong> as the trigger — it
          catches everything EventLink sends and lets you route it anywhere.
        </p>

        <ul className="mt-4 space-y-2">
          {ZAPIER_EXAMPLES.map((ex) => (
            <li key={ex} className="flex items-center gap-2 text-sm text-muted-foreground">
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-orange-400" />
              {ex}
            </li>
          ))}
        </ul>

        <a
          href="https://zapier.com/apps/webhooks/integrations"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-orange-500 hover:underline"
        >
          Open Webhooks by Zapier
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
            <p className="text-xs text-muted-foreground">Visual drag-and-drop scenario builder</p>
          </div>
        </div>

        <p className="mt-4 text-sm text-muted-foreground">
          Make is great for multi-step flows or conditional logic — for example, only create a Xero
          invoice if the booking is over a certain value. Use the{" "}
          <strong className="text-foreground">Webhooks</strong> module as the trigger.
        </p>

        <ul className="mt-4 space-y-2">
          {MAKE_EXAMPLES.map((ex) => (
            <li key={ex} className="flex items-center gap-2 text-sm text-muted-foreground">
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-purple-400" />
              {ex}
            </li>
          ))}
        </ul>

        <a
          href="https://www.make.com/en/integrations/webhook"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-purple-500 hover:underline"
        >
          Open Make Webhooks module
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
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
          Manage your webhook endpoints and API keys here, or for companies with an in-house
          developer building a custom integration.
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
