import { Layout } from "@/components/Layout";
import { Link } from "wouter";
import { usePageSeo } from "@/hooks/usePageSeo";

// Plain-English companion to the privacy policy. Copy approved 16 Dec 2026
// (drafts/mockups/page-your-data.html, <main> only). Every claim here must stay
// true of the product and agree with /privacy: change them together.

const HOLDINGS: { what: string; why: string; who: React.ReactNode }[] = [
  {
    what: "Your profile: name, skills, credentials, location",
    why: "So employers can find and book you",
    who: (
      <>
        <strong>You choose.</strong> Private: only employers on EventLink. Public: anyone you share
        your profile or digital business card with.
      </>
    ),
  },
  {
    what: "Work history, ratings and references",
    why: "To build your reputation",
    who: "Same as your profile: private or public, your choice",
  },
  {
    what: "Books: income, expenses, mileage, invoices, tax estimates",
    why: "So you can run the business side of freelancing",
    who: (
      <>
        <strong>Only you.</strong> Employers can&apos;t see your Books.
      </>
    ),
  },
  {
    what: "Bank details on your invoice template",
    why: "So they appear on the invoices you send",
    who: "Only the people you send invoices to",
  },
  {
    what: "Credentials you upload (e.g. PLI, IRATA, CSCS)",
    why: "To show employers you hold them",
    who: (
      <>
        Employers see that you hold a current credential and who issued it.{" "}
        <strong>The card or policy number is only ever shown to you.</strong>
      </>
    ),
  },
  {
    what: "Availability calendar",
    why: "So employers can see when you're free",
    who: (
      <>
        <strong>Shown on your profile unless you turn it off.</strong> It shows only free, tentative
        or busy, never your notes or who you&apos;re working for.
      </>
    ),
  },
  {
    what: "Messages",
    why: "So you and employers can talk about work",
    who: "You and the people you message",
  },
  {
    what: "Account details: email, login",
    why: "To keep your account secure and contact you",
    who: "Only you and EventLink",
  },
];

const h2 = "mb-3 mt-11 text-xl font-semibold text-foreground";
const link = "text-primary underline-offset-2 hover:underline";

