// ============================================================
// FMS Phase 1 — My Jobs Page (Freelancer Dashboard)
// File: client/src/pages/freelancer/MyJobs.tsx
// ============================================================

import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { format } from "date-fns";
import { CalendarDays, Copy, Check } from "lucide-react";
import { JobDocumentsModal } from "@/components/JobDocumentsModal";
import { useToast } from "@/hooks/use-toast";

type BookingStatus = "enquired" | "confirmed" | "briefed" | "completed" | "cancelled";

interface FreelancerBookingResult {
  booking: {
    id: number;
    status: BookingStatus;
    agreedRate: string | null;
    currency: string | null;
    callTime: string | null;
    venueAddress: string | null;
    cancellationReason: string | null;
    cancelledBy: string | null;
    reported_at: string | null;
    createdAt: string;
    updatedAt: string;
  };
  job: {
    id: number;
    title: string;
    location: string;
    eventDate: string | null;
    payRate: string | null;
  };
  isDirectOffer?: boolean;
  employer: {
    id: number;
    firstName: string;
    lastName: string;
    email: string | null;
    companyName: string | null;
    profilePicture: string | null;
  };
}

const STATUS_LABELS: Record<BookingStatus, { label: string; color: string; bg: string }> = {
  enquired: { label: "Enquired", color: "text-amber-700", bg: "bg-amber-100" },
  confirmed: { label: "Confirmed ✓", color: "text-blue-700", bg: "bg-blue-100" },
  briefed: { label: "Briefed", color: "text-purple-700", bg: "bg-purple-100" },
  completed: { label: "Completed", color: "text-green-700", bg: "bg-green-100" },
  cancelled: { label: "Cancelled", color: "text-gray-500", bg: "bg-gray-100" },
};

