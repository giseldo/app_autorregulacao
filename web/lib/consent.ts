import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * Versão do termo em vigor. **Troque isto sempre que o texto mudar**: quem
 * aceitou uma versão anterior volta a ver a tela de consentimento, que é o
 * comportamento correto — consentimento é sobre um texto específico.
 */
export const TCLE_VERSAO = "2026-08-v1";

/**
 * Texto do termo apresentado ao participante.
 *
 * ATENÇÃO: este é o texto operacional do app (o que o participante realmente
 * lê), e ele deve ser substituído pelo TCLE aprovado pelo Comitê de Ética em
 * Pesquisa antes da coleta valer como dado de pesquisa. Não inclua aqui número
 * de CAAE, nome de comitê ou qualquer afirmação de aprovação que ainda não
 * exista — e, ao substituir, lembre de subir TCLE_VERSAO.
 */
export const TCLE_TEXTO: { titulo: string; paragrafos: string[] } = {
  titulo: "Termo de Consentimento Livre e Esclarecido",
  paragrafos: [
    "Você está sendo convidado(a) a participar de uma pesquisa sobre autorregulação da aprendizagem. " +
      "A participação consiste em responder, uma ou mais vezes ao longo do período letivo, um questionário " +
      "de 34 afirmações sobre como você organiza, motiva e monitora seus estudos, e em receber do professor " +
      "recomendações de estratégias de estudo dentro do próprio ambiente da disciplina.",
    "Serão utilizados na pesquisa: suas respostas ao questionário, as recomendações que você receber e a " +
      "avaliação que você fizer delas. Os resultados são analisados de forma agregada; em publicações e " +
      "relatórios, os participantes aparecem apenas por um código, nunca por nome ou e-mail.",
    "A participação é voluntária e não afeta sua nota nem sua situação na disciplina. Você pode deixar de " +
      "responder a qualquer momento e pode pedir a retirada dos seus dados da pesquisa, sem precisar " +
      "justificar e sem prejuízo de qualquer natureza.",
    "O risco previsto é mínimo — o desconforto de refletir sobre as próprias dificuldades de estudo. O " +
      "benefício esperado é conhecer o seu próprio perfil de autorregulação e receber recomendações " +
      "direcionadas às suas maiores dificuldades.",
    "Em caso de dúvida sobre a pesquisa, procure o professor responsável pela disciplina.",
  ],
};

/** Códigos que indicam "tabela não existe": o SQLSTATE 42P01 e o PGRST205,
 * que é o que o PostgREST/Supabase realmente devolve quando a relação falta
 * no cache de schema (o 42P01 puro quase nunca chega ao cliente). */
const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);

/**
 * Se o participante já aceitou a versão em vigor do termo.
 *
 * Num banco onde a migration 0012 ainda não rodou, devolve `true`: sem a
 * tabela, o aceite não teria onde ser gravado e o aluno ficaria preso numa
 * tela de consentimento que nunca conclui. Ou seja, o gate só passa a valer
 * depois que a tabela existe — a coleta que já estava no ar não quebra.
 */
export async function hasConsented(profileId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("consents")
    .select("versao")
    .eq("profile_id", profileId)
    .eq("versao", TCLE_VERSAO)
    .maybeSingle();

  if (error?.code != null && MISSING_TABLE_CODES.has(error.code)) {
    console.warn(
      "[consent] tabela consents não existe — rode supabase/migrations/0012_consents.sql. " +
        "Enquanto isso o termo não é exigido."
    );
    return true;
  }

  return data != null;
}

/** Data em que o participante aceitou a versão em vigor, se aceitou. */
export async function consentedAt(profileId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("consents")
    .select("accepted_at")
    .eq("profile_id", profileId)
    .eq("versao", TCLE_VERSAO)
    .maybeSingle();
  return data?.accepted_at ?? null;
}
