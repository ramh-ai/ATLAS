import { beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  eventFindUnique: vi.fn(),
  sessionFindUnique: vi.fn(),
  userFindMany: vi.fn(),
  notificationCreateMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    event: { findUnique: database.eventFindUnique },
    session: { findUnique: database.sessionFindUnique },
    user: { findMany: database.userFindMany },
    notification: { createMany: database.notificationCreateMany },
  },
}));

import {
  notifyPublishedEventMatches,
  notifyPublishedSessionMatches,
} from "@/lib/discovery";

const event = {
  id: "event-1",
  slug: "science-workshop",
  title: "Artificial Intelligence Workshop",
  titleEn: null,
  titleAr: null,
  type: "WORKSHOP",
  status: "PUBLISHED",
  publishedAt: new Date("2026-04-01T10:00:00Z"),
  facultyId: "faculty-1",
  departmentId: "department-1",
  laboratoryId: "lab-1",
  objectives: "Research on machine learning",
  objectivesEn: null,
  scientificDomain: "Computer Science",
  tagsJson: ["AI"],
  themes: [{ title: "Machine Learning", titleEn: null, titleAr: null }],
  faculty: { id: "faculty-1", name: "Science", code: "SCI" },
  department: { id: "department-1", name: "Computer Science", code: "CS" },
  laboratory: { id: "lab-1", name: "AI Lab", code: "AIL" },
};

const matchingUser = {
  id: "user-1",
  email: "reader@example.test",
  recommendationPreferences: [
    { kind: "FACULTY", value: "faculty-1" },
    { kind: "EVENT_TYPE", value: "WORKSHOP" },
    { kind: "TOPIC", value: "artificial intelligence" },
  ],
  userInterests: [],
  savedSearches: [],
};

describe("Published recommendation notifications", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("does not notify for a draft or unpublished event", async () => {
    database.eventFindUnique.mockResolvedValue({
      ...event,
      status: "DRAFT",
      publishedAt: null,
    });

    await expect(notifyPublishedEventMatches(event.id)).resolves.toBe(0);
    expect(database.userFindMany).not.toHaveBeenCalled();
    expect(database.notificationCreateMany).not.toHaveBeenCalled();
  });

  it("creates one deduplicated in-app notification when multiple preferences match", async () => {
    database.eventFindUnique.mockResolvedValue(event);
    database.userFindMany.mockResolvedValue([matchingUser]);
    database.notificationCreateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    await expect(notifyPublishedEventMatches(event.id)).resolves.toBe(1);
    await expect(notifyPublishedEventMatches(event.id)).resolves.toBe(0);
    const [createManyArgs] = database.notificationCreateMany.mock.calls[0];
    expect(createManyArgs.data).toHaveLength(1);
    expect(createManyArgs.data[0]).toMatchObject({
      userId: matchingUser.id,
      eventId: event.id,
      sessionId: null,
      dedupeKey: `recommendation:event:${event.id}:user:${matchingUser.id}`,
    });
    expect(createManyArgs.skipDuplicates).toBe(true);
    expect(createManyArgs.data[0].message).toContain("faculty-1");
    expect(createManyArgs.data[0].message).toContain("WORKSHOP");
    expect(database.notificationCreateMany.mock.calls[1][0].data[0].dedupeKey)
      .toBe(createManyArgs.data[0].dedupeKey);
    expect(database.userFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { interestNotificationsEnabled: true } })
    );
  });

  it("does not notify for an unpublished session or one whose event is not published", async () => {
    database.sessionFindUnique
      .mockResolvedValueOnce({
        id: "session-1",
        publishedAt: null,
        event,
      })
      .mockResolvedValueOnce({
        id: "session-1",
        publishedAt: new Date("2026-04-02T10:00:00Z"),
        event: { ...event, status: "DRAFT", publishedAt: null },
      });

    await expect(notifyPublishedSessionMatches("session-1")).resolves.toBe(0);
    await expect(notifyPublishedSessionMatches("session-1")).resolves.toBe(0);
    expect(database.userFindMany).not.toHaveBeenCalled();
    expect(database.notificationCreateMany).not.toHaveBeenCalled();
  });

  it("matches active preferences on published sessions and targets the session anchor", async () => {
    database.sessionFindUnique.mockResolvedValue({
      id: "session-1",
      title: "Machine Learning in Practice",
      type: "ORAL",
      publishedAt: new Date("2026-04-02T10:00:00Z"),
      theme: { title: "Neural networks", titleEn: null, titleAr: null },
      event,
    });
    database.userFindMany.mockResolvedValue([matchingUser]);
    database.notificationCreateMany.mockResolvedValue({ count: 1 });

    await expect(notifyPublishedSessionMatches("session-1")).resolves.toBe(1);
    const [createManyArgs] = database.notificationCreateMany.mock.calls[0];
    expect(createManyArgs.data).toHaveLength(1);
    expect(createManyArgs.data[0]).toMatchObject({
      eventId: event.id,
      sessionId: "session-1",
      dedupeKey: `recommendation:session:session-1:user:${matchingUser.id}`,
      link: `/events/${event.slug}#session-session-1`,
    });
  });
});
