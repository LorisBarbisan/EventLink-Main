import { FeedbackForm } from "@/components/FeedbackForm";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { ManualPane } from "@/help/ManualPane";
import { useAuth } from "@/hooks/useAuth";
import { useFmsSubscription } from "@/hooks/useFmsSubscription";
import { useState } from "react";

interface LayoutProps {
  children: React.ReactNode;
  dark?: boolean;
}

export const Layout = ({ children, dark = false }: LayoutProps) => {
  const [showFeedback, setShowFeedback] = useState(false);
  const { user } = useAuth();
  const { isSubscribed } = useFmsSubscription();
  // Freelancers and subscribed FMS employers get the dark navy header/footer
  const effectiveDark = dark || user?.role === "freelancer" || isSubscribed;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header onFeedbackClick={() => setShowFeedback(true)} dark={effectiveDark} />

      <div className="flex flex-1">
        <main className="min-w-0 flex-1">{children}</main>
        <ManualPane />
      </div>

      <Footer dark={effectiveDark} />

      {/* Feedback Modal */}
      <FeedbackForm open={showFeedback} onOpenChange={setShowFeedback} />
    </div>
  );
};
