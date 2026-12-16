import { AdminGuard } from "@/components/AdminGuard";
import { ukToday } from "@shared/job-dates";
import { pressable } from "@/lib/a11y";
import { Layout } from "@/components/Layout";
import { ModerationTable } from "@/components/ModerationTable";
import { ShareJobButton } from "@/components/ShareJobButton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TabBadge } from "@/components/ui/tab-badge";
import { CountrySelect } from "@/components/ui/country-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  credentialStatus,
  DOCUMENT_TYPE_META,
  DOCUMENT_TYPES,
  type CredentialStatus,
  type DocumentType,
} from "@shared/credentials";
import { useAuth } from "@/hooks/useAuth";
import { useBadgeCounts } from "@/hooks/useBadgeCounts";
import { trackAdminAnalytics } from "@/lib/analytics";
import { apiRequest } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  AlertCircle,
  Briefcase,
  Building2,
  Check,
  ChevronLeft,
  Download,
  FileText,
  Mail,
  MessageSquare,
  Percent,
  Search,
  Shield,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BookOpen, Flag, IdCard, Inbox } from "lucide-react";
import { MessagingInterface } from "@/components/MessagingInterface";
import { UserReportsPanel } from "@/components/admin/UserReportsPanel";
import { BooksUsagePanel } from "@/components/admin/BooksUsagePanel";
import { CardUsagePanel } from "@/components/admin/CardUsagePanel";
import { useLocation } from "wouter";
import { SearchableSelect } from "@/components/ui/searchable-select";

interface FeedbackItem {
  id: number;
  feedback_type: "malfunction" | "feature-missing" | "suggestion" | "other";
  message: string;
  status: "pending" | "in_review" | "resolved" | "closed";
  priority: "low" | "normal" | "high" | "urgent";
  page_url?: string;
  source?: "header" | "popup";
  user_name?: string;
  user_email?: string;
  created_at: string;
  admin_response?: string;
  user?: {
    id: number;
    email: string;
    first_name?: string;
    last_name?: string;
  };
}

interface ContactMessage {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: "pending" | "replied" | "resolved";
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

interface User {
  id: number;
  email: string;
  role: "freelancer" | "recruiter" | "admin";
  first_name?: string;
  last_name?: string;
  email_verified: boolean;
  status: "pending" | "active" | "deactivated";
  auth_provider: string;
  created_at: string;
  last_login_at?: string;
  profile_status?: "no_profile" | "incomplete" | "complete";
  profile_country?: string | null;
  job_alerts_opt_out?: boolean;
  job_alert_frequency_preference?: "instant" | "weekly" | "none";
}

interface UsersResponse {
  users: User[];
  total: number;
  totalPages: number;
  page: number;
  limit: number;
}

interface AnalyticsData {
  users: {
    total: number;
    freelancers: number;
    recruiters: number;
    verified: number;
    thisMonth: number;
  };
  jobs: {
    total: number;
    active: number;
    thisMonth: number;
  };
  applications: {
    total: number;
    applied: number;
    hired: number;
    thisMonth: number;
  };
  recentActivity: Array<{
    type: "feedback" | "user" | "application";
    message: string;
    time: string;
  }>;
}

// ── Tax Rates Panel ─────────────────────────────────────────────────────────

interface TaxBandRow {
  ratePercent: number;
  fromPence: number;
  toPence: number | null;
  label: string;
}

interface TaxRateRow {
  tax_year: string;
  effective_from: string;
  bands: {
    personalAllowancePence: number;
    basicRatePercent: number;
    higherRatePercent: number;
    additionalRatePercent: number;
    basicRateLimitPence: number;
    higherRateLimitPence: number;
    bands: TaxBandRow[];
  };
  govuk_etag: string | null;
  govuk_checked_at: string | null;
  stale_flag: boolean;
}

function TaxRatesPanel() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: rates = [], isLoading } = useQuery<TaxRateRow[]>({
    queryKey: ["/api/admin/tax-rates"],
    queryFn: () => apiRequest("/api/admin/tax-rates").then((r) => r.json()),
  });

  const checkMutation = useMutation({
    mutationFn: () =>
      apiRequest("/api/admin/tax-rates/check-govuk", { method: "POST" }).then((r) => r.json()),
    onSuccess: (data: { staleCount: number }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tax-rates"] });
      toast({
        title: data.staleCount > 0 ? "Stale rates detected" : "Rates up to date",
        description:
          data.staleCount > 0
            ? `${data.staleCount} tax year(s) may need updating — gov.uk page has changed.`
            : "No changes detected on gov.uk since last check.",
        variant: data.staleCount > 0 ? "destructive" : "default",
      });
    },
    onError: () => toast({ title: "Check failed", variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ taxYear, bands }: { taxYear: string; bands: TaxRateRow["bands"] }) =>
      apiRequest(`/api/admin/tax-rates/${encodeURIComponent(taxYear)}`, {
        method: "PATCH",
        body: JSON.stringify({ bands, stale_flag: false }),
      }).then((r) => r.json()),
    onSuccess: (_data, { taxYear }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tax-rates"] });
      toast({ title: `${taxYear} rates saved` });
    },
    onError: () => toast({ title: "Save failed", variant: "destructive" }),
  });

  if (isLoading) {
    return <div className="py-12 text-center text-muted-foreground">Loading tax rates…</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Tax rates</h2>
          <p className="text-sm text-muted-foreground">
            Effective-dated UK income-tax bands stored in the database.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => checkMutation.mutate()}
          disabled={checkMutation.isPending}
        >
          <Percent className="mr-2 h-4 w-4" />
          {checkMutation.isPending ? "Checking…" : "Check gov.uk"}
        </Button>
      </div>

      {rates.map((rate) => (
        <TaxRateCard key={rate.tax_year} rate={rate} onSave={updateMutation.mutate} />
      ))}
    </div>
  );
}

