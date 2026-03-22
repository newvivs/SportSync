import { db } from "./db";
import { eq, desc, and, gte, inArray, sql, lte, or, lt } from "drizzle-orm";
import {
  users,
  organizations,
  teams,
  teamMembers,
  organizationMembers,
  events,
  rsvps,
  messages,
  aiConversations,
  aiMessages,
  invitations,
  directMessages,
  eventNotifications,
  tournaments,
  tournamentTeams,
  type User,
  type InsertUser,
  type Organization,
  type InsertOrganization,
  type Team,
  type InsertTeam,
  type TeamMember,
  type InsertTeamMember,
  type OrgMember,
  type InsertOrgMember,
  type Event,
  type InsertEvent,
  type Rsvp,
  type InsertRsvp,
  type Message,
  type InsertMessage,
  type AiConversation,
  type InsertAiConversation,
  type AiMessage,
  type InsertAiMessage,
  type Invitation,
  type InsertInvitation,
  type DirectMessage,
  type InsertDirectMessage,
  type Tournament,
  type InsertTournament,
  type TournamentTeam,
  type InsertTournamentTeam,
  type FeeOption,
  type InsertFeeOption,
  type TeamMemberFee,
  type InsertTeamMemberFee,
  waivers,
  waiverSignatures,
  eventWorkouts,
  type Waiver,
  type InsertWaiver,
  type WaiverSignature,
  type InsertWaiverSignature,
  type EventWorkout,
  type InsertEventWorkout,
  type OrgRole,
  type TeamRole,
  ORG_WRITE_ROLES,
  TEAM_WRITE_ROLES,
  feeOptions,
  teamMemberFees,
} from "@shared/schema";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  getOrganization(id: number): Promise<Organization | undefined>;
  getAllOrganizations(): Promise<Organization[]>;
  getOrganizationsByUser(userId: string): Promise<Organization[]>;
  createOrganization(org: InsertOrganization): Promise<Organization>;
  updateOrganization(id: number, org: Partial<InsertOrganization>): Promise<Organization | undefined>;
  deleteOrganization(id: number): Promise<void>;

  getTeam(id: number): Promise<Team | undefined>;
  getAllTeams(): Promise<Team[]>;
  getTeamsByOrganization(orgId: number): Promise<Team[]>;
  getTeamsByUser(userId: string): Promise<Team[]>;
  createTeam(team: InsertTeam): Promise<Team>;
  updateTeam(id: number, team: Partial<InsertTeam>): Promise<Team | undefined>;
  deleteTeam(id: number): Promise<void>;

  getTeamMembers(teamId: number): Promise<(TeamMember & { user?: User })[]>;
  addTeamMember(member: InsertTeamMember): Promise<TeamMember>;
  removeTeamMember(id: number): Promise<void>;
  isTeamMember(teamId: number, userId: string): Promise<boolean>;

  getOrgMembers(orgId: number): Promise<(OrgMember & { user?: User })[]>;
  addOrgMember(member: InsertOrgMember): Promise<OrgMember>;
  removeOrgMember(id: number): Promise<void>;
  getUserOrgRole(orgId: number, userId: string): Promise<OrgRole | undefined>;
  isOrgMember(orgId: number, userId: string): Promise<boolean>;

  isSuperAdmin(userId: string): Promise<boolean>;
  canWriteOrg(orgId: number, userId: string): Promise<boolean>;
  canWriteTeam(teamId: number, userId: string): Promise<boolean>;
  getUserTeamRole(teamId: number, userId: string): Promise<TeamRole | undefined>;

  getEvent(id: number): Promise<Event | undefined>;
  getAllEvents(): Promise<Event[]>;
  getEventsByTeam(teamId: number): Promise<Event[]>;
  getUpcomingEvents(): Promise<Event[]>;
  getUpcomingEventsByUser(userId: string): Promise<Event[]>;
  createEvent(event: InsertEvent): Promise<Event>;
  updateEvent(id: number, event: Partial<InsertEvent>): Promise<Event | undefined>;
  deleteEvent(id: number): Promise<void>;

  getRsvpsForEvent(eventId: number): Promise<(Rsvp & { user?: User })[]>;
  getUserRsvpForEvent(eventId: number, userId: string): Promise<Rsvp | undefined>;
  createOrUpdateRsvp(rsvp: InsertRsvp): Promise<Rsvp>;

  getMessagesByTeam(teamId: number): Promise<(Message & { user?: User })[]>;
  createMessage(message: InsertMessage): Promise<Message>;

  getDirectMessages(teamId: number, userId1: string, userId2: string): Promise<(DirectMessage & { sender?: User })[]>;
  sendDirectMessage(msg: InsertDirectMessage): Promise<DirectMessage>;
  getConversationPartners(userId: string): Promise<{ teamId: number; partnerId: string; partner?: User; teamName?: string; lastMessage?: string; lastMessageAt?: Date; unreadCount?: number }[]>;
  markDirectMessagesRead(teamId: number, senderId: string, receiverId: string): Promise<void>;

  getAiConversation(id: number): Promise<AiConversation | undefined>;
  getAiConversationsByUser(userId: string): Promise<AiConversation[]>;
  createAiConversation(conv: InsertAiConversation): Promise<AiConversation>;
  deleteAiConversation(id: number): Promise<void>;

  getAiMessagesByConversation(conversationId: number): Promise<AiMessage[]>;
  createAiMessage(message: InsertAiMessage): Promise<AiMessage>;

  createInvitation(invite: InsertInvitation): Promise<Invitation>;
  getInvitationByToken(token: string): Promise<Invitation | undefined>;
  getInvitationsByTeam(teamId: number): Promise<(Invitation & { inviter?: User })[]>;
  updateInvitationStatus(id: number, status: string): Promise<Invitation | undefined>;
  updateUser(id: string, data: Partial<InsertUser>): Promise<User | undefined>;

  hasNotificationBeenSent(eventId: number, type: string): Promise<boolean>;
  recordNotification(eventId: number, type: string): Promise<void>;
  getEventsNeedingReminder(): Promise<Event[]>;

  getFeeOptionsByOrg(orgId: number): Promise<FeeOption[]>;
  createFeeOption(fee: InsertFeeOption): Promise<FeeOption>;
  deleteFeeOption(id: number): Promise<void>;
  getTeamMemberFees(teamMemberId: number): Promise<(TeamMemberFee & { feeOption?: FeeOption })[]>;
  assignFeeToMember(data: InsertTeamMemberFee): Promise<TeamMemberFee>;
  removeFeeFromMember(id: number): Promise<void>;
  getFeeAssignmentsByOrg(orgId: number): Promise<(TeamMemberFee & { feeOption?: FeeOption })[]>;

  getMemberAttendanceUsage(userId: string, teamId: number): Promise<{ used: number; limit: number; frequency: string; periodStart: Date; periodEnd: Date } | null>;

  getWaiversByOrg(orgId: number): Promise<Waiver[]>;
  getWaiver(id: number): Promise<Waiver | undefined>;
  createWaiver(waiver: InsertWaiver): Promise<Waiver>;
  updateWaiver(id: number, data: Partial<InsertWaiver>): Promise<Waiver | undefined>;
  deleteWaiver(id: number): Promise<void>;
  getWaiverSignatures(waiverId: number): Promise<(WaiverSignature & { teamMember?: TeamMember })[]>;
  getSignaturesForMember(teamMemberId: number): Promise<(WaiverSignature & { waiver?: Waiver })[]>;
  signWaiver(signature: InsertWaiverSignature): Promise<WaiverSignature>;

  getWorkoutsByEvent(eventId: number): Promise<EventWorkout[]>;
  getWorkoutsByTeam(teamId: number): Promise<(EventWorkout & { event?: Event })[]>;
  createWorkout(workout: InsertEventWorkout): Promise<EventWorkout>;
  updateWorkout(id: number, data: Partial<InsertEventWorkout>): Promise<EventWorkout | undefined>;
  deleteWorkout(id: number): Promise<void>;
  getWorkout(id: number): Promise<EventWorkout | undefined>;

  getTournament(id: number): Promise<Tournament | undefined>;
  getAllTournaments(): Promise<Tournament[]>;
  searchTournaments(sport?: string): Promise<(Tournament & { teams?: (TournamentTeam & { team?: Team })[] })[]>;
  createTournament(tournament: InsertTournament): Promise<Tournament>;
  updateTournament(id: number, tournament: Partial<InsertTournament>): Promise<Tournament | undefined>;
  deleteTournament(id: number): Promise<void>;
  getTournamentTeams(tournamentId: number): Promise<(TournamentTeam & { team?: Team })[]>;
  addTournamentTeam(entry: InsertTournamentTeam): Promise<TournamentTeam>;
  removeTournamentTeam(tournamentId: number, teamId: number): Promise<void>;
  getTournamentGames(tournamentId: number): Promise<Event[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async getOrganization(id: number): Promise<Organization | undefined> {
    const [org] = await db.select().from(organizations).where(eq(organizations.id, id));
    return org;
  }

  async getAllOrganizations(): Promise<Organization[]> {
    return db.select().from(organizations).orderBy(desc(organizations.createdAt));
  }

  async getOrganizationsByUser(userId: string): Promise<Organization[]> {
    if (await this.isSuperAdmin(userId)) {
      return this.getAllOrganizations();
    }
    const memberships = await db.select().from(organizationMembers).where(eq(organizationMembers.userId, userId));
    const orgIds = memberships.map(m => m.organizationId);
    if (orgIds.length === 0) return [];
    return db.select().from(organizations).where(inArray(organizations.id, orgIds)).orderBy(desc(organizations.createdAt));
  }

  async createOrganization(org: InsertOrganization): Promise<Organization> {
    const [created] = await db.insert(organizations).values(org).returning();
    return created;
  }

  async updateOrganization(id: number, org: Partial<InsertOrganization>): Promise<Organization | undefined> {
    const [updated] = await db.update(organizations).set(org).where(eq(organizations.id, id)).returning();
    return updated;
  }

  async deleteOrganization(id: number): Promise<void> {
    await db.delete(organizations).where(eq(organizations.id, id));
  }

  async getTeam(id: number): Promise<Team | undefined> {
    const [team] = await db.select().from(teams).where(eq(teams.id, id));
    return team;
  }

  async getAllTeams(): Promise<Team[]> {
    return db.select().from(teams).orderBy(desc(teams.createdAt));
  }

  async getTeamsByOrganization(orgId: number): Promise<Team[]> {
    return db.select().from(teams).where(eq(teams.organizationId, orgId)).orderBy(desc(teams.createdAt));
  }

  async getTeamsByUser(userId: string): Promise<Team[]> {
    if (await this.isSuperAdmin(userId)) {
      return this.getAllTeams();
    }
    const memberships = await db.select().from(teamMembers).where(eq(teamMembers.userId, userId));
    const teamIds = memberships.map(m => m.teamId);
    if (teamIds.length === 0) return [];
    return db.select().from(teams).where(inArray(teams.id, teamIds)).orderBy(desc(teams.createdAt));
  }

  async createTeam(team: InsertTeam): Promise<Team> {
    const [created] = await db.insert(teams).values(team).returning();
    return created;
  }

  async updateTeam(id: number, team: Partial<InsertTeam>): Promise<Team | undefined> {
    const [updated] = await db.update(teams).set(team).where(eq(teams.id, id)).returning();
    return updated;
  }

  async deleteTeam(id: number): Promise<void> {
    await db.delete(teams).where(eq(teams.id, id));
  }

  async getTeamMembers(teamId: number): Promise<(TeamMember & { user?: User })[]> {
    const members = await db.select().from(teamMembers).where(eq(teamMembers.teamId, teamId));
    const membersWithUsers = await Promise.all(
      members.map(async (member) => {
        const user = await this.getUser(member.userId);
        return { ...member, user };
      })
    );
    return membersWithUsers;
  }

  async addTeamMember(member: InsertTeamMember): Promise<TeamMember> {
    const [created] = await db.insert(teamMembers).values(member).returning();
    return created;
  }

  async removeTeamMember(id: number): Promise<void> {
    await db.delete(teamMembers).where(eq(teamMembers.id, id));
  }

  async isTeamMember(teamId: number, userId: string): Promise<boolean> {
    if (await this.isSuperAdmin(userId)) return true;
    const team = await this.getTeam(teamId);
    if (!team) return false;
    if (await this.isOrgMember(team.organizationId, userId)) return true;
    const [member] = await db.select().from(teamMembers).where(
      and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId))
    );
    return !!member;
  }

  async getOrgMembers(orgId: number): Promise<(OrgMember & { user?: User })[]> {
    const members = await db.select().from(organizationMembers).where(eq(organizationMembers.organizationId, orgId));
    const membersWithUsers = await Promise.all(
      members.map(async (member) => {
        const user = await this.getUser(member.userId);
        return { ...member, user };
      })
    );
    return membersWithUsers;
  }

  async addOrgMember(member: InsertOrgMember): Promise<OrgMember> {
    const [created] = await db.insert(organizationMembers).values(member).returning();
    return created;
  }

  async removeOrgMember(id: number): Promise<void> {
    await db.delete(organizationMembers).where(eq(organizationMembers.id, id));
  }

  async getUserOrgRole(orgId: number, userId: string): Promise<OrgRole | undefined> {
    const [member] = await db.select().from(organizationMembers).where(
      and(eq(organizationMembers.organizationId, orgId), eq(organizationMembers.userId, userId))
    );
    return member?.role;
  }

  async isOrgMember(orgId: number, userId: string): Promise<boolean> {
    if (await this.isSuperAdmin(userId)) return true;
    const [member] = await db.select().from(organizationMembers).where(
      and(eq(organizationMembers.organizationId, orgId), eq(organizationMembers.userId, userId))
    );
    return !!member;
  }

  async getUserTeamRole(teamId: number, userId: string): Promise<TeamRole | undefined> {
    const [member] = await db.select().from(teamMembers).where(
      and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId))
    );
    return member?.role;
  }

  async isSuperAdmin(userId: string): Promise<boolean> {
    const user = await this.getUser(userId);
    return user?.isSuperAdmin === true;
  }

  async canWriteOrg(orgId: number, userId: string): Promise<boolean> {
    if (await this.isSuperAdmin(userId)) return true;
    const role = await this.getUserOrgRole(orgId, userId);
    if (role && ORG_WRITE_ROLES.includes(role)) return true;
    return false;
  }

  async canWriteTeam(teamId: number, userId: string): Promise<boolean> {
    if (await this.isSuperAdmin(userId)) return true;
    const team = await this.getTeam(teamId);
    if (!team) return false;
    const orgRole = await this.getUserOrgRole(team.organizationId, userId);
    if (orgRole && ORG_WRITE_ROLES.includes(orgRole)) return true;
    const teamRole = await this.getUserTeamRole(teamId, userId);
    if (teamRole && TEAM_WRITE_ROLES.includes(teamRole)) return true;
    return false;
  }

  async getEvent(id: number): Promise<Event | undefined> {
    const [event] = await db.select().from(events).where(eq(events.id, id));
    return event;
  }

  async getAllEvents(): Promise<Event[]> {
    return db.select().from(events).orderBy(events.startTime);
  }

  async getEventsByTeam(teamId: number): Promise<Event[]> {
    return db.select().from(events).where(eq(events.teamId, teamId)).orderBy(events.startTime);
  }

  async getUpcomingEvents(): Promise<Event[]> {
    const now = new Date();
    return db.select().from(events).where(gte(events.startTime, now)).orderBy(events.startTime);
  }

  async getUpcomingEventsByUser(userId: string): Promise<Event[]> {
    if (await this.isSuperAdmin(userId)) {
      return this.getUpcomingEvents();
    }
    const userTeams = await this.getTeamsByUser(userId);
    const teamIds = userTeams.map(t => t.id);
    if (teamIds.length === 0) return [];
    const now = new Date();
    return db.select().from(events)
      .where(and(gte(events.startTime, now), inArray(events.teamId, teamIds)))
      .orderBy(events.startTime);
  }

  async createEvent(event: InsertEvent): Promise<Event> {
    const [created] = await db.insert(events).values(event).returning();
    return created;
  }

  async updateEvent(id: number, event: Partial<InsertEvent>): Promise<Event | undefined> {
    const [updated] = await db.update(events).set(event).where(eq(events.id, id)).returning();
    return updated;
  }

  async deleteEvent(id: number): Promise<void> {
    await db.delete(events).where(eq(events.id, id));
  }

  async getRsvpsForEvent(eventId: number): Promise<(Rsvp & { user?: User })[]> {
    const eventRsvps = await db.select().from(rsvps).where(eq(rsvps.eventId, eventId));
    const rsvpsWithUsers = await Promise.all(
      eventRsvps.map(async (rsvp) => {
        const user = await this.getUser(rsvp.userId);
        return { ...rsvp, user };
      })
    );
    return rsvpsWithUsers;
  }

  async getUserRsvpForEvent(eventId: number, userId: string): Promise<Rsvp | undefined> {
    const [rsvp] = await db.select().from(rsvps).where(
      and(eq(rsvps.eventId, eventId), eq(rsvps.userId, userId))
    );
    return rsvp;
  }

  async createOrUpdateRsvp(rsvp: InsertRsvp): Promise<Rsvp> {
    const existing = await this.getUserRsvpForEvent(rsvp.eventId, rsvp.userId);
    if (existing) {
      const [updated] = await db
        .update(rsvps)
        .set({ status: rsvp.status, notes: rsvp.notes, lateCancellation: rsvp.lateCancellation ?? false, updatedAt: new Date() })
        .where(eq(rsvps.id, existing.id))
        .returning();
      return updated;
    }
    const [created] = await db.insert(rsvps).values(rsvp).returning();
    return created;
  }

  async getMessagesByTeam(teamId: number): Promise<(Message & { user?: User })[]> {
    const teamMessages = await db.select().from(messages).where(eq(messages.teamId, teamId)).orderBy(messages.createdAt);
    const messagesWithUsers = await Promise.all(
      teamMessages.map(async (message) => {
        const user = await this.getUser(message.userId);
        return { ...message, user };
      })
    );
    return messagesWithUsers;
  }

  async createMessage(message: InsertMessage): Promise<Message> {
    const [created] = await db.insert(messages).values(message).returning();
    return created;
  }

  async getDirectMessages(teamId: number, userId1: string, userId2: string): Promise<(DirectMessage & { sender?: User })[]> {
    const { or } = await import("drizzle-orm");
    const dms = await db.select().from(directMessages)
      .where(and(
        eq(directMessages.teamId, teamId),
        or(
          and(eq(directMessages.senderId, userId1), eq(directMessages.receiverId, userId2)),
          and(eq(directMessages.senderId, userId2), eq(directMessages.receiverId, userId1)),
        )
      ))
      .orderBy(directMessages.createdAt);
    const withSenders = await Promise.all(
      dms.map(async (dm) => {
        const sender = await this.getUser(dm.senderId);
        return { ...dm, sender };
      })
    );
    return withSenders;
  }

  async sendDirectMessage(msg: InsertDirectMessage): Promise<DirectMessage> {
    const [created] = await db.insert(directMessages).values(msg).returning();
    return created;
  }

  async getConversationPartners(userId: string): Promise<{ teamId: number; partnerId: string; partner?: User; teamName?: string; lastMessage?: string; lastMessageAt?: Date; unreadCount?: number }[]> {
    const { or } = await import("drizzle-orm");
    const allDms = await db.select().from(directMessages)
      .where(or(
        eq(directMessages.senderId, userId),
        eq(directMessages.receiverId, userId),
      ))
      .orderBy(desc(directMessages.createdAt));

    const convMap = new Map<string, { teamId: number; partnerId: string; lastMessage: string; lastMessageAt: Date; unreadCount: number }>();
    for (const dm of allDms) {
      const partnerId = dm.senderId === userId ? dm.receiverId : dm.senderId;
      const key = `${dm.teamId}-${partnerId}`;
      if (!convMap.has(key)) {
        convMap.set(key, {
          teamId: dm.teamId,
          partnerId,
          lastMessage: dm.content,
          lastMessageAt: dm.createdAt,
          unreadCount: 0,
        });
      }
      if (dm.receiverId === userId && !dm.readAt) {
        const entry = convMap.get(key)!;
        entry.unreadCount += 1;
      }
    }

    const results = await Promise.all(
      Array.from(convMap.values()).map(async (conv) => {
        const partner = await this.getUser(conv.partnerId);
        const team = await this.getTeam(conv.teamId);
        return { ...conv, partner, teamName: team?.name };
      })
    );
    return results;
  }

  async markDirectMessagesRead(teamId: number, senderId: string, receiverId: string): Promise<void> {
    await db.update(directMessages)
      .set({ readAt: new Date() })
      .where(and(
        eq(directMessages.teamId, teamId),
        eq(directMessages.senderId, senderId),
        eq(directMessages.receiverId, receiverId),
        sql`${directMessages.readAt} IS NULL`
      ));
  }

  async getAiConversation(id: number): Promise<AiConversation | undefined> {
    const [conv] = await db.select().from(aiConversations).where(eq(aiConversations.id, id));
    return conv;
  }

  async getAiConversationsByUser(userId: string): Promise<AiConversation[]> {
    return db.select().from(aiConversations).where(eq(aiConversations.userId, userId)).orderBy(desc(aiConversations.createdAt));
  }

  async createAiConversation(conv: InsertAiConversation): Promise<AiConversation> {
    const [created] = await db.insert(aiConversations).values(conv).returning();
    return created;
  }

  async deleteAiConversation(id: number): Promise<void> {
    await db.delete(aiMessages).where(eq(aiMessages.conversationId, id));
    await db.delete(aiConversations).where(eq(aiConversations.id, id));
  }

  async getAiMessagesByConversation(conversationId: number): Promise<AiMessage[]> {
    return db.select().from(aiMessages).where(eq(aiMessages.conversationId, conversationId)).orderBy(aiMessages.createdAt);
  }

  async createAiMessage(message: InsertAiMessage): Promise<AiMessage> {
    const [created] = await db.insert(aiMessages).values(message).returning();
    return created;
  }

  async createInvitation(invite: InsertInvitation): Promise<Invitation> {
    const [created] = await db.insert(invitations).values(invite).returning();
    return created;
  }

  async getInvitationByToken(token: string): Promise<Invitation | undefined> {
    const [invite] = await db.select().from(invitations).where(eq(invitations.token, token));
    return invite;
  }

  async getInvitationsByTeam(teamId: number): Promise<(Invitation & { inviter?: User })[]> {
    const teamInvites = await db.select().from(invitations)
      .where(eq(invitations.teamId, teamId))
      .orderBy(desc(invitations.createdAt));
    const invitesWithInviter = await Promise.all(
      teamInvites.map(async (invite) => {
        const inviter = await this.getUser(invite.invitedBy);
        return { ...invite, inviter };
      })
    );
    return invitesWithInviter;
  }

  async updateInvitationStatus(id: number, status: string): Promise<Invitation | undefined> {
    const [updated] = await db.update(invitations)
      .set({ status: status as any })
      .where(eq(invitations.id, id))
      .returning();
    return updated;
  }

  async updateUser(id: string, data: Partial<InsertUser>): Promise<User | undefined> {
    const [updated] = await db.update(users).set(data).where(eq(users.id, id)).returning();
    return updated;
  }

  async hasNotificationBeenSent(eventId: number, type: string): Promise<boolean> {
    const [existing] = await db.select().from(eventNotifications)
      .where(and(eq(eventNotifications.eventId, eventId), eq(eventNotifications.type, type)));
    return !!existing;
  }

  async recordNotification(eventId: number, type: string): Promise<void> {
    await db.insert(eventNotifications).values({ eventId, type });
  }

  async getEventsNeedingReminder(): Promise<Event[]> {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    return db.select().from(events)
      .where(and(gte(events.startTime, now), lte(events.startTime, tomorrow)))
      .orderBy(events.startTime);
  }

  async getTournament(id: number): Promise<Tournament | undefined> {
    const [tournament] = await db.select().from(tournaments).where(eq(tournaments.id, id));
    return tournament;
  }

  async getAllTournaments(): Promise<Tournament[]> {
    return db.select().from(tournaments).orderBy(desc(tournaments.startDate));
  }

  async searchTournaments(sport?: string): Promise<(Tournament & { teams?: (TournamentTeam & { team?: Team })[] })[]> {
    let allTournaments: Tournament[];
    if (sport) {
      const matchingTeamIds = await db.select({ id: teams.id }).from(teams).where(eq(teams.sport, sport));
      const teamIds = matchingTeamIds.map(t => t.id);
      if (teamIds.length === 0) {
        const sportTournaments = await db.select().from(tournaments).where(eq(tournaments.sport, sport)).orderBy(desc(tournaments.startDate));
        return Promise.all(sportTournaments.map(async (t) => {
          const tTeams = await this.getTournamentTeams(t.id);
          return { ...t, teams: tTeams };
        }));
      }
      const matchingEntries = await db.select({ tournamentId: tournamentTeams.tournamentId })
        .from(tournamentTeams)
        .where(inArray(tournamentTeams.teamId, teamIds));
      const tournamentIds = [...new Set(matchingEntries.map(e => e.tournamentId))];
      const sportTournaments = await db.select().from(tournaments).where(eq(tournaments.sport, sport)).orderBy(desc(tournaments.startDate));
      const sportTournamentIds = sportTournaments.map(t => t.id);
      const allIds = [...new Set([...tournamentIds, ...sportTournamentIds])];
      if (allIds.length === 0) return [];
      allTournaments = await db.select().from(tournaments).where(inArray(tournaments.id, allIds)).orderBy(desc(tournaments.startDate));
    } else {
      allTournaments = await this.getAllTournaments();
    }
    return Promise.all(allTournaments.map(async (t) => {
      const tTeams = await this.getTournamentTeams(t.id);
      return { ...t, teams: tTeams };
    }));
  }

  async createTournament(tournament: InsertTournament): Promise<Tournament> {
    const [created] = await db.insert(tournaments).values(tournament).returning();
    return created;
  }

  async updateTournament(id: number, tournament: Partial<InsertTournament>): Promise<Tournament | undefined> {
    const [updated] = await db.update(tournaments).set(tournament).where(eq(tournaments.id, id)).returning();
    return updated;
  }

  async deleteTournament(id: number): Promise<void> {
    await db.delete(tournaments).where(eq(tournaments.id, id));
  }

  async getTournamentTeams(tournamentId: number): Promise<(TournamentTeam & { team?: Team })[]> {
    const entries = await db.select().from(tournamentTeams).where(eq(tournamentTeams.tournamentId, tournamentId));
    return Promise.all(entries.map(async (entry) => {
      const team = await this.getTeam(entry.teamId);
      return { ...entry, team };
    }));
  }

  async addTournamentTeam(entry: InsertTournamentTeam): Promise<TournamentTeam> {
    const [created] = await db.insert(tournamentTeams).values(entry).returning();
    return created;
  }

  async removeTournamentTeam(tournamentId: number, teamId: number): Promise<void> {
    await db.delete(tournamentTeams).where(
      and(eq(tournamentTeams.tournamentId, tournamentId), eq(tournamentTeams.teamId, teamId))
    );
  }

  async getTournamentGames(tournamentId: number): Promise<Event[]> {
    return db.select().from(events)
      .where(eq(events.tournamentId, tournamentId))
      .orderBy(events.startTime);
  }

  async getFeeOptionsByOrg(orgId: number): Promise<FeeOption[]> {
    return db.select().from(feeOptions)
      .where(eq(feeOptions.organizationId, orgId))
      .orderBy(feeOptions.createdAt);
  }

  async createFeeOption(fee: InsertFeeOption): Promise<FeeOption> {
    const [created] = await db.insert(feeOptions).values(fee).returning();
    return created;
  }

  async deleteFeeOption(id: number): Promise<void> {
    await db.delete(feeOptions).where(eq(feeOptions.id, id));
  }

  async getTeamMemberFees(teamMemberId: number): Promise<(TeamMemberFee & { feeOption?: FeeOption })[]> {
    const entries = await db.select().from(teamMemberFees)
      .where(eq(teamMemberFees.teamMemberId, teamMemberId));
    return Promise.all(entries.map(async (entry) => {
      const [fo] = await db.select().from(feeOptions).where(eq(feeOptions.id, entry.feeOptionId));
      return { ...entry, feeOption: fo };
    }));
  }

  async assignFeeToMember(data: InsertTeamMemberFee): Promise<TeamMemberFee> {
    const [created] = await db.insert(teamMemberFees).values(data).returning();
    return created;
  }

  async removeFeeFromMember(id: number): Promise<void> {
    await db.delete(teamMemberFees).where(eq(teamMemberFees.id, id));
  }

  async getMemberAttendanceUsage(userId: string, teamId: number): Promise<{ used: number; limit: number; frequency: string; periodStart: Date; periodEnd: Date } | null> {
    const member = await db.select().from(teamMembers)
      .where(and(eq(teamMembers.userId, userId), eq(teamMembers.teamId, teamId)))
      .then(r => r[0]);
    if (!member) return null;

    const fees = await this.getTeamMemberFees(member.id);
    const feeWithAttendance = fees.find(f => f.feeOption && f.feeOption.attendance > 0);
    if (!feeWithAttendance || !feeWithAttendance.feeOption) return null;

    const fee = feeWithAttendance.feeOption;
    const now = new Date();
    let periodStart: Date;
    let periodEnd: Date;

    if (fee.frequency === "weekly") {
      const dayOfWeek = now.getDay();
      const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      periodStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + mondayOffset);
      periodEnd = new Date(periodStart);
      periodEnd.setDate(periodEnd.getDate() + 7);
    } else if (fee.frequency === "monthly") {
      periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
      periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    } else {
      periodStart = new Date(now.getFullYear(), 0, 1);
      periodEnd = new Date(now.getFullYear() + 1, 0, 1);
    }

    const teamEvents = await db.select().from(events)
      .where(and(
        eq(events.teamId, teamId),
        gte(events.startTime, periodStart),
        lt(events.startTime, periodEnd)
      ));

    if (teamEvents.length === 0) return { used: 0, limit: fee.attendance, frequency: fee.frequency, periodStart, periodEnd };

    const eventIds = teamEvents.map(e => e.id);
    const userRsvps = await db.select().from(rsvps)
      .where(and(
        eq(rsvps.userId, userId),
        inArray(rsvps.eventId, eventIds),
        or(
          eq(rsvps.status, "going"),
          eq(rsvps.lateCancellation, true)
        )
      ));

    return { used: userRsvps.length, limit: fee.attendance, frequency: fee.frequency, periodStart, periodEnd };
  }

  async getFeeAssignmentsByOrg(orgId: number): Promise<(TeamMemberFee & { feeOption?: FeeOption })[]> {
    const orgFees = await this.getFeeOptionsByOrg(orgId);
    const feeIds = orgFees.map(f => f.id);
    if (feeIds.length === 0) return [];
    const entries = await db.select().from(teamMemberFees)
      .where(inArray(teamMemberFees.feeOptionId, feeIds));
    return entries.map(entry => {
      const feeOption = orgFees.find(f => f.id === entry.feeOptionId);
      return { ...entry, feeOption };
    });
  }
  async getWaiversByOrg(orgId: number): Promise<Waiver[]> {
    return db.select().from(waivers)
      .where(eq(waivers.organizationId, orgId))
      .orderBy(waivers.createdAt);
  }

  async getWaiver(id: number): Promise<Waiver | undefined> {
    const [waiver] = await db.select().from(waivers).where(eq(waivers.id, id));
    return waiver;
  }

  async createWaiver(waiver: InsertWaiver): Promise<Waiver> {
    const [created] = await db.insert(waivers).values(waiver).returning();
    return created;
  }

  async updateWaiver(id: number, data: Partial<InsertWaiver>): Promise<Waiver | undefined> {
    const [updated] = await db.update(waivers).set(data).where(eq(waivers.id, id)).returning();
    return updated;
  }

  async deleteWaiver(id: number): Promise<void> {
    await db.delete(waivers).where(eq(waivers.id, id));
  }

  async getWaiverSignatures(waiverId: number): Promise<(WaiverSignature & { teamMember?: TeamMember })[]> {
    const sigs = await db.select().from(waiverSignatures).where(eq(waiverSignatures.waiverId, waiverId));
    return Promise.all(sigs.map(async (sig) => {
      const [member] = await db.select().from(teamMembers).where(eq(teamMembers.id, sig.teamMemberId));
      return { ...sig, teamMember: member };
    }));
  }

  async getSignaturesForMember(teamMemberId: number): Promise<(WaiverSignature & { waiver?: Waiver })[]> {
    const sigs = await db.select().from(waiverSignatures).where(eq(waiverSignatures.teamMemberId, teamMemberId));
    return Promise.all(sigs.map(async (sig) => {
      const waiver = await this.getWaiver(sig.waiverId);
      return { ...sig, waiver };
    }));
  }

  async signWaiver(signature: InsertWaiverSignature): Promise<WaiverSignature> {
    const [created] = await db.insert(waiverSignatures).values(signature).returning();
    return created;
  }

  async getWorkout(id: number): Promise<EventWorkout | undefined> {
    const [workout] = await db.select().from(eventWorkouts).where(eq(eventWorkouts.id, id));
    return workout;
  }

  async getWorkoutsByEvent(eventId: number): Promise<EventWorkout[]> {
    return db.select().from(eventWorkouts).where(eq(eventWorkouts.eventId, eventId)).orderBy(eventWorkouts.createdAt);
  }

  async getWorkoutsByTeam(teamId: number): Promise<(EventWorkout & { event?: Event })[]> {
    const teamEvents = await db.select().from(events).where(eq(events.teamId, teamId)).orderBy(events.startTime);
    if (teamEvents.length === 0) return [];
    const eventIds = teamEvents.map(e => e.id);
    const workouts = await db.select().from(eventWorkouts).where(inArray(eventWorkouts.eventId, eventIds)).orderBy(eventWorkouts.createdAt);
    const eventMap = new Map(teamEvents.map(e => [e.id, e]));
    return workouts.map(w => ({ ...w, event: eventMap.get(w.eventId) }));
  }

  async createWorkout(workout: InsertEventWorkout): Promise<EventWorkout> {
    const [created] = await db.insert(eventWorkouts).values(workout).returning();
    return created;
  }

  async updateWorkout(id: number, data: Partial<InsertEventWorkout>): Promise<EventWorkout | undefined> {
    const [updated] = await db.update(eventWorkouts).set(data).where(eq(eventWorkouts.id, id)).returning();
    return updated;
  }

  async deleteWorkout(id: number): Promise<void> {
    await db.delete(eventWorkouts).where(eq(eventWorkouts.id, id));
  }
}

export const storage = new DatabaseStorage();
