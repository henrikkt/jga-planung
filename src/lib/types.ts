export type Role = 'organizer' | 'member'
export type Rsvp = 'yes' | 'maybe' | 'no' | null

export interface Profile { id: string; username: string; paypal_me: string | null }
export interface EventRow {
  id: string; name: string; start_date: string | null; end_date: string | null
  location: string | null; created_by: string
}
export interface Membership {
  event_id: string; user_id: string; role: Role; rsvp: Rsvp
  dietary: string | null; notes: string | null; joined_at: string
}
export interface Invite { id: string; event_id: string; token: string; revoked: boolean; created_at: string }
export type IdeaCategory = 'activity' | 'location' | 'motto' | 'food' | 'stay' | 'other'
export type IdeaStatus = 'open' | 'shortlist' | 'booked' | 'rejected'
export interface Idea {
  id: string; event_id: string; category: IdeaCategory; title: string; description: string | null
  url: string | null; cost_cents: number | null; cost_type: 'per_person' | 'total'
  status: IdeaStatus; image_path: string | null; created_by: string; created_at: string
}
export interface IdeaReaction { idea_id: string; event_id: string; user_id: string; value: 1 | -1 }
export interface Poll {
  id: string; event_id: string; title: string; description: string | null
  kind: 'single' | 'multi' | 'date'; closes_at: string | null; closed: boolean; anonymous: boolean
  created_by: string; created_at: string
}
export interface PollOption { id: string; poll_id: string; event_id: string; label: string; sort: number }
export interface PollVote { option_id: string; poll_id: string; event_id: string; user_id: string; answer: 'yes' | 'maybe' | 'no' }
export interface AgendaItem {
  id: string; event_id: string; title: string; starts_at: string; ends_at: string | null
  location: string | null; notes: string | null; responsible: string | null; created_by: string
}
export interface Task {
  id: string; event_id: string; title: string; assignee: string | null; due_date: string | null
  done: boolean; list_type: 'todo' | 'packing' | 'shopping' | 'challenge'; created_by: string; created_at: string
  done_by: string | null; image_path: string | null
}
export interface Expense {
  id: string; event_id: string; title: string; amount_cents: number; paid_by: string
  spent_on: string; created_by: string; created_at: string
}
export interface ExpenseShare { expense_id: string; event_id: string; user_id: string; share_cents: number }
export interface Settlement {
  id: string; event_id: string; from_user: string; to_user: string; amount_cents: number
  created_by: string; created_at: string
}

export const CATEGORY_LABEL: Record<IdeaCategory, string> = {
  activity: '🎉 Aktivität', location: '📍 Location', motto: '👑 Motto',
  food: '🍕 Essen & Trinken', stay: '🛏️ Übernachtung', other: '✨ Sonstiges',
}
export const STATUS_LABEL: Record<IdeaStatus, string> = {
  open: 'Offen', shortlist: 'Engere Wahl', booked: 'Gebucht ✅', rejected: 'Verworfen',
}
export interface Comment {
  id: string; event_id: string; target_type: 'idea' | 'poll' | 'agenda'; target_id: string
  body: string; created_by: string; created_at: string
}
export interface AnonResult { poll_id: string; option_id: string; answer: 'yes' | 'maybe' | 'no'; votes: number; voters: number }
export interface Announcement {
  id: string; event_id: string; title: string; body: string | null; pinned: boolean
  created_by: string; created_at: string; updated_at: string
}
export interface BrideProfile { event_id: string; data: Record<string, string>; updated_by: string | null; updated_at: string }
export interface FileRow {
  id: string; event_id: string; agenda_id: string | null; storage_path: string; name: string
  mime: string; size: number; created_by: string; created_at: string
}