export default function YourData() {
  usePageSeo(
    "Your data, in plain English | EventLink",
    "How EventLink looks after your data: stored in the UK, encrypted, never sold, and yours to export or delete."
  );

  return (
    <Layout>
      <div className="container mx-auto max-w-3xl px-4 py-12 leading-relaxed text-foreground">
        <h1 className="mb-3 text-3xl font-bold sm:text-4xl">Your data, in plain English</h1>
        <p className="mb-8 text-lg text-muted-foreground">
          When you use EventLink, you trust us with things that matter: your work history, your
          income, what you spend, where you drive. Here&apos;s exactly how we look after it.
        </p>

        <section className="rounded-xl border border-orange-200 bg-orange-50 px-6 py-5 dark:border-orange-900/50 dark:bg-orange-950/20">
          <h2 className="mb-2 text-lg font-semibold">The short version</h2>
          <ul className="ml-5 list-disc space-y-1.5">
            <li>
              <strong>Your records are stored in the UK</strong>, in a database in London.
            </li>
            <li>
              <strong>It&apos;s encrypted</strong>, both stored and on its way to you.
            </li>
            <li>
              <strong>We never sell it.</strong> Not to advertisers, not to data brokers, not to
              anyone.
            </li>
            <li>
              <strong>You decide who sees your profile.</strong> Keep it private or make it public.
            </li>
            <li>
              <strong>You can take it with you.</strong> Export your data as Excel or CSV whenever
              you like.
            </li>
            <li>
              <strong>You can delete it.</strong> Close your account and your data is deleted after
              30 days, or straight away if you ask. Backup copies are cleared within 7 days of that.
            </li>
            <li>
              <strong>We never touch your money.</strong> Clients pay you directly. No payments go
              through EventLink.
            </li>
          </ul>
        </section>

        <h2 className={h2}>What we hold, and who can see it</h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="p-3 font-semibold">What</th>
                <th className="p-3 font-semibold">Why we need it</th>
                <th className="p-3 font-semibold">Who can see it</th>
              </tr>
            </thead>
            <tbody>
              {HOLDINGS.map((row) => (
                <tr key={row.what} className="border-b align-top">
                  <td className="w-[30%] p-3 font-semibold">{row.what}</td>
                  <td className="p-3">{row.why}</td>
                  <td className="p-3">{row.who}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className={h2}>Your Books data stays yours</h2>
        <div className="space-y-3">
          <p>
            Your income, expenses and tax estimates are private to you. Employers on EventLink
            can&apos;t see them, whatever your profile setting, and nobody at EventLink looks at
            them, unless you ask us to help with a support problem that needs it. They&apos;re never
            used to rank you, never shared, and never sold.
          </p>
          <p>
            When you export your records for your accountant, you choose what leaves EventLink and
            where it goes.
          </p>
          <p>
            We do count how much the Books features are used: how many records you have and when you
            last added one, so we can see whether they&apos;re worth building on and help if someone
            gets stuck. We count them; we never read what&apos;s in them.
          </p>
          <p>
            While your account is open, we keep your Books records for six years after the end of
            the tax year they belong to, because HMRC expects you to keep business records for
            several years after the Self Assessment deadline. You can delete any record, or export
            everything, at any time.
          </p>
        </div>

        <h2 className={h2}>Private or public: your call</h2>
        <div className="space-y-3">
          <p>
            A <strong>private</strong> profile is visible only to employers on EventLink, the people
            who might actually book you.
          </p>
          <p>
            A <strong>public</strong> profile can be shared with anyone. Send your profile link or
            your digital business card to a client, put it in your email signature, or post it
            wherever you find work. Switch between the two whenever you like.
          </p>
        </div>

        <h2 className={h2}>Where it&apos;s kept</h2>
        <div className="space-y-3">
          <p>
            Your records are stored in the UK, in our database provider Neon&apos;s London region.
            It&apos;s encrypted when stored (AES-256) and on its way between your device and us (TLS
            1.2 or higher), and it&apos;s hosted on infrastructure that has completed SOC 2 Type II
            audits, an independent check of how a provider keeps data secure.
          </p>
          <p>
            The app itself runs on servers in the US, and we use US-based services to send emails
            and report technical errors. Each of them is covered by standard UK and EU data
            protection contracts. Error reports never include what you type into forms, amounts or
            payment details. The full list of the companies we use is in our{" "}
            <Link href="/privacy" className={link}>
              privacy policy
            </Link>
            .
          </p>
          <p>
            We use Google Analytics to see how the site is used, such as which pages people visit,
            and only if you accept analytics cookies. It never receives anything from your Books: no
            amounts, expenses or invoice details.
          </p>
        </div>

        <h2 className={h2}>Taking your data with you, or deleting it</h2>
        <p>You&apos;re never locked in.</p>
        <ul className="ml-5 mt-2 list-disc space-y-2">
          <li>
            <strong>Export:</strong> download your data from your dashboard as an Excel or CSV file,
            whenever you like.
          </li>
          <li>
            <strong>Delete:</strong> when you close your account, we keep your data for 30 days in
            case you change your mind and want to reopen it. After that, it&apos;s permanently
            deleted. Want it gone straight away? Message us at{" "}
            <a href="mailto:admin@eventlink.one" className={link}>
              admin@eventlink.one
            </a>{" "}
            and we&apos;ll delete it immediately. Either way, copies in our encrypted backups are
            removed automatically within 7 days of deletion. Your Books records go with your
            account, so export anything you need first. We&apos;ll remind you when you close it.
          </li>
          <li>
            <strong>One exception:</strong> if someone reported an account for safety reasons, that
            report is kept for six years, even if the account is deleted, so that a pattern of
            reports can&apos;t be wiped out by closing an account. If you made a report, your name
            is removed from it when you delete your account.
          </li>
        </ul>

        <h2 className={h2}>Money: we stay out of it</h2>
        <div className="space-y-3">
          <p>
            EventLink helps you get booked and send invoices, but it doesn&apos;t handle payments.
            Your client pays you directly, the way you&apos;ve agreed. We never hold your money or
            take a cut of it, and there are no fees for freelancers.
          </p>
          <p>
            If you add your bank details to your invoice template, they&apos;re stored for one
            reason only: so they appear on the invoices you send. We don&apos;t use them for
            anything else. No employer can see them, and nobody at EventLink looks at them, unless
            you ask us to help with a support problem that needs it.
          </p>
        </div>

        <div className="mt-11 space-y-2 border-t pt-5 text-sm text-muted-foreground">
          <p>
            <strong>Who we are.</strong> EventLink Ltd is a company registered in England and Wales,
            number 17279195. Registered office: 12 Graham Road, London, E8 1BZ.
          </p>
          <p>
            Read our full{" "}
            <Link href="/privacy" className={link}>
              privacy policy
            </Link>
            , or{" "}
            <Link href="/why-free" className={link}>
              why EventLink is free
            </Link>
            . Questions about your data? Email{" "}
            <a href="mailto:admin@eventlink.one" className={link}>
              admin@eventlink.one
            </a>
            .
          </p>
        </div>
      </div>
    </Layout>
  );
}
