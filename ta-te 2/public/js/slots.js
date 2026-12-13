// Rules for "Build it": a figure must start on a beat and fit in the bar.
import { CELLS, choicesAt, barTicks } from './rhythm.js';

const used = (draft) => draft.reduce((n, id) => n + CELLS[id].len, 0);
export const full = (draft, { meter, bars }) => used(draft) === barTicks(meter) * bars;
export const fits = (draft, id, { meter, bars }) =>
  !full(draft, { meter, bars }) && choicesAt([id], meter, used(draft) % barTicks(meter)).length > 0;
