import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useParams, Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Users,
  Plus,
  Calendar,
  MessageSquare,
  ArrowLeft,
  Trophy,
  Clock,
  MapPin,
  Check,
  X,
  HelpCircle,
  Mail,
  Send,
  DollarSign,
  Trash2,
  Activity,
  Dumbbell,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { format } from "date-fns";
import type { Team, TeamMember, User, Event, Rsvp, Invitation, FeeOption, TeamMemberFee, Organization, Waiver, EventWorkout } from "@shared/schema";
import { Textarea } from "@/components/ui/textarea";
import { useCanWriteTeam } from "@/hooks/use-permissions";

interface MemberFeeAssignment extends TeamMemberFee {
  feeOption?: FeeOption;
}

interface TeamMemberWithUser extends TeamMember {
  user?: User;
}

interface EventWithRsvp extends Event {
  rsvps?: Rsvp[];
  userRsvp?: Rsvp;
}

interface InvitationWithInviter extends Invitation {
  inviter?: User;
}

interface AttendanceUsage {
  used: number;
  limit: number;
  frequency: string;
  periodStart: string;
  periodEnd: string;
}

const inviteMemberSchema = z.object({
  email: z.string().email("Please enter a valid email"),
  role: z.enum(["player", "parent", "team_manager", "coach", "assistant_coach"]),
  jerseyNumber: z.string().optional(),
  position: z.string().optional(),
});

type InviteMemberForm = z.infer<typeof inviteMemberSchema>;

