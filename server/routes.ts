import type { Express, Request, Response, NextFunction } from "express";
import { type Server } from "http";
import { storage } from "./storage";
import OpenAI from "openai";
import bcrypt from "bcrypt";
import crypto from "crypto";
import multer from "multer";
import path from "path";
import fs from "fs";
import sgMail from "@sendgrid/mail";
import { 
  insertOrganizationSchema, 
  insertTeamSchema, 
  insertEventSchema,
  insertTournamentSchema,
  type OrgRole,
  type TeamRole,
} from "@shared/schema";
import { z } from "zod";

const uploadsDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `avatar-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [".jpg", ".jpeg", ".png", ".gif", ".webp"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"));
    }
  },
});

if (process.env.SENDGRID_API_KEY) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

async function sendInviteEmail(email: string, inviteUrl: string, teamName: string, inviterName: string, role: string) {
  if (!process.env.SENDGRID_API_KEY) {
    throw new Error("Email service is not configured. Please set up the SENDGRID_API_KEY secret.");
  }
  if (!process.env.SENDGRID_FROM_EMAIL) {
    throw new Error("Sender email is not configured. Please set the SENDGRID_FROM_EMAIL environment variable to a verified sender email.");
  }

  const fromEmail = process.env.SENDGRID_FROM_EMAIL;

  function formatRole(r: string) {
    switch (r) {
      case "team_manager": return "Team Manager";
      case "assistant_coach": return "Assistant Coach";
      default: return r.charAt(0).toUpperCase() + r.slice(1);
    }
  }

  const msg = {
    to: email,
    from: fromEmail,
    subject: `You're invited to join ${teamName} on SportSync`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; margin-bottom: 30px;">
          <h1 style="color: #0d9488; margin: 0;">SportSync</h1>
        </div>
        <h2 style="color: #333;">You're Invited!</h2>
        <p style="color: #555; font-size: 16px; line-height: 1.6;">
          ${inviterName} has invited you to join <strong>${teamName}</strong> as a <strong>${formatRole(role)}</strong>.
        </p>
        <p style="color: #555; font-size: 16px; line-height: 1.6;">
          Click the button below to create your account and join the team:
        </p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${inviteUrl}" style="display: inline-block; background: #0d9488; color: white; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 16px;">
            Join ${teamName}
          </a>
        </div>
        <p style="color: #888; font-size: 14px; line-height: 1.6;">
          Or copy and paste this link into your browser:<br>
          <a href="${inviteUrl}" style="color: #0d9488;">${inviteUrl}</a>
        </p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;" />
        <p style="color: #999; font-size: 12px;">This invitation expires in 7 days. If you didn't expect this email, you can safely ignore it.</p>
      </div>
    `,
  };

  await sgMail.send(msg);
  return true;
}

async function sendEventNotificationEmails(teamId: number, createdEvents: any[], creatorUserId: string) {
  if (!process.env.SENDGRID_API_KEY || !process.env.SENDGRID_FROM_EMAIL) {
    console.log("SendGrid not configured, skipping event notification emails");
    return;
  }

  const fromEmail = process.env.SENDGRID_FROM_EMAIL;
  const members = await storage.getTeamMembers(teamId);
  const team = await storage.getTeam(teamId);
  const creator = await storage.getUser(creatorUserId);
  if (!team || !creator) return;

  const recipientEmails = members
    .filter(m => m.user?.email && m.userId !== creatorUserId)
    .map(m => m.user!.email);

  if (recipientEmails.length === 0) return;

  const eventSummary = createdEvents.length === 1
    ? `<strong>${createdEvents[0].title}</strong> on ${new Date(createdEvents[0].startTime).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })} at ${new Date(createdEvents[0].startTime).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`
    : `<strong>${createdEvents[0].title}</strong> (${createdEvents.length} recurring events starting ${new Date(createdEvents[0].startTime).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })})`;

  const eventList = createdEvents.slice(0, 5).map(e =>
    `<li style="margin-bottom:4px;">${new Date(e.startTime).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} at ${new Date(e.startTime).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}${e.location ? ` — ${e.location}` : ""}</li>`
  ).join("");
  const moreText = createdEvents.length > 5 ? `<p style="color:#888;font-size:14px;">...and ${createdEvents.length - 5} more events</p>` : "";

  for (const email of recipientEmails) {
    try {
      await sgMail.send({
        to: email,
        from: fromEmail,
        subject: `New Event: ${createdEvents[0].title} — ${team.name}`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">
            <div style="text-align:center;margin-bottom:30px;">
              <h1 style="color:#0d9488;margin:0;">SportSync</h1>
            </div>
            <h2 style="color:#333;">New Event Scheduled</h2>
            <p style="color:#555;font-size:16px;line-height:1.6;">
              ${creator.firstName} ${creator.lastName} has scheduled a new event for <strong>${team.name}</strong>:
            </p>
            <div style="background:#f8fffe;border:1px solid #e0f2f1;border-radius:8px;padding:16px;margin:20px 0;">
              <p style="margin:0 0 8px;font-size:16px;">${eventSummary}</p>
              ${createdEvents[0].location ? `<p style="margin:0;color:#666;">Location: ${createdEvents[0].location}</p>` : ""}
              ${createdEvents.length > 1 ? `<ul style="margin-top:12px;padding-left:20px;color:#555;">${eventList}</ul>${moreText}` : ""}
            </div>
            <p style="color:#555;font-size:14px;">Log in to SportSync to RSVP and view full details.</p>
            <hr style="border:none;border-top:1px solid #eee;margin:30px 0;" />
            <p style="color:#999;font-size:12px;">You received this because you are a member of ${team.name}.</p>
          </div>
        `,
      });
    } catch (err) {
      console.error(`Failed to send event notification to ${email}:`, err);
    }
  }

  for (const event of createdEvents) {
    await storage.recordNotification(event.id, "event_created");
  }
}

