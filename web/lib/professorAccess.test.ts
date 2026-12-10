import { describe, expect, it } from "vitest";
import { isProfessorEmailAllowed, safeNextPath } from "./professorAccess";

describe("isProfessorEmailAllowed", () => {
  it("nega todo mundo quando nada está configurado", () => {
    expect(isProfessorEmailAllowed("prof@ifal.edu.br", {})).toBe(false);
  });

  it("aceita e-mails da lista, sem diferenciar maiúsculas", () => {
    const env = { PROFESSOR_EMAILS: "Prof@IFAL.edu.br, outra@ifal.edu.br" };
    expect(isProfessorEmailAllowed("prof@ifal.edu.br", env)).toBe(true);
    expect(isProfessorEmailAllowed(" OUTRA@ifal.edu.br ", env)).toBe(true);
    expect(isProfessorEmailAllowed("aluno@ifal.edu.br", env)).toBe(false);
  });

  it("aceita domínio exato, mas não subdomínio nem domínio parecido", () => {
    const env = { PROFESSOR_EMAIL_DOMAINS: "@ifal.edu.br" };
    expect(isProfessorEmailAllowed("prof@ifal.edu.br", env)).toBe(true);
    expect(isProfessorEmailAllowed("aluno@aluno.ifal.edu.br", env)).toBe(false);
    expect(isProfessorEmailAllowed("x@ifal.edu.br.evil.com", env)).toBe(false);
  });

  it("recusa e-mail vazio ou malformado", () => {
    const env = { PROFESSOR_EMAIL_DOMAINS: "ifal.edu.br" };
    expect(isProfessorEmailAllowed("", env)).toBe(false);
    expect(isProfessorEmailAllowed("@ifal.edu.br", env)).toBe(false);
    expect(isProfessorEmailAllowed(null, env)).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("aceita só caminho interno", () => {
    expect(safeNextPath("/aluno/metas")).toBe("/aluno/metas");
    expect(safeNextPath("https://evil.com")).toBeNull();
    expect(safeNextPath("//evil.com")).toBeNull();
    expect(safeNextPath("/\\evil.com")).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });
});
