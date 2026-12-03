import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ShieldCheck, UserCheck, Mail, Linkedin, Building2, Flag } from "lucide-react";
import { Link } from "wouter";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";

const RATING_LABELS: Record<string, { label: string; stars: number }> = {
  excellent: { label: "Excellent", stars: 5 },
  good: { label: "Good", stars: 4 },
  mixed: { label: "Mixed", stars: 3 },
};

export const BADGE_CONFIG: Record<string, { label: string; colour: string; icon: string }> = {
  highly_recommended: {
    label: "Highly Recommended",
    colour: "bg-green-100 text-green-800 border-green-300",
    icon: "⭐",
  },
  recommended: {
    label: "Recommended",
    colour: "bg-emerald-100 text-emerald-800 border-emerald-300",
    icon: "✅",
  },
  work_history_confirmed: {
    label: "Work History Confirmed",
    colour: "bg-blue-100 text-blue-800 border-blue-300",
    icon: "🔵",
  },
};

export const VERIFICATION_BADGE: Record<
  string,
  { label: string; colour: string; icon: typeof ShieldCheck }
> = {
  eventlink_member: {
    label: "EventLink Member",
    colour: "bg-green-50 text-green-700 border-green-400",
    icon: UserCheck,
  },
  linkedin: {
    label: "LinkedIn Verified",
    colour: "bg-sky-50 text-sky-700 border-sky-300",
    icon: Linkedin,
  },
  email: {
    label: "Email Verified",
    colour: "bg-amber-50 text-amber-700 border-amber-300",
    icon: Mail,
  },
};

// "EventLink Member" badge that links to that member's EventLink profile.
export function EventLinkMemberBadge({ userId }: { userId: number }) {
  const config = VERIFICATION_BADGE.eventlink_member;
  const Icon = config.icon;
  return (
    <Link
      href={`/profile/${userId}`}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-opacity hover:opacity-80 ${config.colour}`}
      title="View their EventLink profile"
    >
      <Icon className="h-3 w-3" />
      {config.label}
    </Link>
  );
}

export function VerificationBadge({ reference }: { reference: any }) {
  const vType = reference.verification_type;
  if (!vType || vType === "none") return null;
  if (vType === "eventlink_member" && reference.eventlink_user_id) {
    return <EventLinkMemberBadge userId={reference.eventlink_user_id} />;
  }
  const config = VERIFICATION_BADGE[vType];
  if (!config) return null;
  const Icon = config.icon;

  let detail = "";
  if (vType === "linkedin" && reference.linkedin_name) {
    detail = `${reference.linkedin_name}`;
    if (reference.linkedin_title) detail += `, ${reference.linkedin_title}`;
    if (reference.linkedin_company) detail += ` at ${reference.linkedin_company}`;
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${config.colour}`}
    >
      <Icon className="h-3 w-3" />
      {config.label}
      {detail && <span className="ml-0.5 font-normal">— {detail}</span>}
    </span>
  );
}

export function DomainTrustIndicator({ level }: { level: string | null }) {
  if (!level) return null;
  if (level === "high") {
    return (
      <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-green-600">
        <ShieldCheck className="h-2.5 w-2.5" /> Corporate email
      </span>
    );
  }
  return null;
}

function useReferences(freelancerId: number) {
  return useQuery<any[]>({
    queryKey: ["/api/references/freelancer", freelancerId],
    queryFn: async () => {
      const res = await fetch(`/api/references/freelancer/${freelancerId}`);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    },
    enabled: !!freelancerId,
  });
}

// A job review's star rating maps onto the same badges as references:
// 5 stars = Highly Recommended, 4 stars = Recommended, 3 or fewer = no badge
// (matching how a "mixed" reference gets no public badge).
export function ratingBadge(stars: number) {
  return stars >= 5 ? "highly_recommended" : stars === 4 ? "recommended" : null;
}

interface Recommendation {
  key: string;
  /** The underlying rating or reference id, for reporting. */
  id: number;
  badge_result: string;
  source: string;
  stars: number | null;
  fromReview: boolean;
}

