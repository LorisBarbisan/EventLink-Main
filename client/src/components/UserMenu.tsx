import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { getEffectiveCompanyId, isManagerTeamMember } from "@/lib/employerContext";
import {
  Bell,
  CreditCard,
  HelpCircle,
  LogOut,
  Settings,
  Star,
  User,
  UserCircle,
} from "lucide-react";
import { useLocation } from "wouter";

export const UserMenu = () => {
  const [, setLocation] = useLocation();
  const { user, signOut } = useAuth();

  // Hooks must run before any early return (rules-of-hooks). These inputs are
  // null-safe via optional chaining, and useProfile is disabled when there's no
  // user id, so it's harmless when logged out.
  const userType = user?.role === "freelancer" ? "freelancer" : "recruiter";
  const profileUserId =
    user?.role === "recruiter" && user ? getEffectiveCompanyId(user) : user?.id || 0;
  const { profile } = useProfile({ userType, userId: profileUserId });

  if (!user) return null;

  const showProfileLink =
    user.role === "freelancer" ||
    user.role === "admin" ||
    (user.role === "recruiter" && !isManagerTeamMember(user));

  // Get display name based on user account data
  const getDisplayName = () => {
    if (!user) return "";

    // For admin users, always use first_name + last_name from user data
    if (user.role === "admin") {
      const firstName = user.first_name ?? "";
      const lastName = user.last_name ?? "";
      const fullName = `${firstName} ${lastName}`.trim();
      return fullName || user.email.split("@")[0];
    }

    // Use user account data (what shows in Account Information)
    if (user.role === "freelancer") {
      const firstName = user.first_name ?? "";
      const lastName = user.last_name ?? "";
      const fullName = `${firstName} ${lastName}`.trim();
      return fullName || user.email.split("@")[0];
    } else if (user.role === "recruiter") {
      // For recruiters, we still need to check the profile for company name
      if (profile) {
        const recruiterProfile = profile as any;
        const companyName = recruiterProfile.company_name || "";
        return companyName || user.email.split("@")[0];
      }
    }

    // Fallback to clean email-based name
    const emailName = user.email.split("@")[0];
    return emailName.replace(/[._]/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
  };

  const getInitials = () => {
    if (!user) return "";

    // Handle admin users first
    if (user.role === "admin") {
      const firstName = user.first_name ?? "";
      const lastName = user.last_name ?? "";
      if (firstName && lastName) {
        return `${firstName[0]}${lastName[0]}`.toUpperCase();
      } else if (firstName) {
        return firstName[0].toUpperCase();
      }
    }

    // Use user account data for freelancers
    if (user.role === "freelancer") {
      const firstName = user.first_name ?? "";
      const lastName = user.last_name ?? "";
      if (firstName && lastName) {
        return `${firstName[0]}${lastName[0]}`.toUpperCase();
      } else if (firstName) {
        return firstName[0].toUpperCase();
      }
    } else if (user.role === "recruiter" && profile) {
      const recruiterProfile = profile as any;
      const companyName = recruiterProfile.company_name || "";
      if (companyName) {
        const words = companyName.split(" ");
        return words.length > 1
          ? `${words[0][0]}${words[1][0]}`.toUpperCase()
          : companyName.slice(0, 2).toUpperCase();
      }
    }

    // Fallback to email-based initials
    const name = user.email
      .split("@")[0]
      .replace(/[._]/g, " ")
      .replace(/\b\w/g, (l) => l.toUpperCase());
    return name
      .split(" ")
      .map((word) => word[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  };

  const getAvatarUrl = (): string | undefined => {
    if (!profile) return undefined;
    const p = profile as any;
    const url = user.role === "recruiter" ? p.company_logo_url : p.profile_photo_url;
    if (url && typeof url === "string" && url.trim() !== "" && url !== "null") {
      return url;
    }
    return undefined;
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="relative h-8 w-8 rounded-full"
          data-testid="button-user-menu"
        >
          <Avatar className="h-8 w-8">
            {getAvatarUrl() && <AvatarImage src={getAvatarUrl()} alt={getDisplayName()} />}
            <AvatarFallback>{getInitials()}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-[80vh] w-56 overflow-y-auto" align="end" forceMount>
        <div className="flex items-center justify-start gap-2 p-2">
          <div className="flex flex-col space-y-1 leading-none">
            <p className="font-medium">{getDisplayName()}</p>
            <p className="w-[200px] truncate text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={() => setLocation("/dashboard")} data-testid="menu-dashboard">
          <User className="mr-2 h-4 w-4" />
          Dashboard
        </DropdownMenuItem>

        {showProfileLink && (
          <DropdownMenuItem onClick={() => setLocation("/profile")} data-testid="menu-profile">
            <UserCircle className="mr-2 h-4 w-4" />
            Profile
          </DropdownMenuItem>
        )}

        {user.role === "freelancer" && (
          <DropdownMenuItem onClick={() => setLocation("/ratings")} data-testid="menu-ratings">
            <Star className="mr-2 h-4 w-4" />
            My Ratings
          </DropdownMenuItem>
        )}

        <DropdownMenuItem
          onClick={() => setLocation("/notification-settings")}
          data-testid="menu-notification-settings"
        >
          <Bell className="mr-2 h-4 w-4" />
          Notification Settings
        </DropdownMenuItem>

        {user.role === "admin" && (
          <DropdownMenuItem onClick={() => setLocation("/admin")} data-testid="menu-admin">
            <Settings className="mr-2 h-4 w-4" />
            Admin Dashboard
          </DropdownMenuItem>
        )}

        {user.role === "admin" && (
          <DropdownMenuItem
            onClick={() => setLocation("/admin/help")}
            data-testid="menu-admin-help"
          >
            <HelpCircle className="mr-2 h-4 w-4" />
            Help content
          </DropdownMenuItem>
        )}

        <DropdownMenuItem onClick={() => setLocation("/settings")} data-testid="menu-settings">
          <Settings className="mr-2 h-4 w-4" />
          Settings
        </DropdownMenuItem>

        {user.role === "recruiter" && (
          <DropdownMenuItem onClick={() => setLocation("/billing")} data-testid="menu-billing">
            <CreditCard className="mr-2 h-4 w-4" />
            Billing
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={signOut} data-testid="menu-signout">
          <LogOut className="mr-2 h-4 w-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
