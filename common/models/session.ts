import type { sessionSignups, sessions } from '../../backend/database/schema'
import type { EventReq } from './socket.io'
import { type UserInfo } from './user'

export type Session = typeof sessions.$inferSelect
export type CreateSession = typeof sessions.$inferInsert

export type SessionSignup = Omit<typeof sessionSignups.$inferSelect, 'user'> & {
  user: UserInfo
}

export type SessionDateVote = {
  user: UserInfo
  dates: number[]
}

export type SessionWithSignups = Session & {
  signups: SessionSignup[]
  dateVotes: SessionDateVote[]
}

export function isDatePollOpen(
  session: Pick<Session, 'date' | 'status' | 'dateOptions' | 'dateVotingClosed'>
) {
  return (
    session.date === null &&
    session.status === 'tentative' &&
    !session.dateVotingClosed &&
    !!session.dateOptions?.length
  )
}

export type EditSessionRequest = EventReq<'edit_session'>
export type RsvpSessionRequest = EventReq<'rsvp_session'>
