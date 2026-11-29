// Учебный контент из shared/*.json (его же проверяет сервер).
import scenariosJson from "../../shared/scenarios.json";
import incidentsJson from "../../shared/incidents.json";
import lessonsJson from "../../shared/lessons.json";
import challengeJson from "../../shared/challenge.json";
import callsJson from "../../shared/calls.json";
import type { Call, ChallengeItem, Incident, IncidentScoring, Lesson, Scenario } from "./types";

export { RULES, tr } from "./rules";
export const SCENARIOS = (scenariosJson as unknown as { scenarios: Scenario[] }).scenarios;
export const INCIDENTS = (incidentsJson as unknown as { incidents: Incident[] }).incidents;
export const INCIDENT_SCORING = (incidentsJson as unknown as { scoring: IncidentScoring }).scoring;
export const LESSONS = (lessonsJson as unknown as { lessons: Lesson[] }).lessons;
export const CALLS = (callsJson as unknown as { calls: Call[] }).calls;
export const CHALLENGE = challengeJson as unknown as { time_per_question: number; items: ChallengeItem[] };

