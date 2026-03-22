import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Trophy, Calendar, MapPin, Users, Search, Plus, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Tournament, Team, TournamentTeam } from "@shared/schema";

type TournamentWithTeams = Tournament & { teams?: (TournamentTeam & { team?: Team })[] };

export default function Tournaments() {
  const [sportFilter, setSportFilter] = useState<string>("");
  const [createOpen, setCreateOpen] = useState(false);
  const [formName, setFormName] = useState("");
  const [formSport, setFormSport] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formStartDate, setFormStartDate] = useState("");
  const [formEndDate, setFormEndDate] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const { toast } = useToast();

  const apiUrl = sportFilter
    ? `/api/tournaments?sport=${encodeURIComponent(sportFilter)}`
    : "/api/tournaments";

  const { data: tournaments, isLoading } = useQuery<TournamentWithTeams[]>({
    queryKey: ["/api/tournaments", sportFilter || "all"],
    queryFn: async () => {
      const res = await fetch(apiUrl, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch tournaments");
      return res.json();
    },
  });

  const { data: sports } = useQuery<string[]>({
    queryKey: ["/api/sports"],
  });

  const createMutation = useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      const res = await apiRequest("POST", "/api/tournaments", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tournaments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/sports"] });
      toast({ title: "Tournament created" });
      setCreateOpen(false);
      resetForm();
    },
    onError: () => {
      toast({ title: "Failed to create tournament", variant: "destructive" });
    },
  });

  const resetForm = () => {
    setFormName("");
    setFormSport("");
    setFormLocation("");
    setFormStartDate("");
    setFormEndDate("");
    setFormNotes("");
  };

  const handleCreate = () => {
    if (!formName || !formStartDate || !formEndDate) {
      toast({ title: "Please fill in required fields", variant: "destructive" });
      return;
    }
    createMutation.mutate({
      name: formName,
      sport: formSport || null,
      location: formLocation || null,
      startDate: formStartDate,
      endDate: formEndDate,
      notes: formNotes || null,
    });
  };

  const isUpcoming = (date: string | Date) => new Date(date) > new Date();

  const upcomingTournaments = tournaments?.filter(t => isUpcoming(t.endDate)) || [];
  const pastTournaments = tournaments?.filter(t => !isUpcoming(t.endDate)) || [];

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold" data-testid="text-page-title">Tournaments</h1>
          <p className="text-muted-foreground">
            Search tournaments by sport and manage team schedules.
          </p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-create-tournament">
              <Plus className="mr-2 h-4 w-4" />
              Create Tournament
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Tournament</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-4 mt-2">
              <div>
                <Label htmlFor="tournament-name">Name *</Label>
                <Input
                  id="tournament-name"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Tournament name"
                  data-testid="input-tournament-name"
                />
              </div>
              <div>
                <Label htmlFor="tournament-sport">Sport</Label>
                <Select value={formSport} onValueChange={setFormSport}>
                  <SelectTrigger data-testid="select-tournament-sport">
                    <SelectValue placeholder="Select sport" />
                  </SelectTrigger>
                  <SelectContent>
                    {(sports || []).map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="tournament-location">Location</Label>
                <Input
                  id="tournament-location"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="Venue or city"
                  data-testid="input-tournament-location"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="tournament-start">Start Date *</Label>
                  <Input
                    id="tournament-start"
                    type="date"
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    data-testid="input-tournament-start"
                  />
                </div>
                <div>
                  <Label htmlFor="tournament-end">End Date *</Label>
                  <Input
                    id="tournament-end"
                    type="date"
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    data-testid="input-tournament-end"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="tournament-notes">Notes</Label>
                <Textarea
                  id="tournament-notes"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Additional details..."
                  data-testid="input-tournament-notes"
                />
              </div>
              <Button
                onClick={handleCreate}
                disabled={createMutation.isPending}
                data-testid="button-submit-tournament"
              >
                {createMutation.isPending ? "Creating..." : "Create Tournament"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Search className="h-5 w-5" />
            Filter by Sport
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={sportFilter === "" ? "default" : "outline"}
              size="sm"
              onClick={() => setSportFilter("")}
              data-testid="button-filter-all"
            >
              All Sports
            </Button>
            {(sports || []).map((sport) => (
              <Button
                key={sport}
                variant={sportFilter === sport ? "default" : "outline"}
                size="sm"
                onClick={() => setSportFilter(sport)}
                data-testid={`button-filter-${sport.toLowerCase().replace(/\s+/g, "-")}`}
              >
                {sport}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <div>
            <h2 className="text-xl font-semibold mb-3" data-testid="text-upcoming-header">
              Upcoming Tournaments ({upcomingTournaments.length})
            </h2>
            {upcomingTournaments.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {upcomingTournaments.map((tournament) => (
                  <TournamentCard key={tournament.id} tournament={tournament} />
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-8 text-center">
                  <Trophy className="h-12 w-12 text-muted-foreground/50" />
                  <p className="mt-2 text-muted-foreground">
                    {sportFilter ? `No upcoming ${sportFilter} tournaments` : "No upcoming tournaments"}
                  </p>
                </CardContent>
              </Card>
            )}
          </div>

          {pastTournaments.length > 0 && (
            <div>
              <h2 className="text-xl font-semibold mb-3" data-testid="text-past-header">
                Past Tournaments ({pastTournaments.length})
              </h2>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {pastTournaments.map((tournament) => (
                  <TournamentCard key={tournament.id} tournament={tournament} isPast />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TournamentCard({ tournament, isPast }: { tournament: TournamentWithTeams; isPast?: boolean }) {
  const teamCount = tournament.teams?.length || 0;

  return (
    <Link href={`/tournaments/${tournament.id}`}>
      <Card className="hover-elevate cursor-pointer h-full" data-testid={`tournament-card-${tournament.id}`}>
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="text-base line-clamp-1">{tournament.name}</CardTitle>
            <Badge variant={isPast ? "secondary" : "default"} className="shrink-0">
              {isPast ? "Completed" : "Upcoming"}
            </Badge>
          </div>
          {tournament.sport && (
            <Badge variant="outline" className="w-fit">{tournament.sport}</Badge>
          )}
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-2 text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              <Calendar className="h-4 w-4 shrink-0" />
              <span>
                {format(new Date(tournament.startDate), "MMM d")} - {format(new Date(tournament.endDate), "MMM d, yyyy")}
              </span>
            </div>
            {tournament.location && (
              <div className="flex items-center gap-1">
                <MapPin className="h-4 w-4 shrink-0" />
                <span className="truncate">{tournament.location}</span>
              </div>
            )}
            <div className="flex items-center gap-1">
              <Users className="h-4 w-4 shrink-0" />
              <span>{teamCount} {teamCount === 1 ? "team" : "teams"} registered</span>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-end text-sm text-primary">
            View Details <ChevronRight className="h-4 w-4 ml-1" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
