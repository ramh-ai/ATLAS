import { describe, expect, it } from "vitest";
import { getRg08AutomaticAction, getRg08Schedule } from "../src/lib/rg08-schedule";

describe("RG-08 deadline schedule", () => {
  const schedule = getRg08Schedule(new Date("2026-09-20T00:00:00.000Z"), 15, 7);

  it("starts the reminder window seven days before the configured author deadline", () => {
    expect(schedule.reminderDate.toISOString()).toBe("2026-08-29T00:00:00.000Z");
    expect(getRg08AutomaticAction(new Date("2026-08-28T23:59:59.000Z"), schedule)).toBeNull();
    expect(getRg08AutomaticAction(schedule.reminderDate, schedule)).toBe("remind");
  });

  it("withdraws unpaid submissions when the author payment deadline arrives", () => {
    expect(getRg08AutomaticAction(schedule.deadlineDate, schedule)).toBe("withdraw");
  });
});
