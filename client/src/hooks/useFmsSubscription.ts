import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";

interface SubStatus {
  subscribed: boolean;
  tier: "pro" | "teams" | null;
  interval: "month" | "year" | null;
  status: "trialing" | "active" | "past_due" | "canceled" | "incomplete" | null;
}

export function useFmsSubscription() {
  const { user } = useAuth();
  const isRecruiter = user?.role === "recruiter";

  const { data, isLoading } = useQuery<SubStatus>({
    queryKey: ["/api/subscription/status"],
    queryFn: () => apiRequest("/api/subscription/status"),
    enabled: isRecruiter,
  });

  return {
    isSubscribed: isRecruiter && !isLoading && data?.subscribed === true,
    isLoading,
    tier: data?.tier ?? null,
    interval: data?.interval ?? null,
    status: data?.status ?? null,
  };
}