// References plus 4-5 star job reviews, as one list of recommendations.
// Must match the Find Crew ranking in storage.searchFreelancers.
function useRecommendations(freelancerId: number) {
  const { data: references = [] } = useReferences(freelancerId);
  const { data: ratings = [] } = useQuery<any[]>({
    queryKey: ["/api/ratings/freelancer", freelancerId],
    queryFn: async () => {
      const res = await fetch(`/api/ratings/freelancer/${freelancerId}`);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    },
    enabled: !!freelancerId,
  });

  const recommendations: Recommendation[] = [
    ...references.map((ref: any) => ({
      key: `ref-${ref.id}`,
      id: ref.id,
      badge_result: ref.badge_result,
      source: ref.referee_organisation || "Organisation not specified",
      stars: RATING_LABELS[ref.q2_rating]?.stars ?? null,
      fromReview: false,
    })),
    ...ratings
      .filter((r: any) => ratingBadge(r.rating))
      .map((r: any) => ({
        key: `review-${r.id}`,
        id: r.id,
        badge_result: ratingBadge(r.rating) as string,
        source:
          [r.recruiter?.first_name, r.recruiter?.last_name].filter(Boolean).join(" ") ||
          "EventLink employer",
        stars: r.rating,
        fromReview: true,
      })),
  ];
  return { references, recommendations };
}

// Reasons offered when reporting a review or recommendation.
const REPORT_REASONS: Array<{ value: string; label: string }> = [
  { value: "spam", label: "Spam" },
  { value: "harassment", label: "Harassment" },
  { value: "abusive_language", label: "Abusive language" },
  { value: "profanity", label: "Profanity" },
  { value: "fake", label: "Fake or misleading" },
  { value: "other", label: "Other" },
];

