import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ALL_VALID_IDS,
  FMS_GATED_SECTIONS,
  visibleTopLevel,
  visibleFmsSections,
} from "@/lib/employer-nav";
import MyBookings from "@/pages/employer/MyBookings";
import { BillingPanel } from "./fms/BillingPanel";
import { Ir35GuidanceTab } from "./fms/Ir35GuidanceTab";
import { TeamManagementPanel } from "./fms/TeamManagementPanel";
import { BookingCalendar } from "./fms/BookingCalendar";
import { CompanyProfilePanel } from "./fms/CompanyProfilePanel";
import { ApiKeysPanel } from "./fms/ApiKeysPanel";
import { WebhooksPanel } from "./fms/WebhooksPanel";
import { ExportButton } from "./fms/ExportButton";
import { ManualToggle } from "@/help/ManualPane";
import { manualStore } from "@/help/manualStore";
import { SendEnquiryModal } from "./fms/SendEnquiryModal";
import { FreelancerHistoryPool } from "./fms/FreelancerHistoryPool";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useFmsSubscription } from "@/hooks/useFmsSubscription";
import { useBadgeCounts } from "@/hooks/useBadgeCounts";
import { useProfile } from "@/hooks/useProfile";
import {} from "@/lib/employerContext";
import { apiRequest } from "@/lib/queryClient";
import type { Job, JobApplication, JobFormData } from "@shared/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bookmark,
  Briefcase,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Loader2,
  MapPin,
  Plus,
  Search,
  Send,
  Star,
  User,
  Users,
  X,
  Zap,
} from "lucide-react";
import { format } from "date-fns";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { ApplicationCard } from "./ApplicationCard";
import { InviteFreelancerModal } from "./InviteFreelancerModal";
import { InvitedFreelancersDialog } from "./InvitedFreelancersDialog";
import { JobCard } from "./JobCard";
import { JobForm } from "./JobForm";
import { MessagingInterface } from "./MessagingInterface";

const APP_STATUS_COLOURS: Record<string, string> = {
  applied: "bg-blue-100 text-blue-700",
  invited: "bg-purple-100 text-purple-700",
  hired: "bg-green-100 text-green-700",
  declined: "bg-red-100 text-red-700",
};

