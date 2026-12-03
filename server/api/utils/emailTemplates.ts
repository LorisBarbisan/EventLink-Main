import { SITE_URL } from "../config/site";
/**
 * Master email template with EventLink branding
 * Features: Orange gradient header, consistent footer, responsive design
 */
function masterTemplate(content: string): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>EventLink Notification</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background-color: #f5f5f5;
      line-height: 1.6;
    }
    .email-container {
      max-width: 600px;
      margin: 20px auto;
      background-color: #ffffff;
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
    }
    .header {
      background-color: #1B2A4A;
      padding: 28px 36px 20px 36px;
      border-bottom: 4px solid #D8690E;
      text-align: left;
    }
    .logo {
      font-size: 22px;
      font-weight: bold;
      color: #D8690E;
      letter-spacing: 1px;
      margin: 0;
    }
    .strapline {
      margin: 4px 0 0 0;
      font-size: 12px;
      color: #9CA3AF;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .content {
      padding: 32px 24px;
      color: #333333;
    }
    .button {
      display: inline-block;
      padding: 12px 32px;
      background: linear-gradient(135deg, #D8690E 0%, #ff8c42 100%);
      color: #ffffff !important;
      text-decoration: none;
      border-radius: 6px;
      font-weight: 600;
      margin: 16px 0;
    }
    .footer {
      background-color: #f9f9f9;
      padding: 24px;
      text-align: center;
      color: #666666;
      font-size: 14px;
      border-top: 1px solid #eeeeee;
    }
    .footer a {
      color: #D8690E;
      text-decoration: none;
    }
    @media only screen and (max-width: 600px) {
      .email-container {
        margin: 0;
        border-radius: 0;
      }
      .content {
        padding: 24px 16px;
      }
    }
  </style>
</head>
<body>
  <div class="email-container">
    <div class="header">
      <p class="logo">EventLink</p>
      <p class="strapline">Event Industry Professional Network</p>
    </div>
    <div class="content">
      ${content}
    </div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} EventLink. Showcase Talent - Share Opportunities - Build Connections</p>
      <p>
        <a href="${SITE_URL}">Visit EventLink</a> |
        <a href="${SITE_URL}/notification-settings">Notification Settings</a>
      </p>
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * New Message Notification Template
 */
export function messageNotificationEmail(data: {
  recipientName: string;
  senderName: string;
  messagePreview: string;
  conversationUrl: string;
  emailSubject?: string;
}): { subject: string; html: string } {
  const content = `
    <h2>📩 New message from ${data.senderName}</h2>
    <p>Hi ${data.recipientName},</p>
    <p>You have received a new message on EventLink:</p>
    <div style="background-color: #f9f9f9; border-left: 4px solid #D8690E; padding: 16px; margin: 16px 0; border-radius: 4px;">
      <p style="margin: 0; font-style: italic;">"${data.messagePreview}"</p>
    </div>
    <p>
      <a href="${data.conversationUrl}" class="button">View Message</a>
    </p>
    <p style="color: #666; font-size: 14px;">
      Click the button above to read and reply to this message.
    </p>
  `;

  return {
    subject: data.emailSubject?.trim() || `📩 New message from ${data.senderName} on EventLink`,
    html: masterTemplate(content),
  };
}

/**
 * Invoice notification email — sent to the employer when a freelancer sends an invoice.
 */
export function invoiceNotificationEmail(data: {
  recipientName: string;
  senderName: string;
  invoiceNumber: string;
  jobTitle?: string;
  conversationUrl: string;
}): { subject: string; html: string } {
  const jobLine = data.jobTitle ? `<p>It relates to: <strong>${data.jobTitle}</strong></p>` : "";
  const content = `
    <h2>🧾 Invoice received from ${data.senderName}</h2>
    <p>Hi ${data.recipientName},</p>
    <p>You have received invoice <strong>${data.invoiceNumber}</strong> from <strong>${data.senderName}</strong>.</p>
    ${jobLine}
    <p>
      <a href="${data.conversationUrl}" class="button">View Invoice</a>
    </p>
    <p style="color: #666; font-size: 14px;">
      Click the button above to open the message thread and download the attached PDF.
    </p>
  `;
  return {
    subject: `Invoice ${data.invoiceNumber} from ${data.senderName}`,
    html: masterTemplate(content),
  };
}

/**
 * Application Update Notification Template (for freelancers)
 */
export function applicationUpdateEmail(data: {
  recipientName: string;
  jobTitle: string;
  companyName: string;
  status: string;
  applicationUrl: string;
  documents?: Array<{ fileName: string; downloadUrl: string | null; documentType: string }>;
}): { subject: string; html: string } {
  const statusMessages: Record<string, { emoji: string; message: string }> = {
    reviewed: { emoji: "👀", message: "Your application is being reviewed" },
    shortlisted: { emoji: "⭐", message: "You have been shortlisted" },
    rejected: { emoji: "📋", message: "Application status update" },
    hired: { emoji: "🎉", message: "Congratulations! You have been hired" },
  };

  const statusInfo = statusMessages[data.status] || {
    emoji: "🔔",
    message: "Application status update",
  };

  const hasDocuments = data.status === "hired" && data.documents && data.documents.length > 0;

  const documentLinksHtml = hasDocuments
    ? `
  <table width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;">
    <tr>
      <td style="background-color:#F0F4FA;border-radius:8px;padding:20px;">
        <p style="margin:0 0 12px 0;font-size:15px;font-weight:bold;color:#1B2A4A;">Job Documents</p>
        <p style="margin:0 0 16px 0;font-size:14px;color:#374151;">
          The employer has attached the following documents:
        </p>
        ${data
          .documents!.filter((doc) => doc.downloadUrl)
          .map(
            (doc) => `
          <table cellpadding="0" cellspacing="0" style="margin-bottom:8px;">
            <tr>
              <td style="background-color:#D8690E;border-radius:6px;">
                <a href="${doc.downloadUrl}"
                   style="display:inline-block;padding:10px 20px;font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none;">
                  &#128196; ${doc.fileName}
                </a>
              </td>
            </tr>
          </table>`
          )
          .join("")}
        <p style="margin:12px 0 0;font-size:13px;color:#6B7280;">
          You can also access these documents from your bookings dashboard at any time.
        </p>
      </td>
    </tr>
  </table>`
    : "";

  const content = `
    <h2>${statusInfo.emoji} ${statusInfo.message}</h2>
    <p>Hi ${data.recipientName},</p>
    <p>
      Your application for <strong>${data.jobTitle}</strong> at <strong>${data.companyName}</strong>
      has been updated to: <strong>${data.status.charAt(0).toUpperCase() + data.status.slice(1)}</strong>.
    </p>
    ${
      data.status === "hired"
        ? `
      <div style="background-color: #f0fdf4; border-left: 4px solid #22c55e; padding: 16px; margin: 16px 0; border-radius: 4px;">
        <p style="margin: 0; color: #166534;">
          <strong>Congratulations!</strong> The employer has selected you for this position.
          Check your dashboard for next steps.
        </p>
      </div>
    `
        : ""
    }
    ${documentLinksHtml}
    <p>
      <a href="${data.applicationUrl}" class="button">View Application</a>
    </p>
  `;

  return {
    subject: `🔔 Update on your application for ${data.jobTitle}`,
    html: masterTemplate(content),
  };
}

