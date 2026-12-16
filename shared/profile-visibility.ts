/**
 * Who can see a private freelancer profile.
 *
 * Public: anyone. Private: the freelancer and signed-in employers (and
 * admins) only, as promised on /your-data and in the privacy toggle's
 * design. Same rule the CV and document downloads already apply.
 */
export function canViewPrivateProfiles(role: string | null | undefined): boolean {
  return role === "recruiter" || role === "admin";
}

export function canViewFreelancerProfile(opts: {
  profileIsPublic: boolean;
  isOwner: boolean;
  viewerRole: string | null | undefined;
}): boolean {
  return opts.profileIsPublic || opts.isOwner || canViewPrivateProfiles(opts.viewerRole);
}
