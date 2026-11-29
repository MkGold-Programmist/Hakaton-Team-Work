// Offline scoring. Mirrors backend/app/scoring.py — the server result is authoritative when online.
import { CALLS, CHALLENGE, INCIDENTS, LESSONS, SCENARIOS } from "../content";
import type { BestScores, Call, CyberIQ, Incident, IncidentScoring, Lesson, Module, Scenario } from "../types";

/** Python's round(): halves go to the nearest even number, so offline scores equal server scores. */
export function pyRound(x: number): number {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

export function scoreSimulation(sc: Scenario, answers: string[]) {
  const perStep = sc.steps.map((step, i) => step.options.find((o) => o.id === answers[i])?.points ?? 0);
  return { score: pyRound(perStep.reduce((a, b) => a + b, 0) / perStep.length), per_step: perStep };
}

export interface TimelineEntry { id: string; kind: "critical" | "useful" | "harmful"; points: number; on_time: boolean }

export function scoreIncident(inc: Incident, actions: string[], cfg: IncidentScoring) {
  const ordered = [...new Set(actions)];
  let earned = 0;
  const timeline: TimelineEntry[] = ordered.map((id, idx) => {
    const a = inc.actions.find((x) => x.id === id)!;
    const position = idx + 1;
    let points: number;
    let onTime: boolean;
    if (a.kind === "critical") {
      onTime = position <= (a.deadline ?? 0);
      points = onTime ? cfg.critical : cfg.critical_late;
    } else if (a.kind === "useful") {
      onTime = true;
      points = cfg.useful;
    } else {
      onTime = false;
      points = cfg.harmful;
    }
    earned += points;
    return { id, kind: a.kind, points, on_time: onTime };
  });
  const max = inc.actions.filter((a) => a.kind !== "harmful")
    .reduce((s, a) => s + (a.kind === "critical" ? cfg.critical : cfg.useful), 0);
  const missed = inc.actions.filter((a) => a.kind === "critical" && !ordered.includes(a.id)).map((a) => a.id);
  const score = max ? Math.max(0, Math.min(100, pyRound((100 * earned) / max))) : 0;
  return { score, timeline, missed_critical: missed };
}

export function scoreQuiz(lesson: Lesson, answers: number[]) {
  const correct = lesson.quiz.map((q, i) => Number(q.answer === answers[i]));
  return { score: pyRound((100 * correct.reduce((a, b) => a + b, 0)) / lesson.quiz.length), correct };
}

export function scoreBlitz(answers: { id: string; scam: boolean }[]) {
  const right = answers.filter((a) => CHALLENGE.items.find((i) => i.id === a.id)?.scam === a.scam).length;
  return { score: answers.length ? pyRound((100 * right) / answers.length) : 0, correct: right, total: answers.length };
}

export interface CallStep { beat: string; option: string; points: number }

/** Mirrors score_call(): the worst choice on the path; the last answer must end the call. */
export function scoreCall(call: Call, answers: string[]) {
  const path: CallStep[] = [];
  let beat: string | null = call.start;
  for (const id of answers) {
    if (beat === null) throw new Error("The call already ended");
    const opt = call.beats.find((b) => b.id === beat)!.options.find((o) => o.id === id);
    if (!opt) throw new Error(`Unknown option '${id}' at beat '${beat}'`);
    path.push({ beat, option: id, points: opt.points });
    beat = opt.next;
  }
  if (!path.length) throw new Error("No answers");
  if (beat !== null) throw new Error("The call has not ended yet");
  return {
    score: Math.min(...path.map((p) => p.points)),
    path,
    point_of_no_return: path.find((p) => p.points === 0)?.beat ?? null,
  };
}

const WEIGHTS: Record<Module, number> = { simulation: 0.3, incident: 0.2, academy: 0.25, blitz: 0.1, call: 0.15 };
const LEVELS: [number, CyberIQ["level"]][] = [[80, "expert"], [60, "guardian"], [40, "defender"], [20, "careful"], [0, "novice"]];

export function cyberIQ(best: BestScores): CyberIQ {
  const totals: Record<Module, string[]> = {
    simulation: SCENARIOS.map((s) => s.id),
    incident: INCIDENTS.map((i) => i.id),
    academy: LESSONS.map((l) => l.id),
    blitz: ["blitz"],
    call: CALLS.map((c) => c.id),
  };
  const parts = {} as Record<Module, number>;
  for (const m of Object.keys(totals) as Module[]) {
    const got = best[m] ?? {};
    parts[m] = pyRound(totals[m].reduce((s, id) => s + (got[id] ?? 0), 0) / totals[m].length);
  }
  const value = pyRound((Object.keys(WEIGHTS) as Module[]).reduce((s, m) => s + parts[m] * WEIGHTS[m], 0));
  const level = LEVELS.find(([t]) => value >= t)![1];
  return { value, level, parts };
}
