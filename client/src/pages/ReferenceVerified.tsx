import { useLocation } from "wouter";
import { CheckCircle, XCircle, AlertTriangle, Linkedin } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ReferenceVerified() {
  const [, setLocation] = useLocation();
  const params = new URLSearchParams(window.location.search);
  const status = params.get("status");
  const method = params.get("method");

  if (status === "success") {
    const isLinkedIn = method === "linkedin";
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
          <CheckCircle className="mx-auto mb-4 h-16 w-16 text-green-500" />
          <h1 className="mb-2 text-2xl font-bold text-gray-900">
            {isLinkedIn ? "LinkedIn Verified!" : "Email Verified!"}
          </h1>
          <p className="mb-4 text-gray-600">
            {isLinkedIn ? (
              <>
                Your LinkedIn profile has been verified. The reference now carries a
                <span className="ml-1 inline-flex items-center gap-1 font-medium text-[#0A66C2]">
                  <Linkedin className="h-3.5 w-3.5" /> LinkedIn Verified
                </span>{" "}
                badge.
              </>
            ) : (
              <>
                Your email has been verified. The reference now carries an
                <span className="ml-1 inline-flex items-center gap-1 font-medium text-blue-600">
                  Email Verified
                </span>{" "}
                badge.
              </>
            )}
          </p>
          <div
            className={`${isLinkedIn ? "border-blue-200 bg-blue-50" : "border-blue-200 bg-blue-50"} mb-6 rounded-lg border p-4`}
          >
            <p className="text-sm text-blue-800">
              Your reference is now more credible and will stand out to potential employers viewing
              this freelancer&apos;s profile.
            </p>
          </div>
          <div className="mt-4 border-t pt-6">
            <p className="mb-3 text-sm text-gray-600">
              You&apos;re already helping build trust in the events industry. EventLink helps
              companies find verified crew faster.
            </p>
            <div className="flex flex-col gap-2">
              <Button onClick={() => setLocation("/about")} variant="outline" className="w-full">
                Learn About EventLink
              </Button>
              <Button
                onClick={() => setLocation("/auth")}
                className="w-full bg-gradient-to-r from-orange-500 to-amber-500 text-white hover:from-orange-600 hover:to-amber-600"
              >
                Sign Up as an Employer
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (status === "invalid") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
          <XCircle className="mx-auto mb-4 h-16 w-16 text-red-500" />
          <h1 className="mb-2 text-2xl font-bold text-gray-900">Invalid Link</h1>
          <p className="mb-4 text-gray-600">
            This verification link is invalid or has already been used.
          </p>
          <Button
            onClick={() => setLocation("/")}
            className="bg-gradient-to-r from-orange-500 to-amber-500 text-white hover:from-orange-600 hover:to-amber-600"
          >
            Go to EventLink
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
        <AlertTriangle className="mx-auto mb-4 h-16 w-16 text-amber-500" />
        <h1 className="mb-2 text-2xl font-bold text-gray-900">Something Went Wrong</h1>
        <p className="mb-4 text-gray-600">
          We couldn&apos;t verify your email. Please try clicking the link again or contact support.
        </p>
        <Button
          onClick={() => setLocation("/")}
          className="bg-gradient-to-r from-orange-500 to-amber-500 text-white hover:from-orange-600 hover:to-amber-600"
        >
          Go to EventLink
        </Button>
      </div>
    </div>
  );
}
