export const ACADEMIC_TERM_NAMES = [
  "First Term",
  "Second Term",
  "Third Term",
] as const;

export function appliesToCurrentTerm(
  feeTermId: string | null,
  currentTermId: string | null,
) {
  return (
    currentTermId === null ||
    feeTermId === null ||
    feeTermId === currentTermId
  );
}
