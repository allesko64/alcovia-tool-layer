import type { Faq, ProgressLog, Roadmap, Session, Student } from "./data/types";

/**
 * Every tool builds its answer by picking NAMED fields from a record, here.
 * A record is never copied whole, so a field added to the data later cannot leak by accident.
 * Never picked, anywhere: internal_note, phone, email, parent_ids, joined_on, logged_by, mentor_id.
 */

export function toStudentView(student: Student) {
  return {
    student_id: student.student_id,
    name: student.name,
    grade: student.grade,
    coach_id: student.coach_id,
    status: student.status,
  };
}

export function toRoadmapView(roadmap: Roadmap) {
  return {
    student_id: roadmap.student_id,
    updated_at: roadmap.updated_at,
    goals: roadmap.goals.map((goal) => ({
      goal_id: goal.goal_id,
      title: goal.title,
      milestones: goal.milestones.map((milestone) => ({
        milestone_id: milestone.milestone_id,
        title: milestone.title,
        status: milestone.status,
        due_date: milestone.due_date,
      })),
    })),
  };
}

/** Only `summary_for_family` is ever shown (D6). `internal_note` and `mentor_id` are never read. */
export function toSessionView(session: Session) {
  return {
    session_id: session.session_id,
    student_id: session.student_id,
    type: session.type,
    mentor_name: session.mentor_name,
    start: session.start,
    duration_min: session.duration_min,
    status: session.status,
    summary: session.summary_for_family,
  };
}

export function toProgressView(log: ProgressLog) {
  return {
    log_id: log.log_id,
    student_id: log.student_id,
    date: log.date,
    text: log.text,
  };
}

export function toFaqView(faq: Faq) {
  return {
    faq_id: faq.faq_id,
    question: faq.question,
    answer: faq.answer,
    updated_at: faq.updated_at,
  };
}
