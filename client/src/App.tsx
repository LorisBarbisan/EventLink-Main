import { LiveNotificationPopups } from "@/components/LiveNotificationPopups";
import { TabNotificationManager } from "@/components/TabNotificationManager";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { HelpProvider } from "@/help/HelpProvider";
import { WebSocketProvider } from "@/contexts/WebSocketContext";
import { useAnalytics } from "@/hooks/use-analytics";
import { AuthProvider } from "@/hooks/useAuth";
import { getCookieConsent, initTrackers } from "@/lib/cookieConsent";
import { queryClient } from "@/lib/queryClient";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect } from "react";
import { Route, Switch } from "wouter";

import { ScrollToTop } from "@/components/ScrollToTop";

const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const AdminHelp = lazy(() => import("./pages/AdminHelp"));
const Auth = lazy(() => import("./pages/Auth"));
const ContactUs = lazy(() => import("./pages/ContactUs"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
// Phone receipt capture: its own small chunk, never the Books one
const Capture = lazy(() => import("./pages/Capture"));
const CredentialBackfill = lazy(() => import("./pages/CredentialBackfill"));
const About = lazy(() => import("./pages/About"));
const FAQ = lazy(() => import("./pages/FAQ"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const Freelancers = lazy(() => import("./pages/Freelancers"));
const CrewLanding = lazy(() => import("./pages/CrewLanding"));
const HowItWorks = lazy(() => import("./pages/HowItWorks"));
const Index = lazy(() => import("./pages/Index"));
const JobDetail = lazy(() => import("./pages/JobDetail"));
const Jobs = lazy(() => import("./pages/Jobs"));
const NotFound = lazy(() => import("./pages/NotFound"));
const NotificationSettings = lazy(() => import("./pages/NotificationSettings"));
const Profile = lazy(() => import("./pages/Profile"));
const RatingDashboard = lazy(() =>
  import("./pages/RatingDashboard").then((m) => ({ default: m.RatingDashboard }))
);
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Settings = lazy(() => import("./pages/Settings"));
const ReferencePage = lazy(() => import("./pages/ReferencePage"));
const ReferenceVerified = lazy(() => import("./pages/ReferenceVerified"));
const Unsubscribe = lazy(() => import("./pages/Unsubscribe"));
const PostApplication = lazy(() => import("./pages/PostApplication"));
const BuildReputation = lazy(() => import("./pages/BuildReputation"));
const MyBookings = lazy(() => import("./pages/employer/MyBookings"));
const MyJobs = lazy(() => import("./pages/freelancer/MyJobs"));
const JoinTeam = lazy(() => import("./pages/JoinTeam"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfUse = lazy(() => import("./pages/TermsOfUse"));
const ManageBusiness = lazy(() => import("./pages/ManageBusiness"));
const Billing = lazy(() => import("./pages/Billing"));
const FreelancerCard = lazy(() => import("./pages/FreelancerCard"));
const PostJob = lazy(() => import("./pages/PostJob"));
const AvailabilityResponse = lazy(() => import("./pages/AvailabilityResponse"));
const BriefAcknowledgePage = lazy(() => import("./pages/BriefAcknowledgePage"));
const Pricing = lazy(() => import("./pages/Pricing"));
const AcceptInvitePage = lazy(() => import("./pages/AcceptInvitePage"));
const ConfirmJob = lazy(() => import("./pages/ConfirmJob"));
const ConfirmOffer = lazy(() => import("./pages/ConfirmOffer"));
const SendJob = lazy(() => import("./pages/SendJob"));
const GuestApplicationView = lazy(() => import("./pages/GuestApplicationView"));

function PageLoader() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
    </div>
  );
}

function AppRouter() {
  useAnalytics();

  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<PageLoader />}>
        <Switch>
          <Route path="/" component={Index} />
          <Route path="/auth" component={Auth} />
          <Route path="/forgot-password" component={ForgotPassword} />
          <Route path="/reset-password" component={ResetPassword} />
          <Route path="/dashboard" component={Dashboard} />
          <Route path="/capture" component={Capture} />
          <Route path="/credentials" component={CredentialBackfill} />
          <Route path="/profile" component={Profile} />
          <Route path="/profile/:userId" component={Profile} />
          {/* Slug-based profile URLs e.g. /u/james-smith-sound-engineer */}
          <Route path="/u/:userId" component={Profile} />
          <Route path="/settings" component={Settings} />
          <Route path="/notification-settings" component={NotificationSettings} />
          <Route path="/jobs/:id" component={JobDetail} />
          <Route path="/jobs" component={Jobs} />
          <Route path="/freelancers" component={Freelancers} />
          {/* SEO role×city landing pages e.g. /freelance-crew/av-technician-london */}
          <Route path="/freelance-crew/:slug" component={CrewLanding} />
          <Route path="/ratings" component={RatingDashboard} />
          <Route path="/admin" component={AdminDashboard} />
          <Route path="/admin/help" component={AdminHelp} />
          <Route path="/how-it-works" component={HowItWorks} />
          <Route path="/contact-us" component={ContactUs} />
          <Route path="/faq" component={FAQ} />
          <Route path="/about" component={About} />
          <Route path="/reference/:token" component={ReferencePage} />
          <Route path="/reference-verified" component={ReferenceVerified} />
          <Route path="/unsubscribe" component={Unsubscribe} />
          <Route path="/application-success/:jobId" component={PostApplication} />
          <Route path="/build-reputation" component={BuildReputation} />
          <Route path="/employer/bookings" component={MyBookings} />
          <Route path="/freelancer/bookings" component={MyJobs} />
          <Route path="/join-team" component={JoinTeam} />
          <Route path="/privacy" component={PrivacyPolicy} />
          <Route path="/terms" component={TermsOfUse} />
          <Route path="/manage-business" component={ManageBusiness} />
          <Route path="/billing" component={Billing} />
          <Route path="/card/:userId" component={FreelancerCard} />
          <Route path="/post-job" component={PostJob} />
          <Route path="/availability/respond/:token" component={AvailabilityResponse} />
          <Route path="/availability/responded" component={AvailabilityResponse} />
          <Route path="/brief/acknowledge/:token" component={BriefAcknowledgePage} />
          <Route path="/pricing" component={Pricing} />
          <Route path="/fms-pricing" component={Pricing} />
          <Route path="/team/accept-invite/:token" component={AcceptInvitePage} />
          <Route path="/confirm-job" component={ConfirmJob} />
          <Route path="/confirm-offer" component={ConfirmOffer} />
          <Route path="/send-job/:slug" component={SendJob} />
          <Route path="/applications/guest-view" component={GuestApplicationView} />
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </>
  );
}

function App() {
  useEffect(() => {
    // Analytics/advertising trackers only run for visitors who opted in
    if (getCookieConsent() === "accepted") {
      initTrackers();
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <WebSocketProvider>
          <TooltipProvider>
            <HelpProvider>
              <Toaster />
              <Sonner />
              <LiveNotificationPopups />
              <TabNotificationManager />
              <CookieConsentBanner />
              <AppRouter />
            </HelpProvider>
          </TooltipProvider>
        </WebSocketProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
