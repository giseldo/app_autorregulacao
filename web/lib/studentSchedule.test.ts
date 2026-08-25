import { describe, expect, it } from "vitest";
import { localDateKey, localWeekday, scheduleSummary, weekStartKey } from "./studentSchedule";

describe("agenda semanal", () => {
  it("respeita o fuso do aplicativo na virada do dia", () => {
    const instant = new Date("2026-08-26T01:30:00Z");
    expect(localDateKey(instant)).toBe("2026-08-25");
    expect(localWeekday(instant)).toBe(2);
    expect(weekStartKey(instant)).toBe("2026-08-24");
  });

  it("resume dias, horario, duracao e local", () => {
    expect(
      scheduleSummary({ dias_semana: [1, 3], horario: "19:00:00", duracao_minutos: 40, local_estudo: "Biblioteca" })
    ).toBe("Seg, Qua · 19:00 · 40 min · Biblioteca");
  });
});

