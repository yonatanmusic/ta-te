// Rules for "Build it": a figure must fit in the bar (or beat group) being filled.
import { CELLS, METERS, barTicks } from './rhythm.js';

const used = (draft) => draft.reduce((n, id) => n + CELLS[id].len, 0);
export const full = (draft, { meter, bars }) => used(draft) === barTicks(meter) * bars;

export function fits(draft, id, { meter, bars }) {
  if (full(draft, { meter, bars })) return false;
  const bar = barTicks(meter);
  const at = used(draft) % bar;
  const { groups, pool } = METERS[meter];
  if (pool !== 'mixed') return CELLS[id].len <= bar - at;
  // In 5/8 and 7/8 each figure fills exactly one group.
  let start = 0;
  return groups.some((g) => { const hit = start === at && CELLS[id].len === g; start += g; return hit; });
}
