import { describe, expect, it } from "vitest";
import { generateRecurringOccurrences } from "@/lib/recurrence";

describe("generateRecurringOccurrences", () => {
  it("generates weekly occurrences bounded by endDate", () => {
    const occs = generateRecurringOccurrences({
      startDate: "2026-12-19",
      endDate: "2027-01-30",
      frequency: "weekly",
      interval: 1,
      startTime: "09:00",
      endTime: "10:00",
      checkinOpenTime: "08:55",
      checkinCloseTime: "09:20",
      lateAfterTime: "09:10",
      participantCount: 24,
      maxOccurrences: 12,
    });

    expect(occs).toHaveLength(7);
    expect(occs[0].dateStr).toBe("2026-12-19");
    expect(occs[1].dateStr).toBe("2026-12-26");
    expect(occs[6].dateStr).toBe("2027-01-30");
    expect(occs[0].participantCount).toBe(24);
  });

  it("generates monthly occurrences clamping end-of-month dates safely", () => {
    const occs = generateRecurringOccurrences({
      startDate: "2027-01-31",
      frequency: "monthly",
      interval: 1,
      startTime: "14:00",
      endTime: "15:00",
      checkinOpenTime: "13:55",
      checkinCloseTime: "14:20",
      lateAfterTime: "14:10",
      participantCount: 18,
      maxOccurrences: 3,
    });

    expect(occs).toHaveLength(3);
    expect(occs[0].dateStr).toBe("2027-01-31");
    expect(occs[1].dateStr).toBe("2027-02-28");
    expect(occs[2].dateStr).toBe("2027-03-28");
  });
});
