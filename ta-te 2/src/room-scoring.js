// Team scoring for live rooms. Keep disconnected non-responders out of the average.
export function averageTeamGain(players, team, onlineIds) {
  const eligible = Object.entries(players).filter(([id, player]) =>
    player.team === team && (player.answer || onlineIds.has(id)));
  if (!eligible.length) return null;
  const total = eligible.reduce((sum, [, player]) => sum + (player.answer?.gain || 0), 0);
  return Math.round(total / eligible.length);
}