function IcalSubscribeButton() {
  const [copied, setCopied] = useState(false);
  const { data } = useQuery<{ url: string }>({
    queryKey: ["/api/bookings/ical/token"],
    staleTime: Infinity,
  });
  const copy = () => {
    if (!data?.url) return;
    navigator.clipboard.writeText(data.url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  if (!data?.url) return null;
  return (
    <div className="flex items-center gap-2 rounded-lg border border-dashed border-blue-300 bg-blue-50 px-3 py-2 text-sm">
      <CalendarDays className="h-4 w-4 flex-shrink-0 text-blue-500" />
      <span className="hidden min-w-0 flex-1 truncate text-blue-700 sm:block">{data.url}</span>
      <button
        onClick={copy}
        className="flex flex-shrink-0 items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100"
        title="Copy iCal subscription link"
      >
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        {copied ? "Copied!" : "Copy iCal link"}
      </button>
    </div>
  );
}

export default function MyJobs() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [activeFilter, setActiveFilter] = useState<BookingStatus | "all" | "active" | "past">(
    "active"
  );

  // Docs modal state
  const [docsJobId, setDocsJobId] = useState<number | null>(null);
  const [docsJobTitle, setDocsJobTitle] = useState<string>("");

  // Upload state (freelancer uploading their own docs)
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [showUploadWarning, setShowUploadWarning] = useState(false);
  const [docType, setDocType] = useState("invoice");
  const [customDocName, setCustomDocName] = useState("");

  const { data: bookings, isLoading } = useQuery<FreelancerBookingResult[]>({
    queryKey: ["/api/bookings/freelancer"],
  });

  const cancelMutation = useMutation({
    mutationFn: async (bookingId: number) => {
      return apiRequest(`/api/bookings/${bookingId}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "cancelled",
          cancellationReason: "Cancelled by freelancer",
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bookings/freelancer"] });
    },
  });

  const acceptMutation = useMutation({
    mutationFn: async (bookingId: number) => {
      return apiRequest(`/api/bookings/${bookingId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "confirmed", note: "Accepted by freelancer" }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bookings/freelancer"] });
      toast({ title: "Offer accepted", description: "It's now a confirmed booking." });
    },
    onError: () => toast({ title: "Couldn't accept the offer", variant: "destructive" }),
  });

  const declineMutation = useMutation({
    mutationFn: async (bookingId: number) => {
      return apiRequest(`/api/bookings/${bookingId}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "cancelled",
          cancellationReason: "Declined by freelancer",
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bookings/freelancer"] });
      toast({ title: "Offer declined" });
    },
    onError: () => toast({ title: "Couldn't decline the offer", variant: "destructive" }),
  });

  const reportMutation = useMutation({
    mutationFn: async ({ bookingId, reason }: { bookingId: number; reason: string }) => {
      return apiRequest(`/api/bookings/${bookingId}/report`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bookings/freelancer"] });
      toast({ title: "Offer reported", description: "Thanks — an admin will take a look." });
    },
    onError: () => toast({ title: "Couldn't report the offer", variant: "destructive" }),
  });

  const handleReport = (bookingId: number) => {
    const reason = window.prompt("What's wrong with this offer? (optional)");
    // Cancelling the prompt returns null; an empty string is a valid "no reason".
    if (reason === null) return;
    reportMutation.mutate({ bookingId, reason });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: "File too large",
        description: "Maximum file size is 10 MB.",
        variant: "destructive",
      });
      return;
    }
    const allowed = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ];
    if (!allowed.includes(file.type)) {
      toast({
        title: "File type not supported",
        description: "Only PDF, Word, and Excel files are allowed.",
        variant: "destructive",
      });
      return;
    }
    setPendingFile(file);
    setShowUploadWarning(true);
  };

  const confirmUpload = async () => {
    if (!pendingFile || docsJobId === null) return;
    setShowUploadWarning(false);
    setUploading(true);
    try {
      const effectiveDocType =
        docType === "other" && customDocName.trim() ? customDocName.trim() : docType;
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string).split(",")[1]);
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsDataURL(pendingFile);
      });
      const token = localStorage.getItem("auth_token");
      const res = await fetch(`/api/job/${docsJobId}/documents/freelancer`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          fileData: base64,
          filename: pendingFile.name,
          contentType: pendingFile.type,
          documentType: effectiveDocType,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Upload failed" }));
        throw new Error(err.error || `Upload failed (${res.status})`);
      }
      queryClient.invalidateQueries({ queryKey: [`/api/job/${docsJobId}/documents`] });
      toast({ title: "Document uploaded" });
      setCustomDocName("");
      // Re-open the modal after upload
      setTimeout(() => setDocsJobId(docsJobId), 50);
    } catch (err: any) {
      toast({
        title: "Upload failed",
        description: err?.message || "Please try again",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      setPendingFile(null);
    }
  };

  const filtered =
    bookings?.filter((r) => {
      if (activeFilter === "all") return true;
      if (activeFilter === "active")
        return ["enquired", "confirmed", "briefed"].includes(r.booking.status);
      if (activeFilter === "past") return ["completed", "cancelled"].includes(r.booking.status);
      return r.booking.status === activeFilter;
    }) ?? [];

  const upcoming = filtered.filter(
    (r) =>
      ["confirmed", "briefed"].includes(r.booking.status) &&
      r.job.eventDate &&
      new Date(r.job.eventDate) >= new Date()
  );
  const other = filtered.filter((r) => !upcoming.includes(r));

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">My Jobs</h1>
        <p className="mt-1 text-gray-500">Jobs you&apos;ve been booked for through EventLink</p>
      </div>

      {/* iCal subscription */}
      <div className="mb-5">
        <p className="mb-1.5 text-xs text-gray-400">
          Subscribe to sync confirmed bookings to Google Calendar, Outlook, or Apple Calendar:
        </p>
        <IcalSubscribeButton />
      </div>

      {/* Filter tabs */}
      <div className="mb-6 flex gap-1 overflow-x-auto rounded-lg bg-gray-100 p-1">
        {(["active", "all", "enquired", "confirmed", "briefed", "past"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setActiveFilter(f)}
            className={`flex-shrink-0 rounded-md px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
              activeFilter === f
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl bg-gray-100" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center">
          <div className="mb-4 text-5xl">📅</div>
          <h3 className="mb-2 text-lg font-medium text-gray-900">No bookings yet</h3>
          <p className="text-sm text-gray-500">
            When an employer books you through EventLink, it will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {upcoming.length > 0 && (
            <h2 className="mb-2 mt-4 text-sm font-semibold uppercase tracking-wide text-orange-600">
              Upcoming
            </h2>
          )}
          {[...upcoming, ...other].map((result) => {
            const { booking, job, employer } = result;
            const statusConfig = STATUS_LABELS[booking.status];
            return (
              <div
                key={booking.id}
                className="rounded-xl border border-gray-200 bg-white p-4 transition-shadow hover:shadow-sm"
              >
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-gray-900">{job.title}</h3>
                    <p className="text-sm text-gray-500">
                      {job.location}
                      {job.eventDate && (
                        <span className="ml-2 font-medium text-orange-600">
                          · {format(new Date(job.eventDate), "d MMM yyyy")}
                        </span>
                      )}
                    </p>
                  </div>
                  <span
                    data-help={`bookings.status.${booking.status}`}
                    className={`flex-shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${statusConfig.bg} ${statusConfig.color}`}
                  >
                    {statusConfig.label}
                  </span>
                </div>

                {result.isDirectOffer && (
                  <div
                    data-help="jobs.offer.about"
                    className="mb-3 inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-1 text-xs font-medium text-purple-700"
                  >
                    📩 Sent to you directly
                  </div>
                )}
                {result.isDirectOffer &&
                  (booking.reported_at ? (
                    <span className="mb-3 ml-2 inline-flex items-center text-xs text-gray-400">
                      Reported
                    </span>
                  ) : (
                    <button
                      onClick={() => handleReport(booking.id)}
                      disabled={reportMutation.isPending}
                      className="mb-3 ml-2 text-xs text-gray-400 underline-offset-2 hover:text-gray-600 hover:underline disabled:opacity-50"
                    >
                      Report
                    </button>
                  ))}

                {/* Employer info */}
                <div className="mb-3 flex items-center gap-2">
                  <div className="h-7 w-7 flex-shrink-0 overflow-hidden rounded-full bg-gray-100">
                    {employer.profilePicture ? (
                      <img
                        src={employer.profilePicture}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-gray-400">
                        {employer.firstName[0]}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 text-sm">
                    <p className="text-gray-600">
                      {employer.companyName || `${employer.firstName} ${employer.lastName}`}
                    </p>
                    {result.isDirectOffer && employer.email && (
                      <p className="truncate text-xs text-gray-400" title="Verified email">
                        {employer.email}
                      </p>
                    )}
                  </div>
                </div>

                {/* Booking details */}
                {(booking.agreedRate || booking.callTime) && (
                  <div className="mb-3 flex gap-4 text-sm">
                    {booking.agreedRate && (
                      <div>
                        <span className="text-gray-400">Rate: </span>
                        <span className="font-medium text-gray-900">
                          {booking.currency && booking.currency !== "GBP"
                            ? `${booking.currency} `
                            : ""}
                          {booking.agreedRate}
                        </span>
                      </div>
                    )}
                    {booking.callTime && (
                      <div>
                        <span className="text-gray-400">Call time: </span>
                        <span className="font-medium text-gray-900">{booking.callTime}</span>
                      </div>
                    )}
                  </div>
                )}

                {booking.venueAddress && (
                  <p className="mb-3 text-sm text-gray-500">📍 {booking.venueAddress}</p>
                )}

                {booking.status === "cancelled" && booking.cancellationReason && (
                  <p className="mb-3 text-sm text-red-600">
                    Cancelled: {booking.cancellationReason}
                  </p>
                )}

                {/* Docs button — shown for all non-cancelled bookings */}
                {booking.status !== "cancelled" && (
                  <div className="mb-2 mt-1 flex flex-wrap gap-2">
                    <button
                      onClick={() => {
                        setDocsJobId(job.id);
                        setDocsJobTitle(job.title);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100"
                    >
                      📎 Docs
                    </button>
                  </div>
                )}

                {booking.status === "enquired" && result.isDirectOffer ? (
                  <div className="mt-2 flex gap-2">
                    <button
                      data-help="jobs.offer.accept"
                      onClick={() => acceptMutation.mutate(booking.id)}
                      disabled={acceptMutation.isPending}
                      className="flex-1 rounded-lg bg-gradient-to-r from-purple-600 to-purple-800 px-3 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      Accept
                    </button>
                    <button
                      data-help="jobs.offer.decline"
                      onClick={() => declineMutation.mutate(booking.id)}
                      disabled={declineMutation.isPending}
                      className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                ) : (
                  ["enquired", "confirmed"].includes(booking.status) && (
                    <button
                      onClick={() => cancelMutation.mutate(booking.id)}
                      className="mt-2 block text-sm text-gray-400 transition-colors hover:text-red-600"
                    >
                      Cancel this booking
                    </button>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx"
        className="hidden"
        onChange={handleFileSelect}
      />

      {/* Upload warning / type selector */}
      {showUploadWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
            <div className="mb-4 text-center text-4xl">📋</div>
            <h2 className="mb-3 text-center text-xl font-bold text-gray-900">Before you upload</h2>
            <p className="mb-4 text-center text-sm leading-relaxed text-gray-600">
              This document will be visible to the employer. Make sure you are happy to share it
              before continuing.
            </p>
            {pendingFile && (
              <div className="mb-4 truncate text-center text-xs text-gray-500">
                <span className="font-medium text-gray-700">{pendingFile.name}</span>
                <span className="ml-1">({(pendingFile.size / 1024 / 1024).toFixed(1)} MB)</span>
              </div>
            )}
            <div className="mb-5">
              <label
                htmlFor="myjobs-document-type-367"
                className="mb-2 block text-sm font-medium text-gray-700"
              >
                Document type
              </label>
              <select
                id="myjobs-document-type-367"
                value={docType}
                onChange={(e) => {
                  setDocType(e.target.value);
                  setCustomDocName("");
                }}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-base md:text-sm"
              >
                <option value="invoice">Invoice</option>
                <option value="travel_receipt">Travel Receipt</option>
                <option value="overtime">Overtime</option>
                <option value="other">Other</option>
              </select>
            </div>
            {docType === "other" && (
              <div className="mb-5">
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Document name{" "}
                  <span className="font-normal text-gray-400">(e.g. NDA, Timesheet)</span>
                </label>
                <input
                  type="text"
                  value={customDocName}
                  onChange={(e) => setCustomDocName(e.target.value)}
                  placeholder="Enter document name..."
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-orange-400 md:text-sm"
                  maxLength={60}
                />
              </div>
            )}
            <div className="flex gap-3">
              <button
                onClick={confirmUpload}
                disabled={uploading}
                className="flex-1 rounded-xl bg-orange-600 py-3 font-semibold text-white transition-colors hover:bg-orange-700 disabled:opacity-50"
              >
                {uploading ? "Uploading..." : "Upload"}
              </button>
              <button
                onClick={() => {
                  setShowUploadWarning(false);
                  setPendingFile(null);
                }}
                className="flex-1 rounded-xl border border-gray-300 py-3 font-semibold text-gray-700 transition-colors hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Documents modal */}
      {docsJobId !== null && (
        <JobDocumentsModal
          jobId={docsJobId}
          jobTitle={docsJobTitle}
          open={docsJobId !== null}
          onClose={() => setDocsJobId(null)}
          isOwner={false}
          canUpload={true}
          onAttachFile={() => {
            setDocsJobId(null);
            setTimeout(() => fileInputRef.current?.click(), 0);
          }}
          isUploading={uploading}
        />
      )}
    </div>
  );
}
