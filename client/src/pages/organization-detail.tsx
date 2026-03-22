import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useParams, Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useToast } from "@/hooks/use-toast";
import { useCanWriteOrg } from "@/hooks/use-permissions";
import { ArrowLeft, Building2, Users, Trophy, Settings, DollarSign, Tag, Plus, Trash2, FileText } from "lucide-react";
import type { Organization, Team, FeeOption, Waiver } from "@shared/schema";
import { ORG_TYPES } from "@shared/schema";
import { format } from "date-fns";

interface OrgMember {
  id: number;
  organizationId: number;
  userId: string;
  role: string;
  user?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
}

const settingsSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  description: z.string().optional(),
  orgType: z.string().optional(),
});

type SettingsForm = z.infer<typeof settingsSchema>;

const feeSchema = z.object({
  amount: z.string().min(1, "Amount is required").refine((v) => !isNaN(parseFloat(v)) && parseFloat(v) > 0, "Must be a positive number"),
  frequency: z.enum(["weekly", "monthly", "yearly"], { required_error: "Select a frequency" }),
  attendance: z.string().default("0"),
});

type FeeForm = z.infer<typeof feeSchema>;

function calculateTotal(amount: string, frequency: string): string {
  const num = parseFloat(amount);
  if (isNaN(num)) return "$0.00";
  let yearly: number;
  switch (frequency) {
    case "weekly": yearly = num * 52; break;
    case "monthly": yearly = num * 12; break;
    case "yearly": yearly = num; break;
    default: yearly = 0;
  }
  return `$${yearly.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatAmount(amount: string): string {
  const num = parseFloat(amount);
  if (isNaN(num)) return "$0.00";
  return `$${num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatFrequency(freq: string): string {
  switch (freq) {
    case "weekly": return "/week";
    case "monthly": return "/month";
    case "yearly": return "/year";
    default: return "";
  }
}

export default function OrganizationDetail() {
  const params = useParams<{ id: string }>();
  const orgId = parseInt(params.id || "0");
  const { toast } = useToast();
  const { canWrite } = useCanWriteOrg(orgId);

  const { data: organization, isLoading: orgLoading } = useQuery<Organization>({
    queryKey: ["/api/organizations", orgId],
    enabled: !!orgId,
  });

  const { data: teams, isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  const { data: members, isLoading: membersLoading } = useQuery<OrgMember[]>({
    queryKey: ["/api/organizations", orgId, "members"],
    enabled: !!orgId,
  });

  const { data: feeOptionsList } = useQuery<FeeOption[]>({
    queryKey: ["/api/organizations", orgId, "fees"],
    enabled: !!orgId,
  });

  const { data: orgWaivers } = useQuery<Waiver[]>({
    queryKey: ["/api/organizations", orgId, "waivers"],
    enabled: !!orgId,
  });

  const [newWaiverTitle, setNewWaiverTitle] = useState("");
  const [newWaiverContent, setNewWaiverContent] = useState("");

  const orgTeams = teams?.filter((t) => t.organizationId === orgId) || [];

  const form = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    values: {
      name: organization?.name || "",
      description: organization?.description || "",
      orgType: organization?.orgType || "",
    },
  });

  const feeForm = useForm<FeeForm>({
    resolver: zodResolver(feeSchema),
    defaultValues: {
      amount: "",
      frequency: undefined,
      attendance: "0",
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: SettingsForm) => {
      return apiRequest("PATCH", `/api/organizations/${orgId}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations", orgId] });
      queryClient.invalidateQueries({ queryKey: ["/api/organizations"] });
      toast({ title: "Settings saved", description: "Organization settings have been updated." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save settings.", variant: "destructive" });
    },
  });

  const addFeeMutation = useMutation({
    mutationFn: async (data: FeeForm) => {
      return apiRequest("POST", `/api/organizations/${orgId}/fees`, {
        amount: data.amount,
        frequency: data.frequency,
        attendance: data.attendance,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations", orgId, "fees"] });
      toast({ title: "Fee option added" });
      feeForm.reset();
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to add fee option.", variant: "destructive" });
    },
  });

  const deleteFeeMutation = useMutation({
    mutationFn: async (feeId: number) => {
      return apiRequest("DELETE", `/api/organizations/${orgId}/fees/${feeId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations", orgId, "fees"] });
      toast({ title: "Fee option removed" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to remove fee option.", variant: "destructive" });
    },
  });

  const addWaiverMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", `/api/organizations/${orgId}/waivers`, {
        title: newWaiverTitle,
        content: newWaiverContent,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations", orgId, "waivers"] });
      toast({ title: "Waiver added" });
      setNewWaiverTitle("");
      setNewWaiverContent("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to add waiver.", variant: "destructive" });
    },
  });

  const deleteWaiverMutation = useMutation({
    mutationFn: async (waiverId: number) => {
      return apiRequest("DELETE", `/api/waivers/${waiverId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/organizations", orgId, "waivers"] });
      toast({ title: "Waiver removed" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to remove waiver.", variant: "destructive" });
    },
  });

  const getInitials = (firstName?: string, lastName?: string) => {
    return `${firstName?.[0] || ""}${lastName?.[0] || ""}`.toUpperCase() || "?";
  };

  const getRoleBadgeClass = (role: string) => {
    switch (role) {
      case "admin":
        return "bg-purple-500/10 text-purple-600 border-purple-200";
      case "head_coach":
        return "bg-blue-500/10 text-blue-600 border-blue-200";
      case "member":
        return "bg-gray-500/10 text-gray-600 border-gray-200";
      default:
        return "";
    }
  };

  const formatRole = (role: string) => {
    return role.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  };

  if (orgLoading) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (!organization) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 p-12">
        <Building2 className="h-12 w-12 text-muted-foreground" />
        <h2 className="text-xl font-semibold">Organization not found</h2>
        <Link href="/organizations">
          <Button variant="outline">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Organizations
          </Button>
        </Link>
      </div>
    );
  }

  const watchedAmount = feeForm.watch("amount");
  const watchedFrequency = feeForm.watch("frequency");

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center gap-4">
        <Link href="/organizations">
          <Button variant="ghost" size="icon" data-testid="button-back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold" data-testid="text-org-name">
              {organization.name}
            </h1>
            {organization.orgType && (
              <Badge variant="outline" data-testid="badge-org-type">
                <Tag className="mr-1 h-3 w-3" />
                {organization.orgType}
              </Badge>
            )}
          </div>
          {organization.description && (
            <p className="text-muted-foreground mt-1">{organization.description}</p>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-4 p-6">
            <div className="rounded-full bg-primary/10 p-3">
              <Users className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-2xl font-bold">{orgTeams.length}</p>
              <p className="text-sm text-muted-foreground">Teams</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-6">
            <div className="rounded-full bg-blue-500/10 p-3">
              <Users className="h-6 w-6 text-blue-500" />
            </div>
            <div>
              <p className="text-2xl font-bold">{members?.length || 0}</p>
              <p className="text-sm text-muted-foreground">Members</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-6">
            <div className="rounded-full bg-green-500/10 p-3">
              <DollarSign className="h-6 w-6 text-green-500" />
            </div>
            <div>
              <p className="text-2xl font-bold" data-testid="text-fee-count">
                {feeOptionsList?.length || 0}
              </p>
              <p className="text-sm text-muted-foreground">Fee Options</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="teams" className="w-full">
        <TabsList>
          <TabsTrigger value="teams" data-testid="tab-teams">
            Teams
          </TabsTrigger>
          <TabsTrigger value="members" data-testid="tab-members">
            Members
          </TabsTrigger>
          <TabsTrigger value="fees" data-testid="tab-fees">
            <DollarSign className="mr-1 h-4 w-4" />
            Fees
          </TabsTrigger>
          <TabsTrigger value="waivers" data-testid="tab-waivers">
            <FileText className="mr-1 h-4 w-4" />
            Waivers
          </TabsTrigger>
          {canWrite && (
            <TabsTrigger value="settings" data-testid="tab-settings">
              <Settings className="mr-1 h-4 w-4" />
              Settings
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="teams" className="mt-4">
          {teamsLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-32 w-full" />
              ))}
            </div>
          ) : orgTeams.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {orgTeams.map((team) => (
                <Card key={team.id} className="hover-elevate">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">{team.name}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap items-center gap-2 mb-4">
                      <Badge variant="outline">{team.sport}</Badge>
                      <Badge variant="secondary">{team.ageGroup}</Badge>
                      <Badge variant="secondary">{team.season}</Badge>
                    </div>
                    <Link href={`/teams/${team.id}`}>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        data-testid={`link-team-${team.id}`}
                      >
                        View Team
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Users className="h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-muted-foreground">No teams in this organization yet</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="members" className="mt-4">
          {membersLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : members && members.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {members.map((member) => (
                <Card key={member.id}>
                  <CardContent className="flex items-center gap-4 p-4">
                    <Avatar className="h-12 w-12">
                      <AvatarFallback>
                        {getInitials(member.user?.firstName, member.user?.lastName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1">
                      <h4 className="font-medium">
                        {member.user
                          ? `${member.user.firstName} ${member.user.lastName}`
                          : "Unknown User"}
                      </h4>
                      <p className="text-sm text-muted-foreground">
                        {member.user?.email}
                      </p>
                    </div>
                    <Badge variant="outline" className={getRoleBadgeClass(member.role)}>
                      {formatRole(member.role)}
                    </Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Users className="h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-muted-foreground">No members in this organization yet</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="fees" className="mt-4">
          <div className="flex flex-col gap-4">
            <h3 className="text-lg font-semibold">Fee Options</h3>

            <Card>
              <CardContent className="p-0">
                <div className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-3 p-4 border-b bg-muted/50">
                  <p className="text-sm font-medium text-muted-foreground">Amount</p>
                  <p className="text-sm font-medium text-muted-foreground">Frequency</p>
                  <p className="text-sm font-medium text-muted-foreground">Attendance</p>
                  <p className="text-sm font-medium text-muted-foreground">Total (Annual)</p>
                  <div className="w-9" />
                </div>

                {feeOptionsList && feeOptionsList.length > 0 && (
                  <div>
                    {feeOptionsList.map((fee) => (
                      <div
                        key={fee.id}
                        className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-3 items-center p-4 border-b last:border-b-0"
                        data-testid={`fee-row-${fee.id}`}
                      >
                        <p className="font-medium" data-testid={`fee-amount-${fee.id}`}>
                          {formatAmount(fee.amount)}
                        </p>
                        <p className="capitalize" data-testid={`fee-frequency-${fee.id}`}>
                          {fee.frequency}
                        </p>
                        <p data-testid={`fee-attendance-${fee.id}`}>
                          {fee.attendance === 0 ? "Unlimited" : `${fee.attendance}/${fee.frequency === "weekly" ? "wk" : fee.frequency === "monthly" ? "mo" : "yr"}`}
                        </p>
                        <p className="font-semibold" data-testid={`fee-total-${fee.id}`}>
                          {calculateTotal(fee.amount, fee.frequency)}
                        </p>
                        {canWrite ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteFeeMutation.mutate(fee.id)}
                            disabled={deleteFeeMutation.isPending}
                            data-testid={`button-delete-fee-${fee.id}`}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        ) : (
                          <div className="w-9" />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {(!feeOptionsList || feeOptionsList.length === 0) && !canWrite && (
                  <div className="flex flex-col items-center justify-center py-12">
                    <DollarSign className="h-12 w-12 text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">No fee options configured yet</p>
                  </div>
                )}

                {canWrite && (
                  <Form {...feeForm}>
                    <form
                      onSubmit={feeForm.handleSubmit((data) => addFeeMutation.mutate(data))}
                      className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-3 items-start p-4 bg-muted/30"
                      data-testid="form-add-fee"
                    >
                      <FormField
                        control={feeForm.control}
                        name="amount"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Input
                                type="number"
                                step="0.01"
                                min="0.01"
                                placeholder="$ Amount"
                                data-testid="input-fee-amount"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={feeForm.control}
                        name="frequency"
                        render={({ field }) => (
                          <FormItem>
                            <Select
                              onValueChange={field.onChange}
                              value={field.value || ""}
                            >
                              <FormControl>
                                <SelectTrigger data-testid="select-fee-frequency">
                                  <SelectValue placeholder="Frequency" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="weekly">Weekly</SelectItem>
                                <SelectItem value="monthly">Monthly</SelectItem>
                                <SelectItem value="yearly">Yearly</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={feeForm.control}
                        name="attendance"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Input
                                type="number"
                                min="0"
                                step="1"
                                placeholder="0 = Unlimited"
                                data-testid="input-fee-attendance"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <div className="flex items-center min-h-9">
                        <p className="font-semibold" data-testid="text-calculated-total">
                          {watchedAmount && watchedFrequency
                            ? calculateTotal(watchedAmount, watchedFrequency)
                            : "--"}
                        </p>
                      </div>
                      <Button
                        type="submit"
                        size="icon"
                        disabled={addFeeMutation.isPending}
                        data-testid="button-add-fee"
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </form>
                  </Form>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="waivers" className="mt-4">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-lg font-semibold">Organization Waivers</h3>
              <Badge variant="secondary" data-testid="text-waiver-count">
                {orgWaivers?.length || 0}
              </Badge>
            </div>

            {canWrite && (
              <Card>
                <CardContent className="p-4">
                  <div className="flex flex-col gap-3">
                    <Input
                      placeholder="Waiver title"
                      value={newWaiverTitle}
                      onChange={(e) => setNewWaiverTitle(e.target.value)}
                      data-testid="input-waiver-title"
                    />
                    <Textarea
                      placeholder="Waiver content"
                      value={newWaiverContent}
                      onChange={(e) => setNewWaiverContent(e.target.value)}
                      className="resize-none"
                      rows={4}
                      data-testid="input-waiver-content"
                    />
                    <Button
                      onClick={() => addWaiverMutation.mutate()}
                      disabled={addWaiverMutation.isPending || !newWaiverTitle.trim() || !newWaiverContent.trim()}
                      data-testid="button-add-waiver"
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Add Waiver
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {orgWaivers && orgWaivers.length > 0 ? (
              <div className="flex flex-col gap-4">
                {orgWaivers.map((waiver) => (
                  <Card key={waiver.id}>
                    <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                      <CardTitle className="text-lg">{waiver.title}</CardTitle>
                      {canWrite && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => deleteWaiverMutation.mutate(waiver.id)}
                          disabled={deleteWaiverMutation.isPending}
                          data-testid={`button-delete-waiver-${waiver.id}`}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground mb-2">
                        {waiver.content.length > 200
                          ? `${waiver.content.substring(0, 200)}...`
                          : waiver.content}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Created {format(new Date(waiver.createdAt), "MMM d, yyyy")}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <FileText className="h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No waivers created yet</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {canWrite && (
          <TabsContent value="settings" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>Organization Settings</CardTitle>
              </CardHeader>
              <CardContent>
                <Form {...form}>
                  <form
                    onSubmit={form.handleSubmit((data) => updateMutation.mutate(data))}
                    className="space-y-6 max-w-lg"
                  >
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Organization Name</FormLabel>
                          <FormControl>
                            <Input data-testid="input-settings-name" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Description</FormLabel>
                          <FormControl>
                            <Textarea
                              className="resize-none"
                              data-testid="input-settings-description"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="orgType"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Organization Type</FormLabel>
                          <Select
                            onValueChange={field.onChange}
                            value={field.value || ""}
                          >
                            <FormControl>
                              <SelectTrigger data-testid="select-org-type">
                                <SelectValue placeholder="Select a type" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {ORG_TYPES.map((type) => (
                                <SelectItem key={type} value={type} data-testid={`option-org-type-${type}`}>
                                  {type}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button
                      type="submit"
                      disabled={updateMutation.isPending}
                      data-testid="button-save-settings"
                    >
                      {updateMutation.isPending ? "Saving..." : "Save Settings"}
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
