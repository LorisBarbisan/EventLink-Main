import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { type ApiScope } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Copy, Key, Plus, Trash2 } from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ApiKey {
  id: number;
  name: string;
  key_prefix: string;
  scopes: string[];
  created_at: string;
  last_used_at: string | null;
  is_active: boolean;
}

interface CreatedKey extends ApiKey {
  secret: string;
}

// ── Scope catalogue ───────────────────────────────────────────────────────────
// Typed as ApiScope so a rename or removal in shared/schema.ts breaks the
// build here rather than silently sending an invalid scope to the server.
// Add a scope group only in the same PR that ships the endpoint enforcing it.

const SCOPE_GROUPS: { label: string; scopes: { id: ApiScope; label: string }[] }[] = [
  {
    label: "Bookings",
    scopes: [
      { id: "bookings.read", label: "Read bookings" },
      { id: "bookings.write", label: "Send briefs" },
    ],
  },
  {
    label: "Crew",
    scopes: [
      { id: "crew.read", label: "Read crew list" },
      { id: "crew.personal.read", label: "Read crew contact details" },
      { id: "crew.write", label: "Send messages to crew" },
    ],
  },
  {
    label: "Availability",
    scopes: [{ id: "availability.read", label: "Read availability calendar" }],
  },
];

// ── Sub-components ────────────────────────────────────────────────────────────

function SecretRevealDialog({
  keyId,
  keyName,
  secret,
  onClose,
}: {
  keyId: number;
  keyName: string;
  secret: string;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast({ title: "Copied to clipboard" });
    } catch {
      toast({ title: "Copy failed — select and copy manually", variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>API key created — save it now</DialogTitle>
          <DialogDescription>
            <strong>{keyName}</strong> has been created. The secret is shown once only. You need
            both the Key ID and Secret to authenticate.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Key ID</p>
            <div className="flex items-center gap-2">
              <div className="flex-1 select-all rounded-lg border bg-muted p-3 font-mono text-xs">
                {keyId}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => copy(String(keyId))}
                className="shrink-0 gap-1.5"
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Secret (shown once)</p>
            <div className="flex items-center gap-2">
              <div className="flex-1 select-all break-all rounded-lg border bg-muted p-3 font-mono text-xs">
                {secret}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => copy(secret)}
                className="shrink-0 gap-1.5"
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={onClose}>Done — both values saved</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateKeyDialog({ onClose }: { onClose: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>([
    "bookings.read",
    "crew.read",
    "availability.read",
  ]);
  const [created, setCreated] = useState<CreatedKey | null>(null);

  const toggle = (scope: string) =>
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );

  const mutation = useMutation({
    mutationFn: () =>
      apiRequest("/api/api-keys", {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), scopes: selectedScopes }),
      }) as Promise<CreatedKey>,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["api-keys"] });
      setCreated(data);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Could not create API key";
      toast({ title: msg, variant: "destructive" });
    },
  });

  if (created) {
    return (
      <SecretRevealDialog
        keyId={created.id}
        keyName={created.name}
        secret={created.secret}
        onClose={onClose}
      />
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create API key</DialogTitle>
          <DialogDescription>
            Name the integration and choose the minimum scopes it needs. Keys can be revoked at any
            time.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="key-name">Name</Label>
            <Input
              id="key-name"
              placeholder="e.g. Rentman, Liveforce, TeamTrack"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
            />
          </div>

          <div className="space-y-3">
            <p className="text-sm font-medium leading-none">Scopes</p>
            {SCOPE_GROUPS.map((group) => (
              <div key={group.label}>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </p>
                <div className="space-y-1.5 pl-1">
                  {group.scopes.map((s) => (
                    <label key={s.id} className="flex cursor-pointer items-center gap-2">
                      <Checkbox
                        checked={selectedScopes.includes(s.id)}
                        onCheckedChange={() => toggle(s.id)}
                      />
                      <span className="text-sm">{s.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={!name.trim() || selectedScopes.length === 0 || mutation.isPending}
          >
            Create key
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function KeyRow({ apiKey, onRevoke }: { apiKey: ApiKey; onRevoke: () => void }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Key className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="text-sm font-semibold">{apiKey.name}</span>
            {apiKey.is_active ? (
              <Badge variant="secondary" className="text-xs">
                Active
              </Badge>
            ) : (
              <Badge variant="destructive" className="text-xs">
                Revoked
              </Badge>
            )}
          </div>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">{apiKey.key_prefix}…</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Created{" "}
            {new Date(apiKey.created_at).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
            {apiKey.last_used_at
              ? ` · Last used ${new Date(apiKey.last_used_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
              : " · Never used"}
          </p>
          <div className="mt-2 flex flex-wrap gap-1">
            {apiKey.scopes.map((s) => (
              <Badge key={s} variant="outline" className="px-1.5 text-xs font-normal">
                {s}
              </Badge>
            ))}
          </div>
        </div>

        {apiKey.is_active && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 gap-1.5 text-destructive hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Revoke
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Revoke {apiKey.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  Any bearer tokens issued from this key will stop working immediately. The
                  integration will not be able to make API calls until a new key is created and
                  configured.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={onRevoke}
                >
                  Revoke key
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function ApiKeysPanel() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);

  const { data: keys = [], isLoading } = useQuery<ApiKey[]>({
    queryKey: ["api-keys"],
    queryFn: () => apiRequest("/api/api-keys") as Promise<ApiKey[]>,
  });

  const revokeMutation = useMutation({
    mutationFn: (keyId: number) => apiRequest(`/api/api-keys/${keyId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["api-keys"] });
      toast({ title: "API key revoked" });
    },
    onError: () => {
      toast({ title: "Could not revoke key", variant: "destructive" });
    },
  });

  const activeKeys = keys.filter((k) => k.is_active);

  return (
    <div data-help="fms.company.api-keys" className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">API keys</h3>
          <p className="text-sm text-muted-foreground">
            Connect crew management systems (Rentman, Liveforce, TeamTrack) to sync bookings and
            availability automatically.
          </p>
        </div>
        <Button
          size="sm"
          className="shrink-0 gap-1.5"
          onClick={() => setCreateOpen(true)}
          disabled={activeKeys.length >= 10}
        >
          <Plus className="h-4 w-4" />
          New key
        </Button>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}

      {!isLoading && keys.length === 0 && (
        <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          No API keys yet. Create one to connect a crew management system.
        </div>
      )}

      <div className="space-y-3">
        {keys.map((key) => (
          <KeyRow key={key.id} apiKey={key} onRevoke={() => revokeMutation.mutate(key.id)} />
        ))}
      </div>

      <div className="space-y-1 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">How it works</p>
        <p>
          Your vendor uses the key ID and secret to request a short-lived access token
          (POST&nbsp;/api/api-keys/token). That token is then passed on each API request. Tokens
          expire after 30&nbsp;minutes; revoking a key immediately invalidates all outstanding
          tokens.
        </p>
        <p>
          Freelancers control their own consent — they must grant access before personal data is
          returned.
        </p>
      </div>

      {createOpen && <CreateKeyDialog onClose={() => setCreateOpen(false)} />}
    </div>
  );
}
