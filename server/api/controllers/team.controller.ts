import { Request, Response } from "express";
import { db } from "../config/db";
import { teamMembers, users, recruiter_profiles } from "../../../shared/schema";
import { eq, and } from "drizzle-orm";
import { sendEmail } from "../utils/emailService";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { canManageTeam, resolveTeamContextForUser } from "../utils/team.util";
import { computeUserRole, generateJWTToken } from "../utils/auth.util";
import { storage } from "../../storage";
import { SITE_URL } from "../config/site";

// ── Helpers ───────────────────────────────────────────────

async function getCompanyName(companyId: number): Promise<string> {
  const [profile] = await db
    .select({ company_name: recruiter_profiles.company_name })
    .from(recruiter_profiles)
    .where(eq(recruiter_profiles.user_id, companyId))
    .limit(1);
  return profile?.company_name || "Your Company";
}

function isOwnerOrAdmin(role: string | undefined) {
  return canManageTeam(role);
}

type InviteMembership = typeof teamMembers.$inferSelect;

async function getInviteMembership(token: string): Promise<InviteMembership | null> {
  const [membership] = await db
    .select()
    .from(teamMembers)
    .where(eq(teamMembers.inviteToken, token))
    .limit(1);
  return membership ?? null;
}

function inviteExpiryError(membership: InviteMembership): { status: number; error: string } | null {
  if (membership.inviteAccepted) {
    return { status: 404, error: "Invitation not found or already accepted" };
  }
  if (membership.inviteSentAt) {
    const sentAt = new Date(membership.inviteSentAt).getTime();
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    if (Date.now() - sentAt > sevenDays) {
      return {
        status: 410,
        error: "This invitation has expired. Please contact the company to send a new one.",
      };
    }
  }
  return null;
}

// ── GET /api/team ─────────────────────────────────────────
export async function getTeamMembers(req: Request, res: Response) {
  try {
    const companyId = req.companyId!;
    const userId = req.user!.id;

    const rows = await db
      .select({
        member: {
          id: teamMembers.id,
          userId: teamMembers.userId,
          role: teamMembers.role,
          inviteAccepted: teamMembers.inviteAccepted,
          invitedEmail: teamMembers.invitedEmail,
        },
        user: {
          id: users.id,
          email: users.email,
          first_name: users.first_name,
          last_name: users.last_name,
        },
        profile: {
          company_name: recruiter_profiles.company_name,
          company_logo_url: recruiter_profiles.company_logo_url,
        },
      })
      .from(teamMembers)
      .leftJoin(users, eq(teamMembers.userId, users.id))
      .leftJoin(recruiter_profiles, eq(recruiter_profiles.user_id, users.id))
      .where(eq(teamMembers.companyId, companyId));

    const members = rows.map(({ member, user, profile }) => ({
      member: {
        ...member,
        status: member.inviteAccepted ? "active" : "pending",
      },
      user: user?.id != null ? user : null,
      profile: profile?.company_name != null || profile?.company_logo_url != null ? profile : null,
    }));

    const isOwner = companyId === userId;
    const ownRow = rows.find((r) => r.member.userId === userId);
    const role: string = isOwner ? "owner" : (ownRow?.member.role ?? null)!;

    const companyName = await getCompanyName(companyId);
    const sub = await storage.getSubscription(companyId);
    const tier = sub?.tier ?? "pro";
    const seatLimit = tier === "teams" ? 10 : 1;
    const seatsUsed = members.filter((m) => m.member.status === "active").length;

    const delegateAccess = await storage.getTeamDelegateAccess(companyId);

    return res.json({
      team: { id: companyId, name: companyName, ownerId: companyId },
      role,
      isOwner,
      members,
      delegateAccess,
      seatLimit,
      seatsUsed,
    });
  } catch (error) {
    console.error("getTeamMembers error:", error);
    return res.status(500).json({ error: "Failed to fetch team members" });
  }
}

