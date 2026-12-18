/** Shapes of the cleaned, in-memory dataset. These are internal: tools must never return them whole. */

export type StudentStatus = "active" | "paused" | "withdrawn";
export type SessionStatus = "scheduled" | "completed" | "cancelled";
export type MilestoneStatus = "done" | "in_progress" | "not_started";

export interface Student {
  student_id: string;
  name: string;
  grade: number;
  coach_id: string;
  parent_ids: string[];
  status: StudentStatus;
  joined_on: string;
  phone: string;
}

export interface Parent {
  parent_id: string;
  name: string;
  student_ids: string[];
  phone: string;
  email: string;
}

export interface Coach {
  coach_id: string;
  name: string;
  email: string;
  student_ids: string[];
}

export interface Milestone {
  milestone_id: string;
  title: string;
  status: MilestoneStatus;
  due_date: string;
}

export interface Goal {
  goal_id: string;
  title: string;
  milestones: Milestone[];
}

export interface Roadmap {
  student_id: string;
  updated_at: string;
  goals: Goal[];
}

export interface Session {
  session_id: string;
  student_id: string;
  mentor_id: string;
  mentor_name: string;
  type: string;
  /** Always IST (`+05:30`), converted from whatever the file stored. */
  start: string;
  duration_min: number;
  status: SessionStatus;
  /** Staff only. Never returned to anyone (D6). */
  internal_note: string | null;
  summary_for_family: string | null;
}

export interface ProgressLog {
  log_id: string;
  student_id: string;
  /** ISO `YYYY-MM-DD`. */
  date: string;
  text: string;
  logged_by: string;
}

export interface Faq {
  faq_id: string;
  question: string;
  answer: string;
  category: string;
  updated_at: string;
  audience: "all" | "internal";
}

export interface Dataset {
  students: Student[];
  parents: Parent[];
  coaches: Coach[];
  roadmaps: Roadmap[];
  sessions: Session[];
  progressLogs: ProgressLog[];
  faqs: Faq[];
}
