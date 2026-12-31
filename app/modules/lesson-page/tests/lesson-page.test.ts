import { describe, it, expect, beforeEach } from "vitest";
import { LessonProgressStatus } from "~/db/schema";
import { saveNote } from "~/lib/notes.server";
import { addQuiz, decisionsFor, enroll, setUpCourse } from "./fixtures";

let course: ReturnType<typeof setUpCourse>;
let student: { id: number; role: "student" };

beforeEach(() => {
  course = setUpCourse();
  student = { id: course.user.id, role: "student" };
});

function load(lessonIndex: number, person = student) {
  const lessonId = course.lessons[lessonIndex].id;
  return course.lessonPage.load(
    decisionsFor(course.db, person, lessonId),
    lessonId
  );
}

describe("loading a lesson someone may not view", () => {
  it("gives only the title, the outline and the reason", async () => {
    const page = await load(0);

    expect(page).toMatchObject({
      view: "locked",
      lesson: { id: course.lessons[0].id, title: "Lesson 1" },
      lockedReason: { kind: "not-enrolled" },
    });
    expect(page?.curriculum[0].lessons).toHaveLength(3);
    expect(page).not.toHaveProperty("contentHtml");
    expect(page).not.toHaveProperty("note");
  });
});

describe("loading a lesson as an enrolled Student", () => {
  beforeEach(() => enroll(course.db, student.id, course.course.id));

  it("renders the body and links the neighbouring lessons", async () => {
    const page = await load(1);
    if (page?.view !== "full") throw new Error("expected the full lesson");

    expect(page.contentHtml).toContain("Body 2");
    expect(page.prevLesson?.title).toBe("Lesson 1");
    expect(page.nextLesson?.title).toBe("Lesson 3");
  });

  it("has no previous lesson on the first, nor next on the last", async () => {
    const first = await load(0);
    const last = await load(2);

    expect(first).toMatchObject({ prevLesson: null });
    expect(last).toMatchObject({ nextLesson: null });
  });

  it("marks the lesson in progress", async () => {
    const page = await load(0);

    expect(page).toMatchObject({
      lessonStatus: LessonProgressStatus.InProgress,
      lessonProgressMap: {
        [course.lessons[0].id]: LessonProgressStatus.InProgress,
      },
    });
  });

  it("keeps a completed lesson completed", async () => {
    course.lessonPage.markLessonComplete(student.id, course.lessons[0].id);

    const page = await load(0);

    expect(page).toMatchObject({
      lessonStatus: LessonProgressStatus.Completed,
    });
  });

  it("includes the Student's own Note and no one else's", async () => {
    const lessonId = course.lessons[0].id;
    const at = new Date("2026-10-06T12:00:00.000Z");
    saveNote(course.db, student.id, lessonId, "Mine", at);
    saveNote(course.db, course.instructor.id, lessonId, "Theirs", at);

    const page = await load(0);

    expect(page).toMatchObject({
      note: { body: "Mine", updatedAt: at.toISOString() },
    });
  });

  it("has no Note before the Student writes one", async () => {
    expect(await load(0)).toMatchObject({ note: null });
  });

  it("sends quiz options without saying which is right", async () => {
    addQuiz(course.db, course.lessons[0].id);

    const page = await load(0);
    if (page?.view !== "full") throw new Error("expected the full lesson");

    expect(page.quiz?.questions).toHaveLength(2);
    expect(page.quiz?.questions[0].options[0]).toEqual({
      id: expect.any(Number),
      optionText: "Right",
    });
  });
});

describe("scoring a quiz", () => {
  it("passes all right answers with an A and records the best attempt", async () => {
    enroll(course.db, student.id, course.course.id);
    const { quiz, questions } = addQuiz(course.db, course.lessons[0].id);

    const result = course.lessonPage.scoreQuiz(student.id, quiz.id, {
      [questions[0].id]: questions[0].right,
      [questions[1].id]: questions[1].right,
    });

    expect(result).toMatchObject({
      score: 1,
      passed: true,
      grade: "A",
      totalCorrect: 2,
      totalQuestions: 2,
    });
    expect(await load(0)).toMatchObject({
      bestAttempt: { score: 1, passed: true },
    });
  });

  it("fails half right, and marks an unanswered question wrong", () => {
    const { quiz, questions } = addQuiz(course.db, course.lessons[0].id);

    const result = course.lessonPage.scoreQuiz(student.id, quiz.id, {
      [questions[0].id]: questions[0].right,
    });

    expect(result).toMatchObject({ score: 0.5, passed: false, grade: "F" });
    expect(result?.questionResults[1]).toEqual({
      questionId: questions[1].id,
      correct: false,
      selectedOptionId: null,
      correctOptionId: null,
    });
  });

  it("finds a quiz by id", () => {
    const { quiz } = addQuiz(course.db, course.lessons[0].id);

    expect(course.lessonPage.getQuizById(quiz.id)?.lessonId).toBe(
      course.lessons[0].id
    );
  });
});
