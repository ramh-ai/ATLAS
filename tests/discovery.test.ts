import { describe, expect, it } from "vitest";
import { eventSearchText, includesTopic } from "@/lib/discovery";

describe("Personalized event discovery matching", () => {
  it("matches interests against event titles, domains, themes and tags", () => {
    const event = {
      title: "International Conference on Artificial Intelligence",
      titleEn: "International Conference on AI",
      objectives: "Cybersecurity and data science research",
      objectivesEn: null,
      scientificDomain: "Computer Science",
      tagsJson: ["Machine Learning", "Cybersecurity"],
      themes: [
        {
          title: "Deep Learning",
          titleEn: "Deep Learning",
          titleAr: null,
        },
      ],
    };

    const text = eventSearchText(event);
    expect(includesTopic(text, "Artificial Intelligence")).toBe(true);
    expect(includesTopic(text, "Cybersecurity")).toBe(true);
    expect(includesTopic(text, "Medicine")).toBe(false);
  });

  it("ignores empty or too-short matching topics", () => {
    expect(includesTopic("artificial intelligence conference", "AI")).toBe(true);
    expect(includesTopic("artificial intelligence conference", "")).toBe(false);
  });
});