// ── POST /api/team/invite ─────────────────────────────────
export async function inviteTeamMember(req: Request, res: Response) {
  try {
    const companyId = req.companyId!;

    if (!isOwnerOrAdmin(req.teamRole)) {
      return res.status(403).json({ error: "Only owners and admins can invite team members" });
    }

    const { email, role = "manager", resend } = req.body;

    if (!email || typeof email !== "string") {
      return res.status(400).json({ error: "A valid email address is required" });
    }

    const validRoles = ["admin", "manager"];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ error: "Role must be admin or manager" });
    }

    // Enforce seat limit before creating a new invitation
    const sub = await storage.getSubscription(companyId);
    const tier = sub?.tier ?? "pro";
    const seatLimit = tier === "teams" ? 10 : 1;
    const activeMembers = await db
      .select()
      .from(teamMembers)
      .where(and(eq(teamMembers.companyId, companyId), eq(teamMembers.inviteAccepted, true)));
    if (activeMembers.length >= seatLimit) {
      return res.status(403).json({
        error: `Seat limit reached (${seatLimit}). Upgrade your plan to invite more members.`,
      });
    }

    // Check for existing invitation
    const [existing] = await db
      .select()
      .from(teamMembers)
      .where(
        and(eq(teamMembers.companyId, companyId), eq(teamMembers.invitedEmail, email.toLowerCase()))
      )
      .limit(1);

    if (existing && existing.inviteAccepted && !resend) {
      return res.status(409).json({ error: "This person is already an active team member" });
    }

    const companyName = await getCompanyName(companyId);
    const token = crypto.randomUUID();

    if (existing && !existing.inviteAccepted) {
      await db
        .update(teamMembers)
        .set({
          role,
          inviteToken: token,
          inviteSentAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(teamMembers.id, existing.id));
    } else if (!existing) {
      await db.insert(teamMembers).values({
        companyId,
        userId: null,
        role,
        invitedEmail: email.toLowerCase(),
        inviteToken: token,
        inviteAccepted: false,
        inviteSentAt: new Date(),
      });
    } else {
      return res.json({ success: true, message: "Member is already active" });
    }

    // Send invitation email
    const inviteUrl = `${SITE_URL}/join-team?token=${token}`;
    const roleLabel = role.charAt(0).toUpperCase() + role.slice(1);

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body { font-family: Arial, sans-serif; background: #f9f9f9; margin: 0; padding: 0; }
    .container { max-width: 600px; margin: 40px auto; background: white; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #D8690E 0%, #c45a08 100%); padding: 32px 40px; }
    .header h1 { color: white; margin: 0; font-size: 24px; }
    .body { padding: 32px 40px; }
    .body p { color: #444; line-height: 1.6; margin: 0 0 16px; }
    .button { display: inline-block; background: #D8690E; color: white !important; text-decoration: none; padding: 14px 28px; border-radius: 6px; font-weight: bold; font-size: 16px; margin: 16px 0; }
    .footer { background: #f5f5f5; padding: 20px 40px; font-size: 12px; color: #999; }
    .footer a { color: #D8690E; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>EventLink</h1>
    </div>
    <div class="body">
      <p>Hi,</p>
      <p>You have been invited to join the <strong>${companyName}</strong> team on EventLink as a <strong>${roleLabel}</strong>.</p>
      <p>EventLink is a platform for the UK events industry connecting employers with verified freelance technicians.</p>
      <p>Click the button below to accept your invitation and set up your account:</p>
      <a href="${inviteUrl}" class="button">Accept Invitation</a>
      <p style="color:#999;font-size:13px;">Or copy this link: <a href="${inviteUrl}" style="color:#D8690E;">${inviteUrl}</a></p>
      <p style="color:#999;font-size:13px;">This invitation expires in 7 days.</p>
    </div>
    <div class="footer">
      <p>The EventLink Team &middot; <a href="${SITE_URL}">eventlink.one</a></p>
      <p>You received this because someone at ${companyName} invited you to EventLink.</p>
    </div>
  </div>
</body>
</html>`;

    try {
      await sendEmail({
        to: email.toLowerCase(),
        subject: `You have been invited to join ${companyName} on EventLink`,
        html,
      });
    } catch (emailErr) {
      console.error("Failed to send invitation email:", emailErr);
    }

    return res.status(201).json({ success: true, message: `Invitation sent to ${email}` });
  } catch (error) {
    console.error("inviteTeamMember error:", error);
    return res.status(500).json({ error: "Failed to send invitation" });
  }
}

// ── GET /api/team/accept/:token  (unauthenticated — check token) ──
// ── POST /api/team/accept/:token (authenticated — complete link) ──
export async function acceptInvitation(req: Request, res: Response) {
  try {
    const { token } = req.params;

    const membership = await getInviteMembership(token);

    if (!membership) {
      return res.status(404).json({ error: "Invitation not found or already accepted" });
    }

    const expiryError = inviteExpiryError(membership);
    if (expiryError) {
      return res.status(expiryError.status).json({ error: expiryError.error });
    }

    if (req.method === "GET") {
      const companyName = await getCompanyName(membership.companyId);
      const existingUser = await storage.getUserByEmail(membership.invitedEmail);
      return res.json({
        requiresAuth: !req.user,
        invitedEmail: membership.invitedEmail,
        role: membership.role,
        companyName,
        accountExists: !!existingUser,
        emailVerified: existingUser?.email_verified ?? true,
        existingAccountRole: existingUser?.role ?? null,
      });
    }

    if (!req.user) {
      return res.status(401).json({ error: "You must be signed in to accept this invitation" });
    }

    const [acceptingUser] = await db
      .select({
        role: users.role,
        email_verified: users.email_verified,
      })
      .from(users)
      .where(eq(users.id, req.user.id))
      .limit(1);

    if (!acceptingUser) {
      return res.status(404).json({ error: "User account not found" });
    }

    if (!acceptingUser.email_verified) {
      await db
        .update(users)
        .set({
          email_verified: true,
          email_verification_token: null,
          email_verification_expires: null,
          updated_at: new Date(),
        })
        .where(eq(users.id, req.user.id));
    }

    if (acceptingUser.role === "freelancer") {
      return res.status(403).json({
        error: "freelancer_cannot_join_team",
        message:
          "Your account is registered as a freelancer. Team invitations are for employer accounts only. If you need to join a company team, please register with a new employer account.",
      });
    }

    if (req.user.id === membership.companyId) {
      return res.status(400).json({
        error: "owner_cannot_join_own_team",
        message:
          "You are the company account owner. You already have full access — you do not need to accept a team invitation.",
      });
    }

    const acceptingEmail = (req.user.email || "").toLowerCase().trim();
    const invitedEmail = membership.invitedEmail.toLowerCase().trim();
    if (acceptingEmail !== invitedEmail) {
      return res.status(403).json({
        error: "email_mismatch",
        message: `This invitation was sent to ${membership.invitedEmail}. Sign in with that email address to accept.`,
      });
    }

    if (membership.inviteAccepted) {
      return res.status(409).json({ error: "This invitation has already been accepted" });
    }

    const [existingLink] = await db
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.userId, req.user.id))
      .limit(1);

    if (existingLink && existingLink.id !== membership.id) {
      return res.status(409).json({
        error: "Your account is already linked to another company",
      });
    }

    const companyName = await getCompanyName(membership.companyId);

    await db
      .update(teamMembers)
      .set({
        userId: req.user.id,
        inviteAccepted: true,
        inviteAcceptedAt: new Date(),
        inviteToken: null,
        updatedAt: new Date(),
      })
      .where(eq(teamMembers.id, membership.id));

    return res.json({ success: true, companyName });
  } catch (error) {
    console.error("acceptInvitation error:", error);
    return res.status(500).json({ error: "Failed to process invitation" });
  }
}

// ── POST /api/team/register/:token (unauthenticated — create account + accept) ──
export async function registerTeamMember(req: Request, res: Response) {
  try {
    const { token } = req.params;
    const { email, password, first_name, last_name } = req.body ?? {};

    if (!email || !password || !first_name?.trim() || !last_name?.trim()) {
      return res.status(400).json({
        error: "Email, password, first name, and last name are required",
      });
    }

    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        error: "Password must be at least 8 characters",
      });
    }

    if (password.length > 128) {
      return res.status(400).json({ error: "Password too long" });
    }

    const membership = await getInviteMembership(token);
    if (!membership) {
      return res.status(404).json({ error: "Invitation not found or already accepted" });
    }

    const expiryError = inviteExpiryError(membership);
    if (expiryError) {
      return res.status(expiryError.status).json({ error: expiryError.error });
    }

    const normalizedEmail = email.toLowerCase().trim();
    if (normalizedEmail !== membership.invitedEmail.toLowerCase()) {
      return res.status(400).json({
        error: "email_mismatch",
        message: "The email must match the address this invitation was sent to.",
      });
    }

    const existingUser = await storage.getUserByEmail(normalizedEmail);
    if (existingUser) {
      return res.status(409).json({
        error: "account_exists",
        message:
          "An account with this email already exists. Please sign in to accept the invitation.",
      });
    }

    const companyName = await getCompanyName(membership.companyId);
    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          email: normalizedEmail,
          password: hashedPassword,
          first_name: first_name.trim(),
          last_name: last_name.trim(),
          role: "recruiter",
          email_verified: true,
          status: "active",
          auth_provider: "email",
          unsubscribe_token: crypto.randomBytes(32).toString("hex"),
        })
        .returning();

      await tx
        .update(teamMembers)
        .set({
          userId: user.id,
          inviteAccepted: true,
          inviteAcceptedAt: new Date(),
          inviteToken: null,
          updatedAt: new Date(),
        })
        .where(eq(teamMembers.id, membership.id));

      return user;
    });

    if (!newUser?.id) {
      return res.status(500).json({ error: "Failed to create account" });
    }

    await storage.updateUserLastLogin(newUser.id, "email");

    const userWithRole = computeUserRole(newUser);
    const jwtToken = generateJWTToken(userWithRole);
    const teamCtx = resolveTeamContextForUser(userWithRole.id, {
      companyId: membership.companyId,
      role: membership.role,
      inviteAccepted: true,
    });

    return res.status(201).json({
      message: "Account created and invitation accepted",
      token: jwtToken,
      companyName,
      user: {
        id: userWithRole.id,
        email: userWithRole.email,
        first_name: userWithRole.first_name,
        last_name: userWithRole.last_name,
        role: userWithRole.role,
        email_verified: true,
        auth_provider: "email",
        companyId: teamCtx.companyId,
        teamRole: teamCtx.teamRole,
        isTeamMember: teamCtx.isTeamMember,
      },
    });
  } catch (error: unknown) {
    console.error("registerTeamMember error:", error);
    const message = error instanceof Error ? error.message : "Failed to create account";
    if (message.includes("unique") || message.includes("duplicate")) {
      return res.status(409).json({
        error: "account_exists",
        message:
          "An account with this email already exists. Please sign in to accept the invitation.",
      });
    }
    return res.status(500).json({
      error: "Failed to create account",
      ...(process.env.NODE_ENV === "development" && { details: message }),
    });
  }
}

// ── PATCH /api/team/:id/role ──────────────────────────────
export async function updateTeamMemberRole(req: Request, res: Response) {
  try {
    const companyId = req.companyId!;
    const memberId = parseInt(req.params.id);
    const { role } = req.body;

    if (!isOwnerOrAdmin(req.teamRole)) {
      return res.status(403).json({ error: "Only owners and admins can change roles" });
    }

    const validRoles = ["admin", "manager"];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ error: "Role must be admin or manager" });
    }

    if (isNaN(memberId)) {
      return res.status(400).json({ error: "Invalid member ID" });
    }

    const [member] = await db
      .select()
      .from(teamMembers)
      .where(and(eq(teamMembers.id, memberId), eq(teamMembers.companyId, companyId)))
      .limit(1);

    if (!member) {
      return res.status(404).json({ error: "Team member not found" });
    }

    const [updated] = await db
      .update(teamMembers)
      .set({ role, updatedAt: new Date() })
      .where(eq(teamMembers.id, memberId))
      .returning();

    return res.json(updated);
  } catch (error) {
    console.error("updateTeamMemberRole error:", error);
    return res.status(500).json({ error: "Failed to update role" });
  }
}

// ── DELETE /api/team/:id ──────────────────────────────────
export async function removeTeamMember(req: Request, res: Response) {
  try {
    const companyId = req.companyId!;
    const memberId = parseInt(req.params.id);

    if (!isOwnerOrAdmin(req.teamRole)) {
      return res.status(403).json({ error: "Only owners and admins can remove team members" });
    }

    if (isNaN(memberId)) {
      return res.status(400).json({ error: "Invalid member ID" });
    }

    const [member] = await db
      .select()
      .from(teamMembers)
      .where(and(eq(teamMembers.id, memberId), eq(teamMembers.companyId, companyId)))
      .limit(1);

    if (!member) {
      return res.status(404).json({ error: "Team member not found" });
    }

    if (member.userId === companyId) {
      return res.status(400).json({
        error: "cannot_remove_company_owner",
        message:
          "The company owner cannot be removed from the team. Delete the team_members row for your own account if it was created by mistake.",
      });
    }

    await db.delete(teamMembers).where(eq(teamMembers.id, memberId));

    return res.json({ success: true });
  } catch (error) {
    console.error("removeTeamMember error:", error);
    return res.status(500).json({ error: "Failed to remove team member" });
  }
}

export async function grantDelegateAccess(req: Request, res: Response) {
  try {
    const companyId = req.companyId!;
    if (!isOwnerOrAdmin(req.teamRole)) {
      return res.status(403).json({ error: "Only owners and admins can manage delegate access" });
    }
    const { delegatorUserId, delegateUserId } = req.body;
    if (!delegatorUserId || !delegateUserId) {
      return res.status(400).json({ error: "delegatorUserId and delegateUserId are required" });
    }
    const access = await storage.grantDelegateAccess({
      companyId: companyId,
      delegatorUserId,
      delegateUserId,
      grantedByUserId: req.user!.id,
    });
    return res.json(access);
  } catch (error) {
    console.error("grantDelegateAccess error:", error);
    return res.status(500).json({ error: "Failed to grant delegate access" });
  }
}

export async function revokeDelegateAccess(req: Request, res: Response) {
  try {
    const companyId = req.companyId!;
    if (!isOwnerOrAdmin(req.teamRole)) {
      return res.status(403).json({ error: "Only owners and admins can manage delegate access" });
    }
    const { delegatorUserId, delegateUserId } = req.body;
    if (!delegatorUserId || !delegateUserId) {
      return res.status(400).json({ error: "delegatorUserId and delegateUserId are required" });
    }
    await storage.revokeDelegateAccess(companyId, delegatorUserId, delegateUserId);
    return res.json({ success: true });
  } catch (error) {
    console.error("revokeDelegateAccess error:", error);
    return res.status(500).json({ error: "Failed to revoke delegate access" });
  }
}
