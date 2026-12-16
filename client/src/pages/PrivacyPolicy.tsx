import { Layout } from "@/components/Layout";
import { Link } from "wouter";

export default function PrivacyPolicy() {
  return (
    <Layout>
      <div className="container mx-auto max-w-3xl px-4 py-12">
        <h1 className="mb-2 text-3xl font-bold">Privacy Policy &amp; GDPR Notice</h1>
        <p className="mb-1 text-sm text-muted-foreground">Last updated: December 2026</p>
        <p className="mb-2 text-sm text-muted-foreground">
          Version 2.3 — applies to all users worldwide, including the European Economic Area (EEA),
          United Kingdom, and United States.
        </p>
        <div className="mb-8 space-y-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-800/40 dark:bg-blue-900/20 dark:text-blue-300">
          <p>
            December 2026 — we have corrected our company name and registered office, removed
            references to paid subscriptions (EventLink has none), named Google Analytics and when
            it is used, and added details of where your data is stored, how it is encrypted, and how
            long backup copies are kept after deletion.
          </p>
          <p>
            19 November 2026 — we now measure how much the accounts features are used (counts and
            dates only, never the contents of your records — section 3.4), we have added reporting
            and blocking (section 3.7, including how long reports are kept), and you can choose to
            show an availability calendar on your profile (section 3.2). Earlier in November we
            added section 3.6 covering the financial and business records stored when you use
            EventLink&apos;s business tools.
          </p>
        </div>

        <div className="space-y-8 text-sm leading-relaxed text-foreground">
          {/* 1 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">1. Who We Are (Data Controller)</h2>
            <p>
              EventLink is operated by <strong>EventLink Ltd</strong> (&ldquo;we&rdquo;,
              &ldquo;us&rdquo;, &ldquo;our&rdquo;), a company registered in England and Wales
              (company number 17279195), registered office 12 Graham Road, London, E8 1BZ. We
              provide a platform connecting freelance event technicians with employers in the live
              events industry. Our primary domain is <strong>eventlink.one</strong>.
            </p>
            <p className="mt-2">
              As the data controller, we determine the purposes and means of processing your
              personal data. For all privacy-related enquiries:
            </p>
            <ul className="ml-4 mt-1 list-disc space-y-1">
              <li>
                Email:{" "}
                <a href="mailto:admin@eventlink.one" className="text-primary hover:underline">
                  admin@eventlink.one
                </a>
              </li>
              <li>Subject line: &ldquo;Privacy Request&rdquo;</li>
            </ul>
            <p className="mt-2">
              We are not currently required to appoint a Data Protection Officer (DPO); however,
              privacy enquiries are handled directly by our management team and we will respond
              within 30 days.
            </p>
          </section>

          {/* 2 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">2. Scope and Applicable Law</h2>
            <p>
              This policy applies to all users of EventLink regardless of location. Depending on
              where you are based, the following laws may apply to how we handle your data:
            </p>
            <ul className="ml-4 mt-2 list-disc space-y-1">
              <li>
                <strong>United Kingdom:</strong> UK General Data Protection Regulation (UK GDPR) and
                the Data Protection Act 2018
              </li>
              <li>
                <strong>European Economic Area (EEA):</strong> EU General Data Protection Regulation
                2016/679 (EU GDPR)
              </li>
              <li>
                <strong>California, USA:</strong> California Consumer Privacy Act (CCPA) /
                California Privacy Rights Act (CPRA)
              </li>
              <li>
                <strong>Other jurisdictions:</strong> We apply the principles of the UK/EU GDPR as a
                baseline standard for all users globally
              </li>
            </ul>
            <p className="mt-2">
              Where UK GDPR and EU GDPR differ, we apply the higher standard of protection.
            </p>
          </section>

          {/* 3 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">3. What Personal Data We Collect</h2>
            <p>We collect the following categories of personal data:</p>

            <h3 className="mb-1 mt-3 font-semibold">3.1 Account &amp; Identity Data</h3>
            <ul className="ml-4 list-disc space-y-1">
              <li>Full name and email address</li>
              <li>
                Password (stored as an irreversible hash — we never store your plain-text password)
              </li>
              <li>Account role (freelancer or employer)</li>
              <li>Account creation date and login activity</li>
            </ul>

            <h3 className="mb-1 mt-3 font-semibold">3.2 Profile Data</h3>
            <ul className="ml-4 list-disc space-y-1">
              <li>Professional title, biography, skills, and superpower summary</li>
              <li>City, country, and years of experience</li>
              <li>Portfolio links, LinkedIn URL, and personal website URL</li>
              <li>Profile photograph</li>
              <li>Availability status</li>
              <li>CV / resume files you upload</li>
              <li>Portfolio posts (photos, videos, blog-style text) you publish on the platform</li>
              <li>
                Professional credentials you upload (for example public liability insurance, IRATA,
                CSCS, PASMA or First Aid), including the issuing body, the dates they run between,
                and the card or policy number
              </li>
              <li>
                Your availability calendar — the dates you mark as free, tentative or unavailable
              </li>
            </ul>
            <p className="mt-2">
              Your credentials are shown to employers signed in to EventLink, and on your profile
              where you have set it to public. The card or policy number is never shown to anyone
              but you — an employer sees that you hold a current credential and who issued it, not
              the number itself.
            </p>
            <p className="mt-2">
              Your availability calendar is not shown to anyone unless you turn it on. If you do, it
              appears on your profile and on your shareable card, and shows only whether each date
              is free, tentative or busy. Days you are booked through EventLink show as busy
              automatically. It never shows the notes you write against a date, never shows anything
              from a Google Calendar you have connected, and never shows who you are working for.
              Bear in mind that a card link can be forwarded: if you share your card and later
              wonder who can see your availability, the answer is anyone who has been given that
              link.
            </p>

            <h3 className="mb-1 mt-3 font-semibold">3.3 Activity &amp; Transactional Data</h3>
            <ul className="ml-4 list-disc space-y-1">
              <li>Job postings, applications submitted and received, and booking records</li>
              <li>Messages sent and received through the platform</li>
              <li>Saved profiles and crew lists</li>
              <li>Ratings and references given or received</li>
            </ul>

            <h3 className="mb-1 mt-3 font-semibold">3.4 Technical &amp; Usage Data</h3>
            <ul className="ml-4 list-disc space-y-1">
              <li>IP address, browser type, operating system, and device identifiers</li>
              <li>Pages visited, features used, and time spent on the platform</li>
              <li>Session tokens for authentication (JWT)</li>
              <li>Error logs and performance data</li>
              <li>
                Which parts of the accounts features you use — how many records you have of each
                kind, when you first used them, and when you last added something. These are counts
                and dates, never the contents of your records
              </li>
              <li>A record of when you download a year-end workbook</li>
            </ul>
            <p className="mt-2">
              We measure how much the accounts features are used so we can tell whether they are
              worth building on and so we can help people who have got stuck. What we look at is how
              many records you have and when you last added one — not what is in them. Nobody at
              EventLink reads your earnings, your expenses or your invoices to work out whether you
              are using the product.
            </p>

            <h3 className="mb-1 mt-3 font-semibold">3.5 Third-Party Integration Data</h3>
            <ul className="ml-4 list-disc space-y-1">
              <li>
                Google or Microsoft OAuth tokens (only when you voluntarily connect your calendar)
              </li>
            </ul>

            <h3 className="mb-1 mt-3 font-semibold">3.6 Financial and Business Records</h3>
            <p className="mb-2">
              If you use EventLink&apos;s business tools, we store the records you create and
              upload:
            </p>
            <ul className="ml-4 list-disc space-y-1">
              <li>
                <strong>Income records</strong> — amounts, dates, clients, roles, rates, and payment
                status for work you record
              </li>
              <li>
                <strong>Expenses</strong> — amounts, dates, suppliers, categories, payment methods,
                and the proportion of each cost you record as business use
              </li>
              <li>
                <strong>Receipts and supporting documents</strong> — images and files you upload
                against an expense
              </li>
              <li>
                <strong>Invoices</strong> — including the details of the person or business you
                invoice, and any reminders sent
              </li>
              <li>
                <strong>Mileage</strong> — journeys you record, including start and end locations,
                dates and distances
              </li>
              <li>
                <strong>Equipment register</strong> — items, values, purchase and disposal details
              </li>
              <li>
                <strong>Billing profile</strong> — your trading name, business address, company
                registration number where applicable, Unique Taxpayer Reference, VAT registration
                number, bank account details, and payment terms, used to produce your invoices
              </li>
              <li>
                <strong>Imported records</strong> — accounts you choose to import from other
                software, and the original file you uploaded
              </li>
            </ul>
            <p className="mt-2">
              <strong>This information is yours.</strong> We use it only to provide the tools to
              you. We do not share your financial records with employers, other users, or anyone
              else, and nobody at EventLink reads them other than where strictly necessary to
              resolve a support request you have raised.
            </p>

            <h4 className="mb-1 mt-3 font-semibold">
              Information about other people in your records
            </h4>
            <p>
              Records you create or upload may contain personal data about other people — a
              client&apos;s name and address on an invoice, a supplier named on a receipt, or the
              contacts listed in an accounts file you import. Those people are not EventLink users
              and have no account with us.
            </p>
            <p className="mt-2">
              We store this information solely so that your records remain complete and usable by
              you, on the basis of our legitimate interests and yours in maintaining accurate
              business records. We do not use it for any other purpose, we do not contact those
              people, and we do not use it for marketing. It is deleted when you delete the record
              it belongs to, or when your account is deleted.
            </p>
            <p className="mt-2">
              If someone contacts us about personal data of theirs held in another user&apos;s
              records, we will respond in line with our obligations and, where appropriate, direct
              them to the user who holds it.
            </p>

            <h3 className="mb-1 mt-3 font-semibold">3.7 Safety Reports and Blocks</h3>
            <ul className="ml-4 list-disc space-y-1">
              <li>
                If you report someone: your identity, the category you chose, anything you wrote,
                when you sent it, and the name of the person it concerns
              </li>
              <li>If you block someone: the fact that you have blocked them, and when</li>
            </ul>
            <p className="mt-2">
              We do not tell someone that they have been reported or blocked, and we do not pass on
              who reported them.
            </p>
            <p className="mt-2">
              We keep reports even after an account is deleted, including the account the report was
              about. We do this so that a pattern across several reports stays visible, and so that
              a report cannot be made to disappear by the person it concerns closing their account.
              The name recorded is the one held at the time of the report. If you were the person
              who made a report, your identity is removed from it when you delete your account; the
              report itself remains.
            </p>

            <p className="mt-3">
              We do <strong>not</strong> collect special category data (e.g. health, ethnicity,
              religion, political opinions, biometric data) and ask that you do not include such
              information on your profile.
            </p>
          </section>

          {/* 4 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">4. Legal Basis for Processing</h2>
            <p>
              Under UK GDPR and EU GDPR, we must have a lawful basis for every processing activity.
              The table below sets out each purpose and the basis we rely on:
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="p-2 text-left font-semibold">Purpose</th>
                    <th className="p-2 text-left font-semibold">Lawful Basis</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["Creating and managing your account", "Contract (Art. 6(1)(b))"],
                    [
                      "Matching freelancers with job opportunities",
                      "Contract / Legitimate Interests (Art. 6(1)(b)(f))",
                    ],
                    ["Displaying your public profile to employers", "Contract (Art. 6(1)(b))"],
                    [
                      "Sending booking confirmations and application updates",
                      "Contract (Art. 6(1)(b))",
                    ],
                    ["Sending platform notifications and messages", "Contract (Art. 6(1)(b))"],
                    [
                      "Syncing your Google Calendar",
                      "Consent (Art. 6(1)(a)) — you can withdraw at any time",
                    ],
                    [
                      "Analysing platform usage to improve the service",
                      "Legitimate Interests (Art. 6(1)(f))",
                    ],
                    [
                      "Understanding how much the accounts features are used",
                      "Legitimate Interests (Art. 6(1)(f))",
                    ],
                    [
                      "Handling safety reports and blocks, and keeping the platform safe",
                      "Legitimate Interests (Art. 6(1)(f))",
                    ],
                    [
                      "Showing your availability calendar on your profile or card",
                      "Consent (Art. 6(1)(a)) — off unless you turn it on, and you can turn it off again",
                    ],
                    [
                      "Fraud prevention and security monitoring",
                      "Legitimate Interests (Art. 6(1)(f))",
                    ],
                    [
                      "Legal compliance and responding to lawful requests",
                      "Legal Obligation (Art. 6(1)(c))",
                    ],
                    [
                      "Marketing communications (if opted in)",
                      "Consent (Art. 6(1)(a)) — you can unsubscribe at any time",
                    ],
                    [
                      "Financial and business records",
                      "Contract (Art. 6(1)(b)) — you have asked us to provide these tools and we cannot do so without storing the records you create",
                    ],
                    [
                      "Personal data about third parties appearing in your records",
                      "Legitimate Interests (Art. 6(1)(f)) — maintaining complete and accurate business records; we have considered the interests of the individuals concerned and limited our use to storage and display to you alone",
                    ],
                  ].map(([purpose, basis], i) => (
                    <tr key={i} className="border-b">
                      <td className="p-2 align-top">{purpose}</td>
                      <td className="p-2 align-top text-muted-foreground">{basis}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3">
              Where we rely on <strong>legitimate interests</strong>, we have conducted a balancing
              test and concluded that our interests do not override your fundamental rights and
              freedoms. You have the right to object to processing based on legitimate interests
              (see Section 9).
            </p>
          </section>

          {/* 5 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">5. Google Calendar Integration</h2>
            <p>
              When you choose to connect Google Calendar, EventLink requests the{" "}
              <code className="rounded bg-muted px-1 text-xs">calendar.events</code> scope to
              create, update, and delete calendar events on your behalf, and your Google account
              email address to identify the connection.
            </p>
            <p className="mt-2">
              <strong>We only use this access to:</strong>
            </p>
            <ul className="ml-4 mt-1 list-disc space-y-1">
              <li>Create calendar events for confirmed bookings on your EventLink account</li>
              <li>Update those events when booking details change</li>
              <li>Delete those events if a booking is cancelled</li>
            </ul>
            <p className="mt-2">
              We do <strong>not</strong> read your existing calendar events, share your Google data
              with third parties, use it for advertising, or retain it beyond syncing your bookings.
              You can disconnect at any time from your dashboard Calendar tab, which immediately
              revokes our access and deletes your stored tokens.
            </p>
            <p className="mt-2">
              EventLink&apos;s use of Google API data adheres to the{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements.
            </p>
          </section>

          {/* 6 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">
              6. Data Sharing and Third-Party Processors
            </h2>
            <p>
              We do <strong>not</strong> sell, rent, or trade your personal data. We share data only
              in the following circumstances:
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="p-2 text-left font-semibold">Recipient</th>
                    <th className="p-2 text-left font-semibold">Purpose</th>
                    <th className="p-2 text-left font-semibold">Safeguard</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    [
                      "Other EventLink users (employers / freelancers)",
                      "Core platform functionality — profile visibility, messaging, applications",
                      "Contractual necessity; data minimisation applied",
                    ],
                    [
                      "Neon (PostgreSQL hosting)",
                      "Secure database storage",
                      "Located in the UK (London region); EU/UK Standard Contractual Clauses (SCCs); data encrypted at rest",
                    ],
                    [
                      "Railway (application hosting)",
                      "Hosting and running the EventLink application",
                      "Located in US; SCCs in place",
                    ],
                    [
                      "SendGrid / Twilio",
                      "Transactional email delivery",
                      "Located in US; SCCs in place; GDPR Data Processing Agreement signed",
                    ],
                    [
                      "Sentry (Functional Software Inc.)",
                      "Error reporting: when something breaks, a technical report of the error",
                      "Reports carry no form contents, amounts or payment details — those are removed before sending; your account is identified by its number only; DPA and SCCs in place",
                    ],
                    [
                      "Google (Google Analytics)",
                      "Understanding how the site is used — only if you accept analytics cookies",
                      "Consent; Google's data processing terms",
                    ],
                    [
                      "Google / Microsoft",
                      "Calendar sync (only when you connect)",
                      "Conditional on your explicit consent; governed by their own privacy policies",
                    ],
                    [
                      "Law enforcement / regulatory authorities",
                      "Where required by applicable law or court order",
                      "Legal obligation; we will notify you where legally permitted to do so",
                    ],
                  ].map(([recipient, purpose, safeguard], i) => (
                    <tr key={i} className="border-b">
                      <td className="p-2 align-top font-medium">{recipient}</td>
                      <td className="p-2 align-top">{purpose}</td>
                      <td className="p-2 align-top text-muted-foreground">{safeguard}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 7 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">7. International Data Transfers</h2>
            <p>
              Some of our third-party processors are located outside the UK and EEA (primarily the
              United States). Where this is the case, we ensure appropriate safeguards are in place:
            </p>
            <ul className="ml-4 mt-2 list-disc space-y-1">
              <li>
                <strong>Standard Contractual Clauses (SCCs)</strong> approved by the European
                Commission and the UK ICO (International Data Transfer Agreements — IDTAs)
              </li>
              <li>
                <strong>Adequacy decisions</strong> where the destination country is recognised as
                providing an adequate level of data protection
              </li>
              <li>
                <strong>Binding Corporate Rules</strong> where applicable
              </li>
            </ul>
            <p className="mt-2">
              You may request a copy of the relevant transfer safeguards by contacting us at{" "}
              <a href="mailto:admin@eventlink.one" className="text-primary hover:underline">
                admin@eventlink.one
              </a>
              .
            </p>
          </section>

          {/* 8 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">8. Data Retention</h2>
            <ul className="ml-4 list-disc space-y-2">
              <li>
                <strong>Active accounts:</strong> We retain your personal data for as long as your
                account is active and for a period of 12 months after your last login, after which
                we may send you a retention notice.
              </li>
              <li>
                <strong>Account deletion:</strong> When you delete your account, your personal data
                is anonymised or deleted within <strong>30 days</strong>, except where retention is
                required by law, and except for safety reports about you (see below and section
                3.7). We keep your account for 30 days so you can reopen it if you change your mind,
                then delete it. You can ask us to delete it immediately instead. Copies in our
                encrypted backups are removed automatically within 7 days of deletion.
              </li>
              <li>
                <strong>Financial and business records (Books):</strong> Retained for six years
                after the end of the tax year to which they relate, and then deleted. We hold them
                for this period because HMRC expects self-employed people to keep their business
                records for several years after the relevant Self Assessment deadline, and we would
                rather your records were still here when you need them. The obligation to keep
                records is yours, not ours — we are simply making sure we are not the reason you
                cannot meet it. You can delete any individual record at any time and export
                everything at any time. If you delete your account, your financial records are
                deleted with it, so export anything you need first. We will remind you of this when
                you ask to close your account.
              </li>
              <li>
                <strong>Legal hold:</strong> Where data is subject to an active legal dispute,
                regulatory investigation, or court order, we will retain it until the matter is
                resolved.
              </li>
              <li>
                <strong>Calendar tokens:</strong> Deleted immediately on disconnection.
              </li>
              <li>
                <strong>Technical logs:</strong> Retained for a maximum of 90 days.
              </li>
              <li>
                <strong>Usage records:</strong> The record of when you downloaded a workbook, and
                similar usage events, are kept for <strong>24 months</strong> and then deleted. The
                counts and dates we derive from your records are not stored separately — they are
                worked out when needed and disappear when the records do.
              </li>
              <li>
                <strong>Safety reports:</strong> Kept for <strong>six years</strong>, and kept even
                if the account they concern is deleted, for the reasons set out in section 3.7. This
                is an exception to the 30-day deletion above, and it rests on our legitimate
                interest in keeping the platform safe rather than on any legal requirement. Blocks
                are deleted with either account.
              </li>
            </ul>
          </section>

          {/* 9 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">9. Your Rights</h2>
            <p>
              Depending on your location, you have the following rights regarding your personal
              data. To exercise any right, email{" "}
              <a href="mailto:admin@eventlink.one" className="text-primary hover:underline">
                admin@eventlink.one
              </a>{" "}
              with subject line &ldquo;Data Rights Request&rdquo;. We will respond within{" "}
              <strong>30 days</strong> (extendable by a further 60 days for complex requests, with
              notice).
            </p>

            <h3 className="mb-1 mt-3 font-semibold">9.1 UK &amp; EU GDPR Rights</h3>
            <ul className="ml-4 list-disc space-y-2">
              <li>
                <strong>Right of access (Art. 15):</strong> Request a copy of all personal data we
                hold about you.
              </li>
              <li>
                <strong>Right to rectification (Art. 16):</strong> Request correction of inaccurate
                or incomplete data. Most profile data can be updated directly in your dashboard.
              </li>
              <li>
                <strong>Right to erasure / &ldquo;right to be forgotten&rdquo; (Art. 17):</strong>{" "}
                Request deletion of your personal data where there is no overriding legal basis for
                retention. The one case where we will not delete something at your request is a
                safety report made about you. Section 3.7 explains why. Apart from anything we are
                legally required to keep, everything else goes.
              </li>
              <li>
                <strong>Right to restriction of processing (Art. 18):</strong> Request that we pause
                processing your data while a dispute is resolved.
              </li>
              <li>
                <strong>Right to data portability (Art. 20):</strong> Receive your data in a
                structured, machine-readable format to transfer to another service. You can export
                your data from your dashboard as Excel or CSV at any time, or ask us for it in JSON.
                Applies to data processed on the basis of consent or contract.
              </li>
              <li>
                <strong>Right to object (Art. 21):</strong> Object to processing based on legitimate
                interests or for direct marketing. We will cease processing unless we can
                demonstrate compelling legitimate grounds.
              </li>
              <li>
                <strong>Rights related to automated decision-making (Art. 22):</strong> We do not
                make solely automated decisions with legal or similarly significant effects. Our
                matching and search features are informational tools; humans always make final
                hiring decisions.
              </li>
              <li>
                <strong>Right to withdraw consent:</strong> Where processing is based on consent
                (e.g. calendar integration, marketing emails), you may withdraw at any time without
                affecting the lawfulness of prior processing.
              </li>
            </ul>

            <h3 className="mb-1 mt-3 font-semibold">9.2 California Residents (CCPA / CPRA)</h3>
            <p>In addition to the above, California residents have the right to:</p>
            <ul className="ml-4 mt-1 list-disc space-y-1">
              <li>
                <strong>Know</strong> what personal information we collect, use, disclose, and sell
              </li>
              <li>
                <strong>Delete</strong> personal information we have collected (subject to certain
                exceptions)
              </li>
              <li>
                <strong>Opt-out of the sale or sharing</strong> of personal information —{" "}
                <em>
                  we do not sell or share personal information for cross-context behavioural
                  advertising
                </em>
              </li>
              <li>
                <strong>Correct</strong> inaccurate personal information
              </li>
              <li>
                <strong>Limit use of sensitive personal information</strong>
              </li>
              <li>
                <strong>Non-discrimination</strong> — we will not discriminate against you for
                exercising your CCPA rights
              </li>
            </ul>
            <p className="mt-2">
              To submit a CCPA request, email{" "}
              <a href="mailto:admin@eventlink.one" className="text-primary hover:underline">
                admin@eventlink.one
              </a>{" "}
              with &ldquo;CCPA Request&rdquo; in the subject line. We may need to verify your
              identity before processing the request.
            </p>
          </section>

          {/* 10 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">10. Cookies and Tracking Technologies</h2>
            <p>We use the following types of cookies:</p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="p-2 text-left font-semibold">Type</th>
                    <th className="p-2 text-left font-semibold">Purpose</th>
                    <th className="p-2 text-left font-semibold">Legal Basis</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    [
                      "Strictly necessary",
                      "Authentication session tokens, CSRF protection, security",
                      "Legitimate Interests / Contractual necessity — cannot be disabled",
                    ],
                    [
                      "Functional",
                      "Remembering your preferences (e.g. theme, tab state)",
                      "Legitimate Interests",
                    ],
                    [
                      "Analytics",
                      "Google Analytics: understanding how the platform is used (aggregated; a random visitor ID, not your name)",
                      "Consent",
                    ],
                    ["Marketing", "Currently not used", "N/A"],
                  ].map(([type, purpose, basis], i) => (
                    <tr key={i} className="border-b">
                      <td className="p-2 align-top font-medium">{type}</td>
                      <td className="p-2 align-top">{purpose}</td>
                      <td className="p-2 align-top text-muted-foreground">{basis}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3">
              You can manage cookie preferences through your browser settings. Disabling cookies
              other than strictly necessary ones will not affect your ability to use the core
              platform.
            </p>
          </section>

          {/* 11 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">11. Children&apos;s Privacy</h2>
            <p>
              EventLink is not directed at children under the age of 16 (or 13 in the United
              States). We do not knowingly collect personal data from children. If you believe a
              child has provided us with personal data, please contact us immediately at{" "}
              <a href="mailto:admin@eventlink.one" className="text-primary hover:underline">
                admin@eventlink.one
              </a>{" "}
              and we will delete it promptly.
            </p>
          </section>

          {/* 12 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">12. Security Measures</h2>
            <p>
              We implement appropriate technical and organisational measures to protect your data,
              including:
            </p>
            <ul className="ml-4 mt-2 list-disc space-y-1">
              <li>Encrypted connections (HTTPS / TLS 1.2+) for all data in transit</li>
              <li>Passwords stored using industry-standard one-way hashing (bcrypt)</li>
              <li>JWT-based authentication with short-lived tokens</li>
              <li>Database encryption at rest (AES-256)</li>
              <li>Hosted on infrastructure whose providers have completed SOC 2 Type II audits</li>
              <li>Access controls limiting staff access to data on a need-to-know basis</li>
              <li>Regular security reviews</li>
            </ul>
            <p className="mt-2">
              In the event of a personal data breach that is likely to result in a risk to your
              rights and freedoms, we will notify the relevant supervisory authority within{" "}
              <strong>72 hours</strong> of becoming aware, and will inform affected users without
              undue delay where required.
            </p>
          </section>

          {/* 13 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">
              13. Complaints and Supervisory Authorities
            </h2>
            <p>
              If you are not satisfied with how we handle your personal data, you have the right to
              lodge a complaint with the relevant data protection authority:
            </p>
            <ul className="ml-4 mt-2 list-disc space-y-2">
              <li>
                <strong>United Kingdom:</strong> Information Commissioner&apos;s Office (ICO) —{" "}
                <a
                  href="https://ico.org.uk"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  ico.org.uk
                </a>{" "}
                — Tel: 0303 123 1113
              </li>
              <li>
                <strong>Ireland / EU lead supervisory authority:</strong> Data Protection Commission
                (DPC) —{" "}
                <a
                  href="https://www.dataprotection.ie"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  dataprotection.ie
                </a>
              </li>
              <li>
                <strong>Other EEA countries:</strong> You may also contact the supervisory authority
                in your country of residence
              </li>
              <li>
                <strong>California (USA):</strong> California Privacy Protection Agency (CPPA) —{" "}
                <a
                  href="https://cppa.ca.gov"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  cppa.ca.gov
                </a>
              </li>
            </ul>
            <p className="mt-2">
              We would always encourage you to contact us first so we can resolve your concern
              directly.
            </p>
          </section>

          {/* 14 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">14. Changes to This Policy</h2>
            <p>
              We may update this policy from time to time to reflect changes in our practices, legal
              obligations, or the features we offer. We will notify registered users of material
              changes by email or via an in-app notice at least <strong>14 days</strong> before they
              take effect. The &ldquo;Last updated&rdquo; date at the top of this page will always
              reflect the current version.
            </p>
            <p className="mt-2">
              Continued use of EventLink after changes take effect constitutes acceptance of the
              updated policy. If you do not agree with changes, you may close your account at any
              time.
            </p>
          </section>

          {/* 15 */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">15. Contact Us</h2>
            <p>For any questions, requests, or concerns about this policy:</p>
            <ul className="ml-4 mt-2 list-disc space-y-1">
              <li>
                Email:{" "}
                <a href="mailto:admin@eventlink.one" className="text-primary hover:underline">
                  admin@eventlink.one
                </a>
              </li>
              <li>
                Contact form:{" "}
                <Link to="/contact-us" className="text-primary hover:underline">
                  eventlink.one/contact-us
                </Link>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </Layout>
  );
}