/**
 * New Job Application Notification Template (for recruiters)
 */
export function newApplicationEmail(data: {
  recipientName: string;
  jobTitle: string;
  freelancerName: string;
  freelancerTitle?: string;
  applicationUrl: string;
}): { subject: string; html: string } {
  const content = `
    <h2>📥 New application for ${data.jobTitle}</h2>
    <p>Hi ${data.recipientName},</p>
    <p>
      <strong>${data.freelancerName}</strong>${data.freelancerTitle ? ` (${data.freelancerTitle})` : ""}
      has applied to your job posting <strong>"${data.jobTitle}"</strong>.
    </p>
    <p>
      Review their profile and application to find the perfect candidate for your event.
    </p>
    <table cellpadding="0" cellspacing="0" style="margin:16px 0;">
      <tr><td style="background:linear-gradient(135deg,#D8690E,#ff8c42);border-radius:6px;">
        <a href="${data.applicationUrl}" style="display:inline-block;padding:12px 28px;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;">Review Application</a>
      </td></tr>
    </table>
    <p style="color: #666; font-size: 14px;">
      Respond quickly to secure top talent for your event!
    </p>
  `;

  return {
    subject: `📥 New application for ${data.jobTitle}`,
    html: masterTemplate(content),
  };
}

/**
 * Job Alert Notification Template (for freelancers)
 */
export function jobAlertEmail(data: {
  recipientName: string;
  jobTitle: string;
  companyName: string;
  location: string;
  rate: string;
  eventDate: string;
  jobUrl: string;
}): { subject: string; html: string } {
  const content = `
    <h2>🚀 New job matching your preferences</h2>
    <p>Hi ${data.recipientName},</p>
    <p>A new job has been posted that matches your job alert preferences:</p>
    <div style="background-color: #f9f9f9; border: 1px solid #e5e5e5; padding: 20px; margin: 20px 0; border-radius: 8px;">
      <h3 style="margin: 0 0 12px 0; color: #D8690E;">${data.jobTitle}</h3>
      <p style="margin: 8px 0;"><strong>Company:</strong> ${data.companyName}</p>
      <p style="margin: 8px 0;"><strong>Location:</strong> ${data.location}</p>
      <p style="margin: 8px 0;"><strong>Rate:</strong> ${data.rate}</p>
      <p style="margin: 8px 0;"><strong>Event Date:</strong> ${data.eventDate}</p>
    </div>
    <p>
      <a href="${data.jobUrl}" class="button">View Job Details</a>
    </p>
    <p style="color: #666; font-size: 14px;">
      Apply quickly to increase your chances of getting hired!
    </p>
  `;

  return {
    subject: `🚀 New job posted: ${data.jobTitle}`,
    html: masterTemplate(content),
  };
}

/**
 * Rating Request Notification Template
 */
export function ratingRequestEmail(data: {
  recipientName: string;
  requesterName: string;
  jobTitle: string;
  ratingUrl: string;
}): { subject: string; html: string } {
  const content = `
    <h2>⭐ Rating request from ${data.requesterName}</h2>
    <p>Hi ${data.recipientName},</p>
    <p>
      <strong>${data.requesterName}</strong> has requested a rating for the completed job
      <strong>"${data.jobTitle}"</strong>.
    </p>
    <p>
      Your feedback helps build trust in the EventLink community and helps others make informed hiring decisions.
    </p>
    <p>
      <a href="${data.ratingUrl}" class="button">Submit Rating</a>
    </p>
    <p style="color: #666; font-size: 14px;">
      Ratings are visible on profiles and help establish credibility.
    </p>
  `;

  return {
    subject: `⭐ Please rate your experience with ${data.requesterName}`,
    html: masterTemplate(content),
  };
}

/**
 * System Update/Announcement Template
 */
export function systemUpdateEmail(data: {
  recipientName: string;
  title: string;
  message: string;
  actionUrl?: string;
  actionText?: string;
  unsubscribeUrl?: string;
  // Use the subject verbatim instead of the "🔔 <title>" default (e.g. an admin
  // broadcast, where the subject is the sender's own line, not a system label).
  subjectOverride?: string;
  // Omit the "🔔 <title>" heading in the body — otherwise the subject is
  // repeated immediately above the greeting.
  hideHeading?: boolean;
}): { subject: string; html: string } {
  const content = `
    ${data.hideHeading ? "" : `<h2>🔔 ${data.title}</h2>`}
    <p>Hi ${data.recipientName},</p>
    <div style="line-height: 1.8;">
      ${data.message}
    </div>
    ${
      data.actionUrl && data.actionText
        ? `
      <p>
        <a href="${data.actionUrl}" class="button">${data.actionText}</a>
      </p>
    `
        : ""
    }
    ${
      data.unsubscribeUrl
        ? `
      <p style="margin-top:24px;font-size:12px;color:#9CA3AF;">
        <a href="${data.unsubscribeUrl}" style="color:#9CA3AF;">Unsubscribe</a> from these emails.
      </p>
    `
        : ""
    }
  `;

  return {
    subject: data.subjectOverride ?? `🔔 ${data.title}`,
    html: masterTemplate(content),
  };
}

/**
 * Email Verification Template
 */
export function emailVerificationEmail(data: { recipientName: string; verificationUrl: string }): {
  subject: string;
  html: string;
} {
  const content = `
    <h2>✅ Verify your email address</h2>
    <p>Hi ${data.recipientName},</p>
    <p>Welcome to EventLink! Please verify your email address to complete your registration.</p>
    <p>
      <a href="${data.verificationUrl}" class="button">Verify Email</a>
    </p>
    <p style="color: #666; font-size: 14px;">
      If you didn't create an account with EventLink, you can safely ignore this email.
    </p>
  `;

  return {
    subject: "✅ Verify your EventLink account",
    html: masterTemplate(content),
  };
}

/**
 * Password Reset Template
 */
