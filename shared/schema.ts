import { sql } from "drizzle-orm";
import { pgTable, text, varchar, serial, integer, timestamp, boolean, numeric } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table - base user information
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  email: text("email").notNull().unique(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  phone: text("phone"),
  avatarUrl: text("avatar_url"),
  dateOfBirth: timestamp("date_of_birth"),
  isSuperAdmin: boolean("is_super_admin").default(false).notNull(),
});

export const insertUserSchema = createInsertSchema(users).omit({ id: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Organizations table
export const ORG_TYPES = [
  "Youth Sports League",
  "Adult Recreational League",
  "School/University Athletics",
  "Travel/Club Team",
  "Community Sports Program",
  "Gym/Workout",
  "Professional Organization",
  "Other",
] as const;
export type OrgType = (typeof ORG_TYPES)[number];

export const organizations = pgTable("organizations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  logoUrl: text("logo_url"),
  orgType: text("org_type"),
  fees: text("fees"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertOrganizationSchema = createInsertSchema(organizations).omit({ id: true, createdAt: true });
export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;
export type Organization = typeof organizations.$inferSelect;

// Fee Options table - multiple fee tiers per organization
export type FeeFrequency = "weekly" | "monthly" | "yearly";

export const feeOptions = pgTable("fee_options", {
  id: serial("id").primaryKey(),
  organizationId: integer("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name"),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  frequency: text("frequency").notNull().$type<FeeFrequency>(),
  attendance: integer("attendance").default(0).notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertFeeOptionSchema = createInsertSchema(feeOptions).omit({ id: true, createdAt: true });
export type InsertFeeOption = z.infer<typeof insertFeeOptionSchema>;
export type FeeOption = typeof feeOptions.$inferSelect;

// Teams table
export const teams = pgTable("teams", {
  id: serial("id").primaryKey(),
  organizationId: integer("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sport: text("sport").notNull(),
  ageGroup: text("age_group"),
  season: text("season"),
  logoUrl: text("logo_url"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertTeamSchema = createInsertSchema(teams).omit({ id: true, createdAt: true });
export type InsertTeam = z.infer<typeof insertTeamSchema>;
export type Team = typeof teams.$inferSelect;

// Organization Roles - admin and head_coach have full read/write, member has read-only
export type OrgRole = "admin" | "head_coach" | "member";
export const ORG_WRITE_ROLES: OrgRole[] = ["admin", "head_coach"];
export const ORG_READ_ROLES: OrgRole[] = ["admin", "head_coach", "member"];

// Organization Members table - connects users to organizations with roles
export const organizationMembers = pgTable("organization_members", {
  id: serial("id").primaryKey(),
  organizationId: integer("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull().$type<OrgRole>(),
  joinedAt: timestamp("joined_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertOrgMemberSchema = createInsertSchema(organizationMembers).omit({ id: true, joinedAt: true });
export type InsertOrgMember = z.infer<typeof insertOrgMemberSchema>;
export type OrgMember = typeof organizationMembers.$inferSelect;

// Team Roles - coach, assistant_coach, team_manager have read/write; player, parent have read-only
export type TeamRole = "player" | "parent" | "team_manager" | "coach" | "assistant_coach";
export const TEAM_WRITE_ROLES: TeamRole[] = ["team_manager", "coach", "assistant_coach"];
export const TEAM_READ_ROLES: TeamRole[] = ["player", "parent", "team_manager", "coach", "assistant_coach"];

// Team Members table - connects users to teams with roles
export const teamMembers = pgTable("team_members", {
  id: serial("id").primaryKey(),
  teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull().$type<TeamRole>(),
  jerseyNumber: text("jersey_number"),
  position: text("position"),
  playerFirstName: text("player_first_name"),
  playerLastName: text("player_last_name"),
  playerDateOfBirth: text("player_date_of_birth"),
  playerHeight: text("player_height"),
  address: text("address"),
  joinedAt: timestamp("joined_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertTeamMemberSchema = createInsertSchema(teamMembers).omit({ id: true, joinedAt: true });
export type InsertTeamMember = z.infer<typeof insertTeamMemberSchema>;
export type TeamMember = typeof teamMembers.$inferSelect;

// Team Member Fees - associates fee options with team members
export const teamMemberFees = pgTable("team_member_fees", {
  id: serial("id").primaryKey(),
  teamMemberId: integer("team_member_id").notNull().references(() => teamMembers.id, { onDelete: "cascade" }),
  feeOptionId: integer("fee_option_id").notNull().references(() => feeOptions.id, { onDelete: "cascade" }),
  assignedAt: timestamp("assigned_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertTeamMemberFeeSchema = createInsertSchema(teamMemberFees).omit({ id: true, assignedAt: true });
export type InsertTeamMemberFee = z.infer<typeof insertTeamMemberFeeSchema>;
export type TeamMemberFee = typeof teamMemberFees.$inferSelect;

// Waivers table - organization-level waiver documents
export const waivers = pgTable("waivers", {
  id: serial("id").primaryKey(),
  organizationId: integer("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertWaiverSchema = createInsertSchema(waivers).omit({ id: true, createdAt: true });
export type InsertWaiver = z.infer<typeof insertWaiverSchema>;
export type Waiver = typeof waivers.$inferSelect;

// Waiver Signatures table - tracks which members have signed which waivers
export const waiverSignatures = pgTable("waiver_signatures", {
  id: serial("id").primaryKey(),
  waiverId: integer("waiver_id").notNull().references(() => waivers.id, { onDelete: "cascade" }),
  teamMemberId: integer("team_member_id").notNull().references(() => teamMembers.id, { onDelete: "cascade" }),
  signedName: text("signed_name").notNull(),
  signedAt: timestamp("signed_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertWaiverSignatureSchema = createInsertSchema(waiverSignatures).omit({ id: true, signedAt: true });
export type InsertWaiverSignature = z.infer<typeof insertWaiverSignatureSchema>;
export type WaiverSignature = typeof waiverSignatures.$inferSelect;

// Tournaments table
export const tournaments = pgTable("tournaments", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  sport: text("sport"),
  location: text("location"),
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date").notNull(),
  notes: text("notes"),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertTournamentSchema = createInsertSchema(tournaments).omit({ id: true, createdAt: true });
export type InsertTournament = z.infer<typeof insertTournamentSchema>;
export type Tournament = typeof tournaments.$inferSelect;

// Tournament Teams - links teams to tournaments
export const tournamentTeams = pgTable("tournament_teams", {
  id: serial("id").primaryKey(),
  tournamentId: integer("tournament_id").notNull().references(() => tournaments.id, { onDelete: "cascade" }),
  teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  seed: integer("seed"),
  addedAt: timestamp("added_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertTournamentTeamSchema = createInsertSchema(tournamentTeams).omit({ id: true, addedAt: true });
export type InsertTournamentTeam = z.infer<typeof insertTournamentTeamSchema>;
export type TournamentTeam = typeof tournamentTeams.$inferSelect;

// Events table
export type EventType = "practice" | "game" | "tournament" | "meeting" | "other";
export type RecurrenceFrequency = "none" | "daily" | "weekly" | "biweekly" | "monthly";

export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  eventType: text("event_type").notNull().$type<EventType>(),
  location: text("location"),
  startTime: timestamp("start_time").notNull(),
  endTime: timestamp("end_time").notNull(),
  opponent: text("opponent"),
  homeScore: integer("home_score"),
  awayScore: integer("away_score"),
  notes: text("notes"),
  recurrenceGroupId: text("recurrence_group_id"),
  tournamentId: integer("tournament_id").references(() => tournaments.id, { onDelete: "set null" }),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertEventSchema = createInsertSchema(events).omit({ id: true, createdAt: true });
export type InsertEvent = z.infer<typeof insertEventSchema>;
export type Event = typeof events.$inferSelect;

// Event Notifications table - tracks sent notifications to avoid duplicates
export type NotificationType = "event_created" | "event_reminder";

export const eventNotifications = pgTable("event_notifications", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  type: text("type").notNull().$type<NotificationType>(),
  sentAt: timestamp("sent_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertEventNotificationSchema = createInsertSchema(eventNotifications).omit({ id: true, sentAt: true });
export type InsertEventNotification = z.infer<typeof insertEventNotificationSchema>;
export type EventNotification = typeof eventNotifications.$inferSelect;

// RSVP table
export type RsvpStatus = "going" | "not_going" | "maybe";

export const rsvps = pgTable("rsvps", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: text("status").notNull().$type<RsvpStatus>(),
  notes: text("notes"),
  lateCancellation: boolean("late_cancellation").default(false).notNull(),
  updatedAt: timestamp("updated_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertRsvpSchema = createInsertSchema(rsvps).omit({ id: true, updatedAt: true });
export type InsertRsvp = z.infer<typeof insertRsvpSchema>;
export type Rsvp = typeof rsvps.$inferSelect;

// Messages table - team chat
export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertMessageSchema = createInsertSchema(messages).omit({ id: true, createdAt: true });
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Message = typeof messages.$inferSelect;

// AI Chat Conversations table
export const aiConversations = pgTable("ai_conversations", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertAiConversationSchema = createInsertSchema(aiConversations).omit({ id: true, createdAt: true });
export type InsertAiConversation = z.infer<typeof insertAiConversationSchema>;
export type AiConversation = typeof aiConversations.$inferSelect;

// AI Chat Messages table
export const aiMessages = pgTable("ai_messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull().references(() => aiConversations.id, { onDelete: "cascade" }),
  role: text("role").notNull().$type<"user" | "assistant">(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertAiMessageSchema = createInsertSchema(aiMessages).omit({ id: true, createdAt: true });
export type InsertAiMessage = z.infer<typeof insertAiMessageSchema>;
export type AiMessage = typeof aiMessages.$inferSelect;

export type InvitationStatus = "pending" | "accepted" | "expired" | "cancelled";

export const invitations = pgTable("invitations", {
  id: serial("id").primaryKey(),
  token: text("token").notNull().unique(),
  email: text("email").notNull(),
  teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  role: text("role").notNull().$type<TeamRole>(),
  jerseyNumber: text("jersey_number"),
  position: text("position"),
  status: text("status").notNull().$type<InvitationStatus>().default("pending"),
  invitedBy: varchar("invited_by").notNull().references(() => users.id),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertInvitationSchema = createInsertSchema(invitations).omit({ id: true, createdAt: true });
export type InsertInvitation = z.infer<typeof insertInvitationSchema>;
export type Invitation = typeof invitations.$inferSelect;

// Event Workouts table - workout details attached to events (Gym/Workout orgs)
export const eventWorkouts = pgTable("event_workouts", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  exercises: text("exercises"),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertEventWorkoutSchema = createInsertSchema(eventWorkouts).omit({ id: true, createdAt: true });
export type InsertEventWorkout = z.infer<typeof insertEventWorkoutSchema>;
export type EventWorkout = typeof eventWorkouts.$inferSelect;

// Direct Messages table - 1:1 messaging between team members
export const directMessages = pgTable("direct_messages", {
  id: serial("id").primaryKey(),
  teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  senderId: varchar("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  receiverId: varchar("receiver_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  readAt: timestamp("read_at"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertDirectMessageSchema = createInsertSchema(directMessages).omit({ id: true, createdAt: true, readAt: true });
export type InsertDirectMessage = z.infer<typeof insertDirectMessageSchema>;
export type DirectMessage = typeof directMessages.$inferSelect;