function TaxRateCard({
  rate,
  onSave,
}: {
  rate: TaxRateRow;
  onSave: (args: { taxYear: string; bands: TaxRateRow["bands"] }) => void;
}) {
  const [bands, setBands] = useState<TaxRateRow["bands"]>({ ...rate.bands });
  const dirty =
    bands.personalAllowancePence !== rate.bands.personalAllowancePence ||
    bands.basicRatePercent !== rate.bands.basicRatePercent ||
    bands.higherRatePercent !== rate.bands.higherRatePercent ||
    bands.additionalRatePercent !== rate.bands.additionalRatePercent ||
    bands.basicRateLimitPence !== rate.bands.basicRateLimitPence ||
    bands.higherRateLimitPence !== rate.bands.higherRateLimitPence;

  const field = (label: string, key: keyof Omit<TaxRateRow["bands"], "bands">, isPence = false) => (
    <div className="space-y-1">
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <Input
        type="number"
        value={isPence ? bands[key] / 100 : bands[key]}
        onChange={(e) => {
          const raw = Number(e.target.value);
          setBands((prev) => ({ ...prev, [key]: isPence ? Math.round(raw * 100) : raw }));
        }}
        className="h-8 text-sm"
      />
      {isPence && (
        <p className="text-xs text-muted-foreground">£{(bands[key] / 100).toLocaleString()}</p>
      )}
    </div>
  );

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">{rate.tax_year}</CardTitle>
          <div className="flex items-center gap-2">
            {rate.stale_flag && (
              <Badge variant="destructive" className="text-xs">
                <AlertCircle className="mr-1 h-3 w-3" />
                Stale — verify against gov.uk
              </Badge>
            )}
            <Badge variant="outline" className="text-xs">
              From {rate.effective_from}
            </Badge>
          </div>
        </div>
        {rate.govuk_checked_at && (
          <p className="text-xs text-muted-foreground">
            gov.uk checked {formatDistanceToNow(new Date(rate.govuk_checked_at))} ago
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {field("Personal allowance (£)", "personalAllowancePence", true)}
          {field("Basic rate (%)", "basicRatePercent")}
          {field("Higher rate (%)", "higherRatePercent")}
          {field("Additional rate (%)", "additionalRatePercent")}
          {field("Basic rate limit (£)", "basicRateLimitPence", true)}
          {field("Higher rate limit (£)", "higherRateLimitPence", true)}
        </div>
        {dirty && (
          <div className="flex justify-end">
            <Button size="sm" onClick={() => onSave({ taxYear: rate.tax_year, bands })}>
              <Check className="mr-2 h-4 w-4" />
              Save changes
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── End Tax Rates Panel ──────────────────────────────────────────────────────

function AdminDashboardContent() {
  const { toast } = useToast();
  const { user } = useAuth();
  // const { subscribe } = useWebSocket();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState(() => {
    // /dashboard?tab=messages&conversation=… (a message notification) lands here
    try {
      return new URLSearchParams(window.location.search).get("tab") === "messages"
        ? "messages"
        : "overview";
    } catch {
      return "overview";
    }
  });
  // The conversation a notification pointed at, opened when Messages first shows
  const [messagesConversationId] = useState<number | null>(() => {
    try {
      const id = Number(new URLSearchParams(window.location.search).get("conversation"));
      return Number.isInteger(id) && id > 0 ? id : null;
    } catch {
      return null;
    }
  });
  const [csvDownloading, setCsvDownloading] = useState(false);

  const handleDownloadCSV = async () => {
    setCsvDownloading(true);
    try {
      const token = localStorage.getItem("auth_token");
      const response = await fetch("/api/admin/export/xlsx", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Export failed");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const today = ukToday();
      a.download = `eventlink_admin_export_${today}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      toast({
        title: "Export failed",
        description: "Could not download export. Please try again.",
        variant: "destructive",
      });
    } finally {
      setCsvDownloading(false);
    }
  };
  const [, setSelectedFeedback] = useState<FeedbackItem | null>(null);
  const [adminResponse, setAdminResponse] = useState("");
  const [feedbackFilters, setFeedbackFilters] = useState({
    status: "all",
    type: "all",
  });

  // Contact tab filters (client-side; contact messages are fetched as a full list)
  const [contactFilters, setContactFilters] = useState({
    status: "all",
    search: "",
  });

  // Contact message reply state
  const [, setSelectedContactMessage] = useState<ContactMessage | null>(null);
  const [contactReply, setContactReply] = useState("");
  const [isSendingReply, setIsSendingReply] = useState(false);

  // Admin management state

  useLocation();

  // Users Tab State
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [profileStatusFilter, setProfileStatusFilter] = useState("all");
  const [userCountryFilter, setUserCountryFilter] = useState("");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  // Notify dialog state
  const [notifyDialogOpen, setNotifyDialogOpen] = useState(false);
  const [notifyDialogJob, setNotifyDialogJob] = useState<any>(null);
  const [notifyMode, setNotifyMode] = useState<"all" | "specific">("all");
  const [notifyPickerSearch, setNotifyPickerSearch] = useState("");
  const [notifySelectedUsers, setNotifySelectedUsers] = useState<User[]>([]);
  const [notifyRoleFilter, setNotifyRoleFilter] = useState("freelancer");
  const [notifyStatusFilter, setNotifyStatusFilter] = useState("all");
  const [notifyProfileStatusFilter, setNotifyProfileStatusFilter] = useState("all");
  const [notifySortBy, setNotifySortBy] = useState("created_at");
  const [notifySortOrder, setNotifySortOrder] = useState<"asc" | "desc">("desc");

  // Bulk message state
  const [bulkMsgOpen, setBulkMsgOpen] = useState(false);
  const [bulkMsgText, setBulkMsgText] = useState("");
  const [bulkMsgSubject, setBulkMsgSubject] = useState("");
  const [bulkMsgMode, setBulkMsgMode] = useState<"filtered" | "specific">("filtered");
  const [bulkMsgPickerSearch, setBulkMsgPickerSearch] = useState("");
  const [bulkMsgSelectedUsers, setBulkMsgSelectedUsers] = useState<User[]>([]);
  // Announcement composer additions
  const [bcCategory, setBcCategory] = useState<"" | "announcement" | "service">("");
  const [bcRole, setBcRole] = useState("all");
  const [bcCountry, setBcCountry] = useState("all");
  const [bcLastActive, setBcLastActive] = useState("all");
  const [bcConfirming, setBcConfirming] = useState(false);
  const [bcTesting, setBcTesting] = useState(false);
  type BroadcastBreakdown = {
    matching: number;
    demo: number;
    unverified: number;
    suppressed: number;
    optedOut: number;
    willReceiveEmail: number;
    willReceiveInApp: number;
  };
  const [bcAudience, setBcAudience] = useState<BroadcastBreakdown | null>(null);
  const [bcAudienceLoading, setBcAudienceLoading] = useState(false);

  // Jobs Tab State
  const [jobSearch, setJobSearch] = useState("");
  const [jobStatusFilter, setJobStatusFilter] = useState("all");
  const [jobTypeFilter, setJobTypeFilter] = useState("internal");
  const [jobCountryFilter, setJobCountryFilter] = useState("all");
  const [jobSortBy, setJobSortBy] = useState("company");
  const [jobSortOrder, setJobSortOrder] = useState<"asc" | "desc">("desc");
  const [jobCurrentPage, setJobCurrentPage] = useState(1);
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);

  const [userToDelete, setUserToDelete] = useState<User | null>(null);

  // Guest job moderation state
  const [moderateJobId, setModerateJobId] = useState<number | null>(null);
  const [moderateDecision, setModerateDecision] = useState<"approved" | "rejected" | null>(null);
  const [moderateNote, setModerateNote] = useState("");

  // Teams Tab State
  const [teamsSearch, setTeamsSearch] = useState("");
  const [teamsSort, setTeamsSort] = useState("newest");
  const [teamsPage, setTeamsPage] = useState(1);
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  // "Add an employer to this team" picker (admin consolidates duplicate companies)
  // Documents tab state
  const [docsSearch, setDocsSearch] = useState("");
  const [docsType, setDocsType] = useState<string>("all");
  const [docsStatus, setDocsStatus] = useState<string>("all");
  const [docsSort, setDocsSort] = useState<string>("expiry_asc");
  const [docDateEdits, setDocDateEdits] = useState<
    Record<number, { issueDate: string; expiryDate: string; noExpiry?: boolean }>
  >({});
  const [addMemberSearch, setAddMemberSearch] = useState("");
  const [addMemberRole, setAddMemberRole] = useState<"manager" | "admin">("manager");
  const [addMemberUserId, setAddMemberUserId] = useState<number | null>(null);

  const updateStatusMutation = useMutation({
    mutationFn: async ({ userId, status }: { userId: number; status: string }) => {
      await apiRequest(`/api/admin/users/${userId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({
        title: "Status updated",
        description: "User status has been updated successfully.",
      });
    },
    onError: () => {
      toast({
        title: "Update failed",
        description: "Failed to update user status.",
        variant: "destructive",
      });
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: async (userId: number) => {
      await apiRequest(`/api/admin/users/${userId}`, { method: "DELETE" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      setUserToDelete(null);
      toast({
        title: "Account erased",
        description: "Their data has been deleted and the account anonymised.",
      });
    },
    onError: (error) => {
      toast({
        title: "Deletion failed",
        description: (error as Error)?.message || "Failed to remove the account.",
        variant: "destructive",
      });
    },
  });

  const bulkMessageMutation = useMutation({
    mutationFn: async ({
      message,
      filters,
      userIds,
      emailSubject,
      category,
    }: {
      message: string;
      filters?: object;
      userIds?: number[];
      emailSubject?: string;
      category: "announcement" | "service";
    }) =>
      apiRequest("/api/admin/bulk-message", {
        method: "POST",
        body: JSON.stringify({ message, filters, userIds, emailSubject, category }),
      }),
    onSuccess: (data: {
      category: string;
      emailQueued: number;
      inAppCreated: number;
      breakdown?: BroadcastBreakdown;
    }) => {
      setBulkMsgOpen(false);
      setBulkMsgText("");
      setBulkMsgSubject("");
      setBulkMsgSelectedUsers([]);
      setBulkMsgPickerSearch("");
      setBulkMsgMode("filtered");
      setBcCategory("");
      setBcConfirming(false);
      setBcAudience(null);
      toast({
        title: "Broadcast sent",
        description: `Email to ${data.emailQueued} recipient${data.emailQueued !== 1 ? "s" : ""}${
          data.inAppCreated ? `, in-app to ${data.inAppCreated}` : ""
        }.`,
      });
    },
    onError: (error) => {
      toast({
        title: "Failed to send",
        description: (error as Error)?.message || "Could not send the broadcast. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Build the audience request body from the current composer state.
  const broadcastRequestBody = () =>
    bulkMsgMode === "specific"
      ? { userIds: bulkMsgSelectedUsers.map((u) => u.id) }
      : {
          filters: {
            search: searchTerm || undefined,
            role: bcRole,
            status: statusFilter,
            profileStatus: profileStatusFilter,
            country: bcCountry,
            lastActive: bcLastActive,
          },
        };

  // Live recipient breakdown — same resolver the send path uses.
  useEffect(() => {
    if (!bulkMsgOpen || !bcCategory) {
      setBcAudience(null);
      return;
    }
    let cancelled = false;
    setBcAudienceLoading(true);
    const t = setTimeout(() => {
      apiRequest("/api/admin/broadcast/audience", {
        method: "POST",
        body: JSON.stringify({ category: bcCategory, ...broadcastRequestBody() }),
      })
        .then((data: BroadcastBreakdown) => {
          if (!cancelled) setBcAudience(data);
        })
        .catch(() => {
          if (!cancelled) setBcAudience(null);
        })
        .finally(() => {
          if (!cancelled) setBcAudienceLoading(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bulkMsgOpen,
    bcCategory,
    bulkMsgMode,
    bcRole,
    bcCountry,
    bcLastActive,
    searchTerm,
    statusFilter,
    profileStatusFilter,
    bulkMsgSelectedUsers,
  ]);

  const sendBroadcastTest = async () => {
    setBcTesting(true);
    try {
      const res: { ok: boolean; to: string } = await apiRequest("/api/admin/broadcast/test", {
        method: "POST",
        body: JSON.stringify({
          message: bulkMsgText,
          emailSubject: bulkMsgSubject.trim() || undefined,
          count: bcAudience?.willReceiveEmail ?? null,
        }),
      });
      toast({ title: "Test sent", description: `A test email was sent to ${res.to}.` });
    } catch (error) {
      toast({
        title: "Test failed",
        description: (error as Error)?.message || "Could not send the test email.",
        variant: "destructive",
      });
    } finally {
      setBcTesting(false);
    }
  };

  const { counts, markCategoryAsRead } = useBadgeCounts({
    enabled: !!user?.id,
  });

  // Sync activeTab with URL hash for deep linking from notifications
  useEffect(() => {
    const handleHashSync = () => {
      const hash = window.location.hash.replace("#", "");
      const validTabs = [
        "overview",
        "users",
        "jobs",
        "feedback",
        "contact",
        "messages",
        "teams",
        "admin-management",
        "tax-rates",
      ];
      if (hash && validTabs.includes(hash)) {
        setActiveTab((prev) => (prev !== hash ? hash : prev));
      }
    };

    // Initial check
    handleHashSync();

    // Listen for both hashchange and popstate (wouter/back button)
    window.addEventListener("hashchange", handleHashSync);
    window.addEventListener("popstate", handleHashSync);

    return () => {
      window.removeEventListener("hashchange", handleHashSync);
      window.removeEventListener("popstate", handleHashSync);
    };
  }, []); // Run only on mount

  // Track Google Analytics when tab changes and update hash
  useEffect(() => {
    trackAdminAnalytics(activeTab);
    // Update URL hash when tab changes manually
    if (window.location.hash.replace("#", "") !== activeTab) {
      window.history.replaceState(null, "", `#${activeTab}`);
    }
  }, [activeTab]);

  // Analytics query
  const { data: analytics } = useQuery<AnalyticsData>({
    queryKey: ["/api/admin/analytics/overview"],
    queryFn: () => apiRequest("/api/admin/analytics/overview"),
    retry: 1,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: true,
  });

  // Feedback query
  const {
    data: feedbackData,
    isLoading: feedbackLoading,
    refetch: refetchFeedback,
  } = useQuery({
    queryKey: ["/api/admin/feedback", feedbackFilters],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (feedbackFilters.status !== "all") params.append("status", feedbackFilters.status);
      if (feedbackFilters.type !== "all") params.append("type", feedbackFilters.type);

      return await apiRequest(`/api/admin/feedback?${params.toString()}`);
    },
    retry: 1,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: true,
  });

  // Feedback stats query
  const { data: feedbackStats } = useQuery({
    queryKey: ["/api/admin/feedback/stats"],
    queryFn: () => apiRequest("/api/admin/feedback/stats"),
    retry: 1,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: true,
  });

  // Users query
  const { data: usersData, isLoading: usersLoading } = useQuery<UsersResponse>({
    queryKey: [
      "/api/admin/users",
      currentPage,
      searchTerm,
      roleFilter,
      statusFilter,
      profileStatusFilter,
      sortBy,
      sortOrder,
      userCountryFilter,
    ],
    queryFn: () => {
      const params = new URLSearchParams();
      params.append("page", currentPage.toString());
      params.append("limit", itemsPerPage.toString());
      if (searchTerm) params.append("search", searchTerm);
      if (roleFilter !== "all") params.append("role", roleFilter);
      if (statusFilter !== "all") params.append("status", statusFilter);
      if (profileStatusFilter !== "all") params.append("profileStatus", profileStatusFilter);
      if (userCountryFilter.trim()) params.append("country", userCountryFilter.trim());
      params.append("sortBy", sortBy);
      params.append("sortOrder", sortOrder);
      return apiRequest(`/api/admin/users?${params.toString()}`);
    },
    retry: 1,
    staleTime: 0,
    gcTime: 0,
    placeholderData: keepPreviousData,
  });

  // User picker query for bulk message "specific users" mode
  const { data: bulkMsgPickerData, isLoading: bulkMsgPickerLoading } = useQuery<UsersResponse>({
    queryKey: ["/api/admin/users", "bulkpicker", bulkMsgPickerSearch],
    queryFn: () => {
      const params = new URLSearchParams();
      params.append("page", "1");
      params.append("limit", "30");
      if (bulkMsgPickerSearch.trim()) params.append("search", bulkMsgPickerSearch.trim());
      params.append("sortBy", "created_at");
      params.append("sortOrder", "desc");
      return apiRequest(`/api/admin/users?${params.toString()}`);
    },
    enabled: bulkMsgOpen && bulkMsgMode === "specific",
    staleTime: 10000,
  });

  // User picker query for notify dialog "specific users" mode
  const { data: notifyPickerData, isLoading: notifyPickerLoading } = useQuery<UsersResponse>({
    queryKey: [
      "/api/admin/users",
      "notifypicker",
      notifyPickerSearch,
      notifyRoleFilter,
      notifyStatusFilter,
      notifyProfileStatusFilter,
      notifySortBy,
      notifySortOrder,
    ],
    queryFn: () => {
      const params = new URLSearchParams();
      params.append("page", "1");
      params.append("limit", "50");
      if (notifyPickerSearch.trim()) params.append("search", notifyPickerSearch.trim());
      if (notifyRoleFilter !== "all") params.append("role", notifyRoleFilter);
      if (notifyStatusFilter !== "all") params.append("status", notifyStatusFilter);
      if (notifyProfileStatusFilter !== "all")
        params.append("profileStatus", notifyProfileStatusFilter);
      params.append("sortBy", notifySortBy);
      params.append("sortOrder", notifySortOrder);
      return apiRequest(`/api/admin/users?${params.toString()}`);
    },
    enabled: notifyDialogOpen && notifyMode === "specific",
    staleTime: 5000,
  });

  // Jobs query
  const { data: jobsData, isLoading: jobsLoading } = useQuery<{
    jobs: Array<{
      id: number;
      title: string;
      company: string;
      location: string;
      type: string;
      rate: string;
      status: string;
      external_source?: string | null;
      created_at: string;
      event_date?: string;
      end_date?: string;
      application_count: number;
      hired_count: number;
      closure_email_count: number;
      notified_email_count: number;
      recruiter_email?: string;
      recruiter_name?: string;
    }>;
    total: number;
    totalPages: number;
    page: number;
    limit: number;
  }>({
    queryKey: [
      "/api/admin/jobs",
      jobCurrentPage,
      jobSearch,
      jobStatusFilter,
      jobTypeFilter,
      jobCountryFilter,
      jobSortBy,
      jobSortOrder,
    ],
    queryFn: () => {
      const params = new URLSearchParams();
      params.append("page", jobCurrentPage.toString());
      params.append("limit", itemsPerPage.toString());
      if (jobSearch) params.append("search", jobSearch);
      if (jobStatusFilter !== "all") params.append("status", jobStatusFilter);
      if (jobTypeFilter !== "all") params.append("type", jobTypeFilter);
      if (jobCountryFilter && jobCountryFilter !== "all")
        params.append("country", jobCountryFilter);
      params.append("sortBy", jobSortBy);
      params.append("sortOrder", jobSortOrder);
      return apiRequest(`/api/admin/jobs?${params.toString()}`);
    },
    retry: 1,
    staleTime: 0,
    gcTime: 0,
    placeholderData: keepPreviousData,
  });

  const { data: jobDetailData, isLoading: jobDetailLoading } = useQuery<{
    job: {
      id: number;
      title: string;
      company: string;
      location: string;
      type: string;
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
      external_source?: string | null;
      external_url?: string | null;
      created_at: string;
      updated_at: string;
      application_count: number;
      hired_count: number;
      recruiter_id?: number;
      recruiter_email?: string;
      recruiter_name?: string;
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
    queryKey: ["/api/admin/jobs", selectedJobId, "detail"],
    queryFn: () => apiRequest(`/api/admin/jobs/${selectedJobId}`),
    enabled: selectedJobId !== null,
    retry: 1,
  });

  // Pending guest jobs moderation queue
  const { data: pendingGuestJobsData, isLoading: pendingGuestJobsLoading } = useQuery<{
    jobs: Array<{
      id: number;
      title: string;
      company: string;
      location: string;
      country?: string | null;
      rate: string;
      description: string;
      event_date?: string | null;
      created_at: string;
      contact_email: string | null;
    }>;
    total: number;
  }>({
    queryKey: ["/api/admin/jobs/pending-guest"],
    queryFn: () => apiRequest("/api/admin/jobs/pending-guest"),
    staleTime: 0,
  });

  // Read-only oversight list of recent direct offers (no moderation controls)
  const { data: directOffersData, isLoading: directOffersLoading } = useQuery<{
    offers: Array<{
      bookingId: number;
      bookingStatus: string;
      createdAt: string;
      agreedRate: string | null;
      currency: string | null;
      reportedAt: string | null;
      reportReason: string | null;
      jobId: number;
      jobTitle: string;
      eventDate: string | null;
      clientFirst: string | null;
      clientLast: string | null;
      clientEmail: string;
      freelancerFirst: string | null;
      freelancerLast: string | null;
    }>;
    total: number;
    reportedCount: number;
  }>({
    queryKey: ["/api/admin/direct-offers"],
    queryFn: () => apiRequest("/api/admin/direct-offers"),
    staleTime: 0,
  });

  const moderateJobMutation = useMutation({
    mutationFn: async ({
      jobId,
      decision,
      note,
    }: {
      jobId: number;
      decision: "approved" | "rejected";
      note?: string;
    }) => {
      await apiRequest(`/api/admin/jobs/${jobId}/moderate`, {
        method: "POST",
        body: JSON.stringify({ decision, note }),
        headers: { "Content-Type": "application/json" },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/jobs/pending-guest"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/jobs"] });
      setModerateJobId(null);
      setModerateDecision(null);
      setModerateNote("");
      toast({
        title: "Job moderated",
        description:
          moderateDecision === "approved"
            ? "Job approved and published."
            : "Job rejected and closed.",
      });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to moderate job.", variant: "destructive" });
    },
  });

  // Teams queries
  const { data: teamsData, isLoading: teamsLoading } = useQuery<{
    teams: Array<{
      company_user_id: number;
      company_name: string | null;
      owner_email: string;
      owner_first_name: string | null;
      owner_last_name: string | null;
      member_count: number;
      pending_invitations: number;
      active_jobs: number;
      closed_jobs: number;
      total_hired: number;
      created_at: string;
    }>;
    total: number;
    totalPages: number;
    page: number;
    limit: number;
  }>({
    queryKey: ["/api/admin/teams", teamsPage, teamsSearch, teamsSort],
    queryFn: () => {
      const params = new URLSearchParams();
      params.append("page", teamsPage.toString());
      params.append("limit", "20");
      if (teamsSearch.trim()) params.append("search", teamsSearch.trim());
      if (teamsSort !== "newest") params.append("sort", teamsSort);
      return apiRequest(`/api/admin/teams?${params.toString()}`);
    },
    enabled: activeTab === "teams",
    retry: 1,
    staleTime: 0,
    gcTime: 0,
    placeholderData: keepPreviousData,
  });

  const { data: teamDetailData, isLoading: teamDetailLoading } = useQuery<{
    company: {
      company_user_id: number;
      company_name: string | null;
      owner_email: string;
      owner_first_name: string | null;
      owner_last_name: string | null;
      member_count: number;
      pending_invitations: number;
      active_jobs: number;
      closed_jobs: number;
      total_hired: number;
      created_at: string;
      website_url: string | null;
      location: string | null;
      company_type: string | null;
    };
    members: Array<{
      id: number;
      user_id: number | null;
      email: string;
      name: string;
      role: string;
      joined_at: string | null;
      invite_accepted: boolean;
      account_status: string | null;
      jobs_posted: number;
    }>;
    jobs: Array<{
      id: number;
      title: string;
      status: string;
      is_published: boolean;
      created_at: string;
      application_count: number;
      hired_count: number;
      recruiter_name: string;
    }>;
  }>({
    queryKey: ["/api/admin/teams", selectedTeamId, "detail"],
    queryFn: () => apiRequest(`/api/admin/teams/${selectedTeamId}`),
    enabled: selectedTeamId !== null && activeTab === "teams",
    retry: 1,
    staleTime: 0,
    gcTime: 0,
  });

  // Employer picker for "add an employer to this team" (role = recruiter/employer)
  const { data: addMemberPickerData, isLoading: addMemberPickerLoading } = useQuery<UsersResponse>({
    queryKey: ["/api/admin/users", "teamMemberPicker", addMemberSearch],
    queryFn: () => {
      const params = new URLSearchParams();
      params.append("page", "1");
      params.append("limit", "20");
      params.append("role", "recruiter");
      if (addMemberSearch.trim()) params.append("search", addMemberSearch.trim());
      params.append("sortBy", "created_at");
      params.append("sortOrder", "desc");
      return apiRequest(`/api/admin/users?${params.toString()}`);
    },
    enabled: selectedTeamId !== null && activeTab === "teams" && addMemberSearch.trim().length > 0,
    staleTime: 10000,
  });

  // Admin links an existing employer account to this company as a team member
  const linkTeamMemberMutation = useMutation({
    mutationFn: (vars: { companyId: number; userId: number; role: string }) =>
      apiRequest("/api/admin/team/link", {
        method: "POST",
        body: JSON.stringify(vars),
      }),
    onSuccess: () => {
      toast({
        title: "Employer added to team",
        description: "They now belong to this company's team.",
      });
      setAddMemberUserId(null);
      setAddMemberSearch("");
      queryClient.invalidateQueries({ queryKey: ["/api/admin/teams", selectedTeamId, "detail"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/teams"] });
    },
    onError: (err: unknown) => {
      toast({
        title: "Could not add employer",
        description: err instanceof Error ? err.message : "They may already belong to a team.",
        variant: "destructive",
      });
    },
  });

  // Admin documents list
  interface AdminDocument {
    id: number;
    freelancer_id: number;
    freelancer_name: string;
    freelancer_email: string;
    document_type: string;
    custom_type_name: string | null;
    original_filename: string;
    issue_date: string | null;
    expiry_date: string | null;
    expiry_source: string | null;
    verification_status: string | null;
    uploaded_at: string;
  }

  const { data: adminDocuments = [], isLoading: adminDocsLoading } = useQuery<AdminDocument[]>({
    queryKey: ["/api/admin/documents"],
    queryFn: () => apiRequest("/api/admin/documents"),
    enabled: activeTab === "documents",
  });

  const updateDocDatesMutation = useMutation({
    mutationFn: (vars: {
      id: number;
      issueDate: string | null;
      expiryDate: string;
      noExpiry?: boolean;
    }) =>
      apiRequest(`/api/admin/documents/${vars.id}/dates`, {
        method: "PATCH",
        body: JSON.stringify({
          issueDate: vars.issueDate,
          expiryDate: vars.expiryDate,
          noExpiry: vars.noExpiry ?? false,
        }),
      }),
    onSuccess: (_data, vars) => {
      toast({ title: "Expiry date saved", description: "The document has been updated." });
      setDocDateEdits((prev) => {
        const next = { ...prev };
        delete next[vars.id];
        return next;
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/documents"] });
    },
    onError: (err: unknown) => {
      toast({
        title: "Could not save",
        description: err instanceof Error ? err.message : "Please check the date and try again.",
        variant: "destructive",
      });
    },
  });

  // Send job alert emails mutation
  const sendAlertsMutation = useMutation({
    mutationFn: ({ jobId, userIds }: { jobId: number; userIds?: number[] }) =>
      apiRequest(`/api/admin/jobs/${jobId}/send-alerts`, {
        method: "POST",
        body: JSON.stringify({ userIds }),
      }),
    onSuccess: (data: any) => {
      toast({ title: "Alerts sent", description: data.message });
      setNotifyDialogOpen(false);
      setNotifySelectedUsers([]);
      setNotifyPickerSearch("");
      setNotifyMode("all");
      setNotifyDialogJob(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to send alerts",
        variant: "destructive",
      });
    },
  });

  const openNotifyDialog = (job: any) => {
    setNotifyDialogJob(job);
    setNotifyMode("all");
    setNotifySelectedUsers([]);
    setNotifyPickerSearch("");
    setNotifyRoleFilter("freelancer");
    setNotifyStatusFilter("all");
    setNotifyProfileStatusFilter("all");
    setNotifySortBy("created_at");
    setNotifySortOrder("desc");
    setNotifyDialogOpen(true);
  };

  // Admin users query
  const { data: adminUsers, isLoading: adminUsersLoading } = useQuery({
    queryKey: ["/api/admin/users/admins"],
    queryFn: () => apiRequest("/api/admin/users/admins"),
    retry: 1,
  });

  // Users Tab State

  // Contact messages query
  const { data: contactMessages, isLoading: contactMessagesLoading } = useQuery<ContactMessage[]>({
    queryKey: ["/api/admin/contact-messages"],
    queryFn: () => apiRequest("/api/admin/contact-messages"),
    retry: 1,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: true,
  });

  // Contact messages filtered client-side by status + search
  const filteredContactMessages = (contactMessages ?? []).filter((m) => {
    if (contactFilters.status !== "all" && m.status !== contactFilters.status) return false;
    const q = contactFilters.search.trim().toLowerCase();
    if (q && !`${m.name} ${m.email} ${m.subject} ${m.message}`.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  const totalPages = usersData?.totalPages || 1;
  const paginatedUsers = usersData?.users || [];

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, roleFilter, statusFilter, profileStatusFilter, sortBy, sortOrder]);

  useEffect(() => {
    setJobCurrentPage(1);
  }, [jobSearch, jobStatusFilter, jobTypeFilter, jobCountryFilter, jobSortBy, jobSortOrder]);

  // Automatically mark notifications as read when the relevant tab is active
  useEffect(() => {
    // Trigger mark as read if we are on the tab AND there are pending notifications
    // counts is updated instantly by WebSocket context
    if (activeTab === "feedback" && (counts as any)?.feedback > 0) {
      markCategoryAsRead("feedback");
    } else if (activeTab === "contact" && (counts as any)?.contact_messages > 0) {
      markCategoryAsRead("contact_messages");
    } else if (activeTab === "messages" && (counts as any)?.messages > 0) {
      markCategoryAsRead("messages");
    }
  }, [activeTab, counts, user?.id, markCategoryAsRead]);

  const updateFeedbackStatus = async (id: number, status: string) => {
    try {
      await apiRequest(`/api/admin/feedback/${id}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      toast({
        title: "Status Updated",
        description: "Feedback status has been updated successfully.",
      });

      refetchFeedback();
    } catch {
      toast({
        title: "Update Failed",
        description: "Failed to update feedback status.",
        variant: "destructive",
      });
    }
  };

  const submitAdminResponse = async (id: number) => {
    if (!adminResponse.trim()) return;

    try {
      await apiRequest(`/api/admin/feedback/${id}/response`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: adminResponse }),
      });

      toast({
        title: "Response Added",
        description: "Your response has been added to the feedback.",
      });

      setAdminResponse("");
      setSelectedFeedback(null);
      refetchFeedback();
    } catch {
      toast({
        title: "Response Failed",
        description: "Failed to add response to feedback.",
        variant: "destructive",
      });
    }
  };

  const submitContactReply = async (id: number) => {
    if (!contactReply.trim()) return;

    setIsSendingReply(true);
    try {
      console.log(`📧 Sending reply for message ID: ${id}`);
      console.log(`📧 Reply content: ${contactReply.substring(0, 50)}...`);

      const result = await apiRequest(`/api/admin/contact-messages/${id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reply: contactReply }),
      });

      console.log("✅ Reply sent successfully:", result);

      toast({
        title: "Reply Sent",
        description: "Your reply has been sent via email to the user.",
      });

      setContactReply("");
      setSelectedContactMessage(null);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/contact-messages"] });
    } catch (error: any) {
      toast({
        title: "Reply Failed",
        description: error?.message || "Failed to send reply. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSendingReply(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending":
        return "bg-yellow-100 text-yellow-800";
      case "in_review":
        return "bg-blue-100 text-blue-800";
      case "resolved":
        return "bg-green-100 text-green-800";
      case "closed":
        return "bg-gray-100 text-gray-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getFeedbackTypeLabel = (type: string) => {
    switch (type) {
      case "malfunction":
        return "Bug Report";
      case "feature-missing":
        return "Feature Request";
      case "suggestion":
        return "Suggestion";
      case "other":
        return "Other";
      default:
        return type;
    }
  };

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="mb-2 text-3xl font-bold text-foreground">Admin Dashboard</h1>
          <p className="text-muted-foreground">
            Manage feedback, users, and monitor platform analytics
          </p>
        </div>
        <Button
          onClick={handleDownloadCSV}
          disabled={csvDownloading}
          variant="outline"
          size="sm"
          className="mt-1 flex shrink-0 items-center gap-2"
        >
          <Download className="h-4 w-4" />
          {csvDownloading ? "Exporting…" : "Download Excel"}
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        {/* Mobile: dropdown tab selector */}
        <div className="sm:hidden">
          <Select value={activeTab} onValueChange={setActiveTab}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="overview">Overview</SelectItem>
              <SelectItem value="feedback">
                Feedback{counts.feedback > 0 ? ` (${counts.feedback})` : ""}
              </SelectItem>
              <SelectItem value="moderation">
                Moderation
                {(pendingGuestJobsData?.total ?? 0) + (directOffersData?.reportedCount ?? 0) > 0
                  ? ` (${(pendingGuestJobsData?.total ?? 0) + (directOffersData?.reportedCount ?? 0)})`
                  : ""}
              </SelectItem>
              <SelectItem value="contact">
                Contact{counts.contact_messages > 0 ? ` (${counts.contact_messages})` : ""}
              </SelectItem>
              <SelectItem value="messages">
                Messages{counts.messages > 0 ? ` (${counts.messages})` : ""}
              </SelectItem>
              <SelectItem value="jobs">Jobs</SelectItem>
              <SelectItem value="users">Users</SelectItem>
              <SelectItem value="teams">Teams</SelectItem>
              <SelectItem value="documents">Documents</SelectItem>
              <SelectItem value="admin-management">Admin</SelectItem>
              <SelectItem value="user-reports">Reports</SelectItem>
              <SelectItem value="books-usage">Books usage</SelectItem>
              <SelectItem value="card-usage">Card usage</SelectItem>
              <SelectItem value="tax-rates">Tax rates</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Desktop: tab bar */}
        {/* flex-wrap, not a fixed column count: the row reflows as tabs are
            added. h-auto + overflow-visible override TabsList's h-10 and
            overflow-y-hidden, which otherwise clip every wrapped row — that is
            how Books usage and Tax rates vanished when Messages was added. */}
        <TabsList className="hidden h-auto w-full flex-wrap gap-1 overflow-visible p-1 sm:flex [&>*]:grow [&>*]:basis-32">
          <TabsTrigger value="overview" className="flex items-center justify-center gap-2 text-sm">
            <TrendingUp className="h-4 w-4" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="feedback" className="flex items-center justify-center gap-2 text-sm">
            <MessageSquare className="h-4 w-4" />
            Feedback
            <TabBadge count={counts.feedback} />
          </TabsTrigger>
          <TabsTrigger
            value="moderation"
            className="flex items-center justify-center gap-2 text-sm"
          >
            <Shield className="h-4 w-4" />
            Moderation
            <TabBadge
              count={(pendingGuestJobsData?.total ?? 0) + (directOffersData?.reportedCount ?? 0)}
            />
          </TabsTrigger>
          <TabsTrigger value="contact" className="flex items-center justify-center gap-2 text-sm">
            <Mail className="h-4 w-4" />
            Contact
            <TabBadge count={counts.contact_messages} />
          </TabsTrigger>
          <TabsTrigger value="messages" className="flex items-center justify-center gap-2 text-sm">
            <Inbox className="h-4 w-4" />
            Messages
            <TabBadge count={counts.messages} />
          </TabsTrigger>
          <TabsTrigger value="jobs" className="flex items-center justify-center gap-2 text-sm">
            <Briefcase className="h-4 w-4" />
            Jobs
          </TabsTrigger>
          <TabsTrigger value="users" className="flex items-center justify-center gap-2 text-sm">
            <Users className="h-4 w-4" />
            Users
          </TabsTrigger>
          <TabsTrigger value="teams" className="flex items-center justify-center gap-2 text-sm">
            <Building2 className="h-4 w-4" />
            Teams
          </TabsTrigger>
          <TabsTrigger value="documents" className="flex items-center justify-center gap-2 text-sm">
            <FileText className="h-4 w-4" />
            Documents
          </TabsTrigger>
          <TabsTrigger
            value="admin-management"
            className="flex items-center justify-center gap-2 text-sm"
          >
            <UserCheck className="h-4 w-4" />
            Admin
          </TabsTrigger>
          <TabsTrigger
            value="user-reports"
            className="flex items-center justify-center gap-2 text-sm"
          >
            <Flag className="h-4 w-4" />
            Reports
          </TabsTrigger>
          <TabsTrigger
            value="books-usage"
            className="flex items-center justify-center gap-2 text-sm"
          >
            <BookOpen className="h-4 w-4" />
            Books usage
          </TabsTrigger>
          <TabsTrigger
            value="card-usage"
            className="flex items-center justify-center gap-2 text-sm"
          >
            <IdCard className="h-4 w-4" />
            Card usage
          </TabsTrigger>
          <TabsTrigger value="tax-rates" className="flex items-center justify-center gap-2 text-sm">
            <Percent className="h-4 w-4" />
            Tax rates
          </TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 min-[600px]:grid-cols-4 sm:gap-6">
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center gap-2 space-y-0 p-3 pb-0 sm:p-6 sm:pb-2">
                <Users className="block h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-xs font-medium sm:text-sm">Total Users</CardTitle>
              </CardHeader>
              <CardContent className="p-3 pt-1 sm:p-6 sm:pt-0">
                <div className="text-xl font-bold sm:text-2xl">{analytics?.users?.total || 0}</div>
                <p className="line-clamp-1 text-[10px] text-muted-foreground sm:text-xs">
                  +{analytics?.users?.thisMonth || 0} this month
                </p>
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center gap-2 space-y-0 p-3 pb-0 sm:p-6 sm:pb-2">
                <Briefcase className="block h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-xs font-medium sm:text-sm">Active Jobs</CardTitle>
              </CardHeader>
              <CardContent className="p-3 pt-1 sm:p-6 sm:pt-0">
                <div className="text-xl font-bold sm:text-2xl">{analytics?.jobs?.active || 0}</div>
                <p className="line-clamp-1 text-[10px] text-muted-foreground sm:text-xs">
                  of {analytics?.jobs?.total || 0} total
                </p>
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center gap-2 space-y-0 p-3 pb-0 sm:p-6 sm:pb-2">
                <AlertCircle className="block h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-xs font-medium sm:text-sm">Feedback</CardTitle>
              </CardHeader>
              <CardContent className="p-3 pt-1 sm:p-6 sm:pt-0">
                <div className="text-xl font-bold sm:text-2xl">{feedbackStats?.pending || 0}</div>
                <p className="line-clamp-1 text-[10px] text-muted-foreground sm:text-xs">
                  {feedbackStats?.total || 0} total
                </p>
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center gap-2 space-y-0 p-3 pb-0 sm:p-6 sm:pb-2">
                <FileText className="block h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-xs font-medium sm:text-sm">Applications</CardTitle>
              </CardHeader>
              <CardContent className="p-3 pt-1 sm:p-6 sm:pt-0">
                <div className="text-xl font-bold sm:text-2xl">
                  {analytics?.applications?.total || 0}
                </div>
                <p className="line-clamp-1 text-[10px] text-muted-foreground sm:text-xs">
                  {analytics?.applications?.hired || 0} hired
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Recent Activity */}
          <Card>
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {analytics?.recentActivity?.map((activity, i: number) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className={`h-2 w-2 rounded-full ${
                          activity.type === "feedback"
                            ? "bg-blue-500"
                            : activity.type === "user"
                              ? "bg-green-500"
                              : "bg-purple-500"
                        }`}
                      ></div>
                      <span className="text-sm">{activity.message}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(activity.time), { addSuffix: true })}
                    </span>
                  </div>
                ))}
                {(!analytics?.recentActivity || analytics.recentActivity.length === 0) && (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    No recent activity
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Messages: conversations with users, e.g. replies to a feedback answer */}
        <TabsContent value="messages" className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Replies to feedback and contact messages. When you reply to someone with an account,
            your reply appears here and in their Messages, so they can answer. Announcements you
            broadcast are not shown here.
          </p>
          {user && (
            <MessagingInterface initialConversationId={messagesConversationId} kind="support" />
          )}
        </TabsContent>

        {/* Feedback Management Tab */}
        <TabsContent value="feedback" className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-col space-y-2 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
                <CardTitle>Feedback Management</CardTitle>
                <div className="flex gap-2">
                  <Select
                    value={feedbackFilters.status}
                    onValueChange={(value) =>
                      setFeedbackFilters((prev) => ({ ...prev, status: value }))
                    }
                  >
                    <SelectTrigger className="w-[140px]">
                      <SelectValue placeholder="Filter by status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="in_review">In Review</SelectItem>
                      <SelectItem value="resolved">Resolved</SelectItem>
                      <SelectItem value="closed">Closed</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={feedbackFilters.type}
                    onValueChange={(value) =>
                      setFeedbackFilters((prev) => ({ ...prev, type: value }))
                    }
                  >
                    <SelectTrigger className="w-[140px]">
                      <SelectValue placeholder="Filter by type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Types</SelectItem>
                      <SelectItem value="malfunction">Bug Reports</SelectItem>
                      <SelectItem value="feature-missing">Feature Requests</SelectItem>
                      <SelectItem value="suggestion">Suggestions</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {feedbackLoading && !feedbackData ? (
                <div className="flex items-center justify-center py-8">
                  <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary"></div>
                </div>
              ) : (
                <div className="space-y-4">
                  {feedbackData?.feedback?.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground">
                      No feedback found matching your filters.
                    </div>
                  ) : (
                    feedbackData?.feedback?.map((item: FeedbackItem) => (
                      <div
                        key={item.id}
                        className="space-y-3 rounded-lg border border-border p-3 sm:space-y-4 sm:p-4"
                      >
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                              <Badge variant="outline" className="text-[10px] sm:text-xs">
                                {getFeedbackTypeLabel(item.feedback_type)}
                              </Badge>
                              <Badge
                                className={cn(
                                  "text-[10px] sm:text-xs",
                                  getStatusColor(item.status)
                                )}
                              >
                                {item.status}
                              </Badge>
                              {item.priority === "high" && (
                                <Badge variant="destructive" className="text-[10px] sm:text-xs">
                                  High Priority
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              From:{" "}
                              {item.user_name ||
                                item.user?.first_name ||
                                item.user_email ||
                                "Anonymous"}{" "}
                              •{new Date(item.created_at).toLocaleDateString("en-GB")}
                            </p>
                          </div>
                          <div className="flex w-full flex-row gap-2 sm:w-auto sm:flex-row">
                            <Select onValueChange={(value) => updateFeedbackStatus(item.id, value)}>
                              <SelectTrigger className="h-8 flex-1 text-xs sm:h-9 sm:w-32 sm:text-sm">
                                <SelectValue placeholder="Status" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="pending">Pending</SelectItem>
                                <SelectItem value="in_review">In Review</SelectItem>
                                <SelectItem value="resolved">Resolved</SelectItem>
                                <SelectItem value="closed">Closed</SelectItem>
                              </SelectContent>
                            </Select>

                            <Dialog>
                              <DialogTrigger asChild>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8 flex-1 text-xs sm:h-9 sm:w-auto sm:text-sm"
                                  onClick={() => setSelectedFeedback(item)}
                                >
                                  Respond
                                </Button>
                              </DialogTrigger>
                              <DialogContent className="max-w-2xl">
                                <DialogHeader>
                                  <DialogTitle>Respond to Feedback</DialogTitle>
                                </DialogHeader>
                                <div className="space-y-4">
                                  <div className="rounded-lg bg-muted p-4">
                                    <p className="mb-2 text-sm font-medium">Original Message:</p>
                                    <p className="text-sm">{item.message}</p>
                                  </div>

                                  {item.admin_response && (
                                    <div className="rounded-lg bg-blue-50 p-4">
                                      <p className="mb-2 text-sm font-medium">Previous Response:</p>
                                      <p className="text-sm">{item.admin_response}</p>
                                    </div>
                                  )}

                                  <div className="space-y-2">
                                    <p className="text-sm font-medium">Your Response:</p>
                                    <Textarea
                                      aria-label="Your response"
                                      value={adminResponse}
                                      onChange={(e) => setAdminResponse(e.target.value)}
                                      placeholder="Enter your response to this feedback..."
                                      rows={4}
                                    />
                                  </div>

                                  <Button
                                    onClick={() => submitAdminResponse(item.id)}
                                    disabled={!adminResponse.trim()}
                                  >
                                    Send Response
                                  </Button>
                                </div>
                              </DialogContent>
                            </Dialog>
                          </div>
                        </div>

                        <p className="text-sm">{item.message}</p>

                        {item.page_url && (
                          <p className="text-xs text-muted-foreground">Page: {item.page_url}</p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="moderation" className="space-y-6">
          {/* Guest job moderation queue */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Guest Job Queue
                {(pendingGuestJobsData?.total ?? 0) > 0 && (
                  <Badge className="ml-1 bg-amber-500 hover:bg-amber-600">
                    {pendingGuestJobsData!.total}
                  </Badge>
                )}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Jobs submitted by guests awaiting review before going live
              </p>
            </CardHeader>
            <CardContent>
              {pendingGuestJobsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
                </div>
              ) : !pendingGuestJobsData?.jobs.length ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No guest jobs pending review.
                </p>
              ) : (
                <div className="space-y-3">
                  {pendingGuestJobsData.jobs.map((job) => (
                    <div key={job.id} className="space-y-3 rounded-lg border border-border p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-semibold">{job.title}</span>
                            <Badge variant="outline" className="shrink-0 text-xs">
                              {job.company}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {job.location}
                            {job.country ? `, ${job.country}` : ""} &middot; {job.rate}
                            {job.event_date ? ` · ${job.event_date}` : ""}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Contact: <span className="font-medium">{job.contact_email ?? "—"}</span>
                            &nbsp;&middot; Submitted{" "}
                            {formatDistanceToNow(new Date(job.created_at), { addSuffix: true })}
                          </p>
                          {job.description && (
                            <p className="line-clamp-3 pt-1 text-sm text-foreground/80">
                              {job.description}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <Button
                            size="sm"
                            className="h-8 bg-green-600 text-white hover:bg-green-700"
                            onClick={() => {
                              setModerateJobId(job.id);
                              setModerateDecision("approved");
                              setModerateNote("");
                            }}
                          >
                            <Check className="mr-1 h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-8"
                            onClick={() => {
                              setModerateJobId(job.id);
                              setModerateDecision("rejected");
                              setModerateNote("");
                            }}
                          >
                            <X className="mr-1 h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Moderation confirm dialog */}
          <AlertDialog
            open={moderateJobId !== null}
            onOpenChange={(open) => {
              if (!open) {
                setModerateJobId(null);
                setModerateDecision(null);
                setModerateNote("");
              }
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {moderateDecision === "approved" ? "Approve job post?" : "Reject job post?"}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {moderateDecision === "approved"
                    ? "This post is pending review. Approving sets it to active and lists it publicly for all freelancers to see."
                    : "This post is pending review. Rejecting closes it; the poster is not notified automatically."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <div className="py-2">
                <label htmlFor="admindashboard-note-1748" className="text-sm font-medium">
                  Note (optional)
                </label>
                <Textarea
                  id="admindashboard-note-1748"
                  className="mt-1"
                  rows={2}
                  placeholder="Internal note about this decision…"
                  value={moderateNote}
                  onChange={(e) => setModerateNote(e.target.value)}
                />
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className={
                    moderateDecision === "approved"
                      ? "bg-green-600 text-white hover:bg-green-700"
                      : "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  }
                  onClick={() => {
                    if (moderateJobId && moderateDecision) {
                      moderateJobMutation.mutate({
                        jobId: moderateJobId,
                        decision: moderateDecision,
                        note: moderateNote || undefined,
                      });
                    }
                  }}
                >
                  {moderateDecision === "approved" ? "Approve & Publish" : "Reject"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Existing content moderation (reported ratings) */}
          <Card>
            <CardHeader>
              <CardTitle>Content Moderation</CardTitle>
              <p className="text-sm text-muted-foreground">
                Review reported ratings and moderate content
              </p>
            </CardHeader>
            <CardContent>
              <ModerationTable />
            </CardContent>
          </Card>

          {/* Read-only: recent direct offers. Oversight only — no approve/reject.
              A direct offer is a private arrangement already delivered to the
              freelancer, so it is shown, never gated. */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                Direct offers
                {(directOffersData?.reportedCount ?? 0) > 0 && (
                  <Badge variant="destructive">{directOffersData!.reportedCount} reported</Badge>
                )}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Recent &ldquo;Send me a job&rdquo; offers, reported ones first. Read-only &mdash;
                these are private arrangements between a client and a freelancer, not posts awaiting
                moderation.
              </p>
            </CardHeader>
            <CardContent>
              {directOffersLoading ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : (directOffersData?.offers?.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">No direct offers yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="py-2 pr-4 font-medium">Freelancer</th>
                        <th className="py-2 pr-4 font-medium">Client</th>
                        <th className="py-2 pr-4 font-medium">Job</th>
                        <th className="py-2 pr-4 font-medium">Received</th>
                        <th className="py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {directOffersData!.offers.map((o) => (
                        <tr key={o.bookingId} className="border-b last:border-0">
                          <td className="py-2 pr-4">
                            {`${o.freelancerFirst ?? ""} ${o.freelancerLast ?? ""}`.trim() || "—"}
                          </td>
                          <td className="py-2 pr-4">
                            <div>
                              {`${o.clientFirst ?? ""} ${o.clientLast ?? ""}`.trim() || "—"}
                            </div>
                            <div className="text-xs text-muted-foreground">{o.clientEmail}</div>
                          </td>
                          <td className="py-2 pr-4">{o.jobTitle}</td>
                          <td className="whitespace-nowrap py-2 pr-4">
                            {formatDistanceToNow(new Date(o.createdAt), { addSuffix: true })}
                          </td>
                          <td className="py-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="outline">{o.bookingStatus}</Badge>
                              {o.reportedAt && (
                                <Badge variant="destructive" title={o.reportReason ?? "Reported"}>
                                  Reported
                                </Badge>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Contact Messages Tab */}
        <TabsContent value="contact" className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle>Contact Messages</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Messages submitted through the Contact Us form
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Select
                    value={contactFilters.status}
                    onValueChange={(value) =>
                      setContactFilters((prev) => ({ ...prev, status: value }))
                    }
                  >
                    <SelectTrigger className="w-full sm:w-[150px]">
                      <SelectValue placeholder="Filter by status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="replied">Replied</SelectItem>
                      <SelectItem value="resolved">Resolved</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search name, email, subject..."
                      value={contactFilters.search}
                      onChange={(e) =>
                        setContactFilters((prev) => ({ ...prev, search: e.target.value }))
                      }
                      className="pl-8"
                    />
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {contactMessagesLoading && !contactMessages ? (
                <div className="flex items-center justify-center py-8">
                  <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary"></div>
                </div>
              ) : (
                <div className="space-y-4">
                  {!contactMessages || contactMessages.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground">
                      No contact messages yet.
                    </div>
                  ) : filteredContactMessages.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground">
                      No contact messages match your filters.
                    </div>
                  ) : (
                    filteredContactMessages.map((message: ContactMessage) => (
                      <div
                        key={message.id}
                        className="space-y-3 rounded-lg border border-border p-4"
                        data-testid={`contact-message-${message.id}`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">{message.subject}</span>
                              <Badge
                                className={
                                  message.status === "pending"
                                    ? "bg-yellow-100 text-yellow-800"
                                    : message.status === "replied"
                                      ? "bg-green-100 text-green-800"
                                      : "bg-blue-100 text-blue-800"
                                }
                              >
                                {message.status}
                              </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground">
                              From: {message.name} ({message.email}) •
                              {new Date(message.created_at).toLocaleDateString("en-GB")} at{" "}
                              {new Date(message.created_at).toLocaleTimeString()}
                            </p>
                          </div>
                        </div>

                        <div className="rounded-md bg-muted p-3">
                          <p className="whitespace-pre-wrap text-sm">{message.message}</p>
                        </div>

                        {message.ip_address && (
                          <p className="text-xs text-muted-foreground">IP: {message.ip_address}</p>
                        )}

                        <div className="flex gap-2">
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setSelectedContactMessage(message)}
                                data-testid={`button-reply-${message.id}`}
                              >
                                <Mail className="mr-2 h-4 w-4" />
                                Reply
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-2xl">
                              <DialogHeader>
                                <DialogTitle>Reply to Contact Message</DialogTitle>
                              </DialogHeader>
                              <div className="space-y-4">
                                <div className="rounded-lg bg-muted p-4">
                                  <p className="mb-2 text-sm font-medium">Original Message:</p>
                                  <p className="mb-2 text-xs text-muted-foreground">
                                    From: {message.name} ({message.email})
                                  </p>
                                  <p className="mb-1 text-sm font-semibold">{message.subject}</p>
                                  <p className="whitespace-pre-wrap text-sm">{message.message}</p>
                                </div>

                                <div className="space-y-2">
                                  <p className="text-sm font-medium">Your Reply:</p>
                                  <Textarea
                                    aria-label="Your reply"
                                    value={contactReply}
                                    onChange={(e) => setContactReply(e.target.value)}
                                    placeholder="Enter your reply message here... This will be sent via email to the user."
                                    rows={6}
                                    data-testid="textarea-contact-reply"
                                  />
                                  <p className="text-xs text-muted-foreground">
                                    Reply will be sent to: {message.email}
                                  </p>
                                </div>

                                <div className="flex justify-end gap-2">
                                  <Button
                                    variant="outline"
                                    onClick={() => {
                                      setContactReply("");
                                      setSelectedContactMessage(null);
                                    }}
                                    disabled={isSendingReply}
                                    data-testid="button-cancel-reply"
                                  >
                                    Cancel
                                  </Button>
                                  <Button
                                    onClick={() => submitContactReply(message.id)}
                                    disabled={!contactReply.trim() || isSendingReply}
                                    data-testid="button-send-reply"
                                  >
                                    {isSendingReply ? "Sending..." : "Send Reply"}
                                  </Button>
                                </div>
                              </div>
                            </DialogContent>
                          </Dialog>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Jobs Tab */}
        <TabsContent value="jobs" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Briefcase className="h-5 w-5" />
                All Jobs
                {jobsData && (
                  <Badge variant="secondary" className="ml-2">
                    {jobsData.total} total
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {jobsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary"></div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-4">
                    <div className="min-w-[200px] flex-1">
                      <Input
                        placeholder="Search by title, company, or location..."
                        value={jobSearch}
                        onChange={(e) => setJobSearch(e.target.value)}
                        className="max-w-sm"
                      />
                    </div>
                    <Select value={jobStatusFilter} onValueChange={setJobStatusFilter}>
                      <SelectTrigger className="w-[160px]">
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Statuses</SelectItem>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="paused">Paused</SelectItem>
                        <SelectItem value="private">Private</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                      </SelectContent>
                    </Select>

                    <Select value={jobTypeFilter} onValueChange={setJobTypeFilter}>
                      <SelectTrigger className="w-[160px]">
                        <SelectValue placeholder="Source" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="internal">EventLink only</SelectItem>
                        <SelectItem value="all">All (incl. imported)</SelectItem>
                        <SelectItem value="external">Imported only</SelectItem>
                        <SelectItem value="published">Published</SelectItem>
                        <SelectItem value="private">Private</SelectItem>
                      </SelectContent>
                    </Select>

                    <CountrySelect
                      value={jobCountryFilter === "all" ? "" : jobCountryFilter}
                      onChange={(v) => setJobCountryFilter(v || "all")}
                      placeholder="All countries"
                      className="w-[160px]"
                    />

                    <Select value={jobSortBy} onValueChange={setJobSortBy}>
                      <SelectTrigger className="w-[160px]">
                        <SelectValue placeholder="Search by" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="company">Company</SelectItem>
                        <SelectItem value="location">Location</SelectItem>
                      </SelectContent>
                    </Select>

                    <Select
                      value={jobSortOrder}
                      onValueChange={(v) => setJobSortOrder(v as "asc" | "desc")}
                    >
                      <SelectTrigger className="w-[120px]">
                        <SelectValue placeholder="Order" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="desc">Most Popular</SelectItem>
                        <SelectItem value="asc">Least Popular</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="overflow-x-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Title</TableHead>
                          <TableHead className="hidden sm:table-cell">Company</TableHead>
                          <TableHead className="hidden md:table-cell">Location</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="hidden md:table-cell">Applications</TableHead>
                          <TableHead className="hidden lg:table-cell">Hired</TableHead>
                          <TableHead className="hidden lg:table-cell">Notified</TableHead>
                          <TableHead className="hidden sm:table-cell">Event Date</TableHead>
                          <TableHead className="hidden lg:table-cell">Posted By</TableHead>
                          <TableHead className="hidden lg:table-cell">Created</TableHead>
                          <TableHead></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(jobsData?.jobs || []).length > 0 ? (
                          (jobsData?.jobs || []).map((job) => (
                            <TableRow
                              key={job.id}
                              className="h-10 cursor-pointer hover:bg-muted/50"
                              onClick={() => setSelectedJobId(job.id)}
                            >
                              <TableCell
                                className="max-w-[200px] truncate py-2 font-medium"
                                title={job.title}
                              >
                                {job.title}
                              </TableCell>
                              <TableCell
                                className="hidden max-w-[150px] truncate py-2 sm:table-cell"
                                title={job.company}
                              >
                                {job.company}
                              </TableCell>
                              <TableCell
                                className="hidden max-w-[120px] truncate py-2 md:table-cell"
                                title={job.location}
                              >
                                {job.location}
                              </TableCell>
                              <TableCell className="py-2">
                                <Badge
                                  variant={
                                    job.status === "active"
                                      ? "default"
                                      : job.status === "paused"
                                        ? "secondary"
                                        : job.status === "closed"
                                          ? "destructive"
                                          : "outline"
                                  }
                                  className={
                                    job.status === "active" ? "bg-green-600 hover:bg-green-700" : ""
                                  }
                                >
                                  {job.status}
                                </Badge>
                              </TableCell>
                              <TableCell className="hidden py-2 text-center md:table-cell">
                                <Badge variant="secondary">{job.application_count}</Badge>
                              </TableCell>
                              <TableCell className="hidden py-2 text-center lg:table-cell">
                                {job.hired_count > 0 ? (
                                  <Badge
                                    variant="default"
                                    className="bg-green-600 hover:bg-green-700"
                                  >
                                    {job.hired_count}
                                  </Badge>
                                ) : (
                                  <span className="text-xs text-muted-foreground">0</span>
                                )}
                              </TableCell>
                              <TableCell className="hidden py-2 text-center lg:table-cell">
                                {job.notified_email_count > 0 ? (
                                  <Badge
                                    variant="secondary"
                                    className="bg-blue-100 text-blue-800 hover:bg-blue-200 dark:bg-blue-900 dark:text-blue-200"
                                    title={
                                      job.closure_email_count > 0
                                        ? `${job.notified_email_count} notified by email · ${job.closure_email_count} closure email(s) sent`
                                        : `${job.notified_email_count} freelancer(s) notified by email`
                                    }
                                  >
                                    ✉ {job.notified_email_count} notified
                                  </Badge>
                                ) : job.closure_email_count > 0 ? (
                                  <Badge
                                    variant="secondary"
                                    className="bg-blue-100 text-blue-800 hover:bg-blue-200 dark:bg-blue-900 dark:text-blue-200"
                                    title={`${job.closure_email_count} closure email(s) sent to unsuccessful applicants`}
                                  >
                                    ✉ {job.closure_email_count} notified
                                  </Badge>
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
                              </TableCell>
                              <TableCell className="hidden py-2 text-xs sm:table-cell">
                                {job.event_date || "-"}
                                {job.end_date ? ` - ${job.end_date}` : ""}
                              </TableCell>
                              <TableCell
                                className="hidden max-w-[150px] truncate py-2 text-xs lg:table-cell"
                                title={job.recruiter_name || job.recruiter_email || "External"}
                              >
                                {job.recruiter_name || job.recruiter_email || "External"}
                              </TableCell>
                              <TableCell className="hidden py-2 text-xs lg:table-cell">
                                {new Date(job.created_at).toLocaleDateString("en-GB")}
                              </TableCell>
                              <TableCell className="py-2" onClick={(e) => e.stopPropagation()}>
                                {job.status === "active" && (
                                  <div className="flex items-center gap-1">
                                    <ShareJobButton job={job as any} size="sm" variant="ghost" />
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      data-help="action.job.notify"
                                      className="h-7 border-orange-300 px-2 text-xs text-orange-600 hover:bg-orange-50 hover:text-orange-700 dark:border-orange-700 dark:text-orange-400 dark:hover:bg-orange-950"
                                      onClick={() => openNotifyDialog(job)}
                                    >
                                      <Mail className="mr-1 h-3 w-3" />
                                      Notify
                                    </Button>
                                  </div>
                                )}
                              </TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell colSpan={10} className="h-24 text-center">
                              No jobs found.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  {(jobsData?.totalPages || 1) > 1 && (
                    <Pagination>
                      <PaginationContent>
                        <PaginationItem>
                          <PaginationPrevious
                            onClick={() => setJobCurrentPage((prev) => Math.max(prev - 1, 1))}
                            className={
                              jobCurrentPage === 1
                                ? "pointer-events-none opacity-50"
                                : "cursor-pointer"
                            }
                          />
                        </PaginationItem>
                        {Array.from({ length: jobsData?.totalPages || 1 }, (_, i) => i + 1).map(
                          (page) => (
                            <PaginationItem key={page}>
                              <PaginationLink
                                onClick={() => setJobCurrentPage(page)}
                                isActive={jobCurrentPage === page}
                                className="cursor-pointer"
                              >
                                {page}
                              </PaginationLink>
                            </PaginationItem>
                          )
                        )}
                        <PaginationItem>
                          <PaginationNext
                            onClick={() =>
                              setJobCurrentPage((prev) =>
                                Math.min(prev + 1, jobsData?.totalPages || 1)
                              )
                            }
                            className={
                              jobCurrentPage === (jobsData?.totalPages || 1)
                                ? "pointer-events-none opacity-50"
                                : "cursor-pointer"
                            }
                          />
                        </PaginationItem>
                      </PaginationContent>
                    </Pagination>
                  )}

                  <Dialog
                    open={selectedJobId !== null}
                    onOpenChange={(open) => {
                      if (!open) setSelectedJobId(null);
                    }}
                  >
                    <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle className="text-xl">
                          {jobDetailLoading
                            ? "Loading..."
                            : jobDetailData?.job?.title || "Job Details"}
                        </DialogTitle>
                      </DialogHeader>
                      {jobDetailLoading ? (
                        <div className="flex items-center justify-center py-8">
                          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary"></div>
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
                              <Badge
                                variant={
                                  jobDetailData.job.status === "active"
                                    ? "default"
                                    : jobDetailData.job.status === "paused"
                                      ? "secondary"
                                      : jobDetailData.job.status === "closed"
                                        ? "destructive"
                                        : "outline"
                                }
                                className={
                                  jobDetailData.job.status === "active"
                                    ? "bg-green-600 hover:bg-green-700"
                                    : ""
                                }
                              >
                                {jobDetailData.job.status}
                              </Badge>
                            </div>
                            <div>
                              <p className="text-sm text-muted-foreground">Event Date</p>
                              <p className="font-medium">
                                {jobDetailData.job.event_date || "Not set"}
                                {jobDetailData.job.end_date
                                  ? ` - ${jobDetailData.job.end_date}`
                                  : ""}
                              </p>
                            </div>
                            {jobDetailData.job.start_time && (
                              <div>
                                <p className="text-sm text-muted-foreground">Time</p>
                                <p className="font-medium">
                                  {jobDetailData.job.start_time}
                                  {jobDetailData.job.end_time
                                    ? ` - ${jobDetailData.job.end_time}`
                                    : ""}
                                </p>
                              </div>
                            )}
                            {jobDetailData.job.duration_type === "days" &&
                              jobDetailData.job.days && (
                                <div>
                                  <p className="text-sm text-muted-foreground">Duration</p>
                                  <p className="font-medium">{jobDetailData.job.days} days</p>
                                </div>
                              )}
                            {jobDetailData.job.duration_type === "hours" &&
                              jobDetailData.job.hours && (
                                <div>
                                  <p className="text-sm text-muted-foreground">Duration</p>
                                  <p className="font-medium">{jobDetailData.job.hours} hours</p>
                                </div>
                              )}
                            <div>
                              <p className="text-sm text-muted-foreground">Posted By</p>
                              <p className="font-medium">
                                {jobDetailData.job.recruiter_name || "External"}
                              </p>
                              {jobDetailData.job.recruiter_email && (
                                <p className="text-xs text-muted-foreground">
                                  {jobDetailData.job.recruiter_id ? (
                                    <a
                                      href={`/profile/${jobDetailData.job.recruiter_id}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-primary hover:underline"
                                    >
                                      {jobDetailData.job.recruiter_email}
                                    </a>
                                  ) : (
                                    jobDetailData.job.recruiter_email
                                  )}
                                </p>
                              )}
                            </div>
                            <div>
                              <p className="text-sm text-muted-foreground">Created</p>
                              <p className="font-medium">
                                {new Date(jobDetailData.job.created_at).toLocaleDateString("en-GB")}
                              </p>
                            </div>
                            {jobDetailData.job.external_source && (
                              <div>
                                <p className="text-sm text-muted-foreground">Source</p>
                                <p className="font-medium capitalize">
                                  {jobDetailData.job.external_source}
                                </p>
                                {jobDetailData.job.external_url && (
                                  <a
                                    href={jobDetailData.job.external_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-blue-600 hover:underline"
                                  >
                                    View original listing
                                  </a>
                                )}
                              </div>
                            )}
                          </div>

                          <div>
                            <p className="mb-1 text-sm text-muted-foreground">Description</p>
                            <p className="whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-sm">
                              {jobDetailData.job.description}
                            </p>
                          </div>

                          {jobDetailData.job.status === "active" &&
                            !jobDetailData.job.external_source && (
                              <div className="flex items-center gap-3 rounded-md border border-orange-200 bg-orange-50 p-3 dark:border-orange-800 dark:bg-orange-950/20">
                                <div className="flex-1">
                                  <p className="text-sm font-medium">Job Alert Emails</p>
                                  <p className="text-xs text-muted-foreground">
                                    Send this job to all freelancers whose alert preferences match
                                    it.
                                  </p>
                                </div>
                                <Button
                                  size="sm"
                                  onClick={() => openNotifyDialog(jobDetailData.job)}
                                  disabled={sendAlertsMutation.isPending}
                                  className="bg-gradient-primary hover:bg-primary-hover shrink-0 text-white"
                                >
                                  Send Alerts
                                </Button>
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
                                          <p className="text-sm font-medium">
                                            {app.freelancer_name}
                                          </p>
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
                                                : app.status === "rejected"
                                                  ? "destructive"
                                                  : "secondary"
                                            }
                                            className={
                                              app.status === "hired"
                                                ? "bg-green-600 hover:bg-green-700"
                                                : ""
                                            }
                                          >
                                            {app.status === "rejected"
                                              ? "Declined"
                                              : app.status.charAt(0).toUpperCase() +
                                                app.status.slice(1)}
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
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Users Management Tab */}
        <TabsContent value="users" className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-4">
                <CardTitle>
                  User Management {usersData?.total ? `(${usersData.total})` : ""}
                </CardTitle>
                <Dialog
                  open={bulkMsgOpen}
                  onOpenChange={(open) => {
                    setBulkMsgOpen(open);
                    if (!open) {
                      setBulkMsgText("");
                      setBulkMsgSubject("");
                      setBulkMsgMode("filtered");
                      setBulkMsgPickerSearch("");
                      setBulkMsgSelectedUsers([]);
                      setBcCategory("");
                      setBcRole("all");
                      setBcCountry("all");
                      setBcLastActive("all");
                      setBcConfirming(false);
                      setBcAudience(null);
                    }
                  }}
                >
                  <DialogTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex shrink-0 items-center gap-2"
                    >
                      <MessageSquare className="h-4 w-4" />
                      New announcement
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>New announcement</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 pt-2">
                      {/* Communication type — required, no default */}
                      <div className="space-y-2">
                        <span className="block text-sm font-medium text-foreground">
                          Message type <span className="text-red-500">*</span>
                        </span>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => setBcCategory("announcement")}
                            className={cn(
                              "rounded-md border p-3 text-left text-sm transition-colors",
                              bcCategory === "announcement"
                                ? "border-primary bg-primary/5 ring-1 ring-primary"
                                : "hover:bg-muted"
                            )}
                          >
                            <p className="font-medium">Announcement</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              Features, news, tips. Email only. Anyone who&rsquo;s turned off
                              platform updates won&rsquo;t receive it at all.
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => setBcCategory("service")}
                            className={cn(
                              "rounded-md border p-3 text-left text-sm transition-colors",
                              bcCategory === "service"
                                ? "border-primary bg-primary/5 ring-1 ring-primary"
                                : "hover:bg-muted"
                            )}
                          >
                            <p className="font-medium">Service or legal</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              Terms, security, outages, data changes. Email + in-app. Everyone
                              receives it, including opted-out users.
                            </p>
                          </button>
                        </div>
                        <p className="text-xs text-amber-700 dark:text-amber-500">
                          A message that mixes the two is an announcement — a feature plug inside a
                          terms email makes the whole email marketing.
                        </p>
                      </div>

                      {/* Mode toggle */}
                      <div className="flex overflow-hidden rounded-md border text-sm">
                        <button
                          type="button"
                          className={cn(
                            "flex-1 px-3 py-2 transition-colors",
                            bulkMsgMode === "filtered"
                              ? "bg-primary font-medium text-primary-foreground"
                              : "bg-background text-muted-foreground hover:bg-muted"
                          )}
                          onClick={() => setBulkMsgMode("filtered")}
                        >
                          All Filtered Users
                        </button>
                        <button
                          type="button"
                          className={cn(
                            "flex-1 border-l px-3 py-2 transition-colors",
                            bulkMsgMode === "specific"
                              ? "bg-primary font-medium text-primary-foreground"
                              : "bg-background text-muted-foreground hover:bg-muted"
                          )}
                          onClick={() => setBulkMsgMode("specific")}
                        >
                          Select Specific Users
                        </button>
                      </div>

                      {bulkMsgMode === "filtered" ? (
                        <div className="space-y-3 rounded-md border bg-muted/40 p-3 text-sm">
                          <p className="font-medium text-muted-foreground">Audience</p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <div className="space-y-1">
                              <span className="block text-xs text-muted-foreground">Type</span>
                              <Select value={bcRole} onValueChange={setBcRole}>
                                <SelectTrigger className="h-8 text-sm">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="all">Everyone</SelectItem>
                                  <SelectItem value="freelancer">Freelancers</SelectItem>
                                  <SelectItem value="recruiter">Employers</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-1">
                              <span className="block text-xs text-muted-foreground">
                                Country contains
                              </span>
                              <Input
                                value={bcCountry === "all" ? "" : bcCountry}
                                placeholder="e.g. United Kingdom (blank = all)"
                                onChange={(e) => setBcCountry(e.target.value.trim() || "all")}
                                className="h-8 text-sm"
                              />
                            </div>
                            <div className="space-y-1">
                              <span className="block text-xs text-muted-foreground">
                                Last active
                              </span>
                              <Select value={bcLastActive} onValueChange={setBcLastActive}>
                                <SelectTrigger className="h-8 text-sm">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="all">Any time</SelectItem>
                                  <SelectItem value="3">Last 3 months</SelectItem>
                                  <SelectItem value="6">Last 6 months</SelectItem>
                                  <SelectItem value="12">Last 12 months</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          {(statusFilter !== "all" ||
                            profileStatusFilter !== "all" ||
                            searchTerm) && (
                            <div className="flex flex-wrap gap-2">
                              {statusFilter !== "all" && (
                                <Badge variant="secondary">Status: {statusFilter}</Badge>
                              )}
                              {profileStatusFilter !== "all" && (
                                <Badge variant="secondary">
                                  Profile: {profileStatusFilter.replace("_", " ")}
                                </Badge>
                              )}
                              {searchTerm && (
                                <Badge variant="secondary">Search: &quot;{searchTerm}&quot;</Badge>
                              )}
                            </div>
                          )}
                          <p className="text-xs text-muted-foreground">
                            Status, profile and search come from the Users table filters above; demo
                            accounts and unverified addresses are always excluded.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {/* Selected users chips */}
                          {bulkMsgSelectedUsers.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 rounded-md border bg-muted/40 p-2">
                              {bulkMsgSelectedUsers.map((u) => {
                                const name =
                                  [u.first_name, u.last_name].filter(Boolean).join(" ") || u.email;
                                return (
                                  <span
                                    key={u.id}
                                    className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary"
                                  >
                                    {name}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setBulkMsgSelectedUsers((prev) =>
                                          prev.filter((s) => s.id !== u.id)
                                        )
                                      }
                                      className="rounded-full p-0.5 hover:bg-primary/20"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {/* Search input */}
                          <div className="relative">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                            <Input
                              placeholder="Search users by name or email..."
                              value={bulkMsgPickerSearch}
                              onChange={(e) => setBulkMsgPickerSearch(e.target.value)}
                              className="h-8 pl-8 text-sm"
                            />
                          </div>

                          {/* User list */}
                          <div className="max-h-44 overflow-y-auto rounded-md border">
                            {bulkMsgPickerLoading ? (
                              <div className="flex justify-center py-4">
                                <div className="h-5 w-5 animate-spin rounded-full border-b-2 border-primary" />
                              </div>
                            ) : (bulkMsgPickerData?.users ?? []).filter((u) => u.role !== "admin")
                                .length === 0 ? (
                              <p className="py-4 text-center text-sm text-muted-foreground">
                                No users found
                              </p>
                            ) : (
                              (bulkMsgPickerData?.users ?? [])
                                .filter((u) => u.role !== "admin")
                                .map((u) => {
                                  const name =
                                    [u.first_name, u.last_name].filter(Boolean).join(" ") ||
                                    u.email;
                                  const isSelected = bulkMsgSelectedUsers.some(
                                    (s) => s.id === u.id
                                  );
                                  return (
                                    <button
                                      key={u.id}
                                      type="button"
                                      onClick={() =>
                                        setBulkMsgSelectedUsers((prev) =>
                                          isSelected
                                            ? prev.filter((s) => s.id !== u.id)
                                            : [...prev, u]
                                        )
                                      }
                                      className={cn(
                                        "flex w-full items-center justify-between border-b px-3 py-2 text-left text-sm transition-colors last:border-b-0 hover:bg-muted",
                                        isSelected && "bg-primary/5"
                                      )}
                                    >
                                      <div className="min-w-0">
                                        <p className="truncate font-medium">{name}</p>
                                        <p className="truncate text-xs text-muted-foreground">
                                          {u.email}
                                        </p>
                                      </div>
                                      <div className="ml-2 flex shrink-0 items-center gap-2">
                                        <Badge variant="outline" className="text-xs capitalize">
                                          {u.role === "recruiter" ? "employer" : u.role}
                                        </Badge>
                                        {isSelected && <Check className="h-4 w-4 text-primary" />}
                                      </div>
                                    </button>
                                  );
                                })
                            )}
                          </div>

                          {bulkMsgSelectedUsers.length === 0 && (
                            <p className="text-xs text-muted-foreground">
                              Select at least one user from the list above.
                            </p>
                          )}
                          {bulkMsgSelectedUsers.length > 0 && (
                            <p className="text-xs text-muted-foreground">
                              <span className="font-semibold text-foreground">
                                {bulkMsgSelectedUsers.length}
                              </span>{" "}
                              user{bulkMsgSelectedUsers.length !== 1 ? "s" : ""} selected.
                            </p>
                          )}
                        </div>
                      )}

                      {/* Live recipient breakdown — same resolver the send uses */}
                      {bcCategory && (
                        <div className="rounded-md border p-3 text-sm">
                          {bcAudienceLoading && !bcAudience ? (
                            <p className="text-muted-foreground">Calculating recipients…</p>
                          ) : bcAudience ? (
                            <div className="space-y-1">
                              {(
                                [
                                  {
                                    label: "Matching your filters",
                                    value: bcAudience.matching,
                                    kind: "head",
                                  },
                                  {
                                    label: "less demo accounts",
                                    value: -bcAudience.demo,
                                    kind: "sub",
                                  },
                                  {
                                    label: "less unverified addresses",
                                    value: -bcAudience.unverified,
                                    kind: "sub",
                                  },
                                  {
                                    label: "less suppressed (bounced/spam)",
                                    value: -bcAudience.suppressed,
                                    kind: "sub",
                                  },
                                  ...(bcCategory === "announcement"
                                    ? [
                                        {
                                          label: "less opted out of announcements",
                                          value: -bcAudience.optedOut,
                                          kind: "sub",
                                        },
                                      ]
                                    : []),
                                  {
                                    label: "Will receive the email",
                                    value: bcAudience.willReceiveEmail,
                                    kind: "total",
                                  },
                                  ...(bcCategory === "service"
                                    ? [
                                        {
                                          label: "Will receive the in-app message",
                                          value: bcAudience.willReceiveInApp,
                                          kind: "total",
                                        },
                                      ]
                                    : []),
                                ] as Array<{ label: string; value: number; kind: string }>
                              ).map((r, i) => (
                                <div
                                  key={i}
                                  className={cn(
                                    "flex items-center justify-between",
                                    r.kind === "sub" && "text-muted-foreground",
                                    r.kind === "total" && "border-t pt-1 font-semibold"
                                  )}
                                >
                                  <span>{r.label}</span>
                                  <span className="tabular-nums">{r.value}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-muted-foreground">No recipients.</p>
                          )}
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="text-sm font-medium text-foreground">
                          Email subject{" "}
                          <span className="font-normal text-muted-foreground">(optional)</span>
                        </label>
                        <Input
                          placeholder={`New message from EventLink`}
                          value={bulkMsgSubject}
                          onChange={(e) => setBulkMsgSubject(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">
                          Leave blank to use the default subject line.
                        </p>
                      </div>
                      <Textarea
                        placeholder="Write your message here..."
                        className="min-h-[120px] resize-none"
                        value={bulkMsgText}
                        onChange={(e) => setBulkMsgText(e.target.value)}
                      />
                      <div className="space-y-2 pt-1">
                        {bcConfirming ? (
                          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/30">
                            <p className="font-medium">
                              Send{" "}
                              {bcCategory === "service"
                                ? "this service/legal message"
                                : "this announcement"}{" "}
                              to {bcAudience?.willReceiveEmail ?? "…"} recipient
                              {(bcAudience?.willReceiveEmail ?? 0) !== 1 ? "s" : ""} by email
                              {bcCategory === "service" && (bcAudience?.willReceiveInApp ?? 0) > 0
                                ? `, and ${bcAudience?.willReceiveInApp} in the app`
                                : ""}
                              ? This can&rsquo;t be undone.
                            </p>
                            <div className="mt-2 flex justify-end gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setBcConfirming(false)}
                              >
                                Back
                              </Button>
                              <Button
                                size="sm"
                                disabled={bulkMessageMutation.isPending || !bcCategory}
                                onClick={() => {
                                  if (!bcCategory) return;
                                  bulkMessageMutation.mutate({
                                    message: bulkMsgText,
                                    emailSubject: bulkMsgSubject.trim() || undefined,
                                    category: bcCategory,
                                    ...broadcastRequestBody(),
                                  });
                                }}
                              >
                                {bulkMessageMutation.isPending ? "Sending…" : "Confirm send"}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={bcTesting || bulkMsgText.trim().length === 0}
                              onClick={sendBroadcastTest}
                            >
                              {bcTesting ? "Sending…" : "Send test to me"}
                            </Button>
                            <div className="flex gap-2">
                              <Button variant="outline" onClick={() => setBulkMsgOpen(false)}>
                                Cancel
                              </Button>
                              <Button
                                disabled={
                                  !bcCategory ||
                                  bulkMsgText.trim().length === 0 ||
                                  (bulkMsgMode === "specific" && bulkMsgSelectedUsers.length === 0)
                                }
                                onClick={() => setBcConfirming(true)}
                              >
                                Review &amp; send
                              </Button>
                            </div>
                          </div>
                        )}
                        {!bcCategory && (
                          <p className="text-right text-xs text-muted-foreground">
                            Choose a message type to continue.
                          </p>
                        )}
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>
            <CardContent>
              {usersLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary"></div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col gap-4">
                    <div className="w-full md:max-w-sm">
                      <Input
                        placeholder="Search by name or email..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2 min-[450px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                      <Select value={roleFilter} onValueChange={setRoleFilter}>
                        <SelectTrigger className="h-9 w-full text-xs sm:text-sm">
                          <SelectValue placeholder="Filter by role" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Roles</SelectItem>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="freelancer">Freelancer</SelectItem>
                          <SelectItem value="recruiter">Employer</SelectItem>
                        </SelectContent>
                      </Select>

                      <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="h-9 w-full text-xs sm:text-sm">
                          <SelectValue placeholder="Filter by status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Statuses</SelectItem>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="deactivated">Deactivated</SelectItem>
                        </SelectContent>
                      </Select>

                      <Select value={profileStatusFilter} onValueChange={setProfileStatusFilter}>
                        <SelectTrigger className="h-9 w-full text-xs sm:text-sm">
                          <SelectValue placeholder="Profile status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Profiles</SelectItem>
                          <SelectItem value="no_profile">No Profile</SelectItem>
                          <SelectItem value="incomplete">Incomplete</SelectItem>
                          <SelectItem value="complete">Complete</SelectItem>
                        </SelectContent>
                      </Select>

                      <CountrySelect
                        value={userCountryFilter}
                        onChange={(v) => setUserCountryFilter(v)}
                        placeholder="All countries"
                        className="h-9 w-full text-xs sm:text-sm"
                      />

                      <Select value={sortBy} onValueChange={setSortBy}>
                        <SelectTrigger className="h-9 w-full text-xs sm:text-sm">
                          <SelectValue placeholder="Sort by" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="created_at">Joined Date</SelectItem>
                          <SelectItem value="email">Email</SelectItem>
                          <SelectItem value="first_name">First Name</SelectItem>
                          <SelectItem value="last_name">Last Name</SelectItem>
                          <SelectItem value="role">Role</SelectItem>
                          <SelectItem value="status">Status</SelectItem>
                        </SelectContent>
                      </Select>

                      <Select
                        value={sortOrder}
                        onValueChange={(v) => setSortOrder(v as "asc" | "desc")}
                      >
                        <SelectTrigger className="h-9 w-full text-xs sm:text-sm">
                          <SelectValue placeholder="Order" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="desc">Newest</SelectItem>
                          <SelectItem value="asc">Oldest</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Profile</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Joined</TableHead>
                          <TableHead>Last Login</TableHead>
                          <TableHead>Country</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paginatedUsers.length > 0 ? (
                          paginatedUsers.map((rowUser: User) => (
                            <TableRow key={rowUser.id} className="h-10">
                              <TableCell className="py-2 font-medium">
                                {rowUser.first_name || rowUser.last_name
                                  ? `${rowUser.first_name || ""} ${rowUser.last_name || ""}`.trim()
                                  : "N/A"}
                              </TableCell>
                              <TableCell className="py-2">
                                {rowUser.role === "recruiter" ? (
                                  <button
                                    className="text-left text-primary hover:underline"
                                    onClick={() => {
                                      setSelectedTeamId(rowUser.id);
                                      setActiveTab("teams");
                                      window.history.replaceState(null, "", "#teams");
                                    }}
                                    title="View company/team"
                                  >
                                    {rowUser.email}
                                  </button>
                                ) : rowUser.role !== "admin" ? (
                                  <a
                                    href={`/profile/${rowUser.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-primary hover:underline"
                                  >
                                    {rowUser.email}
                                  </a>
                                ) : (
                                  rowUser.email
                                )}
                              </TableCell>
                              <TableCell className="py-2">
                                <Badge variant={rowUser.role === "admin" ? "default" : "outline"}>
                                  {rowUser.role === "recruiter" ? "employer" : rowUser.role}
                                </Badge>
                              </TableCell>
                              <TableCell className="py-2">
                                {rowUser.role === "freelancer" ? (
                                  rowUser.profile_status === "complete" ? (
                                    <Badge
                                      variant="default"
                                      className="bg-green-600 hover:bg-green-700"
                                    >
                                      Complete
                                    </Badge>
                                  ) : rowUser.profile_status === "incomplete" ? (
                                    <Badge
                                      variant="secondary"
                                      className="bg-yellow-100 text-yellow-800 hover:bg-yellow-200"
                                    >
                                      Incomplete
                                    </Badge>
                                  ) : (
                                    <Badge variant="destructive">No Profile</Badge>
                                  )
                                ) : (
                                  <span className="text-xs text-muted-foreground">-</span>
                                )}
                              </TableCell>
                              <TableCell className="py-2">
                                {rowUser.status === "active" ? (
                                  <div className="flex items-center gap-1 text-green-600">
                                    <UserCheck className="h-4 w-4" />
                                    <span className="text-xs capitalize">{rowUser.status}</span>
                                  </div>
                                ) : rowUser.status === "pending" ? (
                                  <div className="flex items-center gap-1 text-yellow-600">
                                    <AlertCircle className="h-4 w-4" />
                                    <span className="text-xs capitalize">{rowUser.status}</span>
                                  </div>
                                ) : (
                                  <span className="text-xs capitalize text-muted-foreground">
                                    {rowUser.status}
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className="py-2">
                                {new Date(rowUser.created_at).toLocaleDateString("en-GB")}
                              </TableCell>
                              <TableCell className="py-2">
                                {rowUser.last_login_at
                                  ? new Date(rowUser.last_login_at).toLocaleString("en-GB", {
                                      year: "numeric",
                                      month: "numeric",
                                      day: "numeric",
                                      hour: "numeric",
                                      minute: "2-digit",
                                    })
                                  : "Never"}
                              </TableCell>
                              <TableCell className="py-2">
                                {rowUser.profile_country ? (
                                  <span className="text-xs">{rowUser.profile_country}</span>
                                ) : (
                                  <span className="text-xs text-muted-foreground">-</span>
                                )}
                              </TableCell>
                              <TableCell className="py-2 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  {rowUser.status === "active" ? (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 bg-red-100 px-2 text-red-700 hover:bg-red-200 hover:text-red-800 disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-50"
                                      onClick={() =>
                                        updateStatusMutation.mutate({
                                          userId: rowUser.id,
                                          status: "deactivated",
                                        })
                                      }
                                      disabled={
                                        updateStatusMutation.isPending || rowUser.id === user?.id
                                      }
                                      title={
                                        rowUser.id === user?.id
                                          ? "You cannot deactivate your own account"
                                          : "Deactivate user"
                                      }
                                    >
                                      Deactivate
                                    </Button>
                                  ) : (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 bg-green-100 px-2 text-green-700 hover:bg-green-200 hover:text-green-800"
                                      onClick={() =>
                                        updateStatusMutation.mutate({
                                          userId: rowUser.id,
                                          status: "active",
                                        })
                                      }
                                      disabled={updateStatusMutation.isPending}
                                    >
                                      Activate
                                    </Button>
                                  )}
                                  {rowUser.status !== "active" && rowUser.id !== user?.id && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 w-8 p-0 text-red-500 hover:bg-red-50 hover:text-red-700"
                                      onClick={() => setUserToDelete(rowUser)}
                                      title="Erase account now"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell colSpan={6} className="h-24 text-center">
                              No users found.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  {totalPages > 1 && (
                    <Pagination>
                      <PaginationContent>
                        <PaginationItem>
                          <PaginationPrevious
                            onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                            className={
                              currentPage === 1
                                ? "pointer-events-none opacity-50"
                                : "cursor-pointer"
                            }
                          />
                        </PaginationItem>
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                          <PaginationItem key={page}>
                            <PaginationLink
                              onClick={() => setCurrentPage(page)}
                              isActive={currentPage === page}
                              className="cursor-pointer"
                            >
                              {page}
                            </PaginationLink>
                          </PaginationItem>
                        ))}
                        <PaginationItem>
                          <PaginationNext
                            onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                            className={
                              currentPage === totalPages
                                ? "pointer-events-none opacity-50"
                                : "cursor-pointer"
                            }
                          />
                        </PaginationItem>
                      </PaginationContent>
                    </Pagination>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Teams / Companies Tab */}
        <TabsContent value="teams" className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Building2 className="h-5 w-5" />
                    {selectedTeamId && teamDetailData ? (
                      <span>
                        {teamDetailData.company.company_name || teamDetailData.company.owner_email}
                      </span>
                    ) : (
                      <span>Employer Companies</span>
                    )}
                  </CardTitle>
                  {!selectedTeamId && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      All recruiter accounts and their team structure
                    </p>
                  )}
                </div>
                {selectedTeamId ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedTeamId(null)}
                    className="flex items-center gap-1 self-start"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Back to Companies
                  </Button>
                ) : (
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                    <div className="relative w-full sm:w-72">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search companies, emails..."
                        value={teamsSearch}
                        onChange={(e) => {
                          setTeamsSearch(e.target.value);
                          setTeamsPage(1);
                        }}
                        className="pl-8"
                      />
                    </div>
                    <Select
                      value={teamsSort}
                      onValueChange={(value) => {
                        setTeamsSort(value);
                        setTeamsPage(1);
                      }}
                    >
                      <SelectTrigger className="w-full sm:w-[160px]">
                        <SelectValue placeholder="Sort by" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="newest">Newest first</SelectItem>
                        <SelectItem value="oldest">Oldest first</SelectItem>
                        <SelectItem value="company">Company A–Z</SelectItem>
                        <SelectItem value="email">Owner email A–Z</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {/* Team Detail View */}
              {selectedTeamId ? (
                teamDetailLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  </div>
                ) : teamDetailData ? (
                  <div className="space-y-6">
                    {/* Overview Stats */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[
                        { label: "Team Members", value: teamDetailData.company.member_count },
                        {
                          label: "Pending Invites",
                          value: teamDetailData.company.pending_invitations,
                        },
                        { label: "Active Jobs", value: teamDetailData.company.active_jobs },
                        { label: "Total Hired", value: teamDetailData.company.total_hired },
                      ].map((s) => (
                        <div
                          key={s.label}
                          className="rounded-lg border bg-muted/30 p-3 text-center"
                        >
                          <div className="text-2xl font-bold">{s.value}</div>
                          <div className="text-xs text-muted-foreground">{s.label}</div>
                        </div>
                      ))}
                    </div>

                    {/* Company Info */}
                    <div className="rounded-lg border p-4 text-sm">
                      <h3 className="mb-3 font-semibold">Company Info</h3>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <span className="text-muted-foreground">Owner:</span>{" "}
                          <a
                            href={`/profile/${teamDetailData.company.company_user_id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline"
                          >
                            {teamDetailData.company.owner_first_name &&
                            teamDetailData.company.owner_last_name
                              ? `${teamDetailData.company.owner_first_name} ${teamDetailData.company.owner_last_name}`
                              : teamDetailData.company.owner_email}
                          </a>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Email:</span>{" "}
                          {teamDetailData.company.owner_email}
                        </div>
                        {teamDetailData.company.location && (
                          <div>
                            <span className="text-muted-foreground">Location:</span>{" "}
                            {teamDetailData.company.location}
                          </div>
                        )}
                        {teamDetailData.company.company_type && (
                          <div>
                            <span className="text-muted-foreground">Type:</span>{" "}
                            {teamDetailData.company.company_type}
                          </div>
                        )}
                        {teamDetailData.company.website_url && (
                          <div>
                            <span className="text-muted-foreground">Website:</span>{" "}
                            <a
                              href={teamDetailData.company.website_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline"
                            >
                              {teamDetailData.company.website_url}
                            </a>
                          </div>
                        )}
                        <div>
                          <span className="text-muted-foreground">Joined:</span>{" "}
                          {new Date(teamDetailData.company.created_at).toLocaleDateString("en-GB")}
                        </div>
                        <div>
                          <span className="text-muted-foreground">Active / Closed Jobs:</span>{" "}
                          {teamDetailData.company.active_jobs} /{" "}
                          {teamDetailData.company.closed_jobs}
                        </div>
                      </div>
                    </div>

                    {/* Team Members */}
                    <div>
                      <h3 className="mb-3 font-semibold">
                        Team Members{" "}
                        <span className="text-sm font-normal text-muted-foreground">
                          ({teamDetailData.members.length})
                        </span>
                      </h3>
                      {teamDetailData.members.length === 0 ? (
                        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                          No team members — this is a solo employer account.
                        </p>
                      ) : (
                        <div className="rounded-md border">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Name / Email</TableHead>
                                <TableHead>Role</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Joined</TableHead>
                                <TableHead>Jobs Posted</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {teamDetailData.members.map((m) => (
                                <TableRow key={m.id}>
                                  <TableCell className="py-2">
                                    <div className="font-medium">{m.name}</div>
                                    <div className="text-xs text-muted-foreground">
                                      {m.user_id ? (
                                        <a
                                          href={`/profile/${m.user_id}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-primary hover:underline"
                                        >
                                          {m.email}
                                        </a>
                                      ) : (
                                        m.email
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell className="py-2">
                                    <Badge variant="outline" className="capitalize">
                                      {m.role}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="py-2">
                                    {m.invite_accepted ? (
                                      <Badge className="bg-green-600 text-xs hover:bg-green-700">
                                        Accepted
                                      </Badge>
                                    ) : (
                                      <Badge variant="secondary" className="text-xs">
                                        Pending
                                      </Badge>
                                    )}
                                    {m.account_status && (
                                      <span className="ml-1 text-xs capitalize text-muted-foreground">
                                        · {m.account_status}
                                      </span>
                                    )}
                                  </TableCell>
                                  <TableCell className="py-2 text-sm">
                                    {m.joined_at
                                      ? new Date(m.joined_at).toLocaleDateString("en-GB")
                                      : "—"}
                                  </TableCell>
                                  <TableCell className="py-2 text-sm">{m.jobs_posted}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </div>

                    {/* Admin: add an existing employer account to this team */}
                    <div className="rounded-lg border border-dashed bg-muted/30 p-4">
                      <h3 className="mb-1 font-semibold">Add an employer to this team</h3>
                      <p className="mb-3 text-sm text-muted-foreground">
                        Link another employer account to this company — useful when someone signed
                        up separately and created a duplicate company instead of joining the team.
                      </p>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <Input
                          placeholder="Search employers by name or email..."
                          value={addMemberSearch}
                          onChange={(e) => {
                            setAddMemberSearch(e.target.value);
                            setAddMemberUserId(null);
                          }}
                          className="sm:flex-1"
                        />
                        <Select
                          value={addMemberRole}
                          onValueChange={(v) => setAddMemberRole(v as "manager" | "admin")}
                        >
                          <SelectTrigger className="w-full sm:w-[150px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="manager">Manager</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {addMemberSearch.trim() && (
                        <div className="mt-2 max-h-56 overflow-y-auto rounded-md border bg-background">
                          {addMemberPickerLoading ? (
                            <p className="p-3 text-sm text-muted-foreground">Searching…</p>
                          ) : (
                            (() => {
                              const excluded = new Set<number>([
                                teamDetailData.company.company_user_id,
                                ...teamDetailData.members
                                  .map((m) => m.user_id)
                                  .filter((x): x is number => x != null),
                              ]);
                              const candidates = (addMemberPickerData?.users || []).filter(
                                (u) => !excluded.has(u.id)
                              );
                              if (candidates.length === 0) {
                                return (
                                  <p className="p-3 text-sm text-muted-foreground">
                                    No matching employers available to add.
                                  </p>
                                );
                              }
                              return candidates.map((u) => {
                                const label =
                                  [u.first_name, u.last_name].filter(Boolean).join(" ") || u.email;
                                return (
                                  <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => setAddMemberUserId(u.id)}
                                    className={cn(
                                      "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-accent",
                                      addMemberUserId === u.id && "bg-accent"
                                    )}
                                  >
                                    <span className="min-w-0">
                                      <span className="font-medium">{label}</span>
                                      <span className="ml-2 text-xs text-muted-foreground">
                                        {u.email}
                                      </span>
                                    </span>
                                    {addMemberUserId === u.id && (
                                      <Check className="h-4 w-4 shrink-0 text-primary" />
                                    )}
                                  </button>
                                );
                              });
                            })()
                          )}
                        </div>
                      )}
                      <div className="mt-3 flex justify-end">
                        <Button
                          size="sm"
                          disabled={!addMemberUserId || linkTeamMemberMutation.isPending}
                          onClick={() =>
                            addMemberUserId &&
                            linkTeamMemberMutation.mutate({
                              companyId: teamDetailData.company.company_user_id,
                              userId: addMemberUserId,
                              role: addMemberRole,
                            })
                          }
                        >
                          {linkTeamMemberMutation.isPending ? "Adding…" : "Add to team"}
                        </Button>
                      </div>
                    </div>

                    {/* Jobs */}
                    <div>
                      <h3 className="mb-3 font-semibold">
                        Jobs{" "}
                        <span className="text-sm font-normal text-muted-foreground">
                          ({teamDetailData.jobs.length})
                        </span>
                      </h3>
                      {teamDetailData.jobs.length === 0 ? (
                        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                          No jobs posted yet.
                        </p>
                      ) : (
                        <div className="rounded-md border">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Title</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Visibility</TableHead>
                                <TableHead>Posted By</TableHead>
                                <TableHead>Applications</TableHead>
                                <TableHead>Hired</TableHead>
                                <TableHead>Date</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {teamDetailData.jobs.map((j) => (
                                <TableRow key={j.id}>
                                  <TableCell className="py-2 font-medium">
                                    <button
                                      className="text-left text-primary hover:underline"
                                      onClick={() => {
                                        setSelectedJobId(j.id);
                                        setActiveTab("jobs");
                                        window.history.replaceState(null, "", "#jobs");
                                      }}
                                    >
                                      {j.title}
                                    </button>
                                  </TableCell>
                                  <TableCell className="py-2">
                                    <Badge
                                      variant={
                                        j.status === "active"
                                          ? "default"
                                          : j.status === "closed"
                                            ? "destructive"
                                            : "secondary"
                                      }
                                      className="text-xs capitalize"
                                    >
                                      {j.status}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="py-2 text-xs">
                                    {j.is_published ? (
                                      <Badge
                                        variant="outline"
                                        className="border-green-500 text-xs text-green-700"
                                      >
                                        Posted
                                      </Badge>
                                    ) : (
                                      <Badge variant="outline" className="text-xs">
                                        Private
                                      </Badge>
                                    )}
                                  </TableCell>
                                  <TableCell className="py-2 text-sm">{j.recruiter_name}</TableCell>
                                  <TableCell className="py-2 text-sm">
                                    {j.application_count}
                                  </TableCell>
                                  <TableCell className="py-2 text-sm">{j.hired_count}</TableCell>
                                  <TableCell className="py-2 text-xs">
                                    {new Date(j.created_at).toLocaleDateString("en-GB")}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Company not found.
                  </p>
                )
              ) : /* Teams List View */
              teamsLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                </div>
              ) : (
                <>
                  <div className="mb-2 text-sm text-muted-foreground">
                    {teamsData?.total ?? 0} employer account{teamsData?.total !== 1 ? "s" : ""}
                    {teamsSearch && ` matching "${teamsSearch}"`}
                  </div>
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Company</TableHead>
                          <TableHead>Owner</TableHead>
                          <TableHead>Members</TableHead>
                          <TableHead>Pending Invites</TableHead>
                          <TableHead>Active Jobs</TableHead>
                          <TableHead>Hired</TableHead>
                          <TableHead>Joined</TableHead>
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(teamsData?.teams ?? []).length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={8}
                              className="py-8 text-center text-muted-foreground"
                            >
                              {teamsSearch
                                ? "No companies match your search."
                                : "No employer accounts found."}
                            </TableCell>
                          </TableRow>
                        ) : (
                          (teamsData?.teams ?? []).map((team) => (
                            <TableRow
                              key={team.company_user_id}
                              className="cursor-pointer hover:bg-muted/50"
                              onClick={() => setSelectedTeamId(team.company_user_id)}
                            >
                              <TableCell className="py-2 font-medium">
                                {team.company_name || (
                                  <span className="italic text-muted-foreground">
                                    No company name
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className="py-2">
                                <div className="text-sm">
                                  {team.owner_first_name || team.owner_last_name
                                    ? `${team.owner_first_name ?? ""} ${team.owner_last_name ?? ""}`.trim()
                                    : "—"}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {team.owner_email}
                                </div>
                              </TableCell>
                              <TableCell className="py-2 text-center">
                                {team.member_count > 0 ? (
                                  <Badge className="bg-blue-600 text-xs hover:bg-blue-700">
                                    {team.member_count}
                                  </Badge>
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
                              </TableCell>
                              <TableCell className="py-2 text-center">
                                {team.pending_invitations > 0 ? (
                                  <Badge variant="secondary" className="text-xs">
                                    {team.pending_invitations}
                                  </Badge>
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
                              </TableCell>
                              <TableCell className="py-2 text-center text-sm">
                                {team.active_jobs}
                              </TableCell>
                              <TableCell className="py-2 text-center text-sm">
                                {team.total_hired}
                              </TableCell>
                              <TableCell className="py-2 text-xs">
                                {new Date(team.created_at).toLocaleDateString("en-GB")}
                              </TableCell>
                              <TableCell className="py-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-xs"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedTeamId(team.company_user_id);
                                  }}
                                >
                                  View
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Pagination */}
                  {(teamsData?.totalPages ?? 1) > 1 && (
                    <div className="mt-4 flex justify-center">
                      <Pagination>
                        <PaginationContent>
                          <PaginationItem>
                            <PaginationPrevious
                              onClick={() => setTeamsPage((p) => Math.max(1, p - 1))}
                              className={
                                teamsPage <= 1 ? "pointer-events-none opacity-50" : "cursor-pointer"
                              }
                            />
                          </PaginationItem>
                          {Array.from({ length: teamsData?.totalPages ?? 1 }, (_, i) => i + 1)
                            .filter(
                              (p) =>
                                p === 1 ||
                                p === (teamsData?.totalPages ?? 1) ||
                                Math.abs(p - teamsPage) <= 1
                            )
                            .map((p, i, arr) => (
                              <>
                                {i > 0 && arr[i - 1] !== p - 1 && (
                                  <PaginationItem key={`ellipsis-${p}`}>
                                    <span className="px-2">…</span>
                                  </PaginationItem>
                                )}
                                <PaginationItem key={p}>
                                  <PaginationLink
                                    isActive={p === teamsPage}
                                    onClick={() => setTeamsPage(p)}
                                    className="cursor-pointer"
                                  >
                                    {p}
                                  </PaginationLink>
                                </PaginationItem>
                              </>
                            ))}
                          <PaginationItem>
                            <PaginationNext
                              onClick={() =>
                                setTeamsPage((p) => Math.min(teamsData?.totalPages ?? 1, p + 1))
                              }
                              className={
                                teamsPage >= (teamsData?.totalPages ?? 1)
                                  ? "pointer-events-none opacity-50"
                                  : "cursor-pointer"
                              }
                            />
                          </PaginationItem>
                        </PaginationContent>
                      </Pagination>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Documents Tab */}
        <TabsContent value="documents" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                Uploaded Documents
              </CardTitle>
              <CardDescription>
                Every freelancer document on file. Add a missing expiry date so renewal reminders
                can run for that credential.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
                <Input
                  placeholder="Search by name, email, type or file…"
                  value={docsSearch}
                  onChange={(e) => setDocsSearch(e.target.value)}
                  className="lg:max-w-xs"
                />
                <SearchableSelect
                  value={docsType}
                  onChange={setDocsType}
                  options={DOCUMENT_TYPES.map((t) => ({ value: t, label: t }))}
                  pinned={[{ value: "all", label: "All types" }]}
                  placeholder="All types"
                  searchPlaceholder="Type a document type"
                  emptyLabel="No types match"
                  className="h-9 w-full lg:w-[180px]"
                  aria-label="Document type"
                />
                <Select value={docsStatus} onValueChange={setDocsStatus}>
                  <SelectTrigger className="h-9 w-full lg:w-[170px]">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="incomplete">No expiry date</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                    <SelectItem value="expiring_soon">Expiring soon</SelectItem>
                    <SelectItem value="valid">Valid</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={docsSort} onValueChange={setDocsSort}>
                  <SelectTrigger className="h-9 w-full lg:w-[200px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="expiry_asc">Expiry: soonest first</SelectItem>
                    <SelectItem value="expiry_desc">Expiry: latest first</SelectItem>
                    <SelectItem value="uploaded_desc">Recently uploaded</SelectItem>
                    <SelectItem value="name_asc">Freelancer A–Z</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {adminDocsLoading ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
              ) : (
                (() => {
                  const STATUS_CLASS: Record<CredentialStatus, string> = {
                    valid: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200",
                    expiring_soon:
                      "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
                    expired: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
                    incomplete: "bg-muted text-muted-foreground",
                  };
                  const STATUS_LABEL: Record<CredentialStatus, string> = {
                    valid: "Valid",
                    expiring_soon: "Expiring soon",
                    expired: "Expired",
                    incomplete: "No expiry date",
                  };
                  const term = docsSearch.trim().toLowerCase();
                  const rows = adminDocuments
                    .filter((d) => {
                      if (docsType !== "all" && d.document_type !== docsType) return false;
                      if (docsStatus !== "all") {
                        // Status applies to credentials only (job documents never expire).
                        const isCred =
                          DOCUMENT_TYPE_META[d.document_type as DocumentType]?.class ===
                          "credential";
                        if (!isCred) return false;
                        const st = credentialStatus({
                          document_type: d.document_type as DocumentType,
                          expiry_date: d.expiry_date,
                          expiry_source: d.expiry_source,
                        });
                        if (st !== docsStatus) return false;
                      }
                      if (term) {
                        const label =
                          d.document_type === "Other" && d.custom_type_name
                            ? d.custom_type_name
                            : d.document_type;
                        const hit = [
                          d.freelancer_name,
                          d.freelancer_email,
                          label,
                          d.original_filename,
                        ]
                          .filter(Boolean)
                          .some((s) => s.toLowerCase().includes(term));
                        if (!hit) return false;
                      }
                      return true;
                    })
                    .sort((a, b) => {
                      const ax = a.expiry_date ?? "";
                      const bx = b.expiry_date ?? "";
                      switch (docsSort) {
                        case "expiry_asc":
                          // Rows with no expiry date sort to the end.
                          if (!ax && !bx) return 0;
                          if (!ax) return 1;
                          if (!bx) return -1;
                          return ax.localeCompare(bx);
                        case "expiry_desc":
                          if (!ax && !bx) return 0;
                          if (!ax) return 1;
                          if (!bx) return -1;
                          return bx.localeCompare(ax);
                        case "uploaded_desc":
                          return (b.uploaded_at ?? "").localeCompare(a.uploaded_at ?? "");
                        case "name_asc":
                          return a.freelancer_name.localeCompare(b.freelancer_name);
                        default:
                          return 0;
                      }
                    });
                  if (rows.length === 0) {
                    return (
                      <p className="py-8 text-center text-sm text-muted-foreground">
                        No documents match.
                      </p>
                    );
                  }
                  return (
                    <div className="overflow-x-auto rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Freelancer</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>File</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Expiry date</TableHead>
                            <TableHead className="text-right">Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {rows.map((d) => {
                            const isCred =
                              DOCUMENT_TYPE_META[d.document_type as DocumentType]?.class ===
                              "credential";
                            const status = credentialStatus({
                              document_type: d.document_type as DocumentType,
                              expiry_date: d.expiry_date,
                              expiry_source: d.expiry_source,
                            });
                            const label =
                              d.document_type === "Other" && d.custom_type_name
                                ? d.custom_type_name
                                : d.document_type;
                            const edit = docDateEdits[d.id];
                            const nonExpiring = d.expiry_source === "not_applicable";
                            const editNoExpiry = edit ? !!edit.noExpiry : nonExpiring;
                            const expiryValue = edit ? edit.expiryDate : (d.expiry_date ?? "");
                            const dirty =
                              !!edit &&
                              (editNoExpiry
                                ? !nonExpiring
                                : !!edit.expiryDate && edit.expiryDate !== (d.expiry_date ?? ""));
                            return (
                              <TableRow key={d.id}>
                                <TableCell className="py-2">
                                  <a
                                    href={`/profile/${d.freelancer_id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-medium text-primary hover:underline"
                                  >
                                    {d.freelancer_name}
                                  </a>
                                  <div className="text-xs text-muted-foreground">
                                    {d.freelancer_email}
                                  </div>
                                </TableCell>
                                <TableCell className="py-2 text-sm">{label}</TableCell>
                                <TableCell className="py-2 text-xs text-muted-foreground">
                                  <span className="block max-w-[180px] truncate">
                                    {d.original_filename}
                                  </span>
                                </TableCell>
                                <TableCell className="py-2">
                                  {isCred ? (
                                    <span
                                      className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium ${STATUS_CLASS[status]}`}
                                    >
                                      {STATUS_LABEL[status]}
                                      {nonExpiring ? " · No expiry" : ""}
                                    </span>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">No expiry</span>
                                  )}
                                </TableCell>
                                <TableCell className="py-2">
                                  {isCred ? (
                                    <div className="flex flex-col gap-1">
                                      <Input
                                        type="date"
                                        className="h-8 w-[150px]"
                                        value={editNoExpiry ? "" : expiryValue}
                                        disabled={editNoExpiry}
                                        onChange={(e) =>
                                          setDocDateEdits((prev) => ({
                                            ...prev,
                                            [d.id]: {
                                              issueDate: d.issue_date ?? "",
                                              expiryDate: e.target.value,
                                              noExpiry: false,
                                            },
                                          }))
                                        }
                                      />
                                      <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                        <Checkbox
                                          checked={editNoExpiry}
                                          onCheckedChange={(v) =>
                                            setDocDateEdits((prev) => ({
                                              ...prev,
                                              [d.id]: {
                                                issueDate: d.issue_date ?? "",
                                                expiryDate:
                                                  v === true ? "" : (prev[d.id]?.expiryDate ?? ""),
                                                noExpiry: v === true,
                                              },
                                            }))
                                          }
                                          data-testid={`admin-no-expiry-${d.id}`}
                                        />
                                        No expiry
                                      </label>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">—</span>
                                  )}
                                </TableCell>
                                <TableCell className="py-2 text-right">
                                  {isCred && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={!dirty || updateDocDatesMutation.isPending}
                                      onClick={() =>
                                        updateDocDatesMutation.mutate({
                                          id: d.id,
                                          issueDate: d.issue_date ?? null,
                                          expiryDate: editNoExpiry ? "" : expiryValue,
                                          noExpiry: editNoExpiry,
                                        })
                                      }
                                    >
                                      Save
                                    </Button>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  );
                })()
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Admin Management Tab */}
        <TabsContent value="admin-management" className="space-y-6">
          {/* Current Admin Users List */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Current Admin Users
                </span>
                {adminUsers && (
                  <Badge
                    variant="secondary"
                    data-testid="text-admin-count"
                    className="shrink-0 whitespace-nowrap"
                  >
                    {adminUsers.length} {adminUsers.length === 1 ? "Admin" : "Admins"}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {adminUsersLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="h-6 w-6 animate-spin rounded-full border-b-2 border-primary"></div>
                  <span className="ml-2 text-muted-foreground">Loading admin users...</span>
                </div>
              ) : adminUsers && adminUsers.length > 0 ? (
                <div className="space-y-3">
                  {adminUsers.map((admin: User) => (
                    <div
                      key={admin.id}
                      data-testid={`card-admin-${admin.id}`}
                      className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary/10">
                          <UserCheck className="h-4 w-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <p
                            className="truncate font-medium"
                            data-testid={`text-admin-email-${admin.id}`}
                            title={admin.email}
                          >
                            {admin.email}
                          </p>
                          {(admin.first_name || admin.last_name) && (
                            <p className="truncate text-sm text-muted-foreground">
                              {admin.first_name} {admin.last_name}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <Badge variant="default" className="text-[10px] sm:text-xs">
                          Admin
                        </Badge>
                        <Badge variant="outline" className="text-[10px] sm:text-xs">
                          {admin.auth_provider || "Email"}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-muted-foreground">
                  <Users className="mx-auto mb-2 h-8 w-8 opacity-50" />
                  <p>No admin users found</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tax Rates Tab */}
        <TabsContent value="user-reports" className="space-y-6">
          <UserReportsPanel />
        </TabsContent>

        <TabsContent value="card-usage" className="space-y-6">
          <CardUsagePanel />
        </TabsContent>

        <TabsContent value="books-usage" className="space-y-6">
          <BooksUsagePanel />
        </TabsContent>

        <TabsContent value="tax-rates" className="space-y-6">
          <TaxRatesPanel />
        </TabsContent>
      </Tabs>

      {/* Confirm permanent account deletion */}
      <AlertDialog
        open={!!userToDelete}
        onOpenChange={(open) => {
          if (!open) setUserToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Erase this account now?</AlertDialogTitle>
            <AlertDialogDescription>
              Everything that belongs to{" "}
              <strong>
                {userToDelete?.first_name} {userToDelete?.last_name || userToDelete?.email}
              </strong>{" "}
              is deleted straight away: profile, Books, documents and uploaded files. Records shared
              with other people (bookings, ratings they gave, message threads) stay, shown as
              &ldquo;Deleted user&rdquo;. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => userToDelete && deleteUserMutation.mutate(userToDelete.id)}
              disabled={deleteUserMutation.isPending}
            >
              {deleteUserMutation.isPending ? "Erasing…" : "Erase now"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Notify dialog */}
      <Dialog
        open={notifyDialogOpen}
        onOpenChange={(open) => {
          setNotifyDialogOpen(open);
          if (!open) {
            setNotifySelectedUsers([]);
            setNotifyPickerSearch("");
            setNotifyMode("all");
            setNotifyDialogJob(null);
            setNotifyRoleFilter("freelancer");
            setNotifyStatusFilter("all");
            setNotifyProfileStatusFilter("all");
            setNotifySortBy("created_at");
            setNotifySortOrder("desc");
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Send Job Alert</DialogTitle>
            {notifyDialogJob && (
              <p className="pt-1 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">{notifyDialogJob.title}</span> —{" "}
                {notifyDialogJob.company}
              </p>
            )}
          </DialogHeader>
          <div className="space-y-4 pt-2">
            {/* Mode toggle */}
            <div className="flex overflow-hidden rounded-md border text-sm">
              <button
                type="button"
                className={cn(
                  "flex-1 px-3 py-2 transition-colors",
                  notifyMode === "all"
                    ? "bg-primary font-medium text-primary-foreground"
                    : "bg-background text-muted-foreground hover:bg-muted"
                )}
                onClick={() => setNotifyMode("all")}
              >
                All matching freelancers
              </button>
              <button
                type="button"
                className={cn(
                  "flex-1 border-l px-3 py-2 transition-colors",
                  notifyMode === "specific"
                    ? "bg-primary font-medium text-primary-foreground"
                    : "bg-background text-muted-foreground hover:bg-muted"
                )}
                onClick={() => setNotifyMode("specific")}
              >
                Specific users
              </button>
            </div>

            {notifyMode === "all" ? (
              <p className="rounded-md bg-muted/50 p-3 text-sm text-muted-foreground">
                The alert will be sent to all active freelancers whose job alert preferences match
                this posting. Freelancers with no preferences set will also receive it.
              </p>
            ) : (
              <div className="space-y-3">
                {/* Filters row */}
                <div className="grid grid-cols-2 gap-2">
                  <Select value={notifyRoleFilter} onValueChange={setNotifyRoleFilter}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Role" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Roles</SelectItem>
                      <SelectItem value="freelancer">Freelancer</SelectItem>
                      <SelectItem value="recruiter">Employer</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={notifyStatusFilter} onValueChange={setNotifyStatusFilter}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Statuses</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="deactivated">Deactivated</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={notifyProfileStatusFilter}
                    onValueChange={setNotifyProfileStatusFilter}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Profile" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Profiles</SelectItem>
                      <SelectItem value="no_profile">No Profile</SelectItem>
                      <SelectItem value="incomplete">Incomplete</SelectItem>
                      <SelectItem value="complete">Complete</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={notifySortBy} onValueChange={setNotifySortBy}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Sort by" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="created_at">Joined Date</SelectItem>
                      <SelectItem value="email">Email</SelectItem>
                      <SelectItem value="first_name">First Name</SelectItem>
                      <SelectItem value="last_name">Last Name</SelectItem>
                      <SelectItem value="role">Role</SelectItem>
                      <SelectItem value="status">Status</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={notifySortOrder}
                    onValueChange={(v) => setNotifySortOrder(v as "asc" | "desc")}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Order" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="desc">Newest first</SelectItem>
                      <SelectItem value="asc">Oldest first</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Selected chips */}
                {notifySelectedUsers.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {notifySelectedUsers.map((u) => (
                      <span
                        key={u.id}
                        className="flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-xs"
                      >
                        {u.first_name || u.email}
                        <button
                          type="button"
                          className="hover:text-destructive"
                          onClick={() =>
                            setNotifySelectedUsers((prev) => prev.filter((s) => s.id !== u.id))
                          }
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <Input
                  placeholder="Search by name or email..."
                  value={notifyPickerSearch}
                  onChange={(e) => setNotifyPickerSearch(e.target.value)}
                />

                <div className="max-h-48 overflow-y-auto rounded-md border">
                  {notifyPickerLoading ? (
                    <p className="p-3 text-sm text-muted-foreground">Loading...</p>
                  ) : (notifyPickerData?.users ?? []).length === 0 ? (
                    <p className="p-3 text-sm text-muted-foreground">No users found.</p>
                  ) : (
                    (notifyPickerData?.users ?? []).map((u) => {
                      const isSelected = notifySelectedUsers.some((s) => s.id === u.id);
                      return (
                        <div
                          key={u.id}
                          className={cn(
                            "flex cursor-pointer items-center justify-between border-b px-3 py-2 text-sm last:border-0 hover:bg-muted",
                            isSelected && "bg-muted/70"
                          )}
                          {...pressable(() =>
                            setNotifySelectedUsers((prev) =>
                              isSelected ? prev.filter((s) => s.id !== u.id) : [...prev, u as any]
                            )
                          )}
                        >
                          <div>
                            <span>
                              {u.first_name && u.last_name
                                ? `${u.first_name} ${u.last_name}`
                                : u.email}
                            </span>
                            {(u.first_name || u.last_name) && (
                              <span className="ml-2 text-xs text-muted-foreground">{u.email}</span>
                            )}
                          </div>
                          {isSelected && <Check className="h-4 w-4 shrink-0 text-primary" />}
                        </div>
                      );
                    })
                  )}
                </div>

                <p className="text-xs text-muted-foreground">
                  {notifySelectedUsers.length > 0 ? (
                    <>
                      <span className="font-semibold text-foreground">
                        {notifySelectedUsers.length}
                      </span>{" "}
                      user{notifySelectedUsers.length !== 1 ? "s" : ""} selected.
                    </>
                  ) : (
                    "Select at least one user to send to."
                  )}
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button
                variant="outline"
                onClick={() => {
                  setNotifyDialogOpen(false);
                  setNotifySelectedUsers([]);
                  setNotifyPickerSearch("");
                  setNotifyMode("all");
                  setNotifyDialogJob(null);
                  setNotifyRoleFilter("freelancer");
                  setNotifyStatusFilter("all");
                  setNotifyProfileStatusFilter("all");
                  setNotifySortBy("created_at");
                  setNotifySortOrder("desc");
                }}
              >
                Cancel
              </Button>
              <Button
                disabled={
                  sendAlertsMutation.isPending ||
                  (notifyMode === "specific" && notifySelectedUsers.length === 0)
                }
                onClick={() => {
                  if (!notifyDialogJob) return;
                  sendAlertsMutation.mutate({
                    jobId: notifyDialogJob.id,
                    userIds:
                      notifyMode === "specific" ? notifySelectedUsers.map((u) => u.id) : undefined,
                  });
                }}
              >
                {sendAlertsMutation.isPending ? "Sending..." : "Send Alert"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function AdminDashboard() {
  return (
    <AdminGuard>
      <Layout>
        <AdminDashboardContent />
      </Layout>
    </AdminGuard>
  );
}
