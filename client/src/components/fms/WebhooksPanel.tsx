import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Zap, CheckCircle, XCircle, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

const ALL_EVENTS = [
  {
    id: "booking.status_changed",
    label: "Booking status changed",
    desc: "Fires when a booking moves between confirmed, briefed, completed, or cancelled.",
  },
  {
    id: "booking.created",
    label: "Booking created",
    desc: "Fires when a new booking is created for a job.",
  },
  {
    id: "brief.acknowledged",
    label: "Brief acknowledged",
    desc: "Fires when a freelancer acknowledges a job brief.",
  },
  {
    id: "message.received",
    label: "Message received",
    desc: "Fires when a freelancer sends you a message.",
  },
] as const;

type WebhookEventId = (typeof ALL_EVENTS)[number]["id"];

interface WebhookRow {
  id: number;
  url: string;
  events: string[];
  is_active: boolean;
  created_at: string;
  last_fired_at: string | null;
  last_error: string | null;
}

export function WebhooksPanel() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [pendingSecret, setPendingSecret] = useState<{
    id: number;
    url: string;
    secret: string;
  } | null>(null);

  const { data, isLoading } = useQuery<WebhookRow[]>({
    queryKey: ["/api/webhooks"],
    queryFn: () => apiRequest("/api/webhooks") as Promise<WebhookRow[]>,
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) =>
      apiRequest(`/api/webhooks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/webhooks"] }),
    onError: () => toast({ title: "Failed to update webhook", variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/webhooks/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/webhooks"] });
      toast({ title: "Webhook deleted" });
    },
    onError: () => toast({ title: "Failed to delete webhook", variant: "destructive" }),
  });

  const webhooks = data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold">Webhooks</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            EventLink POSTs a signed JSON payload to your URL whenever the selected events occur.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Add endpoint
        </Button>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}

      {!isLoading && webhooks.length === 0 && (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <Zap className="mx-auto mb-3 h-8 w-8 text-muted-foreground/40" />
          <p className="text-sm font-medium">No webhook endpoints yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Add an endpoint to receive real-time event notifications in your crew management system.
          </p>
        </div>
      )}

      <div className="space-y-3">
        {webhooks.map((wh) => (
          <div key={wh.id} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {wh.is_active ? (
                    <CheckCircle className="h-4 w-4 shrink-0 text-green-500" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                  <span className="truncate font-mono text-sm font-medium">{wh.url}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {wh.events.map((e) => (
                    <Badge key={e} variant="secondary" className="text-xs">
                      {e}
                    </Badge>
                  ))}
                </div>
                {wh.last_error && (
                  <p className="mt-2 text-xs text-destructive">Last error: {wh.last_error}</p>
                )}
                {wh.last_fired_at && !wh.last_error && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Last fired: {new Date(wh.last_fired_at).toLocaleString()}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs"
                  onClick={() => toggleMutation.mutate({ id: wh.id, is_active: !wh.is_active })}
                >
                  {wh.is_active ? "Disable" : "Enable"}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive"
                  aria-label="Delete webhook"
                  onClick={() => deleteMutation.mutate(wh.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {showCreate && (
        <CreateWebhookDialog
          onClose={() => setShowCreate(false)}
          onCreated={(result) => {
            setShowCreate(false);
            setPendingSecret(result);
            queryClient.invalidateQueries({ queryKey: ["/api/webhooks"] });
          }}
        />
      )}

      {pendingSecret && (
        <SecretDialog
          webhookId={pendingSecret.id}
          url={pendingSecret.url}
          secret={pendingSecret.secret}
          onClose={() => setPendingSecret(null)}
        />
      )}
    </div>
  );
}

function CreateWebhookDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (result: { id: number; url: string; secret: string }) => void;
}) {
  const { toast } = useToast();
  const [url, setUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<WebhookEventId[]>([
    "booking.status_changed",
    "brief.acknowledged",
    "message.received",
  ]);

  const toggle = (id: WebhookEventId) =>
    setSelectedEvents((prev) => (prev.includes(id) ? prev.filter((e) => e !== id) : [...prev, id]));

  const mutation = useMutation({
    mutationFn: () =>
      apiRequest("/api/webhooks", {
        method: "POST",
        body: JSON.stringify({ url, events: selectedEvents }),
      }) as Promise<{ id: number; secret: string }>,
    onSuccess: (data) => onCreated({ id: data.id, url, secret: data.secret }),
    onError: () => toast({ title: "Failed to create webhook", variant: "destructive" }),
  });

  const urlValid = (() => {
    try {
      new URL(url);
      return url.startsWith("https://");
    } catch {
      return false;
    }
  })();

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add webhook endpoint</DialogTitle>
          <DialogDescription>
            EventLink will POST signed JSON to this URL when the selected events occur.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <label htmlFor="webhook-url" className="mb-1.5 block text-sm font-medium">
              Endpoint URL
            </label>
            <Input
              id="webhook-url"
              placeholder="https://your-system.com/webhooks/eventlink"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            {url && !urlValid && (
              <p className="mt-1 text-xs text-destructive">Must be a valid HTTPS URL</p>
            )}
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">Events to subscribe to</p>
            <div className="space-y-3">
              {ALL_EVENTS.map((ev) => (
                <label key={ev.id} className="flex cursor-pointer items-start gap-3">
                  <Checkbox
                    checked={selectedEvents.includes(ev.id)}
                    onCheckedChange={() => toggle(ev.id)}
                    className="mt-0.5"
                  />
                  <div>
                    <p className="text-sm font-medium">{ev.label}</p>
                    <p className="text-xs text-muted-foreground">{ev.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={!urlValid || selectedEvents.length === 0 || mutation.isPending}
          >
            Create endpoint
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SecretDialog({
  webhookId,
  url,
  secret,
  onClose,
}: {
  webhookId: number;
  url: string;
  secret: string;
  onClose: () => void;
}) {
  const { toast } = useToast();

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast({ title: `${label} copied` });
    } catch {
      toast({ title: "Copy failed — select and copy manually", variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Webhook endpoint created — save the secret</DialogTitle>
          <DialogDescription>
            The signing secret is shown <strong>once only</strong>. Use it to verify the{" "}
            <code>X-EventLink-Signature</code> header on incoming requests.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Webhook ID</p>
            <div className="flex items-center gap-2">
              <div className="flex-1 select-all rounded-lg border bg-muted p-3 font-mono text-xs">
                {webhookId}
              </div>
              <Button
                variant="outline"
                size="icon"
                className="shrink-0"
                aria-label="Copy webhook ID"
                onClick={() => copy(String(webhookId), "Webhook ID")}
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Endpoint URL</p>
            <div className="select-all break-all rounded-lg border bg-muted p-3 font-mono text-xs">
              {url}
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Signing Secret</p>
            <div className="flex items-center gap-2">
              <div className="flex-1 select-all break-all rounded-lg border bg-muted p-3 font-mono text-xs">
                {secret}
              </div>
              <Button
                variant="outline"
                size="icon"
                className="shrink-0"
                aria-label="Copy signing secret"
                onClick={() => copy(secret, "Signing secret")}
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Verify signatures with:{" "}
            <code className="rounded bg-muted px-1 py-0.5">
              sha256=HMAC_SHA256(secret, raw_body)
            </code>
          </p>
        </div>

        <DialogFooter>
          <Button onClick={onClose}>Done, secret saved</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
