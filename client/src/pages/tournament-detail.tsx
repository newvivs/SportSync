import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useRoute } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Trophy, Calendar, MapPin, Users, Plus, ArrowLeft, Clock, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Tournament, Team, TournamentTeam, Event } from "@shared/schema";

type TournamentDetail = Tournament & {
  teams?: (TournamentTeam & { team?: Team })[];
  games?: Event[];
};

export default function TournamentDetailPage() {
  const [, params] = useRoute("/tournaments/:id");
  const tournamentId = params?.id ? parseInt(params.id) : null;
  const { toast } = useToast();

  const [addTeamOpen, setAddTeamOpen] = useState(false);
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [addGameOpen, setAddGameOpen] = useState(false);
  const [gameTeamId, setGameTeamId] = useState("");
  const [gameOpponent, setGameOpponent] = useState("");
  const [gameTitle, setGameTitle] = useState("");
  const [gameDate, setGameDate] = useState("");
  const [gameStartTime, setGameStartTime] = useState("09:00");
  const [gameEndTime, setGameEndTime] = useState("11:00");
  const [gameLocation, setGameLocation] = useState("");

  const { data: tournament, isLoading } = useQuery<TournamentDetail>({
    queryKey: ["/api/tournaments", tournamentId],
    enabled: !!tournamentId,
  });

  const { data: allTeams } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  const registeredTeamIds = new Set(tournament?.teams?.map(t => t.teamId) || []);
  const availableTeams = (allTeams || []).filter(t => !registeredTeamIds.has(t.id));

  const addTeamMutation = useMutation({
    mutationFn: async (teamId: number) => {
      const res = await apiRequest("POST", `/api/tournaments/${tournamentId}/teams`, { teamId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tournaments", tournamentId] });
      toast({ title: "Team added to tournament" });
      setAddTeamOpen(false);
      setSelectedTeamId("");
    },
    onError: () => {
      toast({ title: "Failed to add team", variant: "destructive" });
    },
  });

  const removeTeamMutation = useMutation({
    mutationFn: async (teamId: number) => {
      const res = await apiRequest("DELETE", `/api/tournaments/${tournamentId}/teams/${teamId}`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tournaments", tournamentId] });
      toast({ title: "Team removed from tournament" });
    },
    onError: () => {
      toast({ title: "Failed to remove team", variant: "destructive" });
    },
  });

  const addGameMutation = useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      const res = await apiRequest("POST", `/api/tournaments/${tournamentId}/games`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tournaments", tournamentId] });
      toast({ title: "Game scheduled" });
      setAddGameOpen(false);
      resetGameForm();
    },
    onError: () => {
      toast({ title: "Failed to schedule game", variant: "destructive" });
    },
  });

  const resetGameForm = () => {
    setGameTeamId("");
    setGameOpponent("");
    setGameTitle("");
    setGameDate("");
    setGameStartTime("09:00");
    setGameEndTime("11:00");
    setGameLocation("");
  };

  const handleAddGame = () => {
    if (!gameTeamId || !gameDate || !gameStartTime || !gameEndTime) {
      toast({ title: "Please fill in required fields", variant: "destructive" });
      return;
    }
    const startTime = `${gameDate}T${gameStartTime}:00`;
    const endTime = `${gameDate}T${gameEndTime}:00`;
    addGameMutation.mutate({
      teamId: parseInt(gameTeamId),
      opponent: gameOpponent || null,
      title: gameTitle || null,
      startTime,
      endTime,
      location: gameLocation || null,
    });
  };

  if (isLoading || !tournament) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const isUpcoming = new Date(tournament.endDate) > new Date();
  const games = tournament.games || [];
  const upcomingGames = games.filter(g => new Date(g.startTime) > new Date());
  const pastGames = games.filter(g => new Date(g.startTime) <= new Date());

  const getTeamName = (teamId: number) => {
    const entry = tournament.teams?.find(t => t.teamId === teamId);
    return entry?.team?.name || allTeams?.find(t => t.id === teamId)?.name || "Unknown Team";
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/tournaments" data-testid="button-back">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold" data-testid="text-tournament-name">{tournament.name}</h1>
            <Badge variant={isUpcoming ? "default" : "secondary"}>
              {isUpcoming ? "Upcoming" : "Completed"}
            </Badge>
            {tournament.sport && <Badge variant="outline">{tournament.sport}</Badge>}
          </div>
          <div className="flex flex-wrap gap-4 mt-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <Calendar className="h-4 w-4" />
              {format(new Date(tournament.startDate), "MMM d")} - {format(new Date(tournament.endDate), "MMM d, yyyy")}
            </span>
            {tournament.location && (
              <span className="flex items-center gap-1">
                <MapPin className="h-4 w-4" />
                {tournament.location}
              </span>
            )}
          </div>
        </div>
      </div>

      {tournament.notes && (
        <Card>
          <CardContent className="pt-4">
            <p className="text-sm text-muted-foreground">{tournament.notes}</p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Users className="h-5 w-5" />
              Teams ({tournament.teams?.length || 0})
            </CardTitle>
            <Dialog open={addTeamOpen} onOpenChange={setAddTeamOpen}>
              <DialogTrigger asChild>
                <Button size="sm" data-testid="button-add-team">
                  <Plus className="mr-1 h-4 w-4" />
                  Add Team
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add Team to Tournament</DialogTitle>
                </DialogHeader>
                <div className="flex flex-col gap-4 mt-2">
                  <div>
                    <Label>Select Team</Label>
                    <Select value={selectedTeamId} onValueChange={setSelectedTeamId}>
                      <SelectTrigger data-testid="select-add-team">
                        <SelectValue placeholder="Choose a team" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableTeams.map((team) => (
                          <SelectItem key={team.id} value={String(team.id)}>
                            {team.name} ({team.sport})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    onClick={() => selectedTeamId && addTeamMutation.mutate(parseInt(selectedTeamId))}
                    disabled={!selectedTeamId || addTeamMutation.isPending}
                    data-testid="button-confirm-add-team"
                  >
                    {addTeamMutation.isPending ? "Adding..." : "Add Team"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent>
            {(tournament.teams?.length || 0) > 0 ? (
              <div className="space-y-2">
                {tournament.teams!.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-lg border p-3"
                    data-testid={`team-entry-${entry.teamId}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary font-semibold text-sm shrink-0">
                        {entry.seed || "-"}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium truncate">{entry.team?.name || "Unknown"}</p>
                        <p className="text-xs text-muted-foreground">{entry.team?.sport}</p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeTeamMutation.mutate(entry.teamId)}
                      data-testid={`button-remove-team-${entry.teamId}`}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Users className="h-10 w-10 text-muted-foreground/50" />
                <p className="mt-2 text-sm text-muted-foreground">No teams registered yet</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Trophy className="h-5 w-5" />
              Schedule ({games.length} games)
            </CardTitle>
            <Dialog open={addGameOpen} onOpenChange={setAddGameOpen}>
              <DialogTrigger asChild>
                <Button
                  size="sm"
                  disabled={(tournament.teams?.length || 0) === 0}
                  data-testid="button-add-game"
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Add Game
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Schedule Tournament Game</DialogTitle>
                </DialogHeader>
                <div className="flex flex-col gap-4 mt-2">
                  <div>
                    <Label>Home Team *</Label>
                    <Select value={gameTeamId} onValueChange={setGameTeamId}>
                      <SelectTrigger data-testid="select-game-team">
                        <SelectValue placeholder="Select home team" />
                      </SelectTrigger>
                      <SelectContent>
                        {(tournament.teams || []).map((entry) => (
                          <SelectItem key={entry.teamId} value={String(entry.teamId)}>
                            {entry.team?.name || `Team ${entry.teamId}`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Opponent</Label>
                    <Select value={gameOpponent} onValueChange={setGameOpponent}>
                      <SelectTrigger data-testid="select-game-opponent">
                        <SelectValue placeholder="Select opponent (optional)" />
                      </SelectTrigger>
                      <SelectContent>
                        {(tournament.teams || [])
                          .filter(e => String(e.teamId) !== gameTeamId)
                          .map((entry) => (
                            <SelectItem key={entry.teamId} value={entry.team?.name || `Team ${entry.teamId}`}>
                              {entry.team?.name || `Team ${entry.teamId}`}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Game Title</Label>
                    <Input
                      value={gameTitle}
                      onChange={(e) => setGameTitle(e.target.value)}
                      placeholder={`${tournament.name} - Game`}
                      data-testid="input-game-title"
                    />
                  </div>
                  <div>
                    <Label>Date *</Label>
                    <Input
                      type="date"
                      value={gameDate}
                      onChange={(e) => setGameDate(e.target.value)}
                      data-testid="input-game-date"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Start Time *</Label>
                      <Input
                        type="time"
                        value={gameStartTime}
                        onChange={(e) => setGameStartTime(e.target.value)}
                        data-testid="input-game-start-time"
                      />
                    </div>
                    <div>
                      <Label>End Time *</Label>
                      <Input
                        type="time"
                        value={gameEndTime}
                        onChange={(e) => setGameEndTime(e.target.value)}
                        data-testid="input-game-end-time"
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Location</Label>
                    <Input
                      value={gameLocation}
                      onChange={(e) => setGameLocation(e.target.value)}
                      placeholder={tournament.location || "Game location"}
                      data-testid="input-game-location"
                    />
                  </div>
                  <Button
                    onClick={handleAddGame}
                    disabled={addGameMutation.isPending}
                    data-testid="button-submit-game"
                  >
                    {addGameMutation.isPending ? "Scheduling..." : "Schedule Game"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent>
            {games.length > 0 ? (
              <div className="space-y-4">
                {upcomingGames.length > 0 && (
                  <div>
                    <h4 className="text-sm font-medium text-muted-foreground mb-2">Upcoming</h4>
                    <div className="space-y-2">
                      {upcomingGames.map((game) => (
                        <GameCard key={game.id} game={game} getTeamName={getTeamName} />
                      ))}
                    </div>
                  </div>
                )}
                {pastGames.length > 0 && (
                  <div>
                    <h4 className="text-sm font-medium text-muted-foreground mb-2">Completed</h4>
                    <div className="space-y-2">
                      {pastGames.map((game) => (
                        <GameCard key={game.id} game={game} getTeamName={getTeamName} isPast />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Trophy className="h-10 w-10 text-muted-foreground/50" />
                <p className="mt-2 text-sm text-muted-foreground">
                  {(tournament.teams?.length || 0) === 0
                    ? "Add teams first to schedule games"
                    : "No games scheduled yet"}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function GameCard({ game, getTeamName, isPast }: { game: Event; getTeamName: (id: number) => string; isPast?: boolean }) {
  const hasScore = game.homeScore !== null && game.awayScore !== null;

  return (
    <div
      className="rounded-lg border p-3"
      data-testid={`game-card-${game.id}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-sm">{getTeamName(game.teamId)}</span>
            {game.opponent && (
              <>
                <span className="text-xs text-muted-foreground">vs</span>
                <span className="font-medium text-sm">{game.opponent}</span>
              </>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1">{game.title}</p>
        </div>
        {hasScore && (
          <div className="text-lg font-bold shrink-0">
            {game.homeScore} - {game.awayScore}
          </div>
        )}
        {!hasScore && isPast && (
          <Badge variant="outline" className="shrink-0">No Score</Badge>
        )}
      </div>
      <div className="flex flex-wrap gap-3 mt-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Calendar className="h-3 w-3" />
          {format(new Date(game.startTime), "MMM d, yyyy")}
        </span>
        <span className="flex items-center gap-1">
          <Clock className="h-3 w-3" />
          {format(new Date(game.startTime), "h:mm a")}
        </span>
        {game.location && (
          <span className="flex items-center gap-1">
            <MapPin className="h-3 w-3" />
            {game.location}
          </span>
        )}
      </div>
    </div>
  );
}