function ReferenceListPopup({
  recommendations,
  open,
  onOpenChange,
}: {
  recommendations: Recommendation[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [reporting, setReporting] = useState<Recommendation | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");

  const resetReport = () => {
    setReporting(null);
    setReason("");
    setNote("");
  };

  const reportMutation = useMutation({
    // Reviews and references flag through their own endpoints; both take { reason }.
    mutationFn: async (rec: Recommendation) => {
      const fullReason = note.trim() ? `${reason}: ${note.trim()}` : reason;
      const url = rec.fromReview
        ? `/api/ratings/${rec.id}/report`
        : `/api/references/report/${rec.id}`;
      return apiRequest(url, { method: "POST", body: JSON.stringify({ reason: fullReason }) });
    },
    onSuccess: () => {
      toast({
        title: "Report submitted",
        description: "Thank you. The EventLink team reviews every report.",
      });
      resetReport();
    },
    onError: () => {
      toast({
        title: "Couldn't submit report",
        description: "Please try again.",
        variant: "destructive",
      });
    },
  });

  const noun = reporting?.fromReview ? "review" : "recommendation";

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-green-600" />
              Recommendations ({recommendations.length})
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            {recommendations.map((ref) => {
              const badge = BADGE_CONFIG[ref.badge_result];
              const SourceIcon = ref.fromReview ? UserCheck : Building2;
              return (
                <div
                  key={ref.key}
                  className="flex items-center justify-between gap-3 border-b border-gray-100 py-2 last:border-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <SourceIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate text-sm font-medium">{ref.source}</span>
                    </div>
                    {badge && (
                      <span
                        className={`mt-1 inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] font-medium ${badge.colour}`}
                      >
                        {badge.icon} {badge.label}
                      </span>
                    )}
                  </div>
                  {user && (
                    <button
                      type="button"
                      onClick={() => {
                        setReason("");
                        setNote("");
                        setReporting(ref);
                      }}
                      className="shrink-0 rounded p-1 text-gray-300 transition-colors hover:text-red-500"
                      title={ref.fromReview ? "Report this review" : "Report this recommendation"}
                      aria-label="Report"
                    >
                      <Flag className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={reporting !== null} onOpenChange={(o) => !o && resetReport()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Flag className="h-5 w-5 text-red-500" />
              Report {noun}
            </DialogTitle>
            <DialogDescription>
              Flag this {noun} privately for the EventLink team. We review every report, and the
              person who left it isn&rsquo;t told who reported it.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="rec-report-reason">Reason</Label>
              <Select value={reason} onValueChange={setReason}>
                <SelectTrigger id="rec-report-reason">
                  <SelectValue placeholder="Select a reason" />
                </SelectTrigger>
                <SelectContent>
                  {REPORT_REASONS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="rec-report-note">
                Note <span className="text-xs text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="rec-report-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add any detail that helps us review this."
                maxLength={500}
                className="resize-none"
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={resetReport}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!reason || reportMutation.isPending}
              onClick={() => reporting && reportMutation.mutate(reporting)}
            >
              {reportMutation.isPending ? "Submitting…" : "Submit report"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ReferenceBadges({ freelancerId }: { freelancerId: number }) {
  const { references, recommendations } = useRecommendations(freelancerId);
  const [popupOpen, setPopupOpen] = useState(false);

  if (!recommendations.length) return null;

  const counts: Record<string, number> = {};
  for (const ref of recommendations) {
    if (BADGE_CONFIG[ref.badge_result]) {
      counts[ref.badge_result] = (counts[ref.badge_result] || 0) + 1;
    }
  }

  // Reviews come from logged-in EventLink employers, so they count as verified.
  const verifiedCount =
    references.filter((r: any) => r.verification_type && r.verification_type !== "none").length +
    recommendations.filter((r) => r.fromReview).length;
  const topBadge = ["highly_recommended", "recommended", "work_history_confirmed"].find(
    (b) => counts[b]
  );
  if (!topBadge) return null;

  const cfg = BADGE_CONFIG[topBadge];
  const total = recommendations.length;

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        className="mt-1 flex cursor-pointer flex-wrap items-center gap-2 transition-opacity hover:opacity-80"
        onClick={() => setPopupOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setPopupOpen(true);
          }
        }}
        title="Click to view recommendations"
      >
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${cfg.colour}`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          {cfg.icon} {cfg.label}
        </span>
        <span className="text-xs text-muted-foreground">
          {total} recommendation{total !== 1 ? "s" : ""}
        </span>
        {verifiedCount > 0 && (
          <span className="text-xs font-medium text-green-600">{verifiedCount} verified</span>
        )}
      </div>
      <ReferenceListPopup
        recommendations={recommendations}
        open={popupOpen}
        onOpenChange={setPopupOpen}
      />
    </>
  );
}

export function CompactReferenceBadge({ freelancerId }: { freelancerId: number }) {
  const { recommendations } = useRecommendations(freelancerId);
  const [popupOpen, setPopupOpen] = useState(false);

  if (!recommendations.length) return null;

  const counts: Record<string, number> = {};
  for (const ref of recommendations) {
    if (BADGE_CONFIG[ref.badge_result]) {
      counts[ref.badge_result] = (counts[ref.badge_result] || 0) + 1;
    }
  }

  const topBadge = ["highly_recommended", "recommended", "work_history_confirmed"].find(
    (b) => counts[b]
  );
  if (!topBadge) return null;

  const cfg = BADGE_CONFIG[topBadge];
  const total = recommendations.length;

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        className="mt-1 flex cursor-pointer items-center gap-1.5 transition-opacity hover:opacity-80"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setPopupOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            setPopupOpen(true);
          }
        }}
        title="Click to view recommendations"
      >
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] font-medium ${cfg.colour}`}
        >
          <ShieldCheck className="h-3 w-3" />
          {cfg.icon} {cfg.label}
        </span>
        <span className="text-[11px] text-muted-foreground">({total})</span>
      </div>
      <ReferenceListPopup
        recommendations={recommendations}
        open={popupOpen}
        onOpenChange={setPopupOpen}
      />
    </>
  );
}