export function passwordResetEmail(data: { recipientName: string; resetUrl: string }): {
  subject: string;
  html: string;
} {
  const content = `
    <h2>🔐 Reset your password</h2>
    <p>Hi ${data.recipientName},</p>
    <p>You requested to reset your password. Click the button below to create a new password:</p>
    <p>
      <a href="${data.resetUrl}" class="button">Reset Password</a>
    </p>
    <p style="color: #666; font-size: 14px;">
      This link will expire in 1 hour. If you didn't request this, please ignore this email.
    </p>
  `;

  return {
    subject: "🔐 Reset your EventLink password",
    html: masterTemplate(content),
  };
}

/**
 * Invitation to Apply Template
 */
export function invitationEmail(data: {
  recipientName: string;
  recruiterName: string;
  jobTitle: string;
  message: string;
  jobUrl: string;
}): { subject: string; html: string } {
  const content = `
    <h2>👋 You've been invited to apply!</h2>
    <p>Hi ${data.recipientName},</p>
    <p>
      <strong>${data.recruiterName}</strong> has invited you to apply for their job
      <strong>"${data.jobTitle}"</strong>.
    </p>
    <div style="background-color: #f9f9f9; border-left: 4px solid #D8690E; padding: 16px; margin: 16px 0; border-radius: 4px;">
      <p style="margin: 0; font-style: italic;">"${data.message}"</p>
    </div>
    <p>
      Review the job details and submit your application if you're interested!
    </p>
    <p>
      <a href="${data.jobUrl}" class="button">View Job & Apply</a>
    </p>
  `;

  return {
    subject: `👋 Invited to apply: ${data.jobTitle}`,
    html: masterTemplate(content),
  };
}

/**
 * Welcome email for new freelancer registrations
 */
export function freelancerWelcomeEmail(data: { firstName: string; unsubscribeUrl: string }): {
  subject: string;
  html: string;
} {
  return {
    subject: "Welcome to EventLink — everything you need to run your freelance business",
    html: `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: Arial, sans-serif; font-size: 15px; color: #1F2937; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 0;">

  <div style="display:none; max-height:0; overflow:hidden; opacity:0; color:transparent; height:0; width:0;">Your jobs, expenses, invoices and tax estimate, free from today.</div>

  <div style="background-color:#1B2A4A; padding:28px 36px 20px 36px; border-bottom:4px solid #D8690E; border-radius:8px 8px 0 0;">
    <p style="margin:0; font-size:22px; font-weight:bold; color:#D8690E; letter-spacing:1px;">EventLink</p>
    <p style="margin:4px 0 0 0; font-size:12px; color:#9CA3AF; text-transform:uppercase; letter-spacing:0.5px;">Event Industry Professional Network</p>
  </div>

  <div style="padding: 28px 24px;">

  <p>Welcome to EventLink, ${data.firstName}.</p>

  <p>Most people join to find work. That part is here — but so is everything that comes after the booking, and you can start using it today.</p>

  <p><strong>EventLink Books</strong> is free bookkeeping built for freelance event crew.</p>

  <ul style="padding-left:20px; line-height:1.8;">
    <li>Record every job you work, whether you found it here or booked it directly with a client you've had for years.</li>
    <li>Photograph receipts on site, log your mileage at the HMRC rate, and keep it all in one place.</li>
    <li>Send invoices with your own details and logo.</li>
    <li>See what you've earned, what you've spent, and roughly what to put aside for January.</li>
  </ul>

  <p>For UK freelancers it also works out your tax estimate and the quarterly figures you'll need for HMRC — and when you talk to your accountant, one Excel file has everything they need.</p>

  <p>No subscription, no monthly fee, no hidden charges.</p>

  <p style="margin: 24px 0;">
    <a href="${SITE_URL}/dashboard?tab=books" style="background-color:#4F46E5; color:#ffffff; padding:12px 24px; text-decoration:none; border-radius:6px; font-weight:bold; display:inline-block;">
      Open your Books →
    </a>
  </p>

  <p><strong>Your profile is worth ten minutes too.</strong> It is how event companies find you, and it doubles as a digital business card you can send to a client as a link or a QR code — your experience, your CV, your references, and your certificates and insurance documents, all in one place.</p>

  <p style="margin: 20px 0;">
    <a href="${SITE_URL}/dashboard?tab=profile" style="color:#4F46E5; font-weight:bold; text-decoration:underline;">Set up your profile</a>
  </p>

  <p>Have a look around, and tell me what you think. I read every reply.</p>

  <p>Loris<br>
  Founder, EventLink</p>

  <hr style="border:none; border-top:1px solid #E5E7EB; margin:24px 0;">

  <p style="font-size:11px; color:#9CA3AF; text-align:center;">
    You're receiving this because you created an account on EventLink.<br>
    <a href="${data.unsubscribeUrl}" style="color:#9CA3AF;">Unsubscribe</a>
  </p>

  </div>

</body>
</html>`,
  };
}

/**
 * Welcome email for new employer/recruiter registrations
 */
