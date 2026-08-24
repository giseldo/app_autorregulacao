"use client";

/** Serve aos dois papéis: o professor passa switchActiveCourse e o aluno
 * switchActiveStudentCourse — a UI é a mesma, só o cookie e a validação por
 * trás é que mudam. */
export function CourseSwitcher({
  courses,
  activeId,
  action,
}: {
  courses: { id: string; name: string }[];
  activeId: string;
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <form action={action}>
      <select
        name="course_id"
        defaultValue={activeId}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="course-switcher-select"
        aria-label="Trocar turma ativa"
      >
        {courses.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </form>
  );
}
