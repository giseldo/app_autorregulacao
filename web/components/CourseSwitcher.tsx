"use client";

import { useFormStatus } from "react-dom";

type CourseOption = { id: string; name: string };

function CourseMenu({
  courses,
  activeId,
}: {
  courses: CourseOption[];
  activeId: string;
}) {
  const { pending, data } = useFormStatus();
  const activeCourse = courses.find((course) => course.id === activeId) ?? courses[0];
  const pendingCourseId = pending ? String(data?.get("course_id") ?? "") : "";

  if (!activeCourse) return null;

  return (
    <details className="course-switcher">
      <summary className="course-switcher-trigger">
        <span className="course-switcher-label">Turma ativa</span>
        <span className="course-switcher-value">
          <span className="course-switcher-name" title={activeCourse.name} aria-live="polite">
            {pending ? "Trocando turma…" : activeCourse.name}
          </span>
          {pending ? (
            <span className="course-switcher-spinner" aria-hidden="true" />
          ) : (
            <span className="course-switcher-chevron" aria-hidden="true" />
          )}
        </span>
      </summary>

      <div className="course-switcher-menu" role="group" aria-label="Escolher turma">
        {courses.map((course) => {
          const isActive = course.id === activeId;
          const isPending = course.id === pendingCourseId;

          return (
            <button
              key={course.id}
              type="submit"
              name="course_id"
              value={course.id}
              className={`course-switcher-option${isActive ? " is-active" : ""}${isPending ? " is-pending" : ""}`}
              aria-pressed={isActive}
              disabled={pending || isActive}
            >
              <span className="course-switcher-check" aria-hidden="true">
                {isPending ? <span className="course-switcher-spinner" /> : isActive ? "✓" : ""}
              </span>
              <span className="course-switcher-option-name" title={course.name}>
                {course.name}
              </span>
            </button>
          );
        })}
      </div>
    </details>
  );
}

/** Serve aos dois papéis: o professor passa switchActiveCourse e o aluno
 * switchActiveStudentCourse — a UI é a mesma, só o cookie e a validação por
 * trás é que mudam. */
export function CourseSwitcher({
  courses,
  activeId,
  action,
}: {
  courses: CourseOption[];
  activeId: string;
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <form action={action} className="course-switcher-form">
      <CourseMenu courses={courses} activeId={activeId} />
    </form>
  );
}
