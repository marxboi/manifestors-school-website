// Shared types for future school-management modules.
export type UserRole = "super_admin" | "school_admin" | "teacher" | "parent";
export type SchoolLevel = "nursery" | "primary" | "secondary";
export interface StudentSummary {
  id: string;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  className: string;
}
