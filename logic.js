// Pure workout rules: no screen, storage or network code in here.
export const DELOAD_WEEK = 6;
const DELOAD = 0.7;

export const planFor = (data, day) =>
  data.plan.filter(p => p.day === day).sort((a, b) => a.order - b.order);

export const nextSession = (data, queue) =>
  data.sessions.find(s => !s.date && !queue.some(q => q.id === s.id)) || null;

// Sheet history plus workouts still waiting to be sent.
export const allHistory = (data, queue) => [
  ...data.history.filter(h => !queue.some(q => q.id === h.id)),
  ...queue.flatMap(q => q.entries.filter(e => e.sets.some(Boolean)).map(e => ({ id: q.id, name: e.name, sets: e.sets }))),
];

const lighter = w => {
  const x = w * DELOAD, step = x >= 20 ? 2.5 : 0.5;
  return Math.round(x / step) * step;
};

// Last time this exercise was done, preferring the same training day.
export function lastTime(name, session, data, queue) {
  const info = Object.fromEntries(data.sessions.map(s => [s.id, s]));
  const rows = allHistory(data, queue)
    .filter(h => h.name === name && info[h.id] && h.id !== session.id)
    .filter(h => session.week !== DELOAD_WEEK || info[h.id].week !== DELOAD_WEEK)
    .sort((a, b) => b.id.localeCompare(a.id));
  const same = rows.find(h => info[h.id].day === session.day);
  return same ? { sets: same.sets, sameDay: true } : rows[0] ? { sets: rows[0].sets, sameDay: false } : null;
}

export function suggest(item, name, session, data, queue) {
  const last = lastTime(name, session, data, queue);
  const deload = session.week === DELOAD_WEEK;
  const weights = item.reps.map((target, i) => {
    let from = null;
    if (last && last.sameDay) from = last.sets[i];
    if (last && !last.sameDay) {
      from = last.sets.filter(Boolean).sort((a, b) => Math.abs(a.r - target) - Math.abs(b.r - target))[0];
    }
    if (from) return deload ? lighter(from.w) : from.w;
    return item.bodyweight ? 0 : null;
  });
  let hint = '';
  if (deload) hint = last ? 'Deload week: about 70% of your last weights.' : 'Deload week: keep it light, about 70% of your max.';
  else if (last && last.sameDay) {
    hint = item.reps.every((t, i) => last.sets[i] && last.sets[i].r >= t)
      ? 'You hit every rep last time. Try a little more weight.'
      : 'Repeat these weights until you hit every rep.';
  } else if (last) hint = 'Weights are from a different day. Adjust as needed.';
  return { weights, hint };
}

export function newDraft(session, data, queue, now) {
  return {
    id: session.id, day: session.day, week: session.week, date: localDate(now),
    startedAt: now, lastDoneAt: null, at: 0, restUntil: null,
    entries: planFor(data, session.day).map(p => {
      const s = suggest(p, p.name, session, data, queue);
      return {
        item: p, name: p.name, hint: s.hint, warm: false, skipped: false, note: '',
        rest: (p.restMin + p.restMax) / 2,
        sets: p.reps.map((r, i) => ({ w: s.weights[i], r, rpe: p.rpe[i] || 8, done: false })),
      };
    }),
  };
}

export function swapExercise(entry, session, data, queue) {
  entry.name = entry.name === entry.item.name ? entry.item.alt : entry.item.name;
  const s = suggest(entry.item, entry.name, session, data, queue);
  entry.hint = s.hint;
  entry.sets.forEach((x, i) => { if (!x.done) x.w = s.weights[i]; });
}

export function completeSet(draft, entry, i, now) {
  const set = entry.sets[i];
  set.done = true;
  entry.skipped = false;
  draft.lastDoneAt = now;
  // Weight never drops within an exercise in this plan, so carry it forward.
  entry.sets.slice(i + 1).forEach(x => { if (!x.done && (x.w == null || x.w < set.w)) x.w = set.w; });
}

export const isFinished = e => e.skipped || e.sets.every(s => s.done);

export function localDate(ms) {
  const d = new Date(ms), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Measured to the last set, so forgetting to tap Finish doesn't inflate it.
export const minutesOf = d => Math.min(1440, Math.max(1, Math.round(((d.lastDoneAt || d.startedAt) - d.startedAt) / 60000)));

export function toPayload(d, minutes, note) {
  return {
    id: d.id, date: d.date, minutes, note,
    entries: d.entries.map(e => {
      const any = e.sets.some(s => s.done);
      return {
        name: e.name, prog: e.item.prog, warmups: e.item.warmups, planned: e.item.reps.length,
        repsPlan: e.item.reps.join(' / '), rpePlan: e.item.rpe.join(' / '),
        sets: e.sets.map(s => (s.done ? { w: s.w, r: s.r } : null)),
        rpeActual: any ? e.sets.map(s => (s.done ? s.rpe : '-')).join(' / ').replace(/( \/ -)+$/, '') : '',
        rest: e.rest,
        note: any ? e.note : ['Skipped', e.note].filter(Boolean).join('. '),
      };
    }),
  };
}
