import { Layout } from "@/components/Layout";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { usePageSeo } from "@/hooks/usePageSeo";

// Copy approved 16 Dec 2026 (drafts/mockups/page-why-its-free.html, <main>
// only). Never imply a paid tier exists today.

const FREE_FEATURES = [
  {
    title: "Work",
    body: "Get matched to jobs from employers in the events industry.",
  },
  {
    title: "Reputation",
    body: "Credential badges, ratings after each job, verified work history and references, so the people hiring you can see you're the real thing. Make your profile public and share it, or your digital business card, with anyone.",
  },
  {
    title: "Books",
    body: "Log income, expenses and mileage (at the current HMRC rate), send invoices, and see a running estimate of your Income Tax and National Insurance, organised into Making Tax Digital quarters. When it's time, export everything for your accountant.",
  },
];

const h2 = "mb-3 mt-11 text-xl font-semibold text-foreground";
const link = "text-primary underline-offset-2 hover:underline";

export default function WhyFree() {
  const { user } = useAuth();
  usePageSeo(
    "Why is EventLink free for freelancers? | EventLink",
    "EventLink is free for freelance event crew: no sign-up fee, no fee to apply, no cut of your day rate. Here's why, and what that means."
  );

  return (
    <Layout>
      <div className="container mx-auto max-w-3xl px-4 py-12 leading-relaxed text-foreground">
        <h1 className="mb-3 text-3xl font-bold sm:text-4xl">
          Why is EventLink free for freelancers?
        </h1>
        <p className="mb-4 text-2xl font-bold text-primary">Because it should be.</p>
        <div className="space-y-3">
          <p>
            If you work freelance in events, you already pay for enough: kit, travel, insurance, the
            occasional hotel you&apos;d rather not have stayed in. You shouldn&apos;t have to pay as
            well to be found for work, prove you&apos;re good at what you do, or keep your books in
            order.
          </p>
          <p>
            So for freelancers, EventLink is free. Not for a trial or for the first six months, and
            not until you hit some limit. Everything below is free, and it&apos;s staying that way.
          </p>
        </div>

        <h2 className={h2}>What you get, free</h2>
        <div className="grid gap-3.5 sm:grid-cols-3">
          {FREE_FEATURES.map((f) => (
            <div key={f.title} className="rounded-xl border px-4 py-4 text-sm">
              <h3 className="mb-1.5 text-base font-semibold text-primary">{f.title}</h3>
              {f.body}
            </div>
          ))}
        </div>

        <h2 className={h2}>So what&apos;s the catch?</h2>
        <div className="space-y-3">
          <p>
            There isn&apos;t one, but it&apos;s a fair question, so here&apos;s the honest answer.
          </p>
          <p>
            EventLink doesn&apos;t make money yet. We&apos;re building it the right way round: get
            the freelancer side right first, then build tools for the companies that hire you. In
            time, employers will pay for tools that help them manage their teams.
          </p>
          <p>That means:</p>
        </div>
        <ul className="ml-5 mt-2 list-disc space-y-2">
          <li>
            <strong>No fees, full stop.</strong> No sign-up fee, no fee to apply for jobs, and no
            cut of your day rate. Clients pay you directly, and no money passes through EventLink.
          </li>
          <li>
            <strong>We don&apos;t sell your data.</strong> Not to advertisers, not to anyone. (
            <Link href="/your-data" className={link}>
              How we look after your data
            </Link>
            )
          </li>
          <li>
            <strong>What&apos;s free now stays free.</strong> We won&apos;t take something you
            already have and start charging for it.
          </li>
        </ul>

        <h2 className={h2}>Will there ever be anything paid?</h2>
        <div className="space-y-3">
          <p>Possibly, and we&apos;d rather say so now.</p>
          <p>
            In future we may add optional extras that cost us real money to run, because they depend
            on outside services such as identity checks or direct connections to HMRC. If we do,
            they&apos;ll come with a monthly fee, and they&apos;ll always be optional. Everything
            listed on this page stays free, whether or not you ever choose an extra.
          </p>
          <p>There&apos;s nothing paid today, and no date for when there might be.</p>
        </div>

        <div className="mt-11 rounded-md border-l-4 border-primary bg-orange-50 px-6 py-5 dark:bg-orange-950/20">
          <h2 className="mb-2 text-lg font-semibold">One thing Books doesn&apos;t do</h2>
          <p className="mb-3">
            Books gets your records Making Tax Digital-ready. It doesn&apos;t file anything with
            HMRC. When it&apos;s time to submit, you&apos;ll still need an accountant or
            MTD-recognised software to do the filing. Books just means everything they need is
            already organised and ready to go.
          </p>
          <p>We&apos;d rather tell you that now than have you find out in January.</p>
        </div>

        <h2 className={h2}>Who&apos;s behind EventLink?</h2>
        <div className="space-y-3">
          <p>
            EventLink was founded by Loris and Lewis, who spent 20 years working in events as
            technicians and specialists, then as project managers. Today Loris works as a technical
            lead and an agile coach for technical teams, and Lewis is an events specialist.
          </p>
          <p>
            EventLink started as a conversation between the two of them, and it&apos;s built from
            the freelancer&apos;s side of the job, by people who&apos;ve done it.
          </p>
          <p>It started in the UK and is open to event freelancers wherever they work.</p>
        </div>

        <div className="mt-11 space-y-2 border-t pt-5 text-sm text-muted-foreground">
          <p>
            EventLink Ltd is a company registered in England and Wales, number 17279195. Registered
            office: 12 Graham Road, London, E8 1BZ.
          </p>
          <p>
            Questions? Email{" "}
            <a href="mailto:admin@eventlink.one" className={link}>
              admin@eventlink.one
            </a>{" "}
            and you&apos;ll get a reply from a person, not a bot.
          </p>
        </div>

        {!user && (
          <div className="mt-9 text-center">
            <Button asChild size="lg">
              <Link href="/auth?tab=signup">Join EventLink, free</Link>
            </Button>
          </div>
        )}
      </div>
    </Layout>
  );
}
