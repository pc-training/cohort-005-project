import { describe, it, expect, beforeEach } from "vitest";
import { createComment, deleteComment } from "~/lib/comments.server";
import { fakeNotifications } from "~/lib/notifications.fake.server";
import { decisionsFor, enroll, setUpCourse } from "./fixtures";

const NOW = new Date("2026-10-06T12:00:00.000Z");

let course: ReturnType<typeof setUpCourse>;
let lessonId: number;

beforeEach(() => {
  course = setUpCourse();
  lessonId = course.lessons[0].id;
  enroll(course.db, course.user.id, course.course.id);
});

function post(userId: number, body: string, parentId: number | null = null) {
  return createComment(
    course.db,
    userId,
    lessonId,
    parentId,
    body,
    NOW,
    fakeNotifications()
  ).then((result) => {
    if (!result.ok) throw new Error(result.error);
    return result.comment;
  });
}

async function loadThread() {
  const page = await course.lessonPage.load(
    decisionsFor(course.db, { id: course.user.id, role: "student" }, lessonId),
    lessonId
  );
  if (page?.view !== "full") throw new Error("expected the full lesson");
  return page.comments;
}

describe("the lesson's Discussion", () => {
  it("nests replies under their question and marks the Instructor", async () => {
    const question = await post(course.user.id, "How does **this** work?");
    await post(course.instructor.id, "Like so.", question.id);

    const [thread] = await loadThread();

    expect(thread).toMatchObject({
      id: question.id,
      deleted: false,
      author: { id: course.user.id, isInstructor: false },
      replies: [
        { body: "Like so.", author: { isInstructor: true }, replies: [] },
      ],
    });
    expect(thread.bodyHtml).toContain("<strong>this</strong>");
    expect(course.lessonPage.getCommentById(question.id)?.lessonId).toBe(
      lessonId
    );
  });

  it("hides a deleted question with no replies, keeps one with replies", async () => {
    const lonely = await post(course.user.id, "Never mind");
    const answered = await post(course.user.id, "Still useful?");
    await post(course.instructor.id, "Yes.", answered.id);
    for (const { id } of [lonely, answered]) {
      await deleteComment(
        course.db,
        id,
        course.user.id,
        false,
        NOW,
        fakeNotifications()
      );
    }

    const thread = await loadThread();

    expect(thread).toHaveLength(1);
    expect(thread[0]).toMatchObject({
      id: answered.id,
      deleted: true,
      body: "",
      bodyHtml: "",
      editedAt: null,
      replies: [{ body: "Yes." }],
    });
  });
});