function ApplicationsGroupedByJob({
  applications,
  appSearch,
  appStatusFilter,
  userId,
  jobs,
}: {
  applications: JobApplication[];
  appSearch: string;
  appStatusFilter: string;
  userId: number;
  jobs: Job[];
}) {
  const [expandedJobs, setExpandedJobs] = useState<Set<number>>(new Set());
  const [expandedApps, setExpandedApps] = useState<Set<number>>(new Set());
  const [sortOrder, setSortOrder] = useState<"recent" | "alpha" | "count">("recent");

  const jobNumberMap = new Map<number, string | null>(
    jobs.map((j) => [j.id, j.job_number ?? null])
  );

  const filtered = applications.filter((app: JobApplication) => {
    const q = appSearch.toLowerCase().trim();
    const name =
      `${app.freelancer_profile?.first_name || ""} ${app.freelancer_profile?.last_name || ""}`.toLowerCase();
    const matchesSearch = !q || name.includes(q) || (app.job_title || "").toLowerCase().includes(q);
    const matchesStatus = appStatusFilter === "all" || app.status === appStatusFilter;
    return matchesSearch && matchesStatus;
  });

  // Group by job
  const groups = new Map<
    number,
    { jobTitle: string; jobNumber: string | null; apps: JobApplication[] }
  >();
  filtered.forEach((app) => {
    if (!groups.has(app.job_id)) {
      groups.set(app.job_id, {
        jobTitle: app.job_title ?? `Job #${app.job_id}`,
        jobNumber: jobNumberMap.get(app.job_id) ?? null,
        apps: [],
      });
    }
    groups.get(app.job_id)!.apps.push(app);
  });

  const sortedEntries = Array.from(groups.entries()).sort(([, a], [, b]) => {
    if (sortOrder === "alpha") return a.jobTitle.localeCompare(b.jobTitle);
    if (sortOrder === "count") return b.apps.length - a.apps.length;
    return 0; // "recent" keeps insertion order (most recent first from server)
  });

  function toggleJob(id: number) {
    setExpandedJobs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleApp(id: number) {
    setExpandedApps((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (applications.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <Users className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <h3 className="mb-2 text-lg font-medium">No Applications Yet</h3>
          <p className="text-muted-foreground">
            Job applications will appear here when freelancers apply to your posted jobs.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (groups.size === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <Search className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <h3 className="mb-2 text-lg font-medium">No Matching Applications</h3>
          <p className="text-muted-foreground">Try adjusting your search or filters.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end gap-2">
        <span className="text-xs text-muted-foreground">Sort by</span>
        {(["recent", "alpha", "count"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setSortOrder(s)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              sortOrder === s
                ? "bg-orange-500 text-white"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            {s === "recent" ? "Recent" : s === "alpha" ? "A–Z" : "Most applications"}
          </button>
        ))}
      </div>
      {sortedEntries.map(([jobId, { jobTitle, jobNumber, apps }]) => {
        const isOpen = expandedJobs.has(jobId);
        const statusCounts = apps.reduce(
          (acc, a) => {
            acc[a.status] = (acc[a.status] ?? 0) + 1;
            return acc;
          },
          {} as Record<string, number>
        );
        return (
          <Card key={jobId} className="overflow-hidden">
            {/* Job header — click to expand/collapse */}
            <button
              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40"
              onClick={() => toggleJob(jobId)}
            >
              {isOpen ? (
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <span className="flex flex-1 items-center gap-2 font-semibold">
                {jobNumber && (
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-normal text-muted-foreground">
                    {jobNumber}
                  </span>
                )}
                {jobTitle}
              </span>
              <div className="flex items-center gap-1.5 text-xs">
                {Object.entries(statusCounts).map(([status, count]) => (
                  <span
                    key={status}
                    className={`rounded-full px-2 py-0.5 font-medium ${APP_STATUS_COLOURS[status] ?? "bg-gray-100 text-gray-600"}`}
                  >
                    {count} {status}
                  </span>
                ))}
              </div>
            </button>

            {/* Applicant rows */}
            {isOpen && (
              <div className="divide-y border-t">
                {apps.map((app) => {
                  const name = [
                    app.freelancer_profile?.first_name,
                    app.freelancer_profile?.last_name,
                  ]
                    .filter(Boolean)
                    .join(" ");
                  const photo = app.freelancer_profile?.profile_photo_url;
                  const isAppOpen = expandedApps.has(app.id);
                  return (
                    <div key={app.id}>
                      {/* Compact applicant row */}
                      <div className="flex items-center gap-3 px-4 py-2.5">
                        {photo ? (
                          <img
                            src={photo}
                            alt={name}
                            className="h-8 w-8 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-100 text-sm font-semibold text-orange-600">
                            {name[0] ?? "?"}
                          </div>
                        )}
                        <a
                          href={`/profile/${app.freelancer_id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 text-sm font-medium text-blue-600 hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {name || "Unknown"}
                        </a>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${APP_STATUS_COLOURS[app.status] ?? "bg-gray-100 text-gray-600"}`}
                        >
                          {app.status.charAt(0).toUpperCase() + app.status.slice(1)}
                        </span>
                        <button
                          className="ml-1 text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => toggleApp(app.id)}
                        >
                          {isAppOpen ? "Less" : "More"}
                        </button>
                      </div>
                      {/* Expanded applicant detail — full ApplicationCard */}
                      {isAppOpen && (
                        <div className="border-t bg-muted/20 px-4 py-3">
                          <ApplicationCard
                            application={app}
                            userType="recruiter"
                            currentUserId={userId}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

// Priority-based effective group: application/hire state can override the raw job.status.
// Rules (highest priority first):
//   cancelled / completed  → always their own bucket
//   in_progress            → event is running now
//   confirmed OR any hired → Confirmed (a draft/enquiry with hires is effectively confirmed)
//   provisional            → no hires yet, status = provisional
//   pencil                 → no hires yet, status = pencil
//   open                   → published OR has applicants (unconfirmed interest)
//   enquiry_quote          → pre-booking scoping, not posted, no applicants
//   draft                  → internal only, nothing active
function effectiveJobGroup(job: Job, applicantCount: number, hiredCount: number): string {
  if (job.status === "cancelled") return "cancelled";
  if (job.status === "completed") return "completed";
  if (job.status === "in_progress") return "in_progress";
  if (hiredCount > 0 || job.status === "confirmed") return "confirmed";
  if (job.status === "provisional") return "provisional";
  if (job.status === "pencil") return "pencil";
  if (job.is_published || applicantCount > 0) return "open";
  if (job.status === "enquiry_quote") return "enquiry_quote";
  return "draft";
}

const JOB_GROUP_META: Record<
  string,
  { label: string; colour: string; headerBg: string; order: number }
> = {
  in_progress: {
    label: "In Progress",
    colour: "text-purple-700",
    headerBg: "bg-purple-50 border-purple-200",
    order: 0,
  },
  confirmed: {
    label: "Confirmed",
    colour: "text-green-700",
    headerBg: "bg-green-50 border-green-200",
    order: 1,
  },
  provisional: {
    label: "Provisional",
    colour: "text-blue-700",
    headerBg: "bg-blue-50 border-blue-200",
    order: 2,
  },
  pencil: {
    label: "Pencil",
    colour: "text-sky-700",
    headerBg: "bg-sky-50 border-sky-200",
    order: 3,
  },
  open: {
    label: "Open — Taking Applications",
    colour: "text-orange-700",
    headerBg: "bg-orange-50 border-orange-200",
    order: 4,
  },
  enquiry_quote: {
    label: "Enquiry / Quote",
    colour: "text-amber-700",
    headerBg: "bg-amber-50 border-amber-200",
    order: 5,
  },
  draft: {
    label: "Draft",
    colour: "text-gray-600",
    headerBg: "bg-gray-50 border-gray-200",
    order: 6,
  },
  completed: {
    label: "Completed",
    colour: "text-gray-500",
    headerBg: "bg-gray-100 border-gray-200",
    order: 7,
  },
  cancelled: {
    label: "Cancelled",
    colour: "text-red-600",
    headerBg: "bg-red-50 border-red-200",
    order: 8,
  },
};

function JobsGroupedByStatus({
  jobs,
  jobSearch,
  jobStatusFilter,
  onEdit,
  onDelete,
  onPublish,
  onUnpublish,
  onInvite,
  onClose,
  onReopen,
  onDuplicate,
  onComplete,
  onViewDetail,
  onViewInvited,
  onExpandToggle,
  expandedJobs,
  getHiredApplicants,
  getApplicantCount,
  getInvitedCount,
  hasFmsAccess,
  currentUserId,
}: {
  jobs: Job[];
  jobSearch: string;
  jobStatusFilter: string;
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  onPublish: (id: number) => void;
  onUnpublish: (id: number) => void;
  onInvite: (id: number) => void;
  onClose: (id: number) => void;
  onReopen: (id: number) => void;
  onDuplicate?: (job: Job) => void;
  onComplete?: (id: number) => void;
  onViewDetail: (id: number) => void;
  onViewInvited: (id: number) => void;
  onExpandToggle: (id: number) => void;
  expandedJobs: Set<number>;
  getHiredApplicants: (id: number) => JobApplication[];
  getApplicantCount: (id: number) => number;
  getInvitedCount: (id: number) => number;
  hasFmsAccess: boolean;
  currentUserId: number;
}) {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  function toggleGroup(key: string) {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const filtered = jobs.filter((job) => {
    const q = jobSearch.toLowerCase().trim();
    const matchesSearch =
      !q ||
      job.title.toLowerCase().includes(q) ||
      job.location.toLowerCase().includes(q) ||
      job.company.toLowerCase().includes(q) ||
      (job.job_number ?? "").toLowerCase().includes(q);
    const matchesStatus =
      jobStatusFilter === "all" ||
      (jobStatusFilter === "published" && job.is_published) ||
      (jobStatusFilter === "unpublished" &&
        !job.is_published &&
        job.status !== "cancelled" &&
        job.status !== "completed") ||
      (jobStatusFilter === "closed" && (job.status === "cancelled" || job.status === "completed"));
    return matchesSearch && matchesStatus;
  });

  if (jobs.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <Briefcase className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <h3 className="mb-2 text-lg font-medium">No jobs yet</h3>
          <p className="text-muted-foreground">Post your first job to get started.</p>
        </CardContent>
      </Card>
    );
  }

  if (filtered.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <Search className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <h3 className="mb-2 text-lg font-medium">No matching jobs</h3>
          <p className="text-muted-foreground">Try adjusting your search or filter.</p>
        </CardContent>
      </Card>
    );
  }

  // Build groups using priority-based effective status
  const groupMap = new Map<string, Job[]>();
  filtered.forEach((job) => {
    const key = effectiveJobGroup(
      job,
      getApplicantCount(job.id),
      getHiredApplicants(job.id).length
    );
    if (!groupMap.has(key)) groupMap.set(key, []);
    groupMap.get(key)!.push(job);
  });
  const groups = Array.from(groupMap.entries())
    .map(([key, jobs]) => ({ key, jobs, ...JOB_GROUP_META[key] }))
    .sort((a, b) => a.order - b.order);

  return (
    <div className="space-y-3">
      {groups.map((group) => {
        const isCollapsed = collapsedGroups.has(group.key);
        return (
          <Card key={group.key} className="overflow-hidden">
            <button
              className={`flex w-full items-center gap-3 border-b px-4 py-3 text-left ${group.headerBg}`}
              onClick={() => toggleGroup(group.key)}
            >
              {isCollapsed ? (
                <ChevronRight className={`h-4 w-4 shrink-0 ${group.colour}`} />
              ) : (
                <ChevronDown className={`h-4 w-4 shrink-0 ${group.colour}`} />
              )}
              <span className={`flex-1 text-sm font-semibold ${group.colour}`}>{group.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${group.headerBg} ${group.colour} border`}
              >
                {group.jobs.length}
              </span>
            </button>
            {!isCollapsed && (
              <div className="divide-y">
                {group.jobs.map((job) => (
                  <div key={job.id} className="px-2 py-2">
                    <JobCard
                      job={job}
                      hiredApplicants={getHiredApplicants(job.id)}
                      applicantCount={getApplicantCount(job.id)}
                      invitedCount={getInvitedCount(job.id)}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onPublish={onPublish}
                      onUnpublish={onUnpublish}
                      onInvite={onInvite}
                      onClose={onClose}
                      onReopen={onReopen}
                      onDuplicate={onDuplicate}
                      onComplete={onComplete}
                      onViewDetail={onViewDetail}
                      onViewInvited={onViewInvited}
                      onExpandToggle={onExpandToggle}
                      isExpanded={expandedJobs.has(job.id)}
                      showHiredSection={true}
                      showFmsFeatures={hasFmsAccess}
                      currentUserId={currentUserId}
                    />
                  </div>
                ))}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

export default function SimplifiedRecruiterDashboard() {
  const { user } = useAuth();
  const { isSubscribed: hasFmsAccess } = useFmsSubscription();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [_location, setLocation] = useLocation();
  const [profileBannerDismissed, setProfileBannerDismissed] = useState(() => {
    try {
      return localStorage.getItem("legal-banner-dismissed") === "1";
    } catch {
      return false;
    }
  });
  const dismissProfileBanner = () => {
    try {
      localStorage.setItem("legal-banner-dismissed", "1");
    } catch (e) {
      void e;
    }
    setProfileBannerDismissed(true);
  };
  const [activeTab, setActiveTab] = useState<string>(() => {
    try {
      return sessionStorage.getItem("recruiter_active_tab") || "jobs";
    } catch (e) {
      void e;
      return "jobs";
    }
  });
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [activeFmsSection, setActiveFmsSection] = useState<string>(() => {
    try {
      return sessionStorage.getItem("recruiter_fms_section") || "calendar";
    } catch (e) {
      void e;
      return "calendar";
    }
  });
  const [showJobForm, setShowJobForm] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [duplicatingFromJob, setDuplicatingFromJob] = useState<Job | null>(null);
  const [calendarJobDate, setCalendarJobDate] = useState<Date | null>(null);
  const [calendarJobDialogOpen, setCalendarJobDialogOpen] = useState(false);
  const [selectedJobDetailId, setSelectedJobDetailId] = useState<number | null>(null);
  const [selectedFreelancerId, setSelectedFreelancerId] = useState<number | null>(null);
  const [expandedJobs, setExpandedJobs] = useState<Set<number>>(new Set());
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [selectedJobForInvite, setSelectedJobForInvite] = useState<{
    id: number;
    title: string;
  } | null>(null);
  const [viewInvitedJob, setViewInvitedJob] = useState<{
    id: number;
    title: string;
  } | null>(null);

  const [crewTab, setCrewTab] = useState<"all" | "saved" | "worked">("all");
  const [crewSearch, setCrewSearch] = useState("");
  const [crewLocation, setCrewLocation] = useState("");
  const [crewRoleFilter, setCrewRoleFilter] = useState("");
  const [sendEnquiryOpen, setSendEnquiryOpen] = useState(false);
  const [preselectedCrewIds, setPreselectedCrewIds] = useState<number[]>([]);

  const [jobSearch, setJobSearch] = useState("");
  const [jobStatusFilter, setJobStatusFilter] = useState<
    "all" | "published" | "unpublished" | "closed"
  >("all");

  const [appSearch, setAppSearch] = useState("");
  const [appStatusFilter, setAppStatusFilter] = useState<
    "all" | "applied" | "hired" | "invited" | "declined"
  >("all");

  // Get badge counts for tabs
  const { roleSpecificCounts, markCategoryAsRead } = useBadgeCounts({
    enabled: !!user?.id,
    refetchInterval: activeTab === "messages" ? 10000 : 15000, // Poll faster when on messages tab
  });

  // Handle URL parameters for direct navigation to job posting and messages
  useEffect(() => {
    const handleSearchParams = () => {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get("tab");
      const actionParam = urlParams.get("action");

      // Switch to tab specified in URL (e.g., from notifications)
      if (tabParam) {
        // Legacy single-level FMS section tabs → route into the fms tab
        const FMS_SECTION_IDS_DIRECT = ["calendar", "bookings", "availability", "history", "ir35"];
        // Legacy profile/billing/team → route into company tab
        const COMPANY_ALIASES = ["profile", "billing", "team"];
        // Legacy section redirects (availability → calendar)
        const FMS_REDIRECTS: Record<string, string> = { availability: "calendar" };

        if (FMS_SECTION_IDS_DIRECT.includes(tabParam)) {
          const resolved = FMS_REDIRECTS[tabParam] ?? tabParam;
          setActiveFmsSection(resolved);
          try {
            sessionStorage.setItem("recruiter_fms_section", resolved);
          } catch {
            /* noop */
          }
          if (activeTab !== "fms") setActiveTab("fms");
        } else if (COMPANY_ALIASES.includes(tabParam)) {
          if (activeTab !== "company") setActiveTab("company");
        } else if (ALL_VALID_IDS.includes(tabParam) && tabParam !== activeTab) {
          setActiveTab(tabParam);
        }
      }

      // Handle ?section= param (for fms rail deep links)
      const sectionParam = urlParams.get("section");
      const FMS_SECTION_REDIRECTS: Record<string, string> = { availability: "calendar" };
      if (
        sectionParam &&
        ["calendar", "bookings", "availability", "history", "ir35"].includes(sectionParam)
      ) {
        setActiveFmsSection(FMS_SECTION_REDIRECTS[sectionParam] ?? sectionParam);
        try {
          sessionStorage.setItem("recruiter_fms_section", sectionParam);
        } catch {
          /* noop */
        }
      }

      // Update active conversation if present
      const convParam =
        urlParams.get("conversation") ||
        urlParams.get("conversationId") ||
        urlParams.get("recipientId");
      const newConvId = convParam ? parseInt(convParam, 10) : null;
      if (newConvId !== activeConversationId) {
        setActiveConversationId(newConvId);
      }

      // Handle job posting action
      if (tabParam === "jobs" && actionParam === "post") {
        setShowJobForm(true);
        // Clear the action parameter to prevent repeated triggers
        urlParams.delete("action");
        const newUrl = `${window.location.pathname}${urlParams.toString() ? `?${urlParams.toString()}` : ""}`;
        window.history.replaceState({}, "", newUrl);
      }
    };

    // Handle team invite params
    const urlParams2 = new URLSearchParams(window.location.search);
    if (urlParams2.get("team_joined") === "true") {
      toast({ title: "You have joined the team!" });
      urlParams2.delete("team_joined");
      window.history.replaceState(
        {},
        "",
        `${window.location.pathname}${urlParams2.toString() ? `?${urlParams2.toString()}` : ""}`
      );
    }
    const inviteError = urlParams2.get("invite_error");
    if (inviteError) {
      toast({ title: decodeURIComponent(inviteError), variant: "destructive" });
      urlParams2.delete("invite_error");
      window.history.replaceState(
        {},
        "",
        `${window.location.pathname}${urlParams2.toString() ? `?${urlParams2.toString()}` : ""}`
      );
    }

    // Check on mount
    handleSearchParams();

    // Listen for navigation events
    const handlePopState = () => handleSearchParams();
    window.addEventListener("popstate", handlePopState);

    // Poll for search param changes since wouter might not trigger on them
    let lastSearch = window.location.search;
    const intervalId = setInterval(() => {
      if (window.location.search !== lastSearch) {
        lastSearch = window.location.search;
        handleSearchParams();
      }
    }, 100);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      clearInterval(intervalId);
    };
  }, [activeTab]);

  // Listen for cross-component navigation events
  useEffect(() => {
    const onSwitchTab = (e: CustomEvent) => {
      const { tab } = e.detail;
      if (tab) setActiveTab(tab);
    };
    const onOpenProfile = (e: CustomEvent) => {
      const { freelancerId } = e.detail;
      if (freelancerId) setSelectedFreelancerId(freelancerId);
    };
    const onOpenJob = (e: CustomEvent) => {
      const { jobId } = e.detail;
      if (jobId) setSelectedJobDetailId(jobId);
    };
    window.addEventListener("dashboard:switch-tab", onSwitchTab as EventListener);
    window.addEventListener("profile:open", onOpenProfile as EventListener);
    window.addEventListener("job:open-detail", onOpenJob as EventListener);
    return () => {
      window.removeEventListener("dashboard:switch-tab", onSwitchTab as EventListener);
      window.removeEventListener("profile:open", onOpenProfile as EventListener);
      window.removeEventListener("job:open-detail", onOpenJob as EventListener);
    };
  }, []);

  // Use custom hooks - only call when user ID is available
  const {
    profile,
    isLoading: _profileLoading,
    saveProfile: _saveProfile,
    isSaving: _isSaving,
  } = useProfile({
    userId: user?.id || 0,
    userType: "recruiter",
  });

  // Remove the problematic notification hook for now
  // const { notifyApplicationUpdate } = useNotifications({
  //   userId: user?.id
  // });

  // Fetch jobs
  const { data: myJobs = [], isLoading: jobsLoading } = useQuery({
    queryKey: ["/api/jobs/recruiter", user?.id],
    queryFn: () => apiRequest<Job[]>(`/api/jobs/recruiter/${user?.id}`),
    enabled: !!user?.id,
  });

  const { data: jobDetailData, isLoading: jobDetailLoading } = useQuery<{
    job: {
      id: number;
      title: string;
      company: string;
      location: string;
      rate: string;
      description: string;
      status: string;
      event_date?: string;
      end_date?: string;
      start_time?: string;
      end_time?: string;
      duration_type?: string;
      days?: number;
      hours?: number;
      created_at: string;
      application_count: number;
      hired_count: number;
      job_number?: string | null;
    };
    applications: Array<{
      id: number;
      freelancer_id: number;
      status: string;
      applied_at: string;
      freelancer_name: string;
      freelancer_email: string;
      freelancer_title?: string | null;
    }>;
  }>({
    queryKey: ["/api/jobs", selectedJobDetailId, "detail"],
    queryFn: () => apiRequest(`/api/jobs/${selectedJobDetailId}/detail`),
    enabled: selectedJobDetailId !== null,
    retry: 1,
  });

  const { data: freelancerProfileData, isLoading: freelancerProfileLoading } = useQuery<{
    user_id: number;
    first_name: string;
    last_name: string;
    title?: string;
    bio?: string;
    location?: string;
    experience_years?: number;
    daily_rate?: number;
    skills?: string[];
    profile_image_url?: string;
  }>({
    queryKey: ["/api/freelancer", selectedFreelancerId],
    queryFn: () => apiRequest(`/api/freelancer/${selectedFreelancerId}`),
    enabled: selectedFreelancerId !== null,
    retry: 1,
  });

  // Fetch applications
  const { data: applications = [], isLoading: applicationsLoading } = useQuery({
    queryKey: ["/api/recruiter", user?.id, "applications"],
    queryFn: () => apiRequest<JobApplication[]>(`/api/recruiter/${user?.id}/applications`),
    enabled: !!user?.id,
    select: (data) => {
      // Filter out applications for jobs that might have been deleted
      return data.filter((app: JobApplication) => {
        // Only show applications that have valid job data
        return app.job_title && app.job_company;
      });
    },
  });

  const crewQueryParams = new URLSearchParams();
  if (crewTab !== "all") crewQueryParams.set("tab", crewTab);
  if (crewSearch.trim()) crewQueryParams.set("keyword", crewSearch.trim());
  if (crewLocation.trim()) crewQueryParams.set("location", crewLocation.trim());
  const crewQueryString = crewQueryParams.toString();

  const { data: crewFreelancersRaw = [], isLoading: crewLoading } = useQuery<any[]>({
    queryKey: ["/api/my-crew", crewTab, crewSearch, crewLocation],
    queryFn: () => apiRequest(`/api/my-crew${crewQueryString ? `?${crewQueryString}` : ""}`),
    enabled: !!user?.id && activeTab === "crew",
  });

  // Client-side role/skill filter
  const crewFreelancers = crewRoleFilter.trim()
    ? crewFreelancersRaw.filter((f: any) => {
        const role = crewRoleFilter.toLowerCase();
        return (
          f.title?.toLowerCase().includes(role) ||
          f.skills?.some((s: string) => s.toLowerCase().includes(role))
        );
      })
    : crewFreelancersRaw;

  const unsaveCrewMutation = useMutation({
    mutationFn: async (freelancerId: number) => {
      return apiRequest(`/api/saved-freelancers/${freelancerId}`, { method: "DELETE" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/my-crew"] });
      queryClient.invalidateQueries({ queryKey: ["/api/saved-freelancers"] });
      toast({
        title: "Removed from My Crew",
        description: "Freelancer removed from your My Crew list.",
      });
    },
  });

  // Subscription tier for conditional team tab
  const { data: subData, isLoading: subLoading } = useQuery<{
    subscribed: boolean;
    tier: string | null;
    status: string | null;
  }>({
    queryKey: ["/api/subscription/status"],
    queryFn: () => apiRequest("/api/subscription/status"),
    enabled: !!user?.id,
  });
  const isTeamsTier = subData?.tier === "teams";
  const isSubscribed = !subLoading && subData?.subscribed === true;

  // If not subscribed and on a gated FMS section (but NOT the fms tab itself), reset to jobs
  useEffect(() => {
    if (!isSubscribed && !subLoading) {
      if (FMS_GATED_SECTIONS.includes(activeTab)) {
        setActiveTab("jobs");
      }
    }
  }, [isSubscribed, subLoading, activeTab]);

  // Default subscribed employers to FMS/calendar on first load
  const [calendarDefaulted, setCalendarDefaulted] = useState(false);
  useEffect(() => {
    if (isSubscribed && !calendarDefaulted) {
      const stored = (() => {
        try {
          return sessionStorage.getItem("recruiter_active_tab");
        } catch {
          return null;
        }
      })();
      if (!stored) setActiveTab("fms");
      setCalendarDefaulted(true);
    }
  }, [isSubscribed, calendarDefaulted]);

  // Sync the manual pane section with the active tab / FMS section.
  // FMS sections use the "fms" namespace so the manual draws from fms.section.*
  // entries; non-FMS tabs clear the pane (no employer manual content yet).
  useEffect(() => {
    if (activeTab === "fms") {
      manualStore.setSection(activeFmsSection, "fms");
    } else {
      manualStore.setSection(null);
    }
  }, [activeTab, activeFmsSection]);
  useEffect(() => () => manualStore.setSection(null), []);

  // Fetch unread message count with optimized polling
  const { data: _unreadCount } = useQuery({
    queryKey: ["/api/messages/unread-count", user?.id],
    queryFn: () => apiRequest(`/api/messages/unread-count?userId=${user?.id}`),
    refetchInterval: activeTab === "messages" ? 15000 : 30000, // Poll faster only when on messages tab
    refetchIntervalInBackground: false, // Stop when tab is inactive
    enabled: !!user?.id,
  });

  // Create job mutation
  const createJobMutation = useMutation({
    mutationFn: async (jobData: JobFormData) => {
      // Remove empty string fields to prevent validation errors
      const processedData: any = { ...jobData };

      // Remove empty duration fields
      if (!processedData.start_time || processedData.start_time === "")
        delete processedData.start_time;
      if (!processedData.end_time || processedData.end_time === "") delete processedData.end_time;
      // Remove empty contract_type
      if (!processedData.contract_type || processedData.contract_type === "")
        delete processedData.contract_type;

      const requestPayload = {
        recruiter_id: user?.id,
        company: (profile as any)?.company_name || "Company",
        // status is included in processedData spread, but let's be explicit if needed or rely on spread
        // The JobFormData doesn't have status, but we are passing it in the extended type.
        ...processedData,
      };

      console.log("📤 Sending job creation request:", JSON.stringify(requestPayload, null, 2));

      return await apiRequest("/api/jobs", {
        method: "POST",
        body: JSON.stringify(requestPayload),
        headers: { "Content-Type": "application/json" },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/recruiter", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bookings/calendar"] });

      toast({
        title: "Job created",
        description: "Your job has been created successfully.",
      });
      setShowJobForm(false);
      setCalendarJobDialogOpen(false);
    },
    onError: (error: any) => {
      console.error("❌ Job creation error:", error);
      const errorMessage = error?.message || error?.error || "Failed to post job.";
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    },
  });

  // Update job mutation
  const updateJobMutation = useMutation({
    mutationFn: async (jobData: JobFormData & { id: number }) => {
      // Remove empty string fields to prevent validation errors
      const processedData: any = { ...jobData };

      // Remove empty duration fields
      if (!processedData.start_time || processedData.start_time === "")
        delete processedData.start_time;
      if (!processedData.end_time || processedData.end_time === "") delete processedData.end_time;
      // Remove empty contract_type
      if (!processedData.contract_type || processedData.contract_type === "")
        delete processedData.contract_type;

      return await apiRequest(`/api/jobs/${jobData.id}`, {
        method: "PUT",
        body: JSON.stringify(processedData),
        headers: { "Content-Type": "application/json" },
      });
    },
    onSuccess: (_data, _variables) => {
      // Invalidate queries to ensure fresh data on next fetch
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/recruiter", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      setEditingJob(null);
      toast({
        title: "Success",
        description: "Job updated successfully!",
      });
    },
    onError: (error: any) => {
      console.error("❌ Job update error:", error);
      const errorMessage =
        error?.message || error?.error || "Failed to update job. Please try again.";
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    },
  });

  // Delete job mutation
  const deleteJobMutation = useMutation({
    mutationFn: async (jobId: number) => {
      return await apiRequest(`/api/jobs/${jobId}`, {
        method: "DELETE",
      });
    },
    onSuccess: async () => {
      await queryClient.refetchQueries({
        queryKey: ["/api/jobs/recruiter", user?.id],
        type: "active",
      });
      await queryClient.refetchQueries({
        queryKey: ["/api/recruiter", user?.id, "applications"],
        type: "active",
      });
      toast({
        title: "Success",
        description: "Job deleted successfully!",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete job. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Publish job mutation
  const publishJobMutation = useMutation({
    mutationFn: async (jobId: number) => {
      return await apiRequest(`/api/jobs/${jobId}`, {
        method: "PUT",
        body: JSON.stringify({ is_published: true }),
        headers: { "Content-Type": "application/json" },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/recruiter", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      toast({
        title: "Success",
        description: "Job published successfully!",
      });
    },
    onError: (error: any) => {
      console.error("❌ Job publish error:", error);
      toast({
        title: "Error",
        description: "Failed to publish job. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Unpublish job mutation (Unpost)
  const unpublishJobMutation = useMutation({
    mutationFn: async (jobId: number) => {
      return await apiRequest(`/api/jobs/${jobId}`, {
        method: "PUT",
        body: JSON.stringify({ is_published: false }),
        headers: { "Content-Type": "application/json" },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/recruiter", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      toast({
        title: "Success",
        description: "Job has been unposted and is no longer visible publicly.",
      });
    },
    onError: (error: any) => {
      console.error("❌ Job unpublish error:", error);
      toast({
        title: "Error",
        description: "Failed to unpost job. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Reopen closed job mutation
  const reopenJobMutation = useMutation({
    mutationFn: async (jobId: number) => {
      return await apiRequest(`/api/jobs/${jobId}/reopen`, { method: "PUT" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/recruiter", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      toast({
        title: "Job Reopened",
        description: "The job has been reopened as an unposted draft. Post it when you're ready.",
      });
    },
    onError: (error: any) => {
      console.error("❌ Job reopen error:", error);
      toast({
        title: "Error",
        description: error?.message || "Failed to reopen job. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Close job mutation
  const closeJobMutation = useMutation({
    mutationFn: async (jobId: number) => {
      return await apiRequest(`/api/jobs/${jobId}/close`, {
        method: "PUT",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/recruiter", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/recruiter", user?.id, "applications"] });
      toast({
        title: "Job Closed",
        description: "Job has been closed. No more applications or invitations will be accepted.",
      });
    },
    onError: (error: any) => {
      console.error("❌ Job close error:", error);
      toast({
        title: "Error",
        description: error?.message || "Failed to close job. Please try again.",
        variant: "destructive",
      });
    },
  });

  const markCompleteJobMutation = useMutation({
    mutationFn: async (jobId: number) => {
      return await apiRequest(`/api/jobs/${jobId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "completed", is_published: false }),
        headers: { "Content-Type": "application/json" },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/recruiter", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      toast({ title: "Job marked as completed" });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to mark job as complete.",
        variant: "destructive",
      });
    },
  });

  const handleMarkComplete = (jobId: number) => {
    markCompleteJobMutation.mutate(jobId);
  };

  const handleFmsSectionChange = (section: string) => {
    setActiveFmsSection(section);
    try {
      sessionStorage.setItem("recruiter_fms_section", section);
    } catch {
      /* noop */
    }
    const url = new URL(window.location.href);
    url.searchParams.set("tab", "fms");
    url.searchParams.set("section", section);
    window.history.pushState({}, "", url.toString());
  };

  // Helper functions
  const handleTabChange = (tab: string) => {
    try {
      sessionStorage.setItem("recruiter_active_tab", tab);
    } catch {
      /* noop */
    }
    setActiveTab(tab);

    // Update URL to reflect tab change so polling doesn't revert it
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    url.searchParams.delete("section");
    // Remove conversation params when switching away from messages
    if (tab !== "messages") {
      url.searchParams.delete("conversation");
      url.searchParams.delete("conversationId");
      url.searchParams.delete("recipientId");
    }
    if (tab === "fms") {
      url.searchParams.set("section", activeFmsSection);
    }
    window.history.pushState({}, "", url.toString());

    // Mark category notifications as read when tab is opened
    // Mark category notifications as read when tab is opened
    // Note: Messages notifications are NOT marked as read automatically
    // They remain unread until user explicitly views/reads them
    if (tab === "jobs") {
      markCategoryAsRead("jobs");
      queryClient.invalidateQueries({ queryKey: ["/api/jobs/recruiter", user?.id] });
    } else if (tab === "applications") {
      markCategoryAsRead("applications");
      // Force refetch applications to ensure new ones appear immediately
      queryClient.invalidateQueries({ queryKey: ["/api/recruiter", user?.id, "applications"] });
    }
    // Removed: markCategoryAsRead('messages') - keep message notifications unread until user reads them
  };

  const toggleJobExpansion = (jobId: number) => {
    const newExpanded = new Set(expandedJobs);
    if (newExpanded.has(jobId)) {
      newExpanded.delete(jobId);
    } else {
      newExpanded.add(jobId);
    }
    setExpandedJobs(newExpanded);
  };

  const getHiredApplicantsForJob = (jobId: number): JobApplication[] => {
    return applications.filter(
      (app: JobApplication) => app.job_id === jobId && app.status === "hired"
    );
  };

  const getApplicantCountForJob = (jobId: number): number => {
    return applications.filter((app: JobApplication) => app.job_id === jobId).length;
  };

  const handleJobSubmit = (jobData: JobFormData) => {
    if (editingJob) {
      updateJobMutation.mutate({ ...jobData, id: editingJob.id });
    } else {
      const companyName = (profile as any)?.company_name?.trim();
      if (!user?.id || !companyName) {
        toast({
          title: "Error",
          description:
            "Please complete your company profile first. Make sure to add your company name.",
          variant: "destructive",
        });
        return;
      }
      createJobMutation.mutate(jobData);
    }
  };

  const handleJobEdit = (jobId: number) => {
    const job = myJobs.find((j: Job) => j.id === jobId);
    if (job) {
      setEditingJob(job);
    }
  };

  const handleJobDelete = (jobId: number) => {
    deleteJobMutation.mutate(jobId);
  };

  const handlePublishJob = (jobId: number) => {
    publishJobMutation.mutate(jobId);
  };

  const handleJobUnpublish = (jobId: number) => {
    unpublishJobMutation.mutate(jobId);
  };

  const handleJobClose = (jobId: number) => {
    closeJobMutation.mutate(jobId);
  };

  const handleJobReopen = (jobId: number) => {
    reopenJobMutation.mutate(jobId);
  };

  const handleJobInvite = (jobId: number) => {
    const job = myJobs.find((j: Job) => j.id === jobId);
    if (job) {
      setSelectedJobForInvite({ id: job.id, title: job.title });
      setInviteModalOpen(true);
    }
  };

  const getInvitedCountForJob = (jobId: number): number => {
    return applications.filter(
      (app: JobApplication) => app.job_id === jobId && app.status === "invited"
    ).length;
  };

  const getInvitedApplicationsForJob = (jobId: number): JobApplication[] => {
    return applications.filter(
      (app: JobApplication) => app.job_id === jobId && app.status === "invited"
    );
  };

  const handleViewInvited = (jobId: number) => {
    const job = myJobs.find((j: Job) => j.id === jobId);
    if (job) {
      setViewInvitedJob({ id: job.id, title: job.title });
    }
  };

  const handleCancelEdit = () => {
    setEditingJob(null);
    setDuplicatingFromJob(null);
    setShowJobForm(false);
  };

  const handleJobDuplicate = (job: Job) => {
    setEditingJob(null);
    setDuplicatingFromJob(job);
    setShowJobForm(true);
    // Scroll to the form
    setTimeout(() => {
      document
        .getElementById("job-form-section")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  if (!user) {
    return <div>Please log in to access the dashboard.</div>;
  }

  // Simplified notification indicators
  const _hasNewApplications = applications.some((app: JobApplication) => app.status === "pending");
  const _hasNewJobUpdates = applications.some(
    (app: JobApplication) => app.status === "declined" || app.status === "hired"
  );

  return (
    <div>
      <div className="container mx-auto min-w-0 max-w-full px-1 pb-6 pt-4 sm:px-6 sm:pb-8 sm:pt-6">
        {/* Dashboard header */}
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2.5 text-2xl font-bold text-foreground sm:text-3xl">
              {isSubscribed ? "FMS Dashboard" : "Employer Dashboard"}
              {!isSubscribed && (
                <a
                  href="/fms-pricing"
                  className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-green-700 no-underline transition-[filter] hover:brightness-105 dark:bg-green-950 dark:text-green-400"
                  style={{ fontSize: "11px", letterSpacing: "0.06em" }}
                >
                  <span
                    className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-green-500"
                    style={{ animation: "fms-pulse 2s infinite" }}
                  />
                  Upgrade
                  <style>{`@keyframes fms-pulse{0%,100%{box-shadow:0 0 0 0 rgba(34,197,94,.4)}50%{box-shadow:0 0 0 4px rgba(34,197,94,.4)}}`}</style>
                </a>
              )}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {isSubscribed
                ? "Manage your crew bookings, availability, and IR35 records"
                : "Manage your company profile, job postings, and applications"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ManualToggle />
            <ExportButton />
          </div>
        </div>

        {/* FMS stat banner — Pro / Teams only */}
        {isSubscribed && (
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              {
                label: "Active jobs",
                value: myJobs.filter(
                  (j: Job) => j.status !== "cancelled" && j.status !== "completed"
                ).length,
                bg: "#1e2a3a",
                accent: "#93b4d4",
                sub: "#6a90b5",
                icon: Briefcase,
              },
              {
                label: "Open applications",
                value: applications.filter(
                  (a: JobApplication) => a.status === "applied" || a.status === "invited"
                ).length,
                bg: "#1a2e22",
                accent: "#72c792",
                sub: "#50a870",
                icon: Users,
              },
              {
                label: "Hired",
                value: applications.filter((a: JobApplication) => a.status === "hired").length,
                bg: "#2e1f35",
                accent: "#c792e0",
                sub: "#a870c5",
                icon: CheckCircle,
              },
              {
                label: "Unread messages",
                value: roleSpecificCounts.messages ?? 0,
                bg: "#3a1f1a",
                accent: "#e09070",
                sub: "#c07050",
                icon: Send,
              },
            ].map(({ label, value, bg, accent, sub, icon: Icon }) => (
              <div
                key={label}
                className="relative overflow-hidden rounded-xl p-4 shadow-sm"
                style={{ backgroundColor: bg }}
              >
                <Icon
                  className="absolute right-3 top-3 h-7 w-7 opacity-30"
                  style={{ color: accent }}
                />
                <p className="text-3xl font-bold" style={{ color: accent }}>
                  {value}
                </p>
                <p className="mt-0.5 text-sm font-medium" style={{ color: sub }}>
                  {label}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Accounting details incomplete banner */}
        {!profileBannerDismissed &&
          profile &&
          (!(profile as any).address_line1 || !(profile as any).company_registration_number) && (
            <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-500" />
              <div className="flex-1">
                <p className="font-medium">Add your legal details</p>
                <p className="mt-0.5 text-amber-700">
                  Your registered address and company registration number are needed for invoicing
                  and accounting. Add them in your{" "}
                  <button
                    className="font-semibold underline underline-offset-2 hover:text-amber-900"
                    onClick={() => setActiveTab("company")}
                  >
                    account
                  </button>{" "}
                  when you&apos;re ready.
                </p>
              </div>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={dismissProfileBanner}
                className="ml-2 flex-shrink-0 rounded p-0.5 text-amber-500 hover:bg-amber-100 hover:text-amber-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        {(() => {
          const tier = isTeamsTier ? "teams" : isSubscribed ? "pro" : "free";
          const topButtons = visibleTopLevel(tier);
          const fmsSections = visibleFmsSections(tier);

          const badgeFor = (id: string): number => {
            if (id === "jobs") return roleSpecificCounts.jobs || 0;
            if (id === "applications") return roleSpecificCounts.applications || 0;
            if (id === "messages") return roleSpecificCounts.messages || 0;
            return 0;
          };

          return (
            <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
              {/* ── Button row navigation ── */}
              <div className="mb-2">
                {/* Mobile: full-width select */}
                <div className="sm:hidden">
                  <Select value={activeTab} onValueChange={handleTabChange}>
                    <SelectTrigger className="h-12 w-full border-2 border-primary bg-primary/5 text-base font-semibold text-primary">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {topButtons.map((dest) => {
                        const Icon = dest.icon;
                        const count = badgeFor(dest.id);
                        return (
                          <SelectItem key={dest.id} value={dest.id}>
                            <span className="flex items-center gap-2">
                              <Icon className="h-4 w-4" />
                              {dest.label}
                              {count > 0 && (
                                <Badge variant="destructive" className="text-xs">
                                  {count}
                                </Badge>
                              )}
                            </span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
                {/* sm+: centred wrapping button row */}
                <TabsList className="hidden h-auto flex-wrap justify-center gap-2 overflow-visible rounded-none bg-transparent p-0 sm:flex">
                  {topButtons.map((dest) => {
                    const Icon = dest.icon;
                    const count = badgeFor(dest.id);
                    return (
                      <TabsTrigger
                        key={dest.id}
                        value={dest.id}
                        data-help={dest.help}
                        className="rounded-lg border border-[#D3DBEA] bg-[#EEF2F9] px-4 py-2 text-[#192743] shadow-md hover:bg-[#E1E8F4] data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground dark:border-white/10 dark:bg-[#192743] dark:text-white dark:hover:bg-[#22345a]"
                      >
                        <Icon className="mr-1.5 h-4 w-4" />
                        {dest.label}
                        {count > 0 && (
                          <Badge variant="destructive" className="ml-1.5 text-xs">
                            {count}
                          </Badge>
                        )}
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
              </div>

              {/* Profile Tab */}
              <TabsContent value="profile">
                <CompanyProfilePanel />
              </TabsContent>
              {/* History Pool Tab */}
              {isSubscribed && (
                <TabsContent value="history" className="space-y-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-2xl font-bold">History Pool</h2>
                      <p className="text-muted-foreground">
                        Every freelancer you&apos;ve ever hired, with full booking history
                      </p>
                    </div>
                  </div>
                  <FreelancerHistoryPool
                    onRehire={(freelancerId, _name) => {
                      setPreselectedCrewIds([freelancerId]);
                      setSendEnquiryOpen(true);
                    }}
                  />
                </TabsContent>
              )}

              {/* My Crew Tab */}
              <TabsContent value="crew" className="space-y-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 className="text-2xl font-bold">My Crew</h2>
                    <p className="text-muted-foreground">
                      Freelancers you&apos;ve saved or worked with
                    </p>
                  </div>
                  <Button
                    onClick={() => {
                      setPreselectedCrewIds([]);
                      setSendEnquiryOpen(true);
                    }}
                    className="shrink-0 bg-orange-500 hover:bg-orange-600"
                  >
                    <Send className="mr-2 h-4 w-4" />
                    Check Availability
                  </Button>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="flex gap-2">
                    {(["all", "saved", "worked"] as const).map((tab) => (
                      <Button
                        key={tab}
                        variant={crewTab === tab ? "default" : "outline"}
                        size="sm"
                        onClick={() => setCrewTab(tab)}
                        className={crewTab === tab ? "bg-orange-500 hover:bg-orange-600" : ""}
                      >
                        {tab === "all" ? "All" : tab === "saved" ? "Saved" : "Worked With"}
                      </Button>
                    ))}
                  </div>
                  <div className="flex flex-1 gap-2">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Search by name, title, skills..."
                        value={crewSearch}
                        onChange={(e) => setCrewSearch(e.target.value)}
                        className="pl-9"
                        data-help="dashboard.crewSearch"
                      />
                    </div>
                    <div className="relative max-w-[160px] flex-1">
                      <ClipboardList className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Filter by role..."
                        value={crewRoleFilter}
                        onChange={(e) => setCrewRoleFilter(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                    <div className="relative max-w-[160px] flex-1">
                      <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Location"
                        value={crewLocation}
                        onChange={(e) => setCrewLocation(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>
                </div>

                {crewLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
                  </div>
                ) : crewFreelancers.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                      <Users className="mb-4 h-12 w-12 text-muted-foreground" />
                      <h3 className="mb-2 text-lg font-semibold">
                        {crewTab === "saved"
                          ? "No one saved to My Crew yet"
                          : crewTab === "worked"
                            ? "No freelancers worked with yet"
                            : "No crew members yet"}
                      </h3>
                      <p className="max-w-md text-muted-foreground">
                        {crewTab === "saved"
                          ? "Save freelancers from the Find Crew page to add them to My Crew."
                          : crewTab === "worked"
                            ? "Hire freelancers through job postings to see them here."
                            : "Save or hire freelancers to start building My Crew."}
                      </p>
                      <Button
                        variant="outline"
                        className="mt-4"
                        onClick={() => setLocation("/freelancers")}
                      >
                        <Search className="mr-2 h-4 w-4" />
                        Find Crew
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {crewFreelancers.map((freelancer: any) => (
                      <Card
                        key={freelancer.user_id}
                        className="overflow-hidden transition-shadow hover:shadow-md"
                      >
                        {/* Dark navy header strip with avatar */}
                        <div className="flex items-center gap-3 bg-[#192743] px-4 py-3">
                          {freelancer.profile_image_url || freelancer.profile_photo_url ? (
                            <img
                              src={freelancer.profile_image_url ?? freelancer.profile_photo_url}
                              alt={`${freelancer.first_name} ${freelancer.last_name}`}
                              className="h-11 w-11 rounded-full object-cover ring-2 ring-white/20"
                            />
                          ) : (
                            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-orange-500 text-sm font-bold text-white ring-2 ring-white/20">
                              {(freelancer.first_name?.[0] ?? "") +
                                (freelancer.last_name?.[0] ?? "")}
                            </div>
                          )}
                          <div className="min-w-0">
                            <a
                              href={`/profile/${freelancer.user_id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="block truncate text-sm font-semibold text-white hover:underline"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {freelancer.first_name} {freelancer.last_name}
                            </a>
                            {freelancer.title && (
                              <p className="truncate text-xs text-white/60">{freelancer.title}</p>
                            )}
                          </div>
                        </div>
                        <CardContent className="p-4">
                          {freelancer.isSaved && (
                            <div className="mb-3 flex justify-end">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-orange-500"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  unsaveCrewMutation.mutate(freelancer.user_id);
                                }}
                                aria-label="Remove from My Crew"
                                data-help="crew.remove"
                              >
                                <Bookmark className="h-4 w-4 fill-current" />
                              </Button>
                            </div>
                          )}

                          {freelancer.location && (
                            <div className="mb-2 flex items-center gap-1 text-xs text-muted-foreground">
                              <MapPin className="h-3 w-3" />
                              {freelancer.location}
                            </div>
                          )}

                          {freelancer.average_rating > 0 && (
                            <div className="mb-2 flex items-center gap-1 text-xs">
                              <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                              <span className="font-medium">
                                {Number(freelancer.average_rating).toFixed(1)}
                              </span>
                            </div>
                          )}

                          {freelancer.skills && freelancer.skills.length > 0 && (
                            <div className="mb-2 flex flex-wrap gap-1">
                              {freelancer.skills.slice(0, 4).map((skill: string, idx: number) => (
                                <Badge key={idx} variant="secondary" className="text-xs">
                                  {skill}
                                </Badge>
                              ))}
                              {freelancer.skills.length > 4 && (
                                <Badge variant="outline" className="text-xs">
                                  +{freelancer.skills.length - 4}
                                </Badge>
                              )}
                            </div>
                          )}

                          <div className="mt-2 flex gap-1">
                            {freelancer.isSaved && (
                              <Badge className="bg-orange-100 text-xs text-orange-700">Saved</Badge>
                            )}
                            {freelancer.isWorkedWith && (
                              <Badge className="bg-green-100 text-xs text-green-700">
                                Worked With
                              </Badge>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* Jobs Tab */}
              <TabsContent value="jobs" className="space-y-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex-1">
                    <h2 className="text-2xl font-bold">My Job Postings</h2>
                    <p className="text-muted-foreground">
                      Manage your job listings and track applications
                    </p>
                  </div>
                  <Button
                    onClick={() => setShowJobForm(!showJobForm)}
                    data-testid="button-post-job"
                    data-help="action.job.create"
                    className="shrink-0"
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Post New Job
                  </Button>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search by title or location..."
                      value={jobSearch}
                      onChange={(e) => setJobSearch(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(["all", "published", "unpublished", "closed"] as const).map((s) => (
                      <Button
                        key={s}
                        variant={jobStatusFilter === s ? "default" : "outline"}
                        size="sm"
                        onClick={() => setJobStatusFilter(s)}
                        className={jobStatusFilter === s ? "bg-orange-500 hover:bg-orange-600" : ""}
                      >
                        {s === "all"
                          ? "All"
                          : s === "published"
                            ? "Posted"
                            : s === "unpublished"
                              ? "Unposted"
                              : "Closed"}
                      </Button>
                    ))}
                  </div>
                </div>

                <div id="job-form-section">
                  {(showJobForm || editingJob) && (
                    <JobForm
                      key={
                        editingJob
                          ? `edit-${editingJob.id}`
                          : duplicatingFromJob
                            ? `duplicate-${duplicatingFromJob.id}`
                            : "new"
                      }
                      initialData={editingJob ?? duplicatingFromJob ?? undefined}
                      onSubmit={handleJobSubmit}
                      onCancel={handleCancelEdit}
                      isSubmitting={createJobMutation.isPending || updateJobMutation.isPending}
                      isEditing={!!editingJob}
                    />
                  )}
                </div>

                <div className="space-y-4">
                  {jobsLoading ? (
                    <div className="flex justify-center p-8">Loading jobs...</div>
                  ) : hasFmsAccess ? (
                    <JobsGroupedByStatus
                      jobs={myJobs}
                      jobSearch={jobSearch}
                      jobStatusFilter={jobStatusFilter}
                      onEdit={handleJobEdit}
                      onDelete={handleJobDelete}
                      onPublish={handlePublishJob}
                      onUnpublish={handleJobUnpublish}
                      onInvite={handleJobInvite}
                      onClose={handleJobClose}
                      onReopen={handleJobReopen}
                      onDuplicate={handleJobDuplicate}
                      onComplete={handleMarkComplete}
                      onViewDetail={setSelectedJobDetailId}
                      onViewInvited={handleViewInvited}
                      onExpandToggle={toggleJobExpansion}
                      expandedJobs={expandedJobs}
                      getHiredApplicants={getHiredApplicantsForJob}
                      getApplicantCount={getApplicantCountForJob}
                      getInvitedCount={getInvitedCountForJob}
                      hasFmsAccess={hasFmsAccess}
                      currentUserId={user?.id || 0}
                    />
                  ) : (
                    (() => {
                      const filteredJobs = myJobs.filter((job: Job) => {
                        const searchLower = jobSearch.toLowerCase().trim();
                        const matchesSearch =
                          !searchLower ||
                          job.title.toLowerCase().includes(searchLower) ||
                          job.location.toLowerCase().includes(searchLower) ||
                          job.company.toLowerCase().includes(searchLower);
                        const matchesStatus =
                          jobStatusFilter === "all" ||
                          (jobStatusFilter === "published" && (job as any).is_published) ||
                          (jobStatusFilter === "unpublished" &&
                            !(job as any).is_published &&
                            job.status !== "cancelled" &&
                            job.status !== "completed") ||
                          (jobStatusFilter === "closed" &&
                            (job.status === "cancelled" || job.status === "completed"));
                        return matchesSearch && matchesStatus;
                      });
                      return filteredJobs.length > 0 ? (
                        filteredJobs.map((job: Job) => (
                          <JobCard
                            key={job.id}
                            job={job}
                            hiredApplicants={getHiredApplicantsForJob(job.id)}
                            applicantCount={getApplicantCountForJob(job.id)}
                            invitedCount={getInvitedCountForJob(job.id)}
                            onEdit={handleJobEdit}
                            onDelete={handleJobDelete}
                            onPublish={handlePublishJob}
                            onUnpublish={handleJobUnpublish}
                            onInvite={handleJobInvite}
                            onClose={handleJobClose}
                            onReopen={handleJobReopen}
                            onDuplicate={hasFmsAccess ? handleJobDuplicate : undefined}
                            onComplete={hasFmsAccess ? handleMarkComplete : undefined}
                            onViewDetail={setSelectedJobDetailId}
                            onViewInvited={handleViewInvited}
                            onExpandToggle={toggleJobExpansion}
                            isExpanded={expandedJobs.has(job.id)}
                            showHiredSection={true}
                            showFmsFeatures={hasFmsAccess}
                            currentUserId={user?.id || 0}
                          />
                        ))
                      ) : myJobs.length > 0 ? (
                        <Card>
                          <CardContent className="p-8 text-center">
                            <Search className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
                            <h3 className="mb-2 text-lg font-medium">No Matching Jobs</h3>
                            <p className="text-muted-foreground">
                              Try adjusting your search or filters.
                            </p>
                          </CardContent>
                        </Card>
                      ) : (
                        <Card>
                          <CardContent className="p-8 text-center">
                            <Briefcase className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
                            <h3 className="mb-2 text-lg font-medium">No Jobs Posted Yet</h3>
                            <p className="mb-4 text-muted-foreground">
                              Start by posting your first job to find talented crew members.
                            </p>
                            <Button
                              onClick={() => setShowJobForm(true)}
                              data-testid="button-post-first-job"
                            >
                              Post Your First Job
                            </Button>
                          </CardContent>
                        </Card>
                      );
                    })()
                  )}
                </div>
              </TabsContent>

              {/* Job Detail Dialog */}
              <Dialog
                open={selectedJobDetailId !== null}
                onOpenChange={(open) => {
                  if (!open) setSelectedJobDetailId(null);
                }}
              >
                <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-xl">
                      {jobDetailLoading ? (
                        "Loading..."
                      ) : (
                        <>
                          {jobDetailData?.job?.job_number && (
                            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm font-normal text-muted-foreground">
                              {jobDetailData.job.job_number}
                            </span>
                          )}
                          {jobDetailData?.job?.title || "Job Details"}
                        </>
                      )}
                    </DialogTitle>
                  </DialogHeader>
                  {jobDetailLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
                    </div>
                  ) : jobDetailData ? (
                    <div className="space-y-6">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-muted-foreground">Company</p>
                          <p className="font-medium">{jobDetailData.job.company}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Location</p>
                          <p className="font-medium">{jobDetailData.job.location}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Rate</p>
                          <p className="font-medium">{jobDetailData.job.rate}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Status</p>
                          <Badge variant="outline">
                            {jobDetailData.job.status?.replace(/_/g, " ") ?? "—"}
                          </Badge>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Event Date</p>
                          <p className="font-medium">
                            {jobDetailData.job.event_date || "Not set"}
                            {jobDetailData.job.end_date ? ` - ${jobDetailData.job.end_date}` : ""}
                          </p>
                        </div>
                        {jobDetailData.job.start_time && (
                          <div>
                            <p className="text-sm text-muted-foreground">Time</p>
                            <p className="font-medium">
                              {jobDetailData.job.start_time}
                              {jobDetailData.job.end_time ? ` - ${jobDetailData.job.end_time}` : ""}
                            </p>
                          </div>
                        )}
                        {jobDetailData.job.duration_type === "days" && jobDetailData.job.days && (
                          <div>
                            <p className="text-sm text-muted-foreground">Duration</p>
                            <p className="font-medium">{jobDetailData.job.days} days</p>
                          </div>
                        )}
                        {jobDetailData.job.duration_type === "hours" && jobDetailData.job.hours && (
                          <div>
                            <p className="text-sm text-muted-foreground">Duration</p>
                            <p className="font-medium">{jobDetailData.job.hours} hours</p>
                          </div>
                        )}
                        <div>
                          <p className="text-sm text-muted-foreground">Created</p>
                          <p className="font-medium">
                            {new Date(jobDetailData.job.created_at).toLocaleDateString("en-GB")}
                          </p>
                        </div>
                      </div>

                      {jobDetailData.job.description && (
                        <div>
                          <p className="mb-1 text-sm text-muted-foreground">Description</p>
                          <p className="whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-sm">
                            {jobDetailData.job.description}
                          </p>
                        </div>
                      )}

                      <div>
                        <div className="mb-3 flex items-center gap-3">
                          <h3 className="font-semibold">Applications</h3>
                          <Badge variant="secondary">
                            {jobDetailData.job.application_count} total
                          </Badge>
                          {jobDetailData.job.hired_count > 0 && (
                            <Badge className="bg-green-600 hover:bg-green-700">
                              {jobDetailData.job.hired_count} hired
                            </Badge>
                          )}
                        </div>
                        {jobDetailData.applications.length > 0 ? (
                          <div className="rounded-md border">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Freelancer</TableHead>
                                  <TableHead>Title</TableHead>
                                  <TableHead>Status</TableHead>
                                  <TableHead>Applied</TableHead>
                                  <TableHead>Profile</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {jobDetailData.applications.map((app) => (
                                  <TableRow
                                    key={app.id}
                                    className={
                                      app.status === "hired"
                                        ? "bg-green-50 dark:bg-green-950/20"
                                        : ""
                                    }
                                  >
                                    <TableCell className="py-2">
                                      <p className="text-sm font-medium">{app.freelancer_name}</p>
                                      <a
                                        href={`/profile/${app.freelancer_id}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-xs text-primary hover:underline"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        {app.freelancer_email}
                                      </a>
                                    </TableCell>
                                    <TableCell className="py-2 text-sm">
                                      {app.freelancer_title || "-"}
                                    </TableCell>
                                    <TableCell className="py-2">
                                      <Badge
                                        variant={
                                          app.status === "hired"
                                            ? "default"
                                            : app.status === "declined"
                                              ? "destructive"
                                              : "secondary"
                                        }
                                        className={
                                          app.status === "hired"
                                            ? "bg-green-600 hover:bg-green-700"
                                            : ""
                                        }
                                      >
                                        {app.status}
                                      </Badge>
                                    </TableCell>
                                    <TableCell className="py-2 text-xs">
                                      {new Date(app.applied_at).toLocaleDateString("en-GB")}
                                    </TableCell>
                                    <TableCell className="py-2">
                                      <a
                                        href={`/profile/${app.freelancer_id}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-xs text-blue-600 hover:underline"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        View Profile
                                      </a>
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground">No applications yet.</p>
                        )}
                      </div>
                    </div>
                  ) : null}
                </DialogContent>
              </Dialog>

              {/* Freelancer Profile Dialog */}
              <Dialog
                open={selectedFreelancerId !== null}
                onOpenChange={(open) => {
                  if (!open) setSelectedFreelancerId(null);
                }}
              >
                <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="text-xl">
                      {freelancerProfileLoading
                        ? "Loading..."
                        : freelancerProfileData
                          ? `${freelancerProfileData.first_name} ${freelancerProfileData.last_name}`
                          : "Freelancer Profile"}
                    </DialogTitle>
                  </DialogHeader>
                  {freelancerProfileLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
                    </div>
                  ) : freelancerProfileData ? (
                    <div className="space-y-4">
                      <div className="flex items-center gap-4">
                        {freelancerProfileData.profile_image_url ? (
                          <img
                            src={freelancerProfileData.profile_image_url}
                            alt={`${freelancerProfileData.first_name} ${freelancerProfileData.last_name}`}
                            className="h-16 w-16 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-orange-100">
                            <User className="h-8 w-8 text-orange-600" />
                          </div>
                        )}
                        <div>
                          <h3 className="text-lg font-semibold">
                            {freelancerProfileData.first_name} {freelancerProfileData.last_name}
                          </h3>
                          {freelancerProfileData.title && (
                            <p className="text-muted-foreground">{freelancerProfileData.title}</p>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        {freelancerProfileData.location && (
                          <div>
                            <p className="text-sm text-muted-foreground">Location</p>
                            <p className="font-medium">{freelancerProfileData.location}</p>
                          </div>
                        )}
                        {freelancerProfileData.experience_years != null && (
                          <div>
                            <p className="text-sm text-muted-foreground">Experience</p>
                            <p className="font-medium">
                              {freelancerProfileData.experience_years} years
                            </p>
                          </div>
                        )}
                        {freelancerProfileData.daily_rate != null && (
                          <div>
                            <p className="text-sm text-muted-foreground">Day Rate</p>
                            <p className="font-medium">£{freelancerProfileData.daily_rate}</p>
                          </div>
                        )}
                      </div>
                      {freelancerProfileData.bio && (
                        <div>
                          <p className="mb-1 text-sm text-muted-foreground">About</p>
                          <p className="whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-sm">
                            {freelancerProfileData.bio}
                          </p>
                        </div>
                      )}
                      {freelancerProfileData.skills && freelancerProfileData.skills.length > 0 && (
                        <div>
                          <p className="mb-2 text-sm text-muted-foreground">Skills</p>
                          <div className="flex flex-wrap gap-1.5">
                            {freelancerProfileData.skills.map((skill) => (
                              <Badge key={skill} variant="secondary">
                                {skill}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      <div className="flex justify-end">
                        <a
                          href={`/profile/${selectedFreelancerId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-blue-600 hover:underline"
                        >
                          View full profile →
                        </a>
                      </div>
                    </div>
                  ) : null}
                </DialogContent>
              </Dialog>

              {/* Messages Tab */}
              <TabsContent value="messages" className="space-y-6">
                <div className="mb-6 flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold">Messages</h2>
                    <p className="text-muted-foreground">
                      Create new connections and grow your network
                    </p>
                  </div>
                </div>
                <MessagingInterface initialConversationId={activeConversationId} />
              </TabsContent>

              {/* Applications Tab */}
              <TabsContent value="applications" className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-bold">Applications</h2>
                    <p className="text-muted-foreground">Review and manage job applications</p>
                  </div>
                  {applications.length > 0 && (
                    <div className="flex flex-wrap gap-2 text-xs font-medium">
                      {(
                        [
                          { status: "applied", label: "Applied", cls: "bg-blue-100 text-blue-700" },
                          {
                            status: "invited",
                            label: "Invited",
                            cls: "bg-purple-100 text-purple-700",
                          },
                          {
                            status: "hired",
                            label: "Hired",
                            cls: "bg-green-100 text-green-700",
                          },
                          {
                            status: "declined",
                            label: "Declined",
                            cls: "bg-red-100 text-red-700",
                          },
                          {
                            status: "completed",
                            label: "Completed",
                            cls: "bg-gray-100 text-gray-600",
                          },
                        ] as const
                      )
                        .map(({ status, label, cls }) => {
                          const n = applications.filter(
                            (a: JobApplication) => a.status === status
                          ).length;
                          return n > 0 ? (
                            <span key={status} className={`rounded-full px-3 py-1 ${cls}`}>
                              {n} {label}
                            </span>
                          ) : null;
                        })
                        .filter(Boolean)}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search by name or job title..."
                      value={appSearch}
                      onChange={(e) => setAppSearch(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(["all", "applied", "invited", "hired", "declined"] as const).map((s) => (
                      <Button
                        key={s}
                        variant={appStatusFilter === s ? "default" : "outline"}
                        size="sm"
                        onClick={() => setAppStatusFilter(s)}
                        className={appStatusFilter === s ? "bg-orange-500 hover:bg-orange-600" : ""}
                      >
                        {s.charAt(0).toUpperCase() + s.slice(1)}
                      </Button>
                    ))}
                  </div>
                </div>

                {applicationsLoading ? (
                  <div className="flex justify-center p-8">
                    <div>Loading applications...</div>
                  </div>
                ) : (
                  <ApplicationsGroupedByJob
                    applications={applications}
                    appSearch={appSearch}
                    appStatusFilter={appStatusFilter}
                    userId={user.id}
                    jobs={myJobs}
                  />
                )}
              </TabsContent>

              {/* Bookings Tab */}
              <TabsContent value="bookings" className="space-y-6">
                <MyBookings />
              </TabsContent>

              {/* Calendar Tab */}
              <TabsContent value="calendar" className="space-y-8">
                <BookingCalendar
                  onDateClick={(date) => {
                    sessionStorage.removeItem("job_new");
                    setCalendarJobDate(date);
                    setCalendarJobDialogOpen(true);
                  }}
                />
              </TabsContent>

              {/* IR35 Tab */}
              <TabsContent value="ir35" className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold">IR35 Guidance</h2>
                  <p className="text-muted-foreground">
                    UK IR35 guidance, HMRC CEST links, and per-booking status recording
                  </p>
                </div>
                <Ir35GuidanceTab />
              </TabsContent>

              {/* Team Tab */}
              {isTeamsTier && (
                <TabsContent value="team" className="space-y-6">
                  <div>
                    <h2 className="text-2xl font-bold">Team Management</h2>
                    <p className="text-muted-foreground">
                      Manage members, roles, and delegate access for your team
                    </p>
                  </div>
                  <TeamManagementPanel />
                </TabsContent>
              )}

              {/* Billing Tab — legacy alias, redirected to company via URL handler */}
              <TabsContent value="billing" className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold">Billing & Subscription</h2>
                  <p className="text-muted-foreground">Manage your EventLink FMS subscription</p>
                </div>
                <BillingPanel />
              </TabsContent>

              {/* ── My Company Tab ── */}
              <TabsContent value="company" className="space-y-8">
                <div>
                  <h2 className="text-2xl font-bold">My Company</h2>
                  <p className="text-muted-foreground">
                    Company details, billing and team management
                  </p>
                </div>
                <div id="company-details" className="scroll-mt-6">
                  <h3 className="mb-4 text-lg font-semibold">Company Details</h3>
                  <CompanyProfilePanel />
                </div>
                {isSubscribed && (
                  <div id="company-billing" className="scroll-mt-6 border-t pt-8">
                    <h3 className="mb-4 text-lg font-semibold">Billing & Subscription</h3>
                    <BillingPanel />
                  </div>
                )}
                {isTeamsTier && (
                  <div id="company-team" className="scroll-mt-6 border-t pt-8">
                    <h3 className="mb-4 text-lg font-semibold">Team Management</h3>
                    <TeamManagementPanel />
                  </div>
                )}
                {isSubscribed && (
                  <div id="company-api-keys" className="scroll-mt-6 border-t pt-8">
                    <ApiKeysPanel />
                  </div>
                )}
                {isSubscribed && (
                  <div id="company-webhooks" className="scroll-mt-6 border-t pt-8">
                    <WebhooksPanel />
                  </div>
                )}
              </TabsContent>

              {/* ── FMS Tab (Pro+) with inline section rail ── */}
              {isSubscribed && (
                <TabsContent value="fms" className="space-y-0">
                  <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start lg:gap-6">
                    {/* Rail — hidden below lg, full-width select above content on mobile */}
                    <aside className="hidden lg:block">
                      <nav className="sticky top-20 rounded-2xl bg-[#192743] p-3 shadow-lg ring-1 ring-black/5">
                        <p className="mb-3 px-2 text-[10px] font-semibold uppercase tracking-widest text-white/50">
                          FMS
                        </p>
                        {[
                          { group: null, items: fmsSections.filter((s) => s.id === "calendar") },
                          {
                            group: "Schedule",
                            items: fmsSections.filter((s) => s.id === "bookings"),
                          },
                          { group: "People", items: fmsSections.filter((s) => s.id === "history") },
                          {
                            group: "Compliance",
                            items: fmsSections.filter((s) => s.id === "ir35"),
                          },
                          ...(isTeamsTier
                            ? [{ group: "Team", items: fmsSections.filter((s) => s.id === "team") }]
                            : []),
                        ].map(({ group, items }) =>
                          items.length === 0 ? null : (
                            <div key={group ?? "top"} className="mb-2">
                              {group && (
                                <p className="mb-1 mt-3 px-2 text-[9px] font-bold uppercase tracking-widest text-white/40">
                                  {group}
                                </p>
                              )}
                              {items.map((dest) => {
                                const Icon = dest.icon;
                                const active = activeFmsSection === dest.id;
                                return (
                                  <button
                                    key={dest.id}
                                    data-help={dest.help}
                                    onClick={() => handleFmsSectionChange(dest.id)}
                                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
                                      active
                                        ? "bg-white/15 font-semibold text-white"
                                        : "hover:bg-white/8 text-white/70 hover:text-white"
                                    }`}
                                  >
                                    <Icon className="h-4 w-4 shrink-0" />
                                    {dest.label}
                                  </button>
                                );
                              })}
                            </div>
                          )
                        )}
                      </nav>
                    </aside>

                    {/* Mobile section picker */}
                    <div className="mb-4 lg:hidden">
                      <Select value={activeFmsSection} onValueChange={handleFmsSectionChange}>
                        <SelectTrigger className="h-12 w-full border-2 border-[#192743] bg-[#192743]/5 text-base font-semibold text-[#192743] dark:border-white/20 dark:bg-[#192743] dark:text-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {fmsSections.map((dest) => {
                            const Icon = dest.icon;
                            return (
                              <SelectItem key={dest.id} value={dest.id}>
                                <span className="flex items-center gap-2">
                                  <Icon className="h-4 w-4" /> {dest.label}
                                </span>
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Section content */}
                    <div id="fms-content" tabIndex={-1} className="min-w-0 outline-none">
                      {activeFmsSection === "calendar" && (
                        <div className="space-y-8">
                          <BookingCalendar
                            onDateClick={(date) => {
                              sessionStorage.removeItem("job_new");
                              setCalendarJobDate(date);
                              setCalendarJobDialogOpen(true);
                            }}
                          />
                        </div>
                      )}
                      {activeFmsSection === "bookings" && (
                        <div className="space-y-6">
                          <h2 className="text-2xl font-bold">Bookings</h2>
                          <MyBookings />
                        </div>
                      )}
                      {activeFmsSection === "history" && (
                        <div className="space-y-6">
                          <div>
                            <h2 className="text-2xl font-bold">History Pool</h2>
                            <p className="text-muted-foreground">
                              Every freelancer you&apos;ve ever hired, with full booking history
                            </p>
                          </div>
                          <FreelancerHistoryPool
                            onRehire={(freelancerId, _name) => {
                              setPreselectedCrewIds([freelancerId]);
                              setSendEnquiryOpen(true);
                            }}
                          />
                        </div>
                      )}
                      {activeFmsSection === "ir35" && (
                        <div className="space-y-6">
                          <div>
                            <h2 className="text-2xl font-bold">IR35 Guidance</h2>
                            <p className="text-muted-foreground">
                              UK IR35 guidance, HMRC CEST links, and per-booking status recording
                            </p>
                          </div>
                          <Ir35GuidanceTab />
                        </div>
                      )}
                      {activeFmsSection === "team" && isTeamsTier && (
                        <div className="space-y-6">
                          <div>
                            <h2 className="text-2xl font-bold">Team Management</h2>
                            <p className="text-muted-foreground">
                              Manage members, roles, and delegate access for your team
                            </p>
                          </div>
                          <TeamManagementPanel />
                        </div>
                      )}
                    </div>
                  </div>
                </TabsContent>
              )}

              {/* ── FMS upgrade prompt for non-subscribers ── */}
              {!isSubscribed && (
                <TabsContent value="fms">
                  <div className="flex flex-col items-center gap-6 py-16 text-center">
                    <div className="rounded-full bg-orange-100 p-5">
                      <Zap className="h-10 w-10 text-orange-500" />
                    </div>
                    <div className="max-w-sm">
                      <h2 className="text-2xl font-bold">Unlock EventLink FMS</h2>
                      <p className="mt-2 text-muted-foreground">
                        Manage crew bookings, rotas, availability, IR35 records and more — all in
                        one place. Start your 14-day free trial today.
                      </p>
                    </div>
                    <Button
                      size="lg"
                      className="bg-orange-500 hover:bg-orange-600"
                      onClick={() => setLocation("/fms-pricing")}
                    >
                      Start Free Trial
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      No credit card required to start
                    </p>
                  </div>
                </TabsContent>
              )}
            </Tabs>
          );
        })()}

        {/* Invite Modal */}
        {selectedJobForInvite && (
          <InviteFreelancerModal
            isOpen={inviteModalOpen}
            onClose={() => {
              setInviteModalOpen(false);
              setSelectedJobForInvite(null);
            }}
            jobId={selectedJobForInvite.id}
            jobTitle={selectedJobForInvite.title}
            alreadyInvitedIds={applications
              .filter((app: JobApplication) => app.job_id === selectedJobForInvite.id)
              .map((app: JobApplication) => app.freelancer_id)}
            existingApplications={applications
              .filter((app: JobApplication) => app.job_id === selectedJobForInvite.id)
              .map((app: JobApplication) => ({
                freelancer_id: app.freelancer_id,
                status: app.status,
              }))}
          />
        )}

        {/* View Invited Dialog */}
        {viewInvitedJob && (
          <InvitedFreelancersDialog
            isOpen={!!viewInvitedJob}
            onClose={() => setViewInvitedJob(null)}
            jobTitle={viewInvitedJob.title}
            invitedApplications={getInvitedApplicationsForJob(viewInvitedJob.id)}
          />
        )}

        {/* Send Availability Enquiry Modal */}
        <SendEnquiryModal
          open={sendEnquiryOpen}
          onOpenChange={(open) => {
            setSendEnquiryOpen(open);
            if (!open) setPreselectedCrewIds([]);
          }}
          preselectedFreelancerIds={preselectedCrewIds}
          onGoToCreateJob={() => {
            setSendEnquiryOpen(false);
            setActiveTab("jobs");
            setShowJobForm(true);
          }}
        />

        {/* Calendar date-click: Create Job Dialog */}
        <Dialog
          open={calendarJobDialogOpen}
          onOpenChange={(open) => {
            setCalendarJobDialogOpen(open);
            if (!open) setCalendarJobDate(null);
          }}
        >
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Post a Job</DialogTitle>
            </DialogHeader>
            {calendarJobDialogOpen && (
              <JobForm
                initialData={
                  calendarJobDate
                    ? { event_date: format(calendarJobDate, "yyyy-MM-dd") }
                    : undefined
                }
                onSubmit={handleJobSubmit}
                onCancel={() => setCalendarJobDialogOpen(false)}
                isSubmitting={createJobMutation.isPending}
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
