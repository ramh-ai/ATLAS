export interface AuthorEntry {
  name: string;
  email?: string;
  affiliation: string;
  isCorresponding?: boolean;
}

export interface EvaluatorCandidate {
  id: string;
  userId: string | null;
  email: string;
  name: string;
  affiliation: string;
  currentLoad: number;
}

export function normalizeAffiliation(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Selects up to `count` reviewers for a submission:
 * 1. Excludes any reviewer sharing an affiliation with any author (conflict of interest).
 * 2. Excludes the submitting author themselves (by userId or email).
 * 3. Excludes reviewers already assigned to this submission.
 * 4. Balances load by picking candidates with lowest `currentLoad` first.
 */
export function selectReviewersForSubmission(params: {
  authors: AuthorEntry[];
  submittingUserId?: string | null;
  submittingUserEmail?: string | null;
  candidates: EvaluatorCandidate[];
  alreadyAssignedIds: string[];
  count: number;
}): EvaluatorCandidate[] {
  const authorAffiliations = new Set(
    params.authors.map((a) => normalizeAffiliation(a.affiliation)).filter(Boolean)
  );
  const authorEmails = new Set(
    [
      ...params.authors.map((a) => a.email?.trim().toLowerCase() || ""),
      params.submittingUserEmail?.trim().toLowerCase() || "",
    ].filter(Boolean)
  );

  const alreadySet = new Set(params.alreadyAssignedIds);

  const eligible = params.candidates.filter((c) => {
    if (alreadySet.has(c.id)) return false;
    if (params.submittingUserId && c.userId && c.userId === params.submittingUserId) return false;
    if (authorEmails.has(c.email.trim().toLowerCase())) return false;
    const revAff = normalizeAffiliation(c.affiliation);
    if (revAff && authorAffiliations.has(revAff)) return false;
    return true;
  });

  // Sort by lowest load (deterministic tie-break by id)
  eligible.sort((a, b) => a.currentLoad - b.currentLoad || a.id.localeCompare(b.id));

  return eligible.slice(0, Math.max(0, params.count));
}
