export type StudentNextAction = {
  icon: string;
  title: string;
  description: string;
  href: string;
  cta: string;
  tone: "primary" | "warning" | "success";
};

export type StudentJourneySignals = {
  hasApplication: boolean;
  openRoundPending: boolean;
  activeSessionId: string | null;
  unreadRecommendations: number;
  scheduledGoalsToday: number;
  activeChallenges: number;
  activeGoals: number;
  weeklyReviewPending: boolean;
};

export function chooseStudentNextAction(signals: StudentJourneySignals): StudentNextAction {
  if (!signals.hasApplication || signals.openRoundPending) {
    return {
      icon: "📝",
      title: signals.openRoundPending ? "A rodada da sua turma está aberta" : "Descubra seu perfil de aprendizagem",
      description: "Responda ao questionário para receber orientações ligadas ao seu momento atual.",
      href: "/aluno/questionario",
      cta: "Responder agora",
      tone: "primary",
    };
  }
  if (signals.activeSessionId) {
    return {
      icon: "⏱️",
      title: "Continue sua sessão de estudo",
      description: "Existe uma sessão em andamento. Conclua-a com uma recuperação ativa e uma reflexão curta.",
      href: `/aluno/sessao/${signals.activeSessionId}`,
      cta: "Retomar sessão",
      tone: "warning",
    };
  }
  if (signals.unreadRecommendations > 0) {
    return {
      icon: "💡",
      title: "Você recebeu uma nova recomendação",
      description: "Leia a orientação e transforme-a em meta ou desafio para testá-la na prática.",
      href: "/aluno/sugestoes",
      cta: "Ver recomendação",
      tone: "primary",
    };
  }
  if (signals.scheduledGoalsToday > 0) {
    return {
      icon: "📅",
      title: "Há estudo planejado para hoje",
      description: "Comece uma sessão ligada à sua meta e registre o que aprendeu ao final.",
      href: "/aluno/sessao",
      cta: "Começar sessão",
      tone: "primary",
    };
  }
  if (signals.activeChallenges > 0) {
    return {
      icon: "🧪",
      title: "Continue seu experimento da semana",
      description: "Aplique o desafio em uma situação real de estudo e depois registre o que mudou.",
      href: "/aluno/desafios",
      cta: "Ver desafio",
      tone: "primary",
    };
  }
  if (signals.activeGoals === 0) {
    return {
      icon: "🎯",
      title: "Transforme uma intenção em plano",
      description: "Crie uma meta pequena com dias, horário, local e um plano para lidar com distrações.",
      href: "/aluno/metas",
      cta: "Planejar minha semana",
      tone: "primary",
    };
  }
  if (signals.weeklyReviewPending) {
    return {
      icon: "✨",
      title: "Reflita sobre sua semana",
      description: "Use seus registros reais para reconhecer o que funcionou e ajustar o próximo passo.",
      href: "/aluno#revisao-semanal",
      cta: "Gerar revisao",
      tone: "primary",
    };
  }
  return {
    icon: "🎉",
    title: "Você está em dia",
    description: "Seu ciclo está completo por enquanto. Mantenha a consistência e acompanhe sua evolução.",
    href: "/aluno/historico",
    cta: "Entender meu perfil",
    tone: "success",
  };
}
