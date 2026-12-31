import { db } from "~/db";
import { loadLesson, type FoundCourseDecisions } from "./lib/load";
import { progressQueries } from "./lib/progress";
import { threadQueries } from "./lib/thread";
import { quizQueries } from "./lib/quiz";
import type { Db } from "./lib/db";

export type { FoundCourseDecisions } from "./lib/load";

/**
 * The lesson page's data bound to a database. The app uses `lessonPage`,
 * which reads the app database; tests build their own against a test
 * database.
 */
export function createLessonPage(database: Db) {
  const { markLessonComplete } = progressQueries(database);
  const { getCommentById } = threadQueries(database);
  const { getQuizById, computeResult } = quizQueries(database);

  return {
    /**
     * Everything the lesson page shows: a locked view (title and outline
     * only) for someone who cannot view the content, the full lesson
     * otherwise. Null when the lesson is missing.
     */
    load(decisions: FoundCourseDecisions, lessonId: number) {
      return loadLesson(database, decisions, lessonId);
    },
    markLessonComplete,
    getCommentById,
    getQuizById,
    /** Scores the answers and records the attempt. Null when scoring fails. */
    scoreQuiz: computeResult,
  };
}

export const lessonPage = createLessonPage(db);

export type LessonPageData = NonNullable<
  Awaited<ReturnType<typeof loadLesson>>
>;
export type FullLessonData = Extract<LessonPageData, { view: "full" }>;
export type LockedLessonData = Extract<LessonPageData, { view: "locked" }>;