export function employerWelcomeEmail(data: { firstName: string; unsubscribeUrl: string }): {
  subject: string;
  html: string;
} {
  return {
    subject: "Welcome to EventLink — post your first job and reach verified crew",
    html: `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: Arial, sans-serif; font-size: 15px; color: #1F2937; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 0;">

  <div style="background-color:#1B2A4A; padding:28px 36px 20px 36px; border-bottom:4px solid #D8690E; border-radius:8px 8px 0 0;">
    <p style="margin:0; font-size:22px; font-weight:bold; color:#D8690E; letter-spacing:1px;">EventLink</p>
    <p style="margin:4px 0 0 0; font-size:12px; color:#9CA3AF; text-transform:uppercase; letter-spacing:0.5px;">Event Industry Professional Network</p>
  </div>

  <div style="padding: 28px 24px;">

  <p>Hi ${data.firstName},</p>

  <p>Welcome to EventLink — the UK's verified event crew platform.</p>

  <p>You can now post jobs and search profiles across our growing network of verified freelance technicians — sound engineers, lighting technicians, AV technicians, riggers, stage managers, production managers and more.</p>

  <p>Every profile on EventLink includes confirmed credentials, a reliability score from past employers, and LinkedIn-verified references. <strong>You're not hiring on hope — you're hiring on evidence.</strong></p>

  <p>Watch this short tutorial to see how to post your first job:</p>

  <a href="https://www.youtube.com/watch?v=2JxKSwMq5hE" target="_blank" style="display:block; margin: 24px 0;">
    <img
      src="https://img.youtube.com/vi/2JxKSwMq5hE/maxresdefault.jpg"
      alt="Watch: How to Post a Job on EventLink"
      width="560"
      style="width:100%; max-width:560px; border-radius:8px; border:3px solid #4F46E5; display:block;"
    />
  </a>

  <p style="margin: 24px 0;">
    <a href="${SITE_URL}/post-job" style="background-color:#4F46E5; color:#ffffff; padding:12px 24px; text-decoration:none; border-radius:6px; font-weight:bold; display:inline-block;">
      Post My First Job Now →
    </a>
  </p>

  <hr style="border:none; border-top:1px solid #E5E7EB; margin:24px 0;">

  <p style="font-size:14px; color:#374151;"><strong>What you can do on EventLink:</strong></p>
  <ul style="font-size:14px; color:#374151; padding-left:20px; line-height:1.8;">
    <li>Post a job and reach matching freelancers instantly</li>
    <li>Search verified profiles directly from the Crew Board</li>
    <li>Save trusted crew to your pool for fast re-hiring</li>
    <li>Rate freelancers after the job to help the community</li>
  </ul>

  <hr style="border:none; border-top:1px solid #E5E7EB; margin:24px 0;">

  <p>If you have any questions or would like a quick walkthrough, reply to this email and I'll get back to you personally.</p>

  <p>Loris<br>
  Founder, EventLink<br>
  <a href="${SITE_URL}" style="color:#4F46E5;">eventlink.one</a></p>

  <p style="font-size:13px; color:#6B7280;">
    P.S. If you have a crew call coming up and want us to match you with the right freelancers directly, just reply with the details — happy to help personally while the platform is in its early stages.
  </p>

  <hr style="border:none; border-top:1px solid #E5E7EB; margin:24px 0;">

  <p style="font-size:11px; color:#9CA3AF; text-align:center;">
    You're receiving this because you created an account on EventLink.<br>
    <a href="${data.unsubscribeUrl}" style="color:#9CA3AF;">Unsubscribe</a>
  </p>

  </div>

</body>
</html>`,
  };
}

/**
 * Shared wrapper for the "complete your profile" nudge drip series.
 * Navy header, hidden preheader, blue CTA to the dashboard (same link as the
 * welcome email), and the standard unsubscribe footer.
 */
