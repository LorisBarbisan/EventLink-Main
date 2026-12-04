import { describe, expect, it } from "vitest";
import { mergeSkillsRetry, shouldRetrySkillsWithFullText } from "./cv-field-extraction.service";

const CV = "Alan Stephenson\nAudio Video Technician\nSkills\nvMix, Dante, Ross Ultrix";
const skills = (value: string[], source = "skillsBlock") => ({
  value,
  confidence: 0.9,
  source,
});

describe("shouldRetrySkillsWithFullText", () => {
  it("retries when the skills section gave no skills", () => {
    expect(shouldRetrySkillsWithFullText({ skills: skills([]) }, false, CV)).toBe(true);
    expect(shouldRetrySkillsWithFullText({}, false, CV)).toBe(true);
  });

  it("doesn't retry when skills were found", () => {
    expect(shouldRetrySkillsWithFullText({ skills: skills(["vMix"]) }, false, CV)).toBe(false);
  });

  it("doesn't retry when the whole CV was already the input", () => {
    expect(shouldRetrySkillsWithFullText({ skills: skills([]) }, true, CV)).toBe(false);
  });

  it("doesn't retry with no CV text", () => {
    expect(shouldRetrySkillsWithFullText({}, false, "   ")).toBe(false);
  });
});

describe("mergeSkillsRetry", () => {
  it("takes the retry's skills, marked as from the full text", () => {
    const out = mergeSkillsRetry({ skills: skills([]) }, { skills: skills(["vMix", "Dante"]) });
    expect(out.skills?.value).toEqual(["vMix", "Dante"]);
    expect(out.skills?.source).toBe("fullText");
  });

  it("keeps the first answer's certifications when it had some", () => {
    const certs = { value: ["IPAF"], confidence: 0.85, source: "certificationsBlock" };
    const out = mergeSkillsRetry(
      { skills: skills([]), certifications: certs },
      { skills: skills(["vMix"]), certifications: { ...certs, value: ["PASMA"] } }
    );
    expect(out.certifications?.value).toEqual(["IPAF"]);
  });

  it("fills certifications from the retry when the first had none", () => {
    const out = mergeSkillsRetry(
      { skills: skills([]) },
      { certifications: { value: ["IPAF"], confidence: 0.85, source: "x" } }
    );
    expect(out.certifications?.value).toEqual(["IPAF"]);
  });

  it("a retry that also found nothing changes nothing", () => {
    const first = { skills: skills([]) };
    expect(mergeSkillsRetry(first, { skills: skills([]) })).toEqual(first);
    expect(mergeSkillsRetry(first, {})).toEqual(first);
  });
});
