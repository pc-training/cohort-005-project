// ─── Refunds ───
// Refund Eligibility and the Refund Request email. Terms follow GLOSSARY.md.
// The course page (to decide whether to offer a Refund Request) and the
// refund action (to decide whether to accept one) both use this one check,
// so the two can never disagree.

import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "~/db";
import {
  coupons,
  lessonProgress,
  lessons,
  modules,
  purchases,
  refunds,
  videoWatchEvents,
  LessonProgressStatus,
  RefundStatus,
} from "~/db/schema";
import { formatPrice } from "~/lib/utils";

export const REFUND_WINDOW_DAYS = 14;
export const WATCH_LIMIT_SECONDS = 2 * 60 * 60;
/** Fraction of a course's lessons completed. */
export const COMPLETION_LIMIT = 0.5;

export type RefundIneligibleReason =
  | "no-purchase"
  | "already-requested"
  | "claimed-team-seat"
  | "outside-refund-window"
  | "completion-limit"
  | "watch-limit";

export type RefundEligibility =
  | {
      eligible: true;
      purchaseId: number;
      refundableAmount: number;
      lastDayOfRefundWindow: string;
    }
  | { eligible: false; reason: RefundIneligibleReason };

function getLatestPurchase(userId: number, courseId: number) {
  return db
    .select()
    .from(purchases)
    .where(and(eq(purchases.userId, userId), eq(purchases.courseId, courseId)))
    .orderBy(sql`${purchases.createdAt} desc`)
    .get();
}

function hasRequestedRefundRequest(purchaseId: number) {
  const row = db
    .select({ id: refunds.id })
    .from(refunds)
    .where(
      and(
        eq(refunds.purchaseId, purchaseId),
        eq(refunds.status, RefundStatus.Requested)
      )
    )
    .get();
  return row !== undefined;
}

function hasClaimedTeamSeat(purchaseId: number) {
  const row = db
    .select({ id: coupons.id })
    .from(coupons)
    .where(
      and(eq(coupons.purchaseId, purchaseId), isNotNull(coupons.redeemedAt))
    )
    .get();
  return row !== undefined;
}

function getLessonIdsForCourse(courseId: number): number[] {
  return db
    .select({ id: lessons.id })
    .from(lessons)
    .innerJoin(modules, eq(lessons.moduleId, modules.id))
    .where(eq(modules.courseId, courseId))
    .all()
    .map((row) => row.id);
}

function getCompletedLessonCount(userId: number, lessonIds: number[]) {
  if (lessonIds.length === 0) return 0;
  const result = db
    .select({ count: sql<number>`count(*)` })
    .from(lessonProgress)
    .where(
      and(
        eq(lessonProgress.userId, userId),
        eq(lessonProgress.status, LessonProgressStatus.Completed),
        inArray(lessonProgress.lessonId, lessonIds)
      )
    )
    .get();
  return result?.count ?? 0;
}

function getSecondsWatched(userId: number, lessonIds: number[]) {
  if (lessonIds.length === 0) return 0;
  const furthestPerLesson = db
    .select({
      furthest: sql<number>`max(${videoWatchEvents.positionSeconds})`,
    })
    .from(videoWatchEvents)
    .where(
      and(
        eq(videoWatchEvents.userId, userId),
        inArray(videoWatchEvents.lessonId, lessonIds)
      )
    )
    .groupBy(videoWatchEvents.lessonId)
    .all();
  return furthestPerLesson.reduce((total, row) => total + row.furthest, 0);
}

// The Refund Window is counted in whole calendar days, not hours — someone
// who buys at 23:00 still gets the whole of their fourteenth day.
function calendarDay(when: Date): string {
  const month = String(when.getMonth() + 1).padStart(2, "0");
  const day = String(when.getDate()).padStart(2, "0");
  return `${when.getFullYear()}-${month}-${day}`;
}

function lastDayOfRefundWindow(purchasedAtIso: string): string {
  const deadline = new Date(purchasedAtIso);
  deadline.setDate(deadline.getDate() + REFUND_WINDOW_DAYS);
  return calendarDay(deadline);
}

/**
 * Whether the user's latest Purchase of this course can get a Refund Request
 * right now, and for how much.
 */
export function getRefundEligibility(
  userId: number,
  courseId: number,
  now: Date = new Date()
): RefundEligibility {
  const purchase = getLatestPurchase(userId, courseId);
  if (!purchase) return { eligible: false, reason: "no-purchase" };

  if (hasRequestedRefundRequest(purchase.id)) {
    return { eligible: false, reason: "already-requested" };
  }

  if (hasClaimedTeamSeat(purchase.id)) {
    return { eligible: false, reason: "claimed-team-seat" };
  }

  const today = calendarDay(now);
  const lastDay = lastDayOfRefundWindow(purchase.createdAt);
  if (today < calendarDay(new Date(purchase.createdAt)) || today > lastDay) {
    return { eligible: false, reason: "outside-refund-window" };
  }

  const lessonIds = getLessonIdsForCourse(courseId);
  if (lessonIds.length > 0) {
    const completed = getCompletedLessonCount(userId, lessonIds);
    if (completed / lessonIds.length >= COMPLETION_LIMIT) {
      return { eligible: false, reason: "completion-limit" };
    }
  }

  if (getSecondsWatched(userId, lessonIds) >= WATCH_LIMIT_SECONDS) {
    return { eligible: false, reason: "watch-limit" };
  }

  return {
    eligible: true,
    purchaseId: purchase.id,
    // The Refundable Amount is always what was actually paid.
    refundableAmount: purchase.amountPaid,
    lastDayOfRefundWindow: lastDay,
  };
}

/** Learner-facing explanation for each reason a Refund Request is refused. */
export const REFUND_INELIGIBLE_MESSAGES: Record<
  RefundIneligibleReason,
  { message: string; status: number }
> = {
  "no-purchase": { message: "You have not bought this course.", status: 403 },
  "already-requested": {
    message: "You already have a refund request waiting for review.",
    status: 409,
  },
  "claimed-team-seat": {
    message: "A team licence with a claimed seat cannot be refunded.",
    status: 403,
  },
  "outside-refund-window": {
    message: `The ${REFUND_WINDOW_DAYS}-day refund window has closed.`,
    status: 403,
  },
  "completion-limit": {
    message: "You have completed too much of this course to get a refund.",
    status: 403,
  },
  "watch-limit": {
    message: "You have watched too much of this course to get a refund.",
    status: 403,
  },
};

/**
 * The confirmation the learner gets in their inbox. There is no mail
 * transport wired up yet, so the caller logs the built message.
 */
export function buildRefundRequestEmail(input: {
  learnerName: string;
  learnerEmail: string;
  courseTitle: string;
  refundableAmount: number;
}) {
  return {
    to: input.learnerEmail,
    subject: `Refund request received — ${input.courseTitle}`,
    body: [
      `Hi ${input.learnerName},`,
      "",
      `We have your refund request for "${input.courseTitle}".`,
      `If it is approved, we will refund ${formatPrice(input.refundableAmount)}, the amount you paid, and your access to the course will end.`,
      "",
      "Our team reviews every refund request by hand. You do not need to do anything else — we will email you again once it is approved or declined.",
      "",
      "— The Cadence team",
    ].join("\n"),
  };
}
