// Pure room membership helpers, shared by the Worker and regression simulations.
export function canAdmitPlayer(players, onlineIds, limit) {
  const onlineCount = Object.keys(players).filter((id) => onlineIds.has(id)).length;
  return onlineCount < limit;
}

export function assignTeam(players, onlineIds, teamCount) {
  const sizes = Array(teamCount).fill(0);
  for (const [id, player] of Object.entries(players)) {
    if (onlineIds.has(id) && Number.isInteger(player.team) && player.team >= 0 && player.team < teamCount) {
      sizes[player.team]++;
    }
  }
  return sizes.indexOf(Math.min(...sizes));
}

export const ACTIVE_ROOM_TTL = 6 * 60 * 60 * 1000;
export const FINISHED_ROOM_TTL = 10 * 60 * 1000;
export const roomAlarmDelay = (phase) => phase === 'done' ? FINISHED_ROOM_TTL : ACTIVE_ROOM_TTL;
