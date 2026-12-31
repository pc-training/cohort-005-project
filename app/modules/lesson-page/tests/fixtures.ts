import { createTestDb, seedBaseData, type TestDb } from "~/test/setup";
import * as schema from "~/db/schema";
import { QuestionType } from "~/db/schema";
import { enrollStudentInTransaction } from "~/lib/enrollments.server";
import { createCoursePermissions } from "~/modules/permissions/course-permissions.server";
import { markdown } from "~/lib/text";
import { createLessonPage } from "../index.server";

// Nothing in the app writes modules, lessons or quizzes from a service the
// tests can call, so those rows go in directly, here only.

export function setUpCourse() {
  const db = createTestDb();
  const base = seedBaseData(db);
  const mod = db
    .insert(schema.modules)
    .values({ courseId: base.course.id, title: "Basics", position: 1 })
    .returning()
    .get();
  const lessons = [1, 2, 3].map((position) =>
    db
      .insert(schema.lessons)
      .values({
        moduleId: mod.id,
        title: `Lesson ${position}`,
        position,
        content: markdown(`# Body ${position}`),
      })
      .returning()
      .get()
  );
  return { db, ...base, mod, lessons, lessonPage: createLessonPage(db) };
}

export function enroll(db: TestDb, studentId: number, courseId: number) {
  enrollStudentInTransaction(db, studentId, courseId, new Date());
}

export function decisionsFor(
  db: TestDb,
  person: { id: number; role: "student" | "instructor" } | null,
  lessonId: number
) {
  const decisions = createCoursePermissions(db).decide(
    person && { ...person, country: null },
    { lessonId }
  );
  if (!decisions.found) throw new Error("lesson not found");
  return decisions;
}

/** A quiz of two multiple-choice questions; returns the right option ids. */
export function addQuiz(db: TestDb, lessonId: number) {
  const quiz = db
    .insert(schema.quizzes)
    .values({ lessonId, title: "Check", passingScore: 0.7 })
    .returning()
    .get();
  const questions = [1, 2].map((position) => {
    const question = db
      .insert(schema.quizQuestions)
      .values({
        quizId: quiz.id,
        questionText: `Question ${position}`,
        questionType: QuestionType.MultipleChoice,
        position,
      })
      .returning()
      .get();
    const [right, wrong] = [true, false].map((isCorrect) =>
      db
        .insert(schema.quizOptions)
        .values({
          questionId: question.id,
          optionText: isCorrect ? "Right" : "Wrong",
          isCorrect,
        })
        .returning()
        .get()
    );
    return { id: question.id, right: right.id, wrong: wrong.id };
  });
  return { quiz, questions };
}
