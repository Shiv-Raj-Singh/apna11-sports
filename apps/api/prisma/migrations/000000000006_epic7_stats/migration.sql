CREATE TABLE match_player_stats (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id),
  tournament_id TEXT NOT NULL,
  team_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  runs INT NOT NULL DEFAULT 0,
  balls INT NOT NULL DEFAULT 0,
  fours INT NOT NULL DEFAULT 0,
  sixes INT NOT NULL DEFAULT 0,
  not_out BOOLEAN NOT NULL DEFAULT FALSE,
  balls_bowled INT NOT NULL DEFAULT 0,
  runs_conceded INT NOT NULL DEFAULT 0,
  wickets_taken INT NOT NULL DEFAULT 0,
  maidens INT NOT NULL DEFAULT 0,
  catches INT NOT NULL DEFAULT 0,
  run_outs INT NOT NULL DEFAULT 0,
  stumpings INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX match_player_stats_match_id_player_id_key ON match_player_stats(match_id, player_id);
CREATE INDEX match_player_stats_tournament_id_player_id_idx ON match_player_stats(tournament_id, player_id);

CREATE TABLE tournament_standings (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  team_id TEXT NOT NULL,
  played INT NOT NULL DEFAULT 0,
  won INT NOT NULL DEFAULT 0,
  lost INT NOT NULL DEFAULT 0,
  tied INT NOT NULL DEFAULT 0,
  no_result INT NOT NULL DEFAULT 0,
  points INT NOT NULL DEFAULT 0,
  runs_for INT NOT NULL DEFAULT 0,
  balls_faced INT NOT NULL DEFAULT 0,
  runs_against INT NOT NULL DEFAULT 0,
  balls_bowled INT NOT NULL DEFAULT 0,
  qualified BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX tournament_standings_tournament_id_team_id_key ON tournament_standings(tournament_id, team_id);

ALTER TABLE match_results ADD COLUMN player_of_match_id TEXT REFERENCES player_profiles(id);
