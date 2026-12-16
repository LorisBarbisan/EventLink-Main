import { describe, expect, it } from "vitest";
import { canViewFreelancerProfile, canViewPrivateProfiles } from "./profile-visibility";

describe("private profiles are employers-only", () => {
  it("lets employers and admins see private profiles, nobody else", () => {
    expect(canViewPrivateProfiles("recruiter")).toBe(true);
    expect(canViewPrivateProfiles("admin")).toBe(true);
    expect(canViewPrivateProfiles("freelancer")).toBe(false);
    expect(canViewPrivateProfiles(undefined)).toBe(false);
  });

  it("public profiles are visible to anyone; private to owner and employers", () => {
    const priv = { profileIsPublic: false, isOwner: false };
    expect(canViewFreelancerProfile({ ...priv, viewerRole: undefined })).toBe(false);
    expect(canViewFreelancerProfile({ ...priv, viewerRole: "freelancer" })).toBe(false);
    expect(canViewFreelancerProfile({ ...priv, viewerRole: "recruiter" })).toBe(true);
    expect(canViewFreelancerProfile({ ...priv, isOwner: true, viewerRole: "freelancer" })).toBe(
      true
    );
    expect(
      canViewFreelancerProfile({ profileIsPublic: true, isOwner: false, viewerRole: undefined })
    ).toBe(true);
  });
});
