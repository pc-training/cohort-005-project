import { describe, it, expect, beforeEach, vi } from "vitest";
import { createTestDb, seedBaseData } from "~/test/setup";
import * as schema from "~/db/schema";
import { eq } from "drizzle-orm";

let testDb: ReturnType<typeof createTestDb>;

vi.mock("~/db", () => ({
  get db() {
    return testDb;
  },
}));

import {
  buildRefundRequestEmail,
  getRefundEligibility,
  WATCH_LIMIT_SECONDS,
} from "./refunds.server";

const PURCHASED_AT = new Date(2026, 10, 1, 23, 0);
const daysAfterPurchase = (days: number) =>
  new Date(2026, 10, 1 + days, 12, 0);

let base: ReturnType<typeof seedBaseData>;

function buy(amountPaid: number, country: string | null = null) {
  return testDb
    .insert(schema.purchases)
    .values({
      userId: base.user.id,
      courseId: base.course.id,
      amountPaid,
      country,
      createdAt: PURCHASED_AT.toISOString(),
    })
    .returning()
    .get();
}

function addLessons(count: number) {
  const mod = testDb
    .insert(schema.modules)
    .values({ courseId: base.course.id, title: "M1", position: 1 })
    .returning()
    .get();
  return Array.from({ length: count }, (_, i) =>
    testDb
      .insert(schema.lessons)
      .values({ moduleId: mod.id, title: `L${i}`, position: i })
      .returning()
      .get()
  );
}

function complete(lessonId: number) {
  testDb
    .insert(schema.lessonProgress)
    .values({
      userId: base.user.id,
      lessonId,
      status: schema.LessonProgressStatus.Completed,
    })
    .run();
}

beforeEach(() => {
  testDb = createTestDb();
  base = seedBaseData(testDb);
  testDb
    .update(schema.courses)
    .set({ price: 10000 })
    .where(eq(schema.courses.id, base.course.id))
    .run();
});

describe("getRefundEligibility", () => {
  it("offers the amount actually paid, not the list price", () => {
    // Bought with a discount but no purchasing-power price: the Refundable
    // Amount is still what was paid.
    buy(4000, "US");
    const result = getRefundEligibility(
      base.user.id,
      base.course.id,
      daysAfterPurchase(1)
    );
    expect(result).toMatchObject({ eligible: true, refundableAmount: 4000 });
  });

  it("includes the whole fourteenth day of the Refund Window", () => {
    buy(4000);
    expect(
      getRefundEligibility(base.user.id, base.course.id, daysAfterPurchase(14))
        .eligible
    ).toBe(true);
    expect(
      getRefundEligibility(base.user.id, base.course.id, daysAfterPurchase(15))
    ).toEqual({ eligible: false, reason: "outside-refund-window" });
  });

  it("refuses once the Completion Limit is reached", () => {
    buy(4000);
    const [first, second] = addLessons(4);
    complete(first.id);
    expect(
      getRefundEligibility(base.user.id, base.course.id, daysAfterPurchase(1))
        .eligible
    ).toBe(true);
    complete(second.id);
    expect(
      getRefundEligibility(base.user.id, base.course.id, daysAfterPurchase(1))
    ).toEqual({ eligible: false, reason: "completion-limit" });
  });

  it("refuses once the Watch Limit is reached", () => {
    buy(4000);
    const [lesson] = addLessons(4);
    testDb
      .insert(schema.videoWatchEvents)
      .values({
        userId: base.user.id,
        lessonId: lesson.id,
        eventType: "progress",
        positionSeconds: WATCH_LIMIT_SECONDS,
      })
      .run();
    expect(
      getRefundEligibility(base.user.id, base.course.id, daysAfterPurchase(1))
    ).toEqual({ eligible: false, reason: "watch-limit" });
  });

  it("allows only one Requested Refund Request per Purchase", () => {
    const purchase = buy(4000);
    testDb
      .insert(schema.refunds)
      .values({ purchaseId: purchase.id, reason: "Not for me, sorry." })
      .run();
    expect(
      getRefundEligibility(base.user.id, base.course.id, daysAfterPurchase(1))
    ).toEqual({ eligible: false, reason: "already-requested" });
  });

  it("allows asking again after a decline", () => {
    const purchase = buy(4000);
    testDb
      .insert(schema.refunds)
      .values({
        purchaseId: purchase.id,
        reason: "Not for me, sorry.",
        status: schema.RefundStatus.Declined,
      })
      .run();
    expect(
      getRefundEligibility(base.user.id, base.course.id, daysAfterPurchase(1))
        .eligible
    ).toBe(true);
  });
});

describe("buildRefundRequestEmail", () => {
  it("speaks of a refund request, never a reversal or chargeback", () => {
    const email = buildRefundRequestEmail({
      learnerName: "Ada",
      learnerEmail: "ada@example.com",
      courseTitle: "Test Course",
      refundableAmount: 4000,
    });
    const text = `${email.subject}\n${email.body}`;
    expect(text).toMatch(/refund request/i);
    expect(text).not.toMatch(/reversal|chargeback/i);
  });
});
