import { describe, expect, it } from "vitest";
import { chooseStudentNextAction, type StudentJourneySignals } from "./studentJourney";

const base: StudentJourneySignals = {
  hasApplication: true,
  openRoundPending: false,
  activeSessionId: null,
  unreadRecommendations: 0,
  scheduledGoalsToday: 0,
  activeChallenges: 0,
  activeGoals: 1,
  weeklyReviewPending: false,
};

describe("proximo passo do estudante", () => {
  it("prioriza uma rodada aberta antes das demais acoes", () => {
    expect(chooseStudentNextAction({ ...base, openRoundPending: true, unreadRecommendations: 2 }).href).toBe(
      "/aluno/questionario"
    );
  });

  it("retoma uma sessao em andamento", () => {
    expect(chooseStudentNextAction({ ...base, activeSessionId: "abc" }).href).toBe("/aluno/sessao/abc");
  });
});