async function sendEventReminderEmails(event: any) {
  if (!process.env.SENDGRID_API_KEY || !process.env.SENDGRID_FROM_EMAIL) return;

  const alreadySent = await storage.hasNotificationBeenSent(event.id, "event_reminder");
  if (alreadySent) return;

  const fromEmail = process.env.SENDGRID_FROM_EMAIL;
  const members = await storage.getTeamMembers(event.teamId);
  const team = await storage.getTeam(event.teamId);
  if (!team) return;

  const recipientEmails = members
    .filter(m => m.user?.email)
    .map(m => m.user!.email);

  if (recipientEmails.length === 0) return;

  const eventDate = new Date(event.startTime).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const eventTime = new Date(event.startTime).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

  for (const email of recipientEmails) {
    try {
      await sgMail.send({
        to: email,
        from: fromEmail,
        subject: `Reminder: ${event.title} tomorrow — ${team.name}`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">
            <div style="text-align:center;margin-bottom:30px;">
              <h1 style="color:#0d9488;margin:0;">SportSync</h1>
            </div>
            <h2 style="color:#333;">Event Reminder</h2>
            <p style="color:#555;font-size:16px;line-height:1.6;">
              This is a reminder that you have an upcoming event for <strong>${team.name}</strong>:
            </p>
            <div style="background:#fffbeb;border:1px solid #fef3c7;border-radius:8px;padding:16px;margin:20px 0;">
              <p style="margin:0 0 8px;font-size:18px;font-weight:bold;color:#333;">${event.title}</p>
              <p style="margin:0 0 4px;color:#555;">Date: ${eventDate}</p>
              <p style="margin:0 0 4px;color:#555;">Time: ${eventTime}</p>
              ${event.location ? `<p style="margin:0;color:#555;">Location: ${event.location}</p>` : ""}
            </div>
            <p style="color:#555;font-size:14px;">Log in to SportSync to RSVP or update your response.</p>
            <hr style="border:none;border-top:1px solid #eee;margin:30px 0;" />
            <p style="color:#999;font-size:12px;">You received this because you are a member of ${team.name}.</p>
          </div>
        `,
      });
    } catch (err) {
      console.error(`Failed to send reminder to ${email}:`, err);
    }
  }

  await storage.recordNotification(event.id, "event_reminder");
}

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  next();
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // ─── Auth Routes ───────────────────────────────────────────────

  app.post("/api/auth/register", async (req: Request, res: Response) => {
    try {
      const registerSchema = z.object({
        username: z.string().min(3, "Username must be at least 3 characters"),
        password: z.string().min(6, "Password must be at least 6 characters"),
        email: z.string().email("Invalid email address"),
        firstName: z.string().min(1, "First name is required"),
        lastName: z.string().min(1, "Last name is required"),
        phone: z.string().optional(),
        dateOfBirth: z.string().optional(),
      });
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid data", details: parsed.error.errors });
      }

      if (parsed.data.dateOfBirth) {
        const dob = new Date(parsed.data.dateOfBirth);
        const today = new Date();
        let age = today.getFullYear() - dob.getFullYear();
        const monthDiff = today.getMonth() - dob.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
          age--;
        }
        if (age < 18) {
          return res.status(400).json({ 
            error: "Players under 18 cannot create accounts. A parent or guardian must register and manage the player's profile." 
          });
        }
      }

      const existingUsername = await storage.getUserByUsername(parsed.data.username);
      if (existingUsername) {
        return res.status(409).json({ error: "Username already taken" });
      }
      const existingEmail = await storage.getUserByEmail(parsed.data.email);
      if (existingEmail) {
        return res.status(409).json({ error: "Email already in use" });
      }

      const hashedPassword = await bcrypt.hash(parsed.data.password, 10);
      const user = await storage.createUser({
        username: parsed.data.username,
        password: hashedPassword,
        email: parsed.data.email,
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        phone: parsed.data.phone,
        dateOfBirth: parsed.data.dateOfBirth ? new Date(parsed.data.dateOfBirth) : undefined,
      });

      req.session.userId = user.id;
      const { password: _, ...safeUser } = user;
      res.status(201).json(safeUser);
    } catch (error) {
      console.error("Error registering:", error);
      res.status(500).json({ error: "Failed to register" });
    }
  });

  app.post("/api/auth/login", async (req: Request, res: Response) => {
    try {
      const loginSchema = z.object({
        username: z.string().min(1),
        password: z.string().min(1),
      });
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Username and password are required" });
      }

      const user = await storage.getUserByUsername(parsed.data.username);
      if (!user) {
        return res.status(401).json({ error: "Invalid username or password" });
      }

      const validPassword = await bcrypt.compare(parsed.data.password, user.password);
      if (!validPassword) {
        return res.status(401).json({ error: "Invalid username or password" });
      }

      req.session.userId = user.id;
      const { password: _, ...safeUser } = user;
      res.json(safeUser);
    } catch (error) {
      console.error("Error logging in:", error);
      res.status(500).json({ error: "Failed to login" });
    }
  });

  app.post("/api/auth/logout", (req: Request, res: Response) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ error: "Failed to logout" });
      }
      res.clearCookie("connect.sid");
      res.json({ message: "Logged out" });
    });
  });

  app.get("/api/auth/me", async (req: Request, res: Response) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    try {
      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }
      const { password: _, ...safeUser } = user;

      const orgMemberships = await storage.getOrganizationsByUser(user.id);
      const teamMemberships = await storage.getTeamsByUser(user.id);

      const orgRoles: { orgId: number; orgName: string; role: OrgRole | undefined }[] = [];
      for (const org of orgMemberships) {
        const role = await storage.getUserOrgRole(org.id, user.id);
        orgRoles.push({ orgId: org.id, orgName: org.name, role });
      }

      const teamRoles: { teamId: number; teamName: string; role: TeamRole | undefined }[] = [];
      for (const team of teamMemberships) {
        const role = await storage.getUserTeamRole(team.id, user.id);
        teamRoles.push({ teamId: team.id, teamName: team.name, role });
      }

      res.json({ 
        ...safeUser, 
        orgRoles,
        teamRoles,
      });
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ error: "Failed to fetch user" });
    }
  });

  // ─── Public Invitation Routes (no auth required) ───────────────

  app.get("/api/invites/:token", async (req: Request, res: Response) => {
    try {
      const invite = await storage.getInvitationByToken(req.params.token);
      if (!invite) {
        return res.status(404).json({ error: "Invitation not found" });
      }
      if (invite.status !== "pending") {
        return res.status(410).json({ error: "This invitation has already been used or cancelled" });
      }
      if (new Date() > new Date(invite.expiresAt)) {
        await storage.updateInvitationStatus(invite.id, "expired");
        return res.status(410).json({ error: "This invitation has expired" });
      }

      const team = await storage.getTeam(invite.teamId);
      const inviter = await storage.getUser(invite.invitedBy);

      res.json({
        id: invite.id,
        email: invite.email,
        role: invite.role,
        teamName: team?.name || "Unknown Team",
        teamSport: team?.sport,
        organizationId: team?.organizationId,
        inviterName: inviter ? `${inviter.firstName} ${inviter.lastName}` : "A team admin",
        expiresAt: invite.expiresAt,
      });
    } catch (error) {
      console.error("Error fetching invitation:", error);
      res.status(500).json({ error: "Failed to fetch invitation" });
    }
  });

  app.post("/api/auth/register-invite", upload.single("avatar"), async (req: Request, res: Response) => {
    try {
      const registerSchema = z.object({
        token: z.string().min(1, "Invitation token is required"),
        username: z.string().min(3, "Username must be at least 3 characters"),
        password: z.string().min(6, "Password must be at least 6 characters"),
        firstName: z.string().min(1, "First name is required"),
        lastName: z.string().min(1, "Last name is required"),
        phone: z.string().optional(),
        dateOfBirth: z.string().optional(),
        playerFirstName: z.string().optional(),
        playerLastName: z.string().optional(),
        playerDateOfBirth: z.string().optional(),
        playerHeight: z.string().optional(),
      });
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid data", details: parsed.error.errors });
      }

      const invite = await storage.getInvitationByToken(parsed.data.token);
      if (!invite) {
        return res.status(404).json({ error: "Invitation not found" });
      }
      if (invite.status !== "pending") {
        return res.status(410).json({ error: "This invitation has already been used or cancelled" });
      }
      if (new Date() > new Date(invite.expiresAt)) {
        await storage.updateInvitationStatus(invite.id, "expired");
        return res.status(410).json({ error: "This invitation has expired" });
      }

      if (parsed.data.dateOfBirth) {
        const dob = new Date(parsed.data.dateOfBirth);
        const today = new Date();
        let age = today.getFullYear() - dob.getFullYear();
        const monthDiff = today.getMonth() - dob.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
          age--;
        }
        if (age < 18) {
          return res.status(400).json({
            error: "Players under 18 cannot create accounts. A parent or guardian must register and manage the player's profile."
          });
        }
      }

      const existingUsername = await storage.getUserByUsername(parsed.data.username);
      if (existingUsername) {
        return res.status(409).json({ error: "Username already taken" });
      }
      const existingEmail = await storage.getUserByEmail(invite.email);
      if (existingEmail) {
        return res.status(409).json({ error: "An account with this email already exists. Please log in instead." });
      }

      const hashedPassword = await bcrypt.hash(parsed.data.password, 10);
      const avatarUrl = req.file ? `/uploads/${req.file.filename}` : undefined;

      const user = await storage.createUser({
        username: parsed.data.username,
        password: hashedPassword,
        email: invite.email,
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        phone: parsed.data.phone,
        dateOfBirth: parsed.data.dateOfBirth ? new Date(parsed.data.dateOfBirth) : undefined,
        avatarUrl,
      });

      await storage.addTeamMember({
        teamId: invite.teamId,
        userId: user.id,
        role: invite.role as TeamRole,
        jerseyNumber: invite.jerseyNumber,
        position: invite.position,
        playerFirstName: parsed.data.playerFirstName,
        playerLastName: parsed.data.playerLastName,
        playerDateOfBirth: parsed.data.playerDateOfBirth,
        playerHeight: parsed.data.playerHeight,
      });

      const team = await storage.getTeam(invite.teamId);
      if (team) {
        const isOrgMember = await storage.isOrgMember(team.organizationId, user.id);
        if (!isOrgMember) {
          await storage.addOrgMember({
            organizationId: team.organizationId,
            userId: user.id,
            role: "member" as OrgRole,
          });
        }
      }

      await storage.updateInvitationStatus(invite.id, "accepted");

      req.session.userId = user.id;
      const { password: _, ...safeUser } = user;
      res.status(201).json(safeUser);
    } catch (error) {
      console.error("Error registering via invite:", error);
      res.status(500).json({ error: "Failed to register" });
    }
  });

  const express = await import("express");
  app.use("/uploads", express.default.static(uploadsDir));

  // ─── All routes below require authentication ───────────────────

  app.use("/api/organizations", requireAuth);
  app.use("/api/teams", requireAuth);
  app.use("/api/events", requireAuth);
  app.use("/api/messages", requireAuth);
  app.use("/api/user", requireAuth);
  app.use("/api/ai", requireAuth);

  // ─── Organizations (scoped to user memberships) ────────────────

  app.get("/api/organizations", async (req: Request, res: Response) => {
    try {
      const orgs = await storage.getOrganizationsByUser(req.session.userId!);
      res.json(orgs);
    } catch (error) {
      console.error("Error fetching organizations:", error);
      res.status(500).json({ error: "Failed to fetch organizations" });
    }
  });

  app.get("/api/organizations/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.session.userId!;
      const isMember = await storage.isOrgMember(id, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const org = await storage.getOrganization(id);
      if (!org) {
        return res.status(404).json({ error: "Organization not found" });
      }
      res.json(org);
    } catch (error) {
      console.error("Error fetching organization:", error);
      res.status(500).json({ error: "Failed to fetch organization" });
    }
  });

  app.post("/api/organizations", async (req: Request, res: Response) => {
    try {
      const parsed = insertOrganizationSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid data", details: parsed.error.errors });
      }
      const org = await storage.createOrganization(parsed.data);
      await storage.addOrgMember({
        organizationId: org.id,
        userId: req.session.userId!,
        role: "admin" as OrgRole,
      });
      res.status(201).json(org);
    } catch (error) {
      console.error("Error creating organization:", error);
      res.status(500).json({ error: "Failed to create organization" });
    }
  });

  app.patch("/api/organizations/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteOrg(id, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const org = await storage.updateOrganization(id, req.body);
      if (!org) {
        return res.status(404).json({ error: "Organization not found" });
      }
      res.json(org);
    } catch (error) {
      console.error("Error updating organization:", error);
      res.status(500).json({ error: "Failed to update organization" });
    }
  });

  app.delete("/api/organizations/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteOrg(id, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      await storage.deleteOrganization(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting organization:", error);
      res.status(500).json({ error: "Failed to delete organization" });
    }
  });

  // ─── Fee Options ─────────────────────────────────────

  app.get("/api/organizations/:id/fees", async (req: Request, res: Response) => {
    try {
      const orgId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const isMember = await storage.isOrgMember(orgId, userId);
      const superAdmin = await storage.isSuperAdmin(userId);
      if (!isMember && !superAdmin) {
        return res.status(403).json({ error: "Access denied" });
      }
      const fees = await storage.getFeeOptionsByOrg(orgId);
      res.json(fees);
    } catch (error) {
      console.error("Error fetching fee options:", error);
      res.status(500).json({ error: "Failed to fetch fee options" });
    }
  });

  app.post("/api/organizations/:id/fees", async (req: Request, res: Response) => {
    try {
      const orgId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteOrg(orgId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const { name, amount, frequency, attendance } = req.body;
      if (!amount || !frequency) {
        return res.status(400).json({ error: "Amount and frequency are required" });
      }
      if (!["weekly", "monthly", "yearly"].includes(frequency)) {
        return res.status(400).json({ error: "Frequency must be weekly, monthly, or yearly" });
      }
      const fee = await storage.createFeeOption({
        organizationId: orgId,
        name,
        amount: String(amount),
        frequency,
        attendance: attendance != null && attendance !== "" ? parseInt(attendance) || 0 : 0,
      });
      res.status(201).json(fee);
    } catch (error) {
      console.error("Error creating fee option:", error);
      res.status(500).json({ error: "Failed to create fee option" });
    }
  });

  app.delete("/api/organizations/:orgId/fees/:feeId", async (req: Request, res: Response) => {
    try {
      const orgId = parseInt(req.params.orgId);
      const feeId = parseInt(req.params.feeId);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteOrg(orgId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      await storage.deleteFeeOption(feeId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting fee option:", error);
      res.status(500).json({ error: "Failed to delete fee option" });
    }
  });

  // ─── Waivers ─────────────────────────────────────

  app.get("/api/organizations/:id/waivers", async (req: Request, res: Response) => {
    try {
      const orgId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const isMember = await storage.isOrgMember(orgId, userId);
      const superAdmin = await storage.isSuperAdmin(userId);
      if (!isMember && !superAdmin) {
        return res.status(403).json({ error: "Access denied" });
      }
      const orgWaivers = await storage.getWaiversByOrg(orgId);
      res.json(orgWaivers);
    } catch (error) {
      console.error("Error fetching waivers:", error);
      res.status(500).json({ error: "Failed to fetch waivers" });
    }
  });

  app.post("/api/organizations/:id/waivers", async (req: Request, res: Response) => {
    try {
      const orgId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteOrg(orgId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const { title, content } = req.body;
      if (!title || !content) {
        return res.status(400).json({ error: "Title and content are required" });
      }
      const waiver = await storage.createWaiver({ organizationId: orgId, title, content });
      res.status(201).json(waiver);
    } catch (error) {
      console.error("Error creating waiver:", error);
      res.status(500).json({ error: "Failed to create waiver" });
    }
  });

  app.patch("/api/waivers/:id", async (req: Request, res: Response) => {
    try {
      const waiverId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const waiver = await storage.getWaiver(waiverId);
      if (!waiver) {
        return res.status(404).json({ error: "Waiver not found" });
      }
      const canWrite = await storage.canWriteOrg(waiver.organizationId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const { title, content } = req.body;
      const updated = await storage.updateWaiver(waiverId, { title, content });
      res.json(updated);
    } catch (error) {
      console.error("Error updating waiver:", error);
      res.status(500).json({ error: "Failed to update waiver" });
    }
  });

  app.delete("/api/waivers/:id", async (req: Request, res: Response) => {
    try {
      const waiverId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const waiver = await storage.getWaiver(waiverId);
      if (!waiver) {
        return res.status(404).json({ error: "Waiver not found" });
      }
      const canWrite = await storage.canWriteOrg(waiver.organizationId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      await storage.deleteWaiver(waiverId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting waiver:", error);
      res.status(500).json({ error: "Failed to delete waiver" });
    }
  });

  app.get("/api/waivers/:id/signatures", async (req: Request, res: Response) => {
    try {
      const waiverId = parseInt(req.params.id);
      const waiver = await storage.getWaiver(waiverId);
      if (!waiver) {
        return res.status(404).json({ error: "Waiver not found" });
      }
      const userId = req.session.userId!;
      const isMember = await storage.isOrgMember(waiver.organizationId, userId);
      const superAdmin = await storage.isSuperAdmin(userId);
      if (!isMember && !superAdmin) {
        return res.status(403).json({ error: "Access denied" });
      }
      const sigs = await storage.getWaiverSignatures(waiverId);
      res.json(sigs);
    } catch (error) {
      console.error("Error fetching waiver signatures:", error);
      res.status(500).json({ error: "Failed to fetch signatures" });
    }
  });

  app.get("/api/team-members/:memberId/waivers", async (req: Request, res: Response) => {
    try {
      const memberId = parseInt(req.params.memberId);
      const sigs = await storage.getSignaturesForMember(memberId);
      res.json(sigs);
    } catch (error) {
      console.error("Error fetching member waivers:", error);
      res.status(500).json({ error: "Failed to fetch member waivers" });
    }
  });

  app.post("/api/waivers/:id/sign", async (req: Request, res: Response) => {
    try {
      const waiverId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const waiver = await storage.getWaiver(waiverId);
      if (!waiver) {
        return res.status(404).json({ error: "Waiver not found" });
      }
      const isMember = await storage.isOrgMember(waiver.organizationId, userId);
      const superAdmin = await storage.isSuperAdmin(userId);
      if (!isMember && !superAdmin) {
        return res.status(403).json({ error: "Access denied" });
      }
      const { teamMemberId, signedName } = req.body;
      if (!teamMemberId || !signedName) {
        return res.status(400).json({ error: "Team member ID and signed name are required" });
      }
      const sig = await storage.signWaiver({ waiverId, teamMemberId, signedName });
      res.status(201).json(sig);
    } catch (error) {
      console.error("Error signing waiver:", error);
      res.status(500).json({ error: "Failed to sign waiver" });
    }
  });

  // ─── Event Workouts ─────────────────────────────────────────────────

  async function isGymWorkoutTeam(teamId: number): Promise<boolean> {
    const team = await storage.getTeam(teamId);
    if (!team) return false;
    const org = await storage.getOrganization(team.organizationId);
    return org?.orgType === "Gym/Workout";
  }

  app.get("/api/events/:eventId/workouts", requireAuth, async (req: Request, res: Response) => {
    try {
      const eventId = parseInt(req.params.eventId);
      const event = await storage.getEvent(eventId);
      if (!event) {
        return res.status(404).json({ error: "Event not found" });
      }
      if (!(await isGymWorkoutTeam(event.teamId))) {
        return res.status(403).json({ error: "Workouts are only available for Gym/Workout organizations" });
      }
      const userId = req.session.userId!;
      const isMember = await storage.isTeamMember(event.teamId, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const workouts = await storage.getWorkoutsByEvent(eventId);
      res.json(workouts);
    } catch (error) {
      console.error("Error fetching workouts:", error);
      res.status(500).json({ error: "Failed to fetch workouts" });
    }
  });

  app.get("/api/teams/:teamId/workouts", requireAuth, async (req: Request, res: Response) => {
    try {
      const teamId = parseInt(req.params.teamId);
      if (!(await isGymWorkoutTeam(teamId))) {
        return res.status(403).json({ error: "Workouts are only available for Gym/Workout organizations" });
      }
      const userId = req.session.userId!;
      const isMember = await storage.isTeamMember(teamId, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const workouts = await storage.getWorkoutsByTeam(teamId);
      res.json(workouts);
    } catch (error) {
      console.error("Error fetching team workouts:", error);
      res.status(500).json({ error: "Failed to fetch team workouts" });
    }
  });

  app.post("/api/events/:eventId/workouts", requireAuth, async (req: Request, res: Response) => {
    try {
      const eventId = parseInt(req.params.eventId);
      const event = await storage.getEvent(eventId);
      if (!event) {
        return res.status(404).json({ error: "Event not found" });
      }
      if (!(await isGymWorkoutTeam(event.teamId))) {
        return res.status(403).json({ error: "Workouts are only available for Gym/Workout organizations" });
      }
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteTeam(event.teamId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const workoutSchema = z.object({
        title: z.string().min(1, "Title is required"),
        description: z.string().optional(),
        exercises: z.string().optional(),
      });
      const parsed = workoutSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid data", details: parsed.error.errors });
      }
      const workout = await storage.createWorkout({
        eventId,
        title: parsed.data.title,
        description: parsed.data.description,
        exercises: parsed.data.exercises,
        createdBy: userId,
      });
      res.status(201).json(workout);
    } catch (error) {
      console.error("Error creating workout:", error);
      res.status(500).json({ error: "Failed to create workout" });
    }
  });

  app.patch("/api/workouts/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const workoutId = parseInt(req.params.id);
      const workout = await storage.getWorkout(workoutId);
      if (!workout) {
        return res.status(404).json({ error: "Workout not found" });
      }
      const event = await storage.getEvent(workout.eventId);
      if (!event) {
        return res.status(404).json({ error: "Event not found" });
      }
      if (!(await isGymWorkoutTeam(event.teamId))) {
        return res.status(403).json({ error: "Workouts are only available for Gym/Workout organizations" });
      }
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteTeam(event.teamId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const updateSchema = z.object({
        title: z.string().min(1).optional(),
        description: z.string().optional(),
        exercises: z.string().optional(),
      });
      const parsed = updateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid data", details: parsed.error.errors });
      }
      const updated = await storage.updateWorkout(workoutId, parsed.data);
      res.json(updated);
    } catch (error) {
      console.error("Error updating workout:", error);
      res.status(500).json({ error: "Failed to update workout" });
    }
  });

  app.delete("/api/workouts/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const workoutId = parseInt(req.params.id);
      const workout = await storage.getWorkout(workoutId);
      if (!workout) {
        return res.status(404).json({ error: "Workout not found" });
      }
      const event = await storage.getEvent(workout.eventId);
      if (!event) {
        return res.status(404).json({ error: "Event not found" });
      }
      if (!(await isGymWorkoutTeam(event.teamId))) {
        return res.status(403).json({ error: "Workouts are only available for Gym/Workout organizations" });
      }
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteTeam(event.teamId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      await storage.deleteWorkout(workoutId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting workout:", error);
      res.status(500).json({ error: "Failed to delete workout" });
    }
  });

  // ─── Team Member Fee Assignments ─────────────────────────────────────

  app.get("/api/team-members/:memberId/fees", async (req: Request, res: Response) => {
    try {
      const memberId = parseInt(req.params.memberId);
      const fees = await storage.getTeamMemberFees(memberId);
      res.json(fees);
    } catch (error) {
      console.error("Error fetching member fees:", error);
      res.status(500).json({ error: "Failed to fetch member fees" });
    }
  });

  app.post("/api/team-members/:memberId/fees", async (req: Request, res: Response) => {
    try {
      const memberId = parseInt(req.params.memberId);
      const { feeOptionId } = req.body;
      if (!feeOptionId) {
        return res.status(400).json({ error: "feeOptionId is required" });
      }
      const assignment = await storage.assignFeeToMember({
        teamMemberId: memberId,
        feeOptionId,
      });
      res.status(201).json(assignment);
    } catch (error) {
      console.error("Error assigning fee:", error);
      res.status(500).json({ error: "Failed to assign fee" });
    }
  });

  app.delete("/api/team-member-fees/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      await storage.removeFeeFromMember(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error removing fee assignment:", error);
      res.status(500).json({ error: "Failed to remove fee assignment" });
    }
  });

  // ─── Organization Members ─────────────────────────────────────

  app.get("/api/organizations/:id/members", async (req: Request, res: Response) => {
    try {
      const orgId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const isMember = await storage.isOrgMember(orgId, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const members = await storage.getOrgMembers(orgId);
      res.json(members);
    } catch (error) {
      console.error("Error fetching org members:", error);
      res.status(500).json({ error: "Failed to fetch organization members" });
    }
  });

  app.post("/api/organizations/:id/members", async (req: Request, res: Response) => {
    try {
      const orgId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteOrg(orgId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const memberSchema = z.object({
        userId: z.string(),
        role: z.enum(["admin", "head_coach", "member"]),
      });
      const parsed = memberSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid data", details: parsed.error.errors });
      }
      const member = await storage.addOrgMember({
        organizationId: orgId,
        userId: parsed.data.userId,
        role: parsed.data.role as OrgRole,
      });
      res.status(201).json(member);
    } catch (error) {
      console.error("Error adding org member:", error);
      res.status(500).json({ error: "Failed to add organization member" });
    }
  });

  app.delete("/api/organizations/:orgId/members/:memberId", async (req: Request, res: Response) => {
    try {
      const orgId = parseInt(req.params.orgId);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteOrg(orgId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const memberId = parseInt(req.params.memberId);
      await storage.removeOrgMember(memberId);
      res.status(204).send();
    } catch (error) {
      console.error("Error removing org member:", error);
      res.status(500).json({ error: "Failed to remove organization member" });
    }
  });

  // ─── User Permissions ─────────────────────────────────────────

  app.get("/api/user/permissions", async (req: Request, res: Response) => {
    try {
      const userId = req.session.userId!;
      const isSuperAdmin = await storage.isSuperAdmin(userId);
      const orgs = await storage.getOrganizationsByUser(userId);
      const userTeams = await storage.getTeamsByUser(userId);
      
      const orgPermissions: { [key: number]: { role: OrgRole | undefined; canWrite: boolean } } = {};
      const teamPermissions: { [key: number]: { role: TeamRole | undefined; canWrite: boolean } } = {};
      
      for (const org of orgs) {
        const role = await storage.getUserOrgRole(org.id, userId);
        const canWrite = isSuperAdmin || await storage.canWriteOrg(org.id, userId);
        orgPermissions[org.id] = { role, canWrite };
      }
      
      for (const team of userTeams) {
        const role = await storage.getUserTeamRole(team.id, userId);
        const canWrite = isSuperAdmin || await storage.canWriteTeam(team.id, userId);
        teamPermissions[team.id] = { role, canWrite };
      }
      
      res.json({ 
        userId,
        isSuperAdmin,
        organizations: orgPermissions,
        teams: teamPermissions,
      });
    } catch (error) {
      console.error("Error fetching user permissions:", error);
      res.status(500).json({ error: "Failed to fetch user permissions" });
    }
  });

  // ─── Teams (scoped to user memberships) ────────────────────────

  app.get("/api/teams", async (req: Request, res: Response) => {
    try {
      const userTeams = await storage.getTeamsByUser(req.session.userId!);
      res.json(userTeams);
    } catch (error) {
      console.error("Error fetching teams:", error);
      res.status(500).json({ error: "Failed to fetch teams" });
    }
  });

  app.get("/api/teams/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.session.userId!;
      const isMember = await storage.isTeamMember(id, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const team = await storage.getTeam(id);
      if (!team) {
        return res.status(404).json({ error: "Team not found" });
      }
      res.json(team);
    } catch (error) {
      console.error("Error fetching team:", error);
      res.status(500).json({ error: "Failed to fetch team" });
    }
  });

  app.post("/api/teams", async (req: Request, res: Response) => {
    try {
      const parsed = insertTeamSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid data", details: parsed.error.errors });
      }
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteOrg(parsed.data.organizationId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const team = await storage.createTeam(parsed.data);
      await storage.addTeamMember({
        teamId: team.id,
        userId,
        role: "team_manager" as TeamRole,
      });
      res.status(201).json(team);
    } catch (error) {
      console.error("Error creating team:", error);
      res.status(500).json({ error: "Failed to create team" });
    }
  });

  app.patch("/api/teams/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteTeam(id, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const team = await storage.updateTeam(id, req.body);
      if (!team) {
        return res.status(404).json({ error: "Team not found" });
      }
      res.json(team);
    } catch (error) {
      console.error("Error updating team:", error);
      res.status(500).json({ error: "Failed to update team" });
    }
  });

  app.delete("/api/teams/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteTeam(id, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      await storage.deleteTeam(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting team:", error);
      res.status(500).json({ error: "Failed to delete team" });
    }
  });

  // ─── Team Members ─────────────────────────────────────────────

  app.get("/api/teams/:id/members", async (req: Request, res: Response) => {
    try {
      const teamId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const isMember = await storage.isTeamMember(teamId, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const members = await storage.getTeamMembers(teamId);
      res.json(members);
    } catch (error) {
      console.error("Error fetching team members:", error);
      res.status(500).json({ error: "Failed to fetch team members" });
    }
  });

  app.post("/api/teams/:id/members", async (req: Request, res: Response) => {
    try {
      const teamId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteTeam(teamId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const { email, role, jerseyNumber, position, firstName, lastName, dateOfBirth, address } = req.body;
      
      let user = await storage.getUserByEmail(email);
      if (!user) {
        const hashedPassword = await bcrypt.hash("temp123", 10);
        user = await storage.createUser({
          username: email.split("@")[0] + Date.now(),
          password: hashedPassword,
          email,
          firstName: firstName || email.split("@")[0],
          lastName: lastName || "",
        });
      }

      const member = await storage.addTeamMember({
        teamId,
        userId: user.id,
        role,
        jerseyNumber,
        position,
        playerFirstName: firstName || null,
        playerLastName: lastName || null,
        playerDateOfBirth: dateOfBirth || null,
        address: address || null,
      });
      res.status(201).json(member);
    } catch (error) {
      console.error("Error adding team member:", error);
      res.status(500).json({ error: "Failed to add team member" });
    }
  });

  // ─── Team Invitations ────────────────────────────────────────

  app.post("/api/teams/:id/invite", async (req: Request, res: Response) => {
    try {
      const teamId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteTeam(teamId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }

      const inviteSchema = z.object({
        email: z.string().email("Please enter a valid email"),
        role: z.enum(["player", "parent", "team_manager", "coach", "assistant_coach"]),
        jerseyNumber: z.string().optional(),
        position: z.string().optional(),
      });
      const parsed = inviteSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid data", details: parsed.error.errors });
      }

      const existingUser = await storage.getUserByEmail(parsed.data.email);
      if (existingUser) {
        const isMember = await storage.isTeamMember(teamId, existingUser.id);
        if (isMember) {
          return res.status(409).json({ error: "This person is already a member of this team" });
        }
      }

      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Team not found" });
      }

      const inviter = await storage.getUser(userId);
      const token = crypto.randomBytes(32).toString("hex");
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7);

      const invitation = await storage.createInvitation({
        token,
        email: parsed.data.email,
        teamId,
        role: parsed.data.role,
        jerseyNumber: parsed.data.jerseyNumber,
        position: parsed.data.position,
        status: "pending",
        invitedBy: userId,
        expiresAt,
      });

      const baseUrl = `${req.protocol}://${req.get("host")}`;
      const inviteUrl = `${baseUrl}/invite/${token}`;

      try {
        await sendInviteEmail(
          parsed.data.email,
          inviteUrl,
          team.name,
          inviter ? `${inviter.firstName} ${inviter.lastName}` : "A team admin",
          parsed.data.role
        );
      } catch (emailError: any) {
        console.error("Failed to send invite email:", emailError);
        return res.status(500).json({ 
          error: "Failed to send invitation email. Please check email configuration.",
          details: emailError.message,
        });
      }

      res.status(201).json({ 
        invitation, 
        inviteUrl, 
        emailSent: true,
      });
    } catch (error) {
      console.error("Error creating invitation:", error);
      res.status(500).json({ error: "Failed to send invitation" });
    }
  });

  app.get("/api/teams/:id/invitations", async (req: Request, res: Response) => {
    try {
      const teamId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteTeam(teamId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const teamInvites = await storage.getInvitationsByTeam(teamId);
      res.json(teamInvites);
    } catch (error) {
      console.error("Error fetching invitations:", error);
      res.status(500).json({ error: "Failed to fetch invitations" });
    }
  });

  app.delete("/api/teams/:teamId/members/:memberId", async (req: Request, res: Response) => {
    try {
      const teamId = parseInt(req.params.teamId);
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteTeam(teamId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const memberId = parseInt(req.params.memberId);
      await storage.removeTeamMember(memberId);
      res.status(204).send();
    } catch (error) {
      console.error("Error removing team member:", error);
      res.status(500).json({ error: "Failed to remove team member" });
    }
  });

  // ─── Team Events ──────────────────────────────────────────────

  app.get("/api/teams/:id/events", async (req: Request, res: Response) => {
    try {
      const teamId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const isMember = await storage.isTeamMember(teamId, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const teamEvents = await storage.getEventsByTeam(teamId);
      const eventsWithRsvp = await Promise.all(
        teamEvents.map(async (event) => {
          const userRsvp = await storage.getUserRsvpForEvent(event.id, userId);
          return { ...event, userRsvp };
        })
      );
      res.json(eventsWithRsvp);
    } catch (error) {
      console.error("Error fetching team events:", error);
      res.status(500).json({ error: "Failed to fetch team events" });
    }
  });

  // ─── Events (scoped to user's teams) ──────────────────────────

  app.get("/api/events", async (req: Request, res: Response) => {
    try {
      const userId = req.session.userId!;
      const isSuperAdmin = await storage.isSuperAdmin(userId);
      if (isSuperAdmin) {
        const allEvents = await storage.getAllEvents();
        return res.json(allEvents);
      }
      const userTeams = await storage.getTeamsByUser(userId);
      const allTeamEvents: any[] = [];
      for (const team of userTeams) {
        const teamEvents = await storage.getEventsByTeam(team.id);
        allTeamEvents.push(...teamEvents);
      }
      allTeamEvents.sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
      res.json(allTeamEvents);
    } catch (error) {
      console.error("Error fetching events:", error);
      res.status(500).json({ error: "Failed to fetch events" });
    }
  });

  app.get("/api/events/upcoming", async (req: Request, res: Response) => {
    try {
      const userId = req.session.userId!;
      const upcoming = await storage.getUpcomingEventsByUser(userId);
      res.json(upcoming);
    } catch (error) {
      console.error("Error fetching upcoming events:", error);
      res.status(500).json({ error: "Failed to fetch upcoming events" });
    }
  });

  app.get("/api/events/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const event = await storage.getEvent(id);
      if (!event) {
        return res.status(404).json({ error: "Event not found" });
      }
      const userId = req.session.userId!;
      const isMember = await storage.isTeamMember(event.teamId, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      res.json(event);
    } catch (error) {
      console.error("Error fetching event:", error);
      res.status(500).json({ error: "Failed to fetch event" });
    }
  });

  app.post("/api/events", async (req: Request, res: Response) => {
    try {
      const eventSchema = insertEventSchema.extend({
        startTime: z.string().or(z.date()),
        endTime: z.string().or(z.date()),
        recurrenceFrequency: z.enum(["none", "daily", "weekly", "biweekly", "monthly"]).optional(),
        recurrenceEndDate: z.string().optional(),
      });
      const parsed = eventSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid data", details: parsed.error.errors });
      }
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteTeam(parsed.data.teamId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }

      const { recurrenceFrequency, recurrenceEndDate, ...eventFields } = parsed.data;
      const startTime = new Date(eventFields.startTime);
      const endTime = new Date(eventFields.endTime);
      const duration = endTime.getTime() - startTime.getTime();

      const createdEvents: any[] = [];

      if (recurrenceFrequency && recurrenceFrequency !== "none" && recurrenceEndDate) {
        const groupId = crypto.randomUUID();
        const endRecurrence = new Date(recurrenceEndDate);
        endRecurrence.setHours(23, 59, 59, 999);
        let currentStart = new Date(startTime);

        while (currentStart <= endRecurrence) {
          const currentEnd = new Date(currentStart.getTime() + duration);
          const eventData = {
            ...eventFields,
            startTime: currentStart,
            endTime: currentEnd,
            recurrenceGroupId: groupId,
            createdBy: userId,
          };
          const event = await storage.createEvent(eventData);
          createdEvents.push(event);

          switch (recurrenceFrequency) {
            case "daily":
              currentStart = new Date(currentStart);
              currentStart.setDate(currentStart.getDate() + 1);
              break;
            case "weekly":
              currentStart = new Date(currentStart);
              currentStart.setDate(currentStart.getDate() + 7);
              break;
            case "biweekly":
              currentStart = new Date(currentStart);
              currentStart.setDate(currentStart.getDate() + 14);
              break;
            case "monthly":
              currentStart = new Date(currentStart);
              currentStart.setMonth(currentStart.getMonth() + 1);
              break;
          }
        }
      } else {
        const eventData = {
          ...eventFields,
          startTime,
          endTime,
          createdBy: userId,
        };
        const event = await storage.createEvent(eventData);
        createdEvents.push(event);
      }

      sendEventNotificationEmails(parsed.data.teamId, createdEvents, userId).catch(err =>
        console.error("Failed to send event notification emails:", err)
      );

      res.status(201).json(createdEvents.length === 1 ? createdEvents[0] : createdEvents);
    } catch (error) {
      console.error("Error creating event:", error);
      res.status(500).json({ error: "Failed to create event" });
    }
  });

  app.patch("/api/events/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const existingEvent = await storage.getEvent(id);
      if (!existingEvent) {
        return res.status(404).json({ error: "Event not found" });
      }
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteTeam(existingEvent.teamId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      const eventData = { ...req.body };
      if (eventData.startTime) eventData.startTime = new Date(eventData.startTime);
      if (eventData.endTime) eventData.endTime = new Date(eventData.endTime);
      const event = await storage.updateEvent(id, eventData);
      res.json(event);
    } catch (error) {
      console.error("Error updating event:", error);
      res.status(500).json({ error: "Failed to update event" });
    }
  });

  app.delete("/api/events/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const existingEvent = await storage.getEvent(id);
      if (!existingEvent) {
        return res.status(404).json({ error: "Event not found" });
      }
      const userId = req.session.userId!;
      const canWrite = await storage.canWriteTeam(existingEvent.teamId, userId);
      if (!canWrite) {
        return res.status(403).json({ error: "Access denied" });
      }
      await storage.deleteEvent(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting event:", error);
      res.status(500).json({ error: "Failed to delete event" });
    }
  });

  // ─── RSVPs ────────────────────────────────────────────────────

  app.get("/api/events/:id/rsvps", async (req: Request, res: Response) => {
    try {
      const eventId = parseInt(req.params.id);
      const existingEvent = await storage.getEvent(eventId);
      if (!existingEvent) {
        return res.status(404).json({ error: "Event not found" });
      }
      const userId = req.session.userId!;
      const isMember = await storage.isTeamMember(existingEvent.teamId, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const eventRsvps = await storage.getRsvpsForEvent(eventId);
      res.json(eventRsvps);
    } catch (error) {
      console.error("Error fetching RSVPs:", error);
      res.status(500).json({ error: "Failed to fetch RSVPs" });
    }
  });

  app.post("/api/events/:id/rsvp", async (req: Request, res: Response) => {
    try {
      const eventId = parseInt(req.params.id);
      const userId = req.session.userId!;
      const existingEvent = await storage.getEvent(eventId);
      if (!existingEvent) {
        return res.status(404).json({ error: "Event not found" });
      }
      const isMember = await storage.isTeamMember(existingEvent.teamId, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const { status, notes } = req.body;

      let lateCancellation = false;
      if (status === "not_going") {
        const existingRsvp = await storage.getUserRsvpForEvent(eventId, userId);
        if (existingRsvp && existingRsvp.status === "going") {
          const now = new Date();
          const eventStart = new Date(existingEvent.startTime);
          const minutesBefore = (eventStart.getTime() - now.getTime()) / (1000 * 60);
          if (minutesBefore < 15) {
            lateCancellation = true;
          }
        }
      }

      const rsvp = await storage.createOrUpdateRsvp({
        eventId,
        userId,
        status,
        notes,
        lateCancellation,
      });
      res.json(rsvp);
    } catch (error) {
      console.error("Error updating RSVP:", error);
      res.status(500).json({ error: "Failed to update RSVP" });
    }
  });

  // ─── Attendance Usage ────────────────────────────────────────────

  app.get("/api/teams/:teamId/members/:userId/attendance", async (req: Request, res: Response) => {
    try {
      const { teamId, userId: targetUserId } = req.params;
      const currentUserId = req.session.userId!;
      const isMember = await storage.isTeamMember(parseInt(teamId), currentUserId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const usage = await storage.getMemberAttendanceUsage(targetUserId, parseInt(teamId));
      res.json(usage);
    } catch (error) {
      console.error("Error fetching attendance usage:", error);
      res.status(500).json({ error: "Failed to fetch attendance usage" });
    }
  });

  app.get("/api/teams/:teamId/attendance", async (req: Request, res: Response) => {
    try {
      const teamId = parseInt(req.params.teamId);
      const currentUserId = req.session.userId!;
      const isMember = await storage.isTeamMember(teamId, currentUserId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const teamMembersList = await storage.getTeamMembers(teamId);
      const attendanceMap: Record<string, { used: number; limit: number; frequency: string; periodStart: Date; periodEnd: Date } | null> = {};
      for (const member of teamMembersList) {
        attendanceMap[member.userId] = await storage.getMemberAttendanceUsage(member.userId, teamId);
      }
      res.json(attendanceMap);
    } catch (error) {
      console.error("Error fetching team attendance:", error);
      res.status(500).json({ error: "Failed to fetch team attendance" });
    }
  });

  // ─── Messages (team-scoped with membership check) ─────────────

  app.get("/api/messages", async (req: Request, res: Response) => {
    try {
      const teamId = parseInt(req.query.teamId as string);
      if (!teamId) {
        return res.status(400).json({ error: "Team ID is required" });
      }
      const userId = req.session.userId!;
      const isMember = await storage.isTeamMember(teamId, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const teamMessages = await storage.getMessagesByTeam(teamId);
      res.json(teamMessages);
    } catch (error) {
      console.error("Error fetching messages:", error);
      res.status(500).json({ error: "Failed to fetch messages" });
    }
  });

  app.post("/api/messages", async (req: Request, res: Response) => {
    try {
      const messageSchema = z.object({
        teamId: z.number(),
        content: z.string().min(1),
      });
      const parsed = messageSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid data", details: parsed.error.errors });
      }
      const userId = req.session.userId!;
      const isMember = await storage.isTeamMember(parsed.data.teamId, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const message = await storage.createMessage({
        teamId: parsed.data.teamId,
        userId,
        content: parsed.data.content,
      });
      const user = await storage.getUser(userId);
      res.status(201).json({ ...message, user });
    } catch (error) {
      console.error("Error creating message:", error);
      res.status(500).json({ error: "Failed to create message" });
    }
  });

  // ─── Direct Messages ──────────────────────────────────────────

  app.use("/api/dm", requireAuth);

  app.get("/api/dm/conversations", async (req: Request, res: Response) => {
    try {
      const userId = req.session.userId!;
      const partners = await storage.getConversationPartners(userId);
      res.json(partners);
    } catch (error) {
      console.error("Error fetching conversations:", error);
      res.status(500).json({ error: "Failed to fetch conversations" });
    }
  });

  app.get("/api/dm/:teamId/:partnerId", async (req: Request, res: Response) => {
    try {
      const userId = req.session.userId!;
      const teamId = parseInt(req.params.teamId);
      const partnerId = req.params.partnerId;

      const isMember = await storage.isTeamMember(teamId, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const partnerIsMember = await storage.isTeamMember(teamId, partnerId);
      if (!partnerIsMember) {
        return res.status(400).json({ error: "Partner is not a member of this team" });
      }

      await storage.markDirectMessagesRead(teamId, partnerId, userId);

      const dms = await storage.getDirectMessages(teamId, userId, partnerId);
      res.json(dms);
    } catch (error) {
      console.error("Error fetching direct messages:", error);
      res.status(500).json({ error: "Failed to fetch messages" });
    }
  });

  app.post("/api/dm", async (req: Request, res: Response) => {
    try {
      const dmSchema = z.object({
        teamId: z.number(),
        receiverId: z.string(),
        content: z.string().min(1),
      });
      const parsed = dmSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid data", details: parsed.error.errors });
      }
      const userId = req.session.userId!;
      const isMember = await storage.isTeamMember(parsed.data.teamId, userId);
      if (!isMember) {
        return res.status(403).json({ error: "Access denied" });
      }
      const receiverIsMember = await storage.isTeamMember(parsed.data.teamId, parsed.data.receiverId);
      if (!receiverIsMember) {
        return res.status(400).json({ error: "Recipient is not a member of this team" });
      }
      const dm = await storage.sendDirectMessage({
        teamId: parsed.data.teamId,
        senderId: userId,
        receiverId: parsed.data.receiverId,
        content: parsed.data.content,
      });
      const sender = await storage.getUser(userId);
      res.status(201).json({ ...dm, sender });
    } catch (error) {
      console.error("Error sending direct message:", error);
      res.status(500).json({ error: "Failed to send message" });
    }
  });

  // ─── AI Chat ──────────────────────────────────────────────────

  app.post("/api/ai/chat", async (req: Request, res: Response) => {
    try {
      const { message } = req.body;

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      const systemPrompt = `You are SportSync AI, an intelligent assistant for a sports team management platform. You help parents, coaches, and admins with:

1. **Setting up organizations and teams** - Guide them through creating organizations, adding teams, and inviting members
2. **Scheduling events and tournaments** - Help plan practices, games, and tournament schedules
3. **Managing calendars** - Suggest optimal times for events based on team availability
4. **Tracking scores and results** - Record and report on game outcomes and tournament standings
5. **Communication tips** - Best practices for team communication

Always be helpful, concise, and encouraging. Use sports terminology appropriately. When discussing scheduling, consider typical sports seasons and age-appropriate practice durations.

Current context: The user is managing sports teams through SportSync platform.`;

      const stream = await openai.chat.completions.create({
        model: "gpt-5.1",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: message },
        ],
        stream: true,
        max_completion_tokens: 1024,
      });

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || "";
        if (content) {
          res.write(`data: ${JSON.stringify({ content })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Error in AI chat:", error);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ error: "Failed to process message" })}\n\n`);
        res.end();
      } else {
        res.status(500).json({ error: "Failed to process AI chat" });
      }
    }
  });

  // ==================== TOURNAMENT ROUTES ====================

  app.get("/api/tournaments", async (req: Request, res: Response) => {
    if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
    try {
      const sport = req.query.sport as string | undefined;
      const results = await storage.searchTournaments(sport || undefined);
      res.json(results);
    } catch (error) {
      console.error("Error fetching tournaments:", error);
      res.status(500).json({ error: "Failed to fetch tournaments" });
    }
  });

  app.get("/api/tournaments/:id", async (req: Request, res: Response) => {
    if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
    try {
      const id = parseInt(req.params.id);
      const tournament = await storage.getTournament(id);
      if (!tournament) return res.status(404).json({ error: "Tournament not found" });
      const tTeams = await storage.getTournamentTeams(id);
      const games = await storage.getTournamentGames(id);
      res.json({ ...tournament, teams: tTeams, games });
    } catch (error) {
      console.error("Error fetching tournament:", error);
      res.status(500).json({ error: "Failed to fetch tournament" });
    }
  });

  app.post("/api/tournaments", async (req: Request, res: Response) => {
    if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
    try {
      const body = insertTournamentSchema.parse({
        ...req.body,
        startDate: new Date(req.body.startDate),
        endDate: new Date(req.body.endDate),
        createdBy: req.session.userId,
      });
      const tournament = await storage.createTournament(body);
      res.status(201).json(tournament);
    } catch (error) {
      console.error("Error creating tournament:", error);
      res.status(400).json({ error: "Failed to create tournament" });
    }
  });

  app.patch("/api/tournaments/:id", async (req: Request, res: Response) => {
    if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
    try {
      const id = parseInt(req.params.id);
      const tournament = await storage.getTournament(id);
      if (!tournament) return res.status(404).json({ error: "Tournament not found" });
      if (tournament.createdBy !== req.session.userId) {
        const isAdmin = await storage.isSuperAdmin(req.session.userId);
        if (!isAdmin) return res.status(403).json({ error: "Access denied" });
      }
      const updates: Record<string, any> = { ...req.body };
      if (updates.startDate) updates.startDate = new Date(updates.startDate);
      if (updates.endDate) updates.endDate = new Date(updates.endDate);
      const updated = await storage.updateTournament(id, updates);
      res.json(updated);
    } catch (error) {
      console.error("Error updating tournament:", error);
      res.status(400).json({ error: "Failed to update tournament" });
    }
  });

  app.delete("/api/tournaments/:id", async (req: Request, res: Response) => {
    if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
    try {
      const id = parseInt(req.params.id);
      const tournament = await storage.getTournament(id);
      if (!tournament) return res.status(404).json({ error: "Tournament not found" });
      if (tournament.createdBy !== req.session.userId) {
        const isAdmin = await storage.isSuperAdmin(req.session.userId);
        if (!isAdmin) return res.status(403).json({ error: "Access denied" });
      }
      await storage.deleteTournament(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting tournament:", error);
      res.status(500).json({ error: "Failed to delete tournament" });
    }
  });

  app.get("/api/tournaments/:id/teams", async (req: Request, res: Response) => {
    if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
    try {
      const id = parseInt(req.params.id);
      const tTeams = await storage.getTournamentTeams(id);
      res.json(tTeams);
    } catch (error) {
      console.error("Error fetching tournament teams:", error);
      res.status(500).json({ error: "Failed to fetch tournament teams" });
    }
  });

  app.post("/api/tournaments/:id/teams", async (req: Request, res: Response) => {
    if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
    try {
      const tournamentId = parseInt(req.params.id);
      const { teamId, seed } = req.body;
      if (!teamId) return res.status(400).json({ error: "teamId is required" });
      const tournament = await storage.getTournament(tournamentId);
      if (!tournament) return res.status(404).json({ error: "Tournament not found" });
      const team = await storage.getTeam(teamId);
      if (!team) return res.status(404).json({ error: "Team not found" });
      const existing = await storage.getTournamentTeams(tournamentId);
      if (existing.some(e => e.teamId === teamId)) {
        return res.status(400).json({ error: "Team already in tournament" });
      }
      const entry = await storage.addTournamentTeam({ tournamentId, teamId, seed: seed || null });
      res.status(201).json(entry);
    } catch (error) {
      console.error("Error adding team to tournament:", error);
      res.status(400).json({ error: "Failed to add team to tournament" });
    }
  });

  app.delete("/api/tournaments/:id/teams/:teamId", async (req: Request, res: Response) => {
    if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
    try {
      const tournamentId = parseInt(req.params.id);
      const teamId = parseInt(req.params.teamId);
      await storage.removeTournamentTeam(tournamentId, teamId);
      res.json({ success: true });
    } catch (error) {
      console.error("Error removing team from tournament:", error);
      res.status(500).json({ error: "Failed to remove team from tournament" });
    }
  });

  app.get("/api/tournaments/:id/games", async (req: Request, res: Response) => {
    if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
    try {
      const id = parseInt(req.params.id);
      const games = await storage.getTournamentGames(id);
      res.json(games);
    } catch (error) {
      console.error("Error fetching tournament games:", error);
      res.status(500).json({ error: "Failed to fetch tournament games" });
    }
  });

  app.post("/api/tournaments/:id/games", async (req: Request, res: Response) => {
    if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
    try {
      const tournamentId = parseInt(req.params.id);
      const tournament = await storage.getTournament(tournamentId);
      if (!tournament) return res.status(404).json({ error: "Tournament not found" });
      const { teamId, opponent, title, startTime, endTime, location } = req.body;
      if (!teamId || !startTime || !endTime) {
        return res.status(400).json({ error: "teamId, startTime and endTime are required" });
      }
      const tTeams = await storage.getTournamentTeams(tournamentId);
      if (!tTeams.some(t => t.teamId === teamId)) {
        return res.status(400).json({ error: "Team is not part of this tournament" });
      }
      const event = await storage.createEvent({
        teamId,
        title: title || `${tournament.name} Game`,
        eventType: "game",
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        location: location || tournament.location || null,
        opponent: opponent || null,
        tournamentId,
        description: null,
        homeScore: null,
        awayScore: null,
        notes: null,
        recurrenceGroupId: null,
        createdBy: req.session.userId,
      });
      res.status(201).json(event);
    } catch (error) {
      console.error("Error creating tournament game:", error);
      res.status(400).json({ error: "Failed to create tournament game" });
    }
  });

  app.get("/api/sports", async (req: Request, res: Response) => {
    if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
    try {
      const allTeams = await storage.getAllTeams();
      const sports = [...new Set(allTeams.map(t => t.sport).filter(Boolean))].sort();
      res.json(sports);
    } catch (error) {
      console.error("Error fetching sports:", error);
      res.status(500).json({ error: "Failed to fetch sports" });
    }
  });

  return httpServer;
}

export function startReminderScheduler() {
  const INTERVAL = 60 * 60 * 1000;
  
  async function checkAndSendReminders() {
    try {
      const upcomingEvents = await storage.getEventsNeedingReminder();
      for (const event of upcomingEvents) {
        try {
          await sendEventReminderEmails(event);
        } catch (err) {
          console.error(`Failed to send reminder for event ${event.id}:`, err);
        }
      }
      if (upcomingEvents.length > 0) {
        console.log(`Processed ${upcomingEvents.length} event reminders`);
      }
    } catch (err) {
      console.error("Error in reminder scheduler:", err);
    }
  }

  checkAndSendReminders();
  setInterval(checkAndSendReminders, INTERVAL);
  console.log("Event reminder scheduler started (checking every hour)");
}