function profileNudgeEmail(opts: {
  preheader: string;
  bodyHtml: string;
  unsubscribeUrl: string;
  /** CTA button label. Defaults to "Create your profile →". */
  ctaText?: string;
  /** CTA button target. Defaults to the dashboard. */
  ctaHref?: string;
  /** Optional content between the CTA button and the unsubscribe footer. */
  footerHtml?: string;
}): string {
  const ctaText = opts.ctaText ?? "Create your profile →";
  const ctaHref = opts.ctaHref ?? `${SITE_URL}/dashboard`;
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: Arial, sans-serif; font-size: 15px; color: #1F2937; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 0;">

  <div style="display:none; max-height:0; overflow:hidden; opacity:0; color:transparent; height:0; width:0;">${opts.preheader}</div>

  <div style="background-color:#1B2A4A; padding:28px 36px 20px 36px; border-bottom:4px solid #D8690E; border-radius:8px 8px 0 0;">
    <p style="margin:0; font-size:22px; font-weight:bold; color:#D8690E; letter-spacing:1px;">EventLink</p>
    <p style="margin:4px 0 0 0; font-size:12px; color:#9CA3AF; text-transform:uppercase; letter-spacing:0.5px;">Event Industry Professional Network</p>
  </div>

  <div style="padding: 28px 24px;">

  ${opts.bodyHtml}

  <p style="margin: 24px 0;">
    <a href="${ctaHref}" style="background-color:#4F46E5; color:#ffffff; padding:12px 24px; text-decoration:none; border-radius:6px; font-weight:bold; display:inline-block;">
      ${ctaText}
    </a>
  </p>

  ${opts.footerHtml ?? ""}

  <hr style="border:none; border-top:1px solid #E5E7EB; margin:24px 0;">

  <p style="font-size:11px; color:#9CA3AF; text-align:center;">
    You're receiving this because you created an account on EventLink.<br>
    <a href="${opts.unsubscribeUrl}" style="color:#9CA3AF;">Unsubscribe</a>
  </p>

  </div>

</body>
</html>`;
}

const RIPE_DISCLAIMER = `<p style="font-size:12px; color:#6B7280; margin-top:20px;">Cover is provided by Ripe, not EventLink. Terms and eligibility apply.</p>`;

/** Profile nudge 1 — sent the Wednesday after a freelancer is 7+ days old with no profile. */
export function profileNudgeEmail1(data: { unsubscribeUrl: string }): {
  subject: string;
  html: string;
} {
  return {
    subject: "The part of EventLink you can use today",
    html: profileNudgeEmail({
      preheader: "Free bookkeeping for freelance event crew — no subscription.",
      unsubscribeUrl: data.unsubscribeUrl,
      ctaText: "Open your Books →",
      ctaHref: `${SITE_URL}/dashboard?tab=books`,
      bodyHtml: `
  <p>You joined EventLink a week or so ago, and you might be waiting for the right job to come along before you do anything else.</p>

  <p>You don't have to wait. <strong>EventLink Books</strong> works from today, whether or not you've ever been booked through us.</p>

  <ul style="padding-left:20px; line-height:1.8;">
    <li>Log the jobs you're already doing, however you got them.</li>
    <li>Keep receipts, mileage and expenses together instead of in a drawer.</li>
    <li>Send invoices that look like they came from a business.</li>
    <li>UK freelancers get a running tax estimate and the quarterly figures HMRC will want.</li>
  </ul>

  <p>It's free. There's no subscription and nothing to cancel.</p>`,
    }),
  };
}

/** Profile nudge 2 — sent the following Sunday if still no profile. */
export function profileNudgeEmail2(data: { unsubscribeUrl: string }): {
  subject: string;
  html: string;
} {
  return {
    subject: "Your profile, and 55% off public liability cover",
    html: profileNudgeEmail({
      preheader: "Create your free profile to unlock the Ripe offer.",
      unsubscribeUrl: data.unsubscribeUrl,
      ctaText: "Create your profile →",
      ctaHref: `${SITE_URL}/dashboard?tab=profile`,
      bodyHtml: `
  <p>Two things worth ten minutes this week.</p>

  <p><strong>Your profile.</strong> It's how event companies find you on EventLink, and it works as a digital business card — your experience, CV, references, certificates and insurance, shared with a client as a link or a QR code.</p>

  <p><strong>Your insurance.</strong> EventLink members get <strong>55% off public liability cover with Ripe</strong>. Create your profile to unlock it.</p>`,
      footerHtml: RIPE_DISCLAIMER,
    }),
  };
}

/** Profile nudge 3 — sent the following Tuesday if still no profile. */
export function profileNudgeEmail3(data: { unsubscribeUrl: string }): {
  subject: string;
  html: string;
} {
  return {
    subject: "Let your clients send you jobs directly",
    html: profileNudgeEmail({
      preheader: "One link your clients can use — no account needed at their end.",
      unsubscribeUrl: data.unsubscribeUrl,
      ctaText: "Create your profile →",
      ctaHref: `${SITE_URL}/dashboard?tab=profile`,
      bodyHtml: `
  <p>Here's the one most people don't expect.</p>

  <p>You can send a client your own link, and they can send you a job straight through it — the dates, the location, the rate. It lands in your dashboard, and it feeds into your Books once the job is confirmed. They don't need an EventLink account to do it.</p>

  <p>No more signing up to a different booking system for every company you work for.</p>

  <p>You'll need a profile to get your link, which takes a few minutes — and it still unlocks <strong>55% off public liability cover with Ripe</strong> while you're there.</p>`,
      footerHtml: RIPE_DISCLAIMER,
    }),
  };
}

/**
 * Batch job notification email template (automated batch window sends)
 */
export function batchJobNotifyEmail(data: {
  recipientFirstName: string;
  jobs: Array<{
    title: string;
    employerName: string;
    location: string;
    payRate: string;
    eventDate: string;
    descriptionPreview: string;
    jobUrl: string;
  }>;
  dashboardUrl: string;
  unsubscribeUrl: string;
  isUrgent?: boolean;
}): { subject: string; html: string } {
  const jobCount = data.jobs.length;

  const subject =
    data.isUrgent && jobCount === 1
      ? `Urgent — ${data.jobs[0].title} needed in ${data.jobs[0].location} ${data.jobs[0].eventDate}`
      : jobCount === 1
        ? `New job on EventLink — ${data.jobs[0].title} in ${data.jobs[0].location}`
        : `${jobCount} new jobs on EventLink matching your profile`;

  const jobCards = data.jobs
    .map(
      (job) => `
    <div style="border:1px solid #e5e5e5; border-radius:8px; padding:16px 20px; margin:16px 0; background:#fafafa;">
      <p style="margin:0 0 6px 0; font-size:16px; font-weight:600; color:#D8690E;">${job.title}</p>
      <p style="margin:0 0 4px 0; color:#444;">${job.employerName} &middot; ${job.location} &middot; ${job.payRate}</p>
      <p style="margin:0 0 8px 0; color:#666; font-size:14px;">${job.eventDate}</p>
      ${job.descriptionPreview ? `<p style="margin:0 0 10px 0; font-size:14px; color:#444;">${job.descriptionPreview}</p>` : ""}
      <a href="${job.jobUrl}" style="display:inline-block; padding:8px 20px; background:linear-gradient(135deg,#D8690E 0%,#ff8c42 100%); color:#fff; text-decoration:none; border-radius:6px; font-weight:600; font-size:14px;">View &amp; Apply &rarr;</a>
    </div>
  `
    )
    .join("");

  const content = `
    <p>Hi ${data.recipientFirstName},</p>
    <p>Here are the latest jobs on EventLink that match your skills and location.</p>
    ${jobCards}
    <p style="margin-top:24px;">Keep your profile and availability up to date so employers can find you.</p>
    <p><a href="${data.dashboardUrl}" class="button">View your profile</a></p>
    <p style="color:#666; font-size:13px;">
      You're receiving this because you have a verified profile on EventLink.<br/>
      <a href="${data.unsubscribeUrl}" style="color:#D8690E;">Unsubscribe from job alerts</a>
    </p>
  `;

  return { subject, html: masterTemplate(content) };
}

/**
 * Admin "Notify Freelancers" — single job notification template
 */
export function singleJobNotifyEmail(data: {
  recipientFirstName: string;
  jobTitle: string;
  employerName: string;
  location: string;
  payRate: string;
  eventDate: string;
  descriptionPreview: string;
  jobUrl: string;
  unsubscribeUrl: string;
}): { subject: string; html: string } {
  const content = `
    <p>Hi ${data.recipientFirstName},</p>
    <p>A new job matching your profile has just been posted on EventLink.</p>
    <div style="background-color: #f9f9f9; border: 1px solid #e5e5e5; padding: 20px; margin: 20px 0; border-radius: 8px;">
      <h3 style="margin: 0 0 12px 0; color: #D8690E;">${data.jobTitle}</h3>
      <p style="margin: 6px 0;">${data.employerName} &middot; ${data.location} &middot; ${data.payRate}</p>
      <p style="margin: 6px 0; color: #666;">${data.eventDate}</p>
      ${data.descriptionPreview ? `<p style="margin: 12px 0 0 0; font-size: 14px; color: #444;">${data.descriptionPreview}</p>` : ""}
    </div>
    <p>
      <a href="${data.jobUrl}" class="button">View full job and apply</a>
    </p>
    <p>Your EventLink profile is live and visible to employers.</p>
    <p>Make sure you request credentials from your current and past clients using <strong>Built My Reputation</strong> in the header of your dashboard.</p>
    <p style="color: #666; font-size: 13px;">
      You're receiving this because you have a verified profile on EventLink.<br/>
      <a href="${data.unsubscribeUrl}" style="color: #D8690E;">Unsubscribe from job alerts</a>
    </p>
  `;

  return {
    subject: `New job on EventLink — ${data.jobTitle} in ${data.location}`,
    html: masterTemplate(content),
  };
}

/**
 * Guest job — confirm & publish email
 */
export function guestJobConfirmEmail(data: {
  contactName: string;
  jobTitle: string;
  confirmUrl: string;
}): { subject: string; html: string } {
  const content = `
    <h2>✅ Confirm your job post</h2>
    <p>Hi ${data.contactName},</p>
    <p>
      We received your request to post <strong>&ldquo;${data.jobTitle}&rdquo;</strong> on EventLink.
      Click the button below to confirm and publish it. This link expires in&nbsp;24&nbsp;hours.
    </p>
    <p>
      <a href="${data.confirmUrl}" class="button">Confirm &amp; Publish Job</a>
    </p>
    <p style="color: #666; font-size: 13px;">
      Or copy this link into your browser:<br/>
      <span style="color: #D8690E; word-break: break-all;">${data.confirmUrl}</span>
    </p>
    <p style="color: #666; font-size: 13px;">
      If you didn&rsquo;t submit a job post, you can safely ignore this email.
      This link is single-use and will expire automatically.
    </p>
  `;
  return {
    subject: `Confirm your job post on EventLink: "${data.jobTitle}"`,
    html: masterTemplate(content),
  };
}

/**
 * Direct offer — magic link to send a job straight to one freelancer.
 */
export function directOfferConfirmEmail(data: {
  contactName: string;
  freelancerName: string;
  jobTitle: string;
  confirmUrl: string;
}): { subject: string; html: string } {
  const content = `
    <h2>✅ Confirm your job offer</h2>
    <p>Hi ${data.contactName},</p>
    <p>
      You're sending <strong>&ldquo;${data.jobTitle}&rdquo;</strong> directly to
      <strong>${data.freelancerName}</strong> on EventLink. Click below to confirm —
      ${data.freelancerName.split(" ")[0]} sees it as soon as you do. This link expires in&nbsp;24&nbsp;hours.
    </p>
    <p>
      <a href="${data.confirmUrl}" class="button">Confirm &amp; Send Offer</a>
    </p>
    <p style="color: #666; font-size: 13px;">
      Or copy this link into your browser:<br/>
      <span style="color: #D8690E; word-break: break-all;">${data.confirmUrl}</span>
    </p>
    <p style="color: #666; font-size: 13px;">
      This offer goes only to ${data.freelancerName} — it is never listed publicly.
      If you didn&rsquo;t request this, you can safely ignore this email.
    </p>
  `;
  return {
    subject: `Confirm your job offer to ${data.freelancerName} on EventLink`,
    html: masterTemplate(content),
  };
}

/**
 * Direct offer — offer sent to the freelancer + set password CTA.
 */
export function directOfferSentEmail(data: {
  contactName: string;
  freelancerName: string;
  jobTitle: string;
  setPasswordUrl: string;
  hasToken: boolean;
}): { subject: string; html: string } {
  const ctaLabel = data.hasToken ? "Set Your Password &amp; Manage Offer" : "Create a Free Account";
  const ctaNote = data.hasToken
    ? "Set a password to track this offer, message directly and send more — your offer is already linked to your account."
    : "Create a free account using the same email address and your offer will be linked automatically.";
  const content = `
    <h2>🎉 Your offer is on its way!</h2>
    <p>Hi ${data.contactName},</p>
    <p>
      <strong>&ldquo;${data.jobTitle}&rdquo;</strong> has been sent to
      <strong>${data.freelancerName}</strong>. They'll see it in their dashboard and can accept or decline.
    </p>
    <hr style="border: none; border-top: 1px solid #eeeeee; margin: 24px 0;" />
    <p>${ctaNote}</p>
    <p>
      <a href="${data.setPasswordUrl}" class="button">${ctaLabel}</a>
    </p>
  `;
  return {
    subject: `Your offer to ${data.freelancerName} is on its way`,
    html: masterTemplate(content),
  };
}

/**
 * Guest job — job is live + set password CTA
 */
export function guestJobPublishedEmail(data: {
  contactName: string;
  jobTitle: string;
  jobUrl: string;
  setPasswordUrl: string;
  hasToken: boolean;
}): { subject: string; html: string } {
  const ctaLabel = data.hasToken ? "Set Your Password &amp; Manage Job" : "Create a Free Account";
  const ctaNote = data.hasToken
    ? "Set a password to manage applications, re-post jobs and more — your post is already linked to your account."
    : "Create a free account using the same email address and your post will be linked automatically.";
  const content = `
    <h2>🎉 Your job is live!</h2>
    <p>Hi ${data.contactName},</p>
    <p>
      <strong>&ldquo;${data.jobTitle}&rdquo;</strong> is now live on EventLink and visible to freelancers.
    </p>
    <p>
      <a href="${data.jobUrl}" class="button">View Your Job Post</a>
    </p>
    <hr style="border: none; border-top: 1px solid #eeeeee; margin: 24px 0;" />
    <p>${ctaNote}</p>
    <p>
      <a href="${data.setPasswordUrl}" class="button">${ctaLabel}</a>
    </p>
  `;
  return {
    subject: `Your job "${data.jobTitle}" is now live on EventLink`,
    html: masterTemplate(content),
  };
}

/**
 * Guest job — nudge reminder to confirm
 */
export function guestJobNudgeEmail(data: {
  contactName: string;
  jobTitle: string;
  confirmUrl: string;
}): { subject: string; html: string } {
  const content = `
    <h2>⏳ Still waiting on you!</h2>
    <p>Hi ${data.contactName},</p>
    <p>
      Your job post <strong>&ldquo;${data.jobTitle}&rdquo;</strong> is ready to go live on EventLink
      but we&rsquo;re still waiting for you to confirm it. Freelancers won&rsquo;t see it until
      you click the button below.
    </p>
    <p>
      <a href="${data.confirmUrl}" class="button">Confirm &amp; Publish Job</a>
    </p>
    <p style="color: #666; font-size: 13px;">
      Or copy this link:<br/>
      <span style="color: #D8690E; word-break: break-all;">${data.confirmUrl}</span>
    </p>
    <p style="color: #666; font-size: 13px;">
      This is a one-time reminder. The link expires 24&nbsp;hours after your original submission.
      If you didn&rsquo;t request this, you can safely ignore it.
    </p>
  `;
  return {
    subject: `Reminder: confirm your job post on EventLink — "${data.jobTitle}"`,
    html: masterTemplate(content),
  };
}

/**
 * Guest job — new application notification
 */
export function guestApplicationNotificationEmail(data: {
  contactName: string;
  jobTitle: string;
  freelancerName: string;
  freelancerTitle?: string;
  coverLetterPreview?: string;
  viewUrl: string;
  setPasswordUrl: string;
  hasToken: boolean;
}): { subject: string; html: string } {
  const preview = data.coverLetterPreview
    ? data.coverLetterPreview.slice(0, 200) + (data.coverLetterPreview.length > 200 ? "\u2026" : "")
    : null;
  const ctaNote = data.hasToken
    ? "Set a password to manage all your applications in one place — your job is already linked."
    : "Create a free EventLink account to manage all your applications in one place.";
  const ctaLabel = data.hasToken ? "Set Password &amp; View Applications" : "Create a Free Account";
  const content = `
    <h2>📩 New application for &ldquo;${data.jobTitle}&rdquo;</h2>
    <p>Hi ${data.contactName},</p>
    <p>
      <strong>${data.freelancerName}</strong>${data.freelancerTitle ? ` &mdash; ${data.freelancerTitle}` : ""}
      has applied to your job posting on EventLink.
    </p>
    ${
      preview
        ? `
    <div style="background-color: #f9f9f9; border-left: 4px solid #D8690E; padding: 16px; margin: 16px 0; border-radius: 4px;">
      <p style="margin: 0; font-style: italic;">&ldquo;${preview}&rdquo;</p>
    </div>`
        : ""
    }
    <p>
      <a href="${data.viewUrl}" class="button">View Application</a>
    </p>
    <p style="color: #666; font-size: 13px; word-break: break-all;">
      Or copy this link: <span style="color: #D8690E;">${data.viewUrl}</span>
    </p>
    <hr style="border: none; border-top: 1px solid #eeeeee; margin: 24px 0;" />
    <p>${ctaNote}</p>
    <p>
      <a href="${data.setPasswordUrl}" class="button">${ctaLabel}</a>
    </p>
  `;
  return {
    subject: `New application for your job "${data.jobTitle}" on EventLink`,
    html: masterTemplate(content),
  };
}

// ─── FMS: Enquiry email templates ────────────────────────────────────────────

export function generateAvailabilityEnquiryEmail(data: {
  freelancerFirstName: string;
  employerName: string;
  eventTitle: string;
  eventDate: string;
  callTime?: string;
  venueAddress?: string;
  roleRequired?: string;
  agreedRate?: string;
  additionalNotes?: string;
  responseToken: string;
  baseUrl: string;
}): { subject: string; html: string } {
  const respondUrl = `${data.baseUrl}/enquiry/respond?token=${data.responseToken}`;
  const content = `
    <h2>Availability check: ${data.eventTitle}</h2>
    <p>Hi ${data.freelancerFirstName},</p>
    <p><strong>${data.employerName}</strong> wants to check your availability for an upcoming event.</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr><td style="padding:6px 0;color:#666;width:140px;">Event</td><td><strong>${data.eventTitle}</strong></td></tr>
      <tr><td style="padding:6px 0;color:#666;">Date</td><td>${data.eventDate}</td></tr>
      ${data.callTime ? `<tr><td style="padding:6px 0;color:#666;">Call time</td><td>${data.callTime}</td></tr>` : ""}
      ${data.venueAddress ? `<tr><td style="padding:6px 0;color:#666;">Venue</td><td>${data.venueAddress}</td></tr>` : ""}
      ${data.roleRequired ? `<tr><td style="padding:6px 0;color:#666;">Role</td><td>${data.roleRequired}</td></tr>` : ""}
      ${data.agreedRate ? `<tr><td style="padding:6px 0;color:#666;">Rate</td><td>${data.agreedRate}</td></tr>` : ""}
    </table>
    ${data.additionalNotes ? `<p><strong>Notes:</strong> ${data.additionalNotes}</p>` : ""}
    <p>
      <a href="${respondUrl}" class="button">Respond to Availability Check</a>
    </p>
    <p style="color:#666;font-size:13px;">Or copy this link: <span style="color:#D8690E;">${respondUrl}</span></p>
  `;
  return {
    subject: `Availability check: ${data.eventTitle} on ${data.eventDate}`,
    html: masterTemplate(content),
  };
}

export function generateEnquiryCancelledEmail(data: {
  freelancerFirstName: string;
  employerName: string;
  eventTitle: string;
  eventDate: string;
}): string {
  const content = `
    <h2>Availability check cancelled</h2>
    <p>Hi ${data.freelancerFirstName},</p>
    <p><strong>${data.employerName}</strong> has cancelled their availability check for the following event:</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr><td style="padding:6px 0;color:#666;width:140px;">Event</td><td><strong>${data.eventTitle}</strong></td></tr>
      <tr><td style="padding:6px 0;color:#666;">Date</td><td>${data.eventDate}</td></tr>
    </table>
    <p>No further action is needed from you.</p>
  `;
  return masterTemplate(content);
}

export function generateEnquiryUpdatedEmail(data: {
  freelancerFirstName: string;
  employerName: string;
  eventTitle: string;
  eventDate: string;
  eventEndDate?: string;
  callTime?: string;
  venueAddress?: string;
  responseToken: string;
  baseUrl: string;
}): string {
  const respondUrl = `${data.baseUrl}/enquiry/respond?token=${data.responseToken}`;
  const content = `
    <h2>Updated event details: ${data.eventTitle}</h2>
    <p>Hi ${data.freelancerFirstName},</p>
    <p><strong>${data.employerName}</strong> has updated the details of an event you were checked for.</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr><td style="padding:6px 0;color:#666;width:140px;">Event</td><td><strong>${data.eventTitle}</strong></td></tr>
      <tr><td style="padding:6px 0;color:#666;">Date</td><td>${data.eventDate}${data.eventEndDate ? ` &ndash; ${data.eventEndDate}` : ""}</td></tr>
      ${data.callTime ? `<tr><td style="padding:6px 0;color:#666;">Call time</td><td>${data.callTime}</td></tr>` : ""}
      ${data.venueAddress ? `<tr><td style="padding:6px 0;color:#666;">Venue</td><td>${data.venueAddress}</td></tr>` : ""}
    </table>
    <p>Please review the updated details and confirm your availability.</p>
    <p>
      <a href="${respondUrl}" class="button">Review Updated Details</a>
    </p>
    <p style="color:#666;font-size:13px;">Or copy this link: <span style="color:#D8690E;">${respondUrl}</span></p>
  `;
  return masterTemplate(content);
}

export function generateEnquiryRemovedEmail(data: {
  freelancerFirstName: string;
  employerName: string;
  eventTitle: string;
  eventDate: string;
}): string {
  const content = `
    <h2>Availability check withdrawn</h2>
    <p>Hi ${data.freelancerFirstName},</p>
    <p><strong>${data.employerName}</strong> has withdrawn their availability check for the following event:</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr><td style="padding:6px 0;color:#666;width:140px;">Event</td><td><strong>${data.eventTitle}</strong></td></tr>
      <tr><td style="padding:6px 0;color:#666;">Date</td><td>${data.eventDate}</td></tr>
    </table>
    <p>No action is required. You have been removed from this availability check.</p>
  `;
  return masterTemplate(content);
}

export function generateBriefEmail(data: {
  freelancerFirstName: string;
  employerName: string;
  eventTitle: string;
  eventDate: string;
  callTime?: string;
  venueAddress?: string;
  roleRequired?: string;
  agreedRate?: string;
  details?: string;
  dresscode?: string;
  parkingInfo?: string;
  contactOnDay?: string;
  scheduleNotes?: string;
  hasAttachments: boolean;
  acknowledgeToken: string;
  baseUrl: string;
}): string {
  const ackUrl = `${data.baseUrl}/brief/acknowledge?token=${data.acknowledgeToken}`;
  const content = `
    <h2>Job brief: ${data.eventTitle}</h2>
    <p>Hi ${data.freelancerFirstName},</p>
    <p>Your employer <strong>${data.employerName}</strong> has sent you a brief for the following booking.</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr><td style="padding:6px 0;color:#666;width:160px;">Event</td><td><strong>${data.eventTitle}</strong></td></tr>
      <tr><td style="padding:6px 0;color:#666;">Date</td><td>${data.eventDate}</td></tr>
      ${data.callTime ? `<tr><td style="padding:6px 0;color:#666;">Call time</td><td>${data.callTime}</td></tr>` : ""}
      ${data.venueAddress ? `<tr><td style="padding:6px 0;color:#666;">Venue</td><td>${data.venueAddress}</td></tr>` : ""}
      ${data.roleRequired ? `<tr><td style="padding:6px 0;color:#666;">Role</td><td>${data.roleRequired}</td></tr>` : ""}
      ${data.agreedRate ? `<tr><td style="padding:6px 0;color:#666;">Agreed rate</td><td>${data.agreedRate}</td></tr>` : ""}
      ${data.dresscode ? `<tr><td style="padding:6px 0;color:#666;">Dress code</td><td>${data.dresscode}</td></tr>` : ""}
      ${data.parkingInfo ? `<tr><td style="padding:6px 0;color:#666;">Parking</td><td>${data.parkingInfo}</td></tr>` : ""}
      ${data.contactOnDay ? `<tr><td style="padding:6px 0;color:#666;">Contact on day</td><td>${data.contactOnDay}</td></tr>` : ""}
    </table>
    ${data.details ? `<p><strong>Details:</strong> ${data.details}</p>` : ""}
    ${data.scheduleNotes ? `<p><strong>Schedule notes:</strong> ${data.scheduleNotes}</p>` : ""}
    ${data.hasAttachments ? `<p>&#128206; This brief includes attachments. Please log in to EventLink to download them.</p>` : ""}
    <p>Please acknowledge receipt of this brief:</p>
    <p>
      <a href="${ackUrl}" class="button">Acknowledge Brief</a>
    </p>
    <p style="color:#666;font-size:13px;">Or copy this link: <span style="color:#D8690E;">${ackUrl}</span></p>
  `;
  return masterTemplate(content);
}

// ── FMS Billing Emails ────────────────────────────────────────────────────────

export function fmsTrialStartedEmail(data: {
  recipientName: string;
  recipientEmail: string;
  tier: string;
  trialEndsAt: Date;
  billingUrl: string;
}): { subject: string; html: string } {
  const ends = data.trialEndsAt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const content = `
    <h2>Your FMS free trial has started</h2>
    <p>Hi ${data.recipientName},</p>
    <p>Your <strong>EventLink FMS ${data.tier}</strong> free trial is now active. You have full access until <strong>${ends}</strong>.</p>
    <p>After your trial, you'll be charged automatically unless you cancel before that date.</p>
    <p><a href="${data.billingUrl}" class="button">View billing details</a></p>
    <p style="color:#666;font-size:13px;">Questions? Reply to this email and we'll help.</p>
  `;
  return {
    subject: `Your EventLink FMS trial has started`,
    html: masterTemplate(content),
  };
}

export function fmsTrialEndingSoonEmail(data: {
  recipientName: string;
  recipientEmail: string;
  tier: string;
  trialEndsAt: Date;
  billingUrl: string;
}): { subject: string; html: string } {
  const ends = data.trialEndsAt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const content = `
    <h2>Your FMS trial ends in 3 days</h2>
    <p>Hi ${data.recipientName},</p>
    <p>Your <strong>EventLink FMS ${data.tier}</strong> trial ends on <strong>${ends}</strong>.</p>
    <p>After that date your card will be charged automatically and you'll keep full access.</p>
    <p>Want to cancel before you're charged? You can do that from your billing page.</p>
    <p><a href="${data.billingUrl}" class="button">Manage subscription</a></p>
  `;
  return {
    subject: `Your EventLink FMS trial ends in 3 days`,
    html: masterTemplate(content),
  };
}

export function fmsPaymentReceivedEmail(data: {
  recipientName: string;
  recipientEmail: string;
  amountFormatted: string;
  invoiceUrl?: string;
  billingUrl: string;
}): { subject: string; html: string } {
  const invoiceLine = data.invoiceUrl
    ? `<p><a href="${data.invoiceUrl}" class="button">Download invoice</a></p>`
    : "";
  const content = `
    <h2>Payment received</h2>
    <p>Hi ${data.recipientName},</p>
    <p>We've received your payment of <strong>${data.amountFormatted}</strong> for EventLink FMS. Thank you.</p>
    ${invoiceLine}
    <p><a href="${data.billingUrl}" style="color:#D8690E;">View billing history</a></p>
  `;
  return {
    subject: `Payment received for EventLink FMS — ${data.amountFormatted}`,
    html: masterTemplate(content),
  };
}

export function fmsPaymentFailedEmail(data: {
  recipientName: string;
  recipientEmail: string;
  gracePeriodEnds: Date;
  billingUrl: string;
}): { subject: string; html: string } {
  const deadline = data.gracePeriodEnds.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const content = `
    <h2>Payment failed — action required</h2>
    <p>Hi ${data.recipientName},</p>
    <p>We were unable to collect your EventLink FMS subscription payment.</p>
    <p>Your access is still active while we retry, but <strong>if payment isn't resolved by ${deadline} your subscription will be suspended.</strong></p>
    <p>Please update your payment method to avoid any interruption.</p>
    <p><a href="${data.billingUrl}" class="button">Update payment method</a></p>
    <p style="color:#666;font-size:13px;">If you believe this is an error, reply to this email and we'll look into it.</p>
  `;
  return {
    subject: `Action required: EventLink FMS payment failed`,
    html: masterTemplate(content),
  };
}

export function fmsSubscriptionCancelledEmail(data: {
  recipientName: string;
  recipientEmail: string;
  accessEndsAt?: Date | null;
  billingUrl: string;
}): { subject: string; html: string } {
  const accessLine = data.accessEndsAt
    ? `<p>You'll keep access until <strong>${data.accessEndsAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</strong>, after which FMS features will no longer be available.</p>`
    : `<p>Your FMS access has now ended.</p>`;
  const content = `
    <h2>Your FMS subscription has been cancelled</h2>
    <p>Hi ${data.recipientName},</p>
    <p>Your EventLink FMS subscription has been cancelled.</p>
    ${accessLine}
    <p>You can resubscribe at any time from the FMS billing page.</p>
    <p><a href="${data.billingUrl}" class="button">Resubscribe</a></p>
  `;
  return {
    subject: `Your EventLink FMS subscription has been cancelled`,
    html: masterTemplate(content),
  };
}