export default function TeamDetail() {
  const params = useParams();
  const teamId = params.id;
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteSent, setInviteSent] = useState(false);
  const { toast } = useToast();
  const { canWrite } = useCanWriteTeam(teamId ? parseInt(teamId) : undefined);

  const { data: team, isLoading: teamLoading } = useQuery<Team>({
    queryKey: ["/api/teams", teamId],
  });

  const { data: members, isLoading: membersLoading } = useQuery<TeamMemberWithUser[]>({
    queryKey: ["/api/teams", teamId, "members"],
    enabled: !!teamId,
  });

  const { data: events, isLoading: eventsLoading } = useQuery<EventWithRsvp[]>({
    queryKey: ["/api/teams", teamId, "events"],
    enabled: !!teamId,
  });

  const { data: pendingInvites } = useQuery<InvitationWithInviter[]>({
    queryKey: ["/api/teams", teamId, "invitations"],
    enabled: !!teamId && canWrite,
  });

  const { data: orgFeeOptions } = useQuery<FeeOption[]>({
    queryKey: ["/api/organizations", team?.organizationId, "fees"],
    enabled: !!team?.organizationId,
  });

  const { data: attendanceData } = useQuery<Record<string, AttendanceUsage | null>>({
    queryKey: ["/api/teams", teamId, "attendance"],
    enabled: !!teamId,
  });

  const { data: organization } = useQuery<Organization>({
    queryKey: ["/api/organizations", team?.organizationId],
    enabled: !!team?.organizationId,
  });

  const { data: orgWaivers } = useQuery<Waiver[]>({
    queryKey: ["/api/organizations", team?.organizationId, "waivers"],
    enabled: !!team?.organizationId,
  });

  const isGymOrg = organization?.orgType === "Gym/Workout";

  const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
  const [addMemberData, setAddMemberData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    dateOfBirth: "",
    address: "",
    role: "player",
  });
  const [showWaiverDialog, setShowWaiverDialog] = useState(false);
  const [newMemberId, setNewMemberId] = useState<number | null>(null);
  const [memberSignedName, setMemberSignedName] = useState("");
  const [signedWaivers, setSignedWaivers] = useState<Set<number>>(new Set());

  const [selectedMemberForFee, setSelectedMemberForFee] = useState<number | null>(null);
  const [selectedFeeToAssign, setSelectedFeeToAssign] = useState<string>("");

  const [isAddWorkoutOpen, setIsAddWorkoutOpen] = useState(false);
  const [workoutEventId, setWorkoutEventId] = useState<number | null>(null);
  const [workoutForm, setWorkoutForm] = useState({ title: "", description: "", exercises: "" });
  const [expandedWorkout, setExpandedWorkout] = useState<number | null>(null);

  interface WorkoutWithEvent extends EventWorkout {
    event?: Event;
  }

  const { data: teamWorkouts, isLoading: workoutsLoading } = useQuery<WorkoutWithEvent[]>({
    queryKey: ["/api/teams", teamId, "workouts"],
    enabled: !!teamId && isGymOrg,
  });

  const createWorkoutMutation = useMutation({
    mutationFn: async (data: { eventId: number; title: string; description: string; exercises: string }) => {
      const res = await apiRequest("POST", `/api/events/${data.eventId}/workouts`, {
        title: data.title,
        description: data.description || undefined,
        exercises: data.exercises || undefined,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "workouts"] });
      setIsAddWorkoutOpen(false);
      setWorkoutEventId(null);
      setWorkoutForm({ title: "", description: "", exercises: "" });
      toast({ title: "Workout added", description: "Workout has been added to the event." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to add workout.", variant: "destructive" });
    },
  });

  const deleteWorkoutMutation = useMutation({
    mutationFn: async (workoutId: number) => {
      return apiRequest("DELETE", `/api/workouts/${workoutId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "workouts"] });
      toast({ title: "Workout removed", description: "Workout has been removed." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to remove workout.", variant: "destructive" });
    },
  });

  const memberFeesQueries = useQuery<Record<number, MemberFeeAssignment[]>>({
    queryKey: ["/api/team-member-fees", teamId],
    queryFn: async () => {
      if (!members) return {};
      const results: Record<number, MemberFeeAssignment[]> = {};
      for (const member of members) {
        const res = await fetch(`/api/team-members/${member.id}/fees`, { credentials: "include" });
        if (res.ok) {
          results[member.id] = await res.json();
        }
      }
      return results;
    },
    enabled: !!members && members.length > 0,
  });

  const assignFeeMutation = useMutation({
    mutationFn: async ({ memberId, feeOptionId }: { memberId: number; feeOptionId: number }) => {
      return apiRequest("POST", `/api/team-members/${memberId}/fees`, { feeOptionId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/team-member-fees", teamId] });
      setSelectedMemberForFee(null);
      setSelectedFeeToAssign("");
      toast({ title: "Fee assigned", description: "Fee option has been assigned to the member." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to assign fee.", variant: "destructive" });
    },
  });

  const removeFeeMutation = useMutation({
    mutationFn: async (assignmentId: number) => {
      return apiRequest("DELETE", `/api/team-member-fees/${assignmentId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/team-member-fees", teamId] });
      toast({ title: "Fee removed", description: "Fee assignment has been removed." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to remove fee.", variant: "destructive" });
    },
  });

  const form = useForm<InviteMemberForm>({
    resolver: zodResolver(inviteMemberSchema),
    defaultValues: {
      email: "",
      role: "player",
      jerseyNumber: "",
      position: "",
    },
  });

  const inviteMutation = useMutation({
    mutationFn: async (data: InviteMemberForm) => {
      const res = await apiRequest("POST", `/api/teams/${teamId}/invite`, data);
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "invitations"] });
      setInviteSent(true);
      form.reset();
      toast({
        title: "Invitation emailed",
        description: `An invitation email has been sent to ${data.invitation.email}.`,
      });
    },
    onError: (error: any) => {
      const message = error?.message || "Failed to send invitation. Please try again.";
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    },
  });

  const rsvpMutation = useMutation({
    mutationFn: async ({ eventId, status }: { eventId: number; status: string }) => {
      return apiRequest("POST", `/api/events/${eventId}/rsvp`, { status });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "events"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "attendance"] });
      toast({
        title: "RSVP updated",
        description: "Your response has been recorded.",
      });
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: async (data: typeof addMemberData) => {
      const res = await apiRequest("POST", `/api/teams/${teamId}/members`, data);
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "members"] });
      setIsAddMemberOpen(false);
      const fullName = (addMemberData.firstName + " " + addMemberData.lastName).trim();
      setMemberSignedName(fullName);
      setAddMemberData({ firstName: "", lastName: "", email: "", dateOfBirth: "", address: "", role: "player" });
      toast({ title: "Member added", description: "Member has been added to the team." });

      if (orgWaivers && orgWaivers.length > 0 && data?.id) {
        setNewMemberId(data.id);
        setShowWaiverDialog(true);
      }
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error?.message || "Failed to add member.", variant: "destructive" });
    },
  });

  const signWaiverMutation = useMutation({
    mutationFn: async ({ waiverId, signedName }: { waiverId: number; signedName: string }) => {
      return apiRequest("POST", `/api/waivers/${waiverId}/sign`, { teamMemberId: newMemberId, signedName });
    },
    onSuccess: (_, variables) => {
      setSignedWaivers(prev => new Set([...prev, variables.waiverId]));
      toast({ title: "Waiver signed", description: "Waiver has been signed successfully." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to sign waiver.", variant: "destructive" });
    },
  });

  const onSubmit = (data: InviteMemberForm) => {
    setInviteSent(false);
    inviteMutation.mutate(data);
  };


  const getRoleBadge = (role: string) => {
    switch (role) {
      case "team_manager":
        return "bg-purple-500/10 text-purple-600 dark:text-purple-400";
      case "coach":
      case "assistant_coach":
        return "bg-blue-500/10 text-blue-600 dark:text-blue-400";
      case "parent":
        return "bg-green-500/10 text-green-600 dark:text-green-400";
      default:
        return "bg-orange-500/10 text-orange-600 dark:text-orange-400";
    }
  };

  const formatRoleName = (role: string) => {
    switch (role) {
      case "team_manager": return "Team Manager";
      case "assistant_coach": return "Assistant Coach";
      default: return role.charAt(0).toUpperCase() + role.slice(1);
    }
  };

  const getInitials = (firstName?: string, lastName?: string) => {
    if (!firstName) return "U";
    return `${firstName[0]}${lastName?.[0] || ""}`.toUpperCase();
  };

  const players = members?.filter((m) => m.role === "player") || [];
  const coaches = members?.filter((m) => m.role === "coach" || m.role === "assistant_coach") || [];
  const parents = members?.filter((m) => m.role === "parent") || [];
  const teamManagers = members?.filter((m) => m.role === "team_manager") || [];
  const activePendingInvites = pendingInvites?.filter((i) => i.status === "pending") || [];

  if (teamLoading) {
    return (
      <div className="p-6">
        <Skeleton className="h-10 w-64 mb-6" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  if (!team) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh]">
        <Users className="h-16 w-16 text-muted-foreground/50" />
        <h2 className="mt-4 text-xl font-semibold">Team not found</h2>
        <Button variant="outline" className="mt-4" asChild>
          <Link href="/teams">Back to Teams</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center gap-4 flex-wrap">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/teams">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="flex-1">
          <h1 className="text-3xl font-bold" data-testid="text-team-name">{team.name}</h1>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <Badge variant="secondary">{team.sport}</Badge>
            {team.ageGroup && <Badge variant="outline">{team.ageGroup}</Badge>}
            {team.season && <Badge variant="outline">{team.season}</Badge>}
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" asChild>
            <Link href={`/messages?team=${team.id}`}>
              <MessageSquare className="mr-2 h-4 w-4" />
              Chat
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={`/calendar?team=${team.id}`}>
              <Calendar className="mr-2 h-4 w-4" />
              Schedule
            </Link>
          </Button>
        </div>
      </div>

      <Tabs defaultValue="roster" className="w-full">
        <TabsList>
          <TabsTrigger value="roster" data-testid="tab-roster">
            <Users className="mr-2 h-4 w-4" />
            Roster
          </TabsTrigger>
          <TabsTrigger value="events" data-testid="tab-events">
            <Calendar className="mr-2 h-4 w-4" />
            Events
          </TabsTrigger>
          <TabsTrigger value="fees" data-testid="tab-team-fees">
            <DollarSign className="mr-2 h-4 w-4" />
            Fees
          </TabsTrigger>
          {isGymOrg && (
            <TabsTrigger value="workouts" data-testid="tab-workouts">
              <Dumbbell className="mr-2 h-4 w-4" />
              Workouts
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="roster" className="mt-6">
          <div className="flex justify-between items-center gap-4 mb-4 flex-wrap">
            <h2 className="text-xl font-semibold">Team Roster</h2>
            {canWrite && (
              <div className="flex gap-2 flex-wrap">
                <Dialog open={isInviteOpen} onOpenChange={(open) => {
                  setIsInviteOpen(open);
                  if (!open) {
                    setInviteSent(false);
                    form.reset();
                  }
                }}>
                  <DialogTrigger asChild>
                    <Button data-testid="button-invite-member">
                      <Send className="mr-2 h-4 w-4" />
                      Invite Member
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-md">
                    <DialogHeader>
                      <DialogTitle>Invite Team Member</DialogTitle>
                    </DialogHeader>
                    <Form {...form}>
                      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                          control={form.control}
                          name="email"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Email Address</FormLabel>
                              <FormControl>
                                <Input
                                  type="email"
                                  placeholder="member@example.com"
                                  data-testid="input-invite-email"
                                  {...field}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="role"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Role</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl>
                                  <SelectTrigger data-testid="select-invite-role">
                                    <SelectValue placeholder="Select role" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="player">Player</SelectItem>
                                  <SelectItem value="parent">Parent</SelectItem>
                                  <SelectItem value="coach">Coach</SelectItem>
                                  <SelectItem value="assistant_coach">Assistant Coach</SelectItem>
                                  <SelectItem value="team_manager">Team Manager</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        {form.watch("role") === "player" && (
                          <>
                            <FormField
                              control={form.control}
                              name="jerseyNumber"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Jersey Number</FormLabel>
                                  <FormControl>
                                    <Input
                                      placeholder="e.g., 10"
                                      data-testid="input-jersey-number"
                                      {...field}
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                            <FormField
                              control={form.control}
                              name="position"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Position</FormLabel>
                                  <FormControl>
                                    <Input
                                      placeholder="e.g., Forward"
                                      data-testid="input-position"
                                      {...field}
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </>
                        )}

                        {inviteSent && (
                          <div className="rounded-md border border-primary/30 bg-primary/5 p-4" data-testid="invite-sent-confirmation">
                            <div className="flex items-center gap-3">
                              <div className="rounded-full bg-primary/10 p-2">
                                <Check className="h-5 w-5 text-primary" />
                              </div>
                              <div>
                                <p className="text-sm font-medium">Invitation emailed successfully</p>
                                <p className="text-xs text-muted-foreground mt-1">
                                  The invitation has been sent. They will receive an email with a link to join the team.
                                </p>
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="flex justify-end gap-3">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setIsInviteOpen(false)}
                          >
                            {inviteSent ? "Done" : "Cancel"}
                          </Button>
                          {!inviteSent && (
                            <Button
                              type="submit"
                              disabled={inviteMutation.isPending}
                              data-testid="button-send-invite"
                            >
                              {inviteMutation.isPending ? "Sending..." : "Send Invite"}
                            </Button>
                          )}
                        </div>
                      </form>
                    </Form>
                  </DialogContent>
                </Dialog>
                {isGymOrg && (<>
                <Dialog open={isAddMemberOpen} onOpenChange={(open) => {
                  setIsAddMemberOpen(open);
                  if (!open) {
                    setAddMemberData({ firstName: "", lastName: "", email: "", dateOfBirth: "", address: "", role: "player" });
                  }
                }}>
                  <DialogTrigger asChild>
                    <Button variant="outline" data-testid="button-add-member">
                      <Plus className="mr-2 h-4 w-4" />
                      Add Member
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-md">
                    <DialogHeader>
                      <DialogTitle>Add Team Member</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-sm font-medium">First Name</label>
                          <Input
                            placeholder="First name"
                            value={addMemberData.firstName}
                            onChange={(e) => setAddMemberData(prev => ({ ...prev, firstName: e.target.value }))}
                            data-testid="input-add-first-name"
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium">Last Name</label>
                          <Input
                            placeholder="Last name"
                            value={addMemberData.lastName}
                            onChange={(e) => setAddMemberData(prev => ({ ...prev, lastName: e.target.value }))}
                            data-testid="input-add-last-name"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-sm font-medium">Email</label>
                        <Input
                          type="email"
                          placeholder="member@example.com"
                          value={addMemberData.email}
                          onChange={(e) => setAddMemberData(prev => ({ ...prev, email: e.target.value }))}
                          data-testid="input-add-email"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Date of Birth</label>
                        <Input
                          type="date"
                          value={addMemberData.dateOfBirth}
                          onChange={(e) => setAddMemberData(prev => ({ ...prev, dateOfBirth: e.target.value }))}
                          data-testid="input-add-dob"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Address</label>
                        <Input
                          placeholder="Full address"
                          value={addMemberData.address}
                          onChange={(e) => setAddMemberData(prev => ({ ...prev, address: e.target.value }))}
                          data-testid="input-add-address"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Role</label>
                        <Select 
                          value={addMemberData.role} 
                          onValueChange={(val) => setAddMemberData(prev => ({ ...prev, role: val }))}
                        >
                          <SelectTrigger data-testid="select-add-role">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="player">Player / Member</SelectItem>
                            <SelectItem value="parent">Parent</SelectItem>
                            <SelectItem value="coach">Coach</SelectItem>
                            <SelectItem value="assistant_coach">Assistant Coach</SelectItem>
                            <SelectItem value="team_manager">Team Manager</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex justify-end gap-3">
                        <Button variant="outline" type="button" onClick={() => setIsAddMemberOpen(false)}>
                          Cancel
                        </Button>
                        <Button
                          onClick={() => addMemberMutation.mutate(addMemberData)}
                          disabled={addMemberMutation.isPending || !addMemberData.email || !addMemberData.firstName}
                          data-testid="button-submit-add-member"
                        >
                          {addMemberMutation.isPending ? "Adding..." : "Add Member"}
                        </Button>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
                <Dialog open={showWaiverDialog} onOpenChange={setShowWaiverDialog}>
                  <DialogContent className="max-w-lg">
                    <DialogHeader>
                      <DialogTitle>Sign Required Waivers</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <p className="text-sm text-muted-foreground">
                        The following waivers need to be signed for this member.
                      </p>
                      {orgWaivers?.map((waiver) => (
                        <Card key={waiver.id}>
                          <CardContent className="p-4 space-y-3">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <h4 className="font-medium">{waiver.title}</h4>
                              {signedWaivers.has(waiver.id) && (
                                <Badge variant="secondary" data-testid={`badge-waiver-signed-${waiver.id}`}>Signed</Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">{waiver.content.substring(0, 300)}{waiver.content.length > 300 ? "..." : ""}</p>
                            {!signedWaivers.has(waiver.id) && (
                              <Button
                                variant="outline"
                                onClick={() => signWaiverMutation.mutate({ waiverId: waiver.id, signedName: memberSignedName })}
                                disabled={signWaiverMutation.isPending}
                                data-testid={`button-sign-waiver-${waiver.id}`}
                              >
                                Sign Waiver
                              </Button>
                            )}
                          </CardContent>
                        </Card>
                      ))}
                      <div className="flex justify-end">
                        <Button onClick={() => { setShowWaiverDialog(false); setSignedWaivers(new Set()); setNewMemberId(null); }} data-testid="button-done-waivers">
                          Done
                        </Button>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
                </>)}
              </div>
            )}
          </div>

          {activePendingInvites.length > 0 && canWrite && (
            <div className="mb-6">
              <h3 className="text-lg font-medium mb-3 flex items-center gap-2">
                <Mail className="h-5 w-5 text-muted-foreground" />
                Pending Invitations ({activePendingInvites.length})
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {activePendingInvites.map((invite) => (
                  <Card key={invite.id} data-testid={`invite-card-${invite.id}`}>
                    <CardContent className="flex items-center gap-4 p-4">
                      <Avatar className="h-12 w-12">
                        <AvatarFallback className="bg-muted text-muted-foreground">
                          <Mail className="h-5 w-5" />
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-medium truncate">{invite.email}</h4>
                        <p className="text-sm text-muted-foreground">
                          Invited {format(new Date(invite.createdAt), "MMM d, yyyy")}
                        </p>
                      </div>
                      <Badge variant="outline" className="text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-700">
                        Pending
                      </Badge>
                      <Badge variant="secondary" className={getRoleBadge(invite.role)}>
                        {formatRoleName(invite.role)}
                      </Badge>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {membersLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : members && members.length > 0 ? (
            <div className="space-y-6">
              {players.length > 0 && (
                <div>
                  <h3 className="text-lg font-medium mb-3 flex items-center gap-2">
                    <Trophy className="h-5 w-5 text-orange-500" />
                    Players ({players.length})
                  </h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {players.map((member) => (
                      <Card key={member.id} data-testid={`member-card-${member.id}`}>
                        <CardContent className="flex items-center gap-4 p-4">
                          <Avatar className="h-12 w-12">
                            {member.user?.avatarUrl && (
                              <AvatarImage src={member.user.avatarUrl} alt={member.user.firstName} />
                            )}
                            <AvatarFallback className="bg-primary/10 text-primary">
                              {getInitials(member.user?.firstName, member.user?.lastName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1">
                            <h4 className="font-medium">
                              {member.user
                                ? `${member.user.firstName} ${member.user.lastName}`
                                : "Unknown"}
                            </h4>
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              {member.jerseyNumber && <span>#{member.jerseyNumber}</span>}
                              {member.position && <span>{member.position}</span>}
                            </div>
                          </div>
                          <Badge variant="secondary" className={getRoleBadge("player")}>
                            Player
                          </Badge>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}

              {coaches.length > 0 && (
                <div>
                  <h3 className="text-lg font-medium mb-3">Coaches ({coaches.length})</h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {coaches.map((member) => (
                      <Card key={member.id}>
                        <CardContent className="flex items-center gap-4 p-4">
                          <Avatar className="h-12 w-12">
                            {member.user?.avatarUrl && (
                              <AvatarImage src={member.user.avatarUrl} alt={member.user.firstName} />
                            )}
                            <AvatarFallback className="bg-blue-500/10 text-blue-600">
                              {getInitials(member.user?.firstName, member.user?.lastName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1">
                            <h4 className="font-medium">
                              {member.user
                                ? `${member.user.firstName} ${member.user.lastName}`
                                : "Unknown"}
                            </h4>
                          </div>
                          <Badge variant="secondary" className={getRoleBadge("coach")}>
                            Coach
                          </Badge>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}

              {parents.length > 0 && (
                <div>
                  <h3 className="text-lg font-medium mb-3">Parents ({parents.length})</h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {parents.map((member) => (
                      <Card key={member.id}>
                        <CardContent className="flex items-center gap-4 p-4">
                          <Avatar className="h-12 w-12">
                            {member.user?.avatarUrl && (
                              <AvatarImage src={member.user.avatarUrl} alt={member.user.firstName} />
                            )}
                            <AvatarFallback className="bg-green-500/10 text-green-600">
                              {getInitials(member.user?.firstName, member.user?.lastName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1">
                            <h4 className="font-medium">
                              {member.user
                                ? `${member.user.firstName} ${member.user.lastName}`
                                : "Unknown"}
                            </h4>
                          </div>
                          <Badge variant="secondary" className={getRoleBadge("parent")}>
                            Parent
                          </Badge>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}

              {teamManagers.length > 0 && (
                <div>
                  <h3 className="text-lg font-medium mb-3">Team Managers ({teamManagers.length})</h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {teamManagers.map((member) => (
                      <Card key={member.id}>
                        <CardContent className="flex items-center gap-4 p-4">
                          <Avatar className="h-12 w-12">
                            {member.user?.avatarUrl && (
                              <AvatarImage src={member.user.avatarUrl} alt={member.user.firstName} />
                            )}
                            <AvatarFallback className="bg-purple-500/10 text-purple-600">
                              {getInitials(member.user?.firstName, member.user?.lastName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1">
                            <h4 className="font-medium">
                              {member.user
                                ? `${member.user.firstName} ${member.user.lastName}`
                                : "Unknown"}
                            </h4>
                          </div>
                          <Badge variant="secondary" className={getRoleBadge("team_manager")}>
                            Team Manager
                          </Badge>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Users className="h-16 w-16 text-muted-foreground/50" />
                <h3 className="mt-4 text-lg font-semibold">No Members Yet</h3>
                <p className="mt-1 text-muted-foreground">
                  Invite players, coaches, and parents to your team.
                </p>
                {canWrite && (
                  <Button className="mt-6" onClick={() => setIsInviteOpen(true)} data-testid="button-invite-first-member">
                    <Send className="mr-2 h-4 w-4" />
                    Invite First Member
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="events" className="mt-6">
          <div className="flex justify-between items-center gap-4 mb-4 flex-wrap">
            <h2 className="text-xl font-semibold">Team Events</h2>
            <Button asChild>
              <Link href="/calendar" data-testid="button-schedule-event">
                <Plus className="mr-2 h-4 w-4" />
                Schedule Event
              </Link>
            </Button>
          </div>

          {eventsLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-32 w-full" />
              ))}
            </div>
          ) : events && events.length > 0 ? (
            <div className="space-y-4">
              {events.map((event) => (
                <Card key={event.id} data-testid={`event-card-${event.id}`}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div className="flex gap-4">
                        <div className="flex flex-col items-center justify-center rounded-lg bg-muted p-3 text-center min-w-[70px]">
                          <span className="text-xs font-medium text-muted-foreground">
                            {format(new Date(event.startTime), "MMM")}
                          </span>
                          <span className="text-2xl font-bold">
                            {format(new Date(event.startTime), "dd")}
                          </span>
                        </div>
                        <div>
                          <h4 className="font-medium">{event.title}</h4>
                          <Badge variant="secondary" className="mt-1">
                            {event.eventType}
                          </Badge>
                          <div className="mt-2 space-y-1 text-sm text-muted-foreground">
                            <div className="flex items-center gap-2">
                              <Clock className="h-4 w-4" />
                              {format(new Date(event.startTime), "h:mm a")} -{" "}
                              {format(new Date(event.endTime), "h:mm a")}
                            </div>
                            {event.location && (
                              <div className="flex items-center gap-2">
                                <MapPin className="h-4 w-4" />
                                {event.location}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className="text-sm text-muted-foreground">RSVP</span>
                        <div className="flex gap-1">
                          <Button
                            size="icon"
                            variant={event.userRsvp?.status === "going" ? "default" : "outline"}
                            onClick={() =>
                              rsvpMutation.mutate({ eventId: event.id, status: "going" })
                            }
                            data-testid={`rsvp-going-${event.id}`}
                          >
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant={event.userRsvp?.status === "maybe" ? "default" : "outline"}
                            onClick={() =>
                              rsvpMutation.mutate({ eventId: event.id, status: "maybe" })
                            }
                            data-testid={`rsvp-maybe-${event.id}`}
                          >
                            <HelpCircle className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant={event.userRsvp?.status === "not_going" ? "default" : "outline"}
                            onClick={() =>
                              rsvpMutation.mutate({ eventId: event.id, status: "not_going" })
                            }
                            data-testid={`rsvp-not-going-${event.id}`}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Calendar className="h-16 w-16 text-muted-foreground/50" />
                <h3 className="mt-4 text-lg font-semibold">No Events Yet</h3>
                <p className="mt-1 text-muted-foreground">
                  Schedule practices, games, and more.
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="fees" className="mt-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <h2 className="text-xl font-semibold">Member Fee Assignments</h2>
              {orgFeeOptions && orgFeeOptions.length > 0 && (
                <Badge variant="outline">
                  {orgFeeOptions.length} fee option{orgFeeOptions.length !== 1 ? "s" : ""} available
                </Badge>
              )}
            </div>

            {!orgFeeOptions || orgFeeOptions.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <DollarSign className="h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No fee options configured for this organization</p>
                  {team?.organizationId && (
                    <Link href={`/organizations/${team.organizationId}`}>
                      <Button variant="outline" className="mt-3" data-testid="link-manage-org-fees">
                        Manage Organization Fees
                      </Button>
                    </Link>
                  )}
                </CardContent>
              </Card>
            ) : members && members.length > 0 ? (
              <div className="space-y-3">
                {members.map((member) => {
                  const memberFees = memberFeesQueries.data?.[member.id] || [];
                  const isAssigning = selectedMemberForFee === member.id;
                  const assignedFeeIds = memberFees.map((f) => f.feeOptionId);
                  const availableFees = orgFeeOptions.filter((f) => !assignedFeeIds.includes(f.id));

                  return (
                    <Card key={member.id} data-testid={`fee-member-card-${member.id}`}>
                      <CardContent className="p-4">
                        <div className="flex items-center gap-4 mb-3">
                          <Avatar className="h-10 w-10">
                            {member.user?.avatarUrl && (
                              <AvatarImage src={member.user.avatarUrl} alt={member.user?.firstName} />
                            )}
                            <AvatarFallback className="bg-primary/10 text-primary">
                              {getInitials(member.user?.firstName, member.user?.lastName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1">
                            <h4 className="font-medium">
                              {member.user
                                ? `${member.user.firstName} ${member.user.lastName}`
                                : "Unknown"}
                            </h4>
                            <Badge variant="secondary" className={getRoleBadge(member.role)}>
                              {formatRoleName(member.role)}
                            </Badge>
                          </div>
                          {canWrite && availableFees.length > 0 && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedMemberForFee(isAssigning ? null : member.id);
                                setSelectedFeeToAssign("");
                              }}
                              data-testid={`button-assign-fee-${member.id}`}
                            >
                              <Plus className="mr-1 h-4 w-4" />
                              Assign Fee
                            </Button>
                          )}
                        </div>

                        {isAssigning && canWrite && (
                          <div className="flex items-center gap-3 mb-3 p-3 rounded-md bg-muted">
                            <Select
                              value={selectedFeeToAssign}
                              onValueChange={setSelectedFeeToAssign}
                            >
                              <SelectTrigger className="flex-1" data-testid={`select-fee-for-${member.id}`}>
                                <SelectValue placeholder="Select a fee option" />
                              </SelectTrigger>
                              <SelectContent>
                                {availableFees.map((fee) => (
                                  <SelectItem key={fee.id} value={String(fee.id)}>
                                    ${parseFloat(fee.amount).toFixed(2)} / {fee.frequency}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Button
                              size="sm"
                              disabled={!selectedFeeToAssign || assignFeeMutation.isPending}
                              onClick={() => {
                                if (selectedFeeToAssign) {
                                  assignFeeMutation.mutate({
                                    memberId: member.id,
                                    feeOptionId: parseInt(selectedFeeToAssign),
                                  });
                                }
                              }}
                              data-testid={`button-confirm-assign-${member.id}`}
                            >
                              {assignFeeMutation.isPending ? "Assigning..." : "Assign"}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setSelectedMemberForFee(null);
                                setSelectedFeeToAssign("");
                              }}
                              data-testid={`button-cancel-assign-${member.id}`}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        )}

                        {memberFees.length > 0 ? (
                          <div className="space-y-3">
                            <div className="flex flex-wrap gap-2">
                              {memberFees.map((assignment) => (
                                <div
                                  key={assignment.id}
                                  className="flex items-center gap-2 rounded-md bg-muted px-3 py-1.5"
                                  data-testid={`fee-assignment-${assignment.id}`}
                                >
                                  <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
                                  <span className="text-sm font-medium">
                                    ${parseFloat(assignment.feeOption?.amount || "0").toFixed(2)}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {assignment.feeOption?.frequency}
                                  </span>
                                  {canWrite && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6"
                                      onClick={() => removeFeeMutation.mutate(assignment.id)}
                                      disabled={removeFeeMutation.isPending}
                                      data-testid={`button-remove-fee-${assignment.id}`}
                                    >
                                      <Trash2 className="h-3 w-3 text-destructive" />
                                    </Button>
                                  )}
                                </div>
                              ))}
                            </div>
                            {(() => {
                              const usage = attendanceData?.[member.userId];
                              if (!usage) return null;
                              const remaining = usage.limit - usage.used;
                              const freqLabel = usage.frequency === "weekly" ? "wk" : usage.frequency === "monthly" ? "mo" : "yr";
                              const isLow = remaining <= Math.ceil(usage.limit * 0.2);
                              return (
                                <div
                                  className={`flex items-center gap-3 rounded-md px-3 py-2 ${isLow ? "bg-destructive/10" : "bg-muted"}`}
                                  data-testid={`attendance-usage-${member.id}`}
                                >
                                  <Activity className={`h-4 w-4 ${isLow ? "text-destructive" : "text-muted-foreground"}`} />
                                  <div className="flex-1">
                                    <span className="text-sm font-medium">
                                      {usage.used}/{usage.limit} attended
                                    </span>
                                    <span className="text-xs text-muted-foreground ml-2">
                                      this {freqLabel}
                                    </span>
                                  </div>
                                  <Badge
                                    variant={isLow ? "destructive" : "secondary"}
                                    data-testid={`attendance-remaining-${member.id}`}
                                  >
                                    {remaining} remaining
                                  </Badge>
                                </div>
                              );
                            })()}
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground">No fees assigned</p>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <Users className="h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No team members to assign fees to</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {isGymOrg && (
          <TabsContent value="workouts" className="mt-6">
            <div className="flex justify-between items-center gap-4 mb-4 flex-wrap">
              <h2 className="text-xl font-semibold">Workouts</h2>
              {canWrite && (
                <Dialog open={isAddWorkoutOpen} onOpenChange={(open) => {
                  setIsAddWorkoutOpen(open);
                  if (!open) {
                    setWorkoutEventId(null);
                    setWorkoutForm({ title: "", description: "", exercises: "" });
                  }
                }}>
                  <DialogTrigger asChild>
                    <Button data-testid="button-add-workout">
                      <Plus className="mr-2 h-4 w-4" />
                      Add Workout
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-lg">
                    <DialogHeader>
                      <DialogTitle>Add Workout to Event</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div>
                        <label className="text-sm font-medium">Event</label>
                        <Select
                          value={workoutEventId ? String(workoutEventId) : ""}
                          onValueChange={(val) => setWorkoutEventId(parseInt(val))}
                        >
                          <SelectTrigger data-testid="select-workout-event">
                            <SelectValue placeholder="Select an event" />
                          </SelectTrigger>
                          <SelectContent>
                            {events?.map((event) => (
                              <SelectItem key={event.id} value={String(event.id)}>
                                {event.title} — {format(new Date(event.startTime), "MMM dd, yyyy")}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <label className="text-sm font-medium">Workout Title</label>
                        <Input
                          placeholder="e.g., Upper Body Strength"
                          value={workoutForm.title}
                          onChange={(e) => setWorkoutForm(prev => ({ ...prev, title: e.target.value }))}
                          data-testid="input-workout-title"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Description</label>
                        <Textarea
                          placeholder="Brief description of the workout..."
                          value={workoutForm.description}
                          onChange={(e) => setWorkoutForm(prev => ({ ...prev, description: e.target.value }))}
                          rows={2}
                          data-testid="input-workout-description"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Exercises</label>
                        <Textarea
                          placeholder={"List exercises, one per line:\n3x10 Bench Press\n4x8 Dumbbell Rows\n3x12 Lateral Raises"}
                          value={workoutForm.exercises}
                          onChange={(e) => setWorkoutForm(prev => ({ ...prev, exercises: e.target.value }))}
                          rows={5}
                          data-testid="input-workout-exercises"
                        />
                      </div>
                      <div className="flex justify-end gap-3">
                        <Button
                          variant="outline"
                          onClick={() => setIsAddWorkoutOpen(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          disabled={!workoutEventId || !workoutForm.title.trim() || createWorkoutMutation.isPending}
                          onClick={() => {
                            if (workoutEventId && workoutForm.title.trim()) {
                              createWorkoutMutation.mutate({
                                eventId: workoutEventId,
                                title: workoutForm.title,
                                description: workoutForm.description,
                                exercises: workoutForm.exercises,
                              });
                            }
                          }}
                          data-testid="button-submit-workout"
                        >
                          {createWorkoutMutation.isPending ? "Adding..." : "Add Workout"}
                        </Button>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              )}
            </div>

            {workoutsLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-24 w-full" />
                ))}
              </div>
            ) : teamWorkouts && teamWorkouts.length > 0 ? (
              <div className="space-y-4">
                {teamWorkouts.map((workout) => {
                  const isExpanded = expandedWorkout === workout.id;
                  return (
                    <Card key={workout.id} data-testid={`workout-card-${workout.id}`}>
                      <CardContent className="p-4">
                        <div
                          className="flex items-start justify-between gap-4 cursor-pointer"
                          onClick={() => setExpandedWorkout(isExpanded ? null : workout.id)}
                          data-testid={`workout-toggle-${workout.id}`}
                        >
                          <div className="flex gap-4 flex-1">
                            <div className="flex flex-col items-center justify-center rounded-lg bg-primary/10 p-3 text-center min-w-[70px]">
                              <Dumbbell className="h-5 w-5 text-primary mb-1" />
                              {workout.event && (
                                <span className="text-xs text-muted-foreground">
                                  {format(new Date(workout.event.startTime), "MMM dd")}
                                </span>
                              )}
                            </div>
                            <div className="flex-1">
                              <h4 className="font-medium" data-testid={`workout-title-${workout.id}`}>{workout.title}</h4>
                              {workout.event && (
                                <p className="text-sm text-muted-foreground mt-1">
                                  {workout.event.title} — {format(new Date(workout.event.startTime), "EEEE, MMM dd 'at' h:mm a")}
                                </p>
                              )}
                              {workout.description && !isExpanded && (
                                <p className="text-sm text-muted-foreground mt-1 line-clamp-1">{workout.description}</p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {canWrite && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteWorkoutMutation.mutate(workout.id);
                                }}
                                disabled={deleteWorkoutMutation.isPending}
                                data-testid={`button-delete-workout-${workout.id}`}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            )}
                            {isExpanded ? (
                              <ChevronUp className="h-5 w-5 text-muted-foreground" />
                            ) : (
                              <ChevronDown className="h-5 w-5 text-muted-foreground" />
                            )}
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="mt-4 pt-4 border-t space-y-3" data-testid={`workout-details-${workout.id}`}>
                            {workout.description && (
                              <div>
                                <h5 className="text-sm font-medium mb-1">Description</h5>
                                <p className="text-sm text-muted-foreground">{workout.description}</p>
                              </div>
                            )}
                            {workout.exercises && (
                              <div>
                                <h5 className="text-sm font-medium mb-2">Exercises</h5>
                                <div className="space-y-1.5">
                                  {workout.exercises.split("\n").filter(Boolean).map((exercise, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm"
                                      data-testid={`exercise-item-${workout.id}-${idx}`}
                                    >
                                      <span className="text-primary font-medium min-w-[24px]">{idx + 1}.</span>
                                      <span>{exercise.trim()}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <Dumbbell className="h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No workouts added yet</p>
                  {canWrite && (
                    <p className="text-sm text-muted-foreground mt-1">
                      Add a workout to an event to get started
                    </p>
                  )}
                </CardContent>
              </Card>
            )}
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
