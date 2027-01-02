import ConfirmationButton from '@/components/ConfirmationButton'
import NoItems from '@/components/NoItems'
import SegmentedProgress from '@/components/SegmentedProgress'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import type { useRsvp } from '@/hooks/useRsvp'
import { editSession } from '@/lib/session-utils'
import loc from '@common/locale/locales'
import type { SessionWithSignups } from '@common/models/session'
import type { UserInfo } from '@common/models/user'
import { isPast, isUpcoming } from '@common/utils/date'
import { RotateCcwIcon, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { toast } from 'sonner'
import type { SessionResponse } from '../../../backend/database/schema'
import { Button } from '../ui/button'
import ManageSessionParticipantsDialog from './ManageSessionParticipantsDialog'
import ResponseSelect from './ResponseSelect'
import { getUserSortName, RESPONSE_OPTIONS } from './session-signup-utils'
import { DateOptionsDialog } from './SessionDatePoll'
import SessionUserGroup from './SessionUserGroup'

export default function SessionSignupPanel({
  session,
  rsvp,
}: Readonly<{
  session: SessionWithSignups
  rsvp: ReturnType<typeof useRsvp>
}>) {
  const { socket } = useConnection()
  const { loggedInUser } = useAuth()
  const { users } = useData()

  const { handleRsvp, disabled, canManageSignups, isPollOpen } = rsvp
  const canPlanPoll =
    canManageSignups &&
    isUpcoming(session) &&
    session.status !== 'cancelled' &&
    !isPollOpen

  const sortedSignups = useMemo(
    () =>
      session.signups
        .map(signup =>
          isPollOpen
            ? { ...signup, response: getPollResponse(session, signup) }
            : signup
        )
        .toSorted((a, b) =>
          getUserSortName(a.user).localeCompare(getUserSortName(b.user))
        ),
    [session, isPollOpen]
  )

  const signedUpUserIds = useMemo(
    () => new Set(session.signups.map(s => s.user.id)),
    [session.signups]
  )

  const availableUsers = useMemo(
    () =>
      users
        ?.filter(user => !signedUpUserIds.has(user.id))
        .toSorted((a, b) =>
          getUserSortName(a).localeCompare(getUserSortName(b))
        ) ?? [],
    [users, signedUpUserIds]
  )

  async function removeSignup(id: string) {
    socket.timeout(10_000)
    const res = await socket.emitWithAck('delete_session_signup', {
      id,
    })

    if (!res.success) throw new Error(res.message)
  }

  function reopen() {
    editSession(
      socket,
      session.id,
      { date: null, status: 'tentative', dateVotingClosed: false },
      loc.no.session.datePoll.reopenRequest
    )
  }

  function handleRemove(id: string) {
    toast.promise(removeSignup(id), loc.no.session.rsvp.remove)
  }

  function renderActions(
    id: string,
    user: UserInfo,
    response: SessionResponse
  ) {
    if (isPollOpen) return undefined
    const canEdit =
      canManageSignups || (!isPast(session) && loggedInUser?.id === user.id)
    if (!canEdit) return undefined
    return (
      <div className='flex items-center gap-1'>
        <ResponseSelect
          value={response}
          disabled={disabled}
          label={`${user.firstName}: RSVP`}
          onChange={v => handleRsvp(v, user)}
        />
        {canManageSignups && (
          <ConfirmationButton
            variant='destructive'
            size='icon-sm'
            disabled={disabled}
            aria-label={loc.no.session.rsvp.remove.label(user.firstName)}
            onClick={() => handleRemove(id)}>
            <Trash2 data-icon='inline-start' />
          </ConfirmationButton>
        )}
      </div>
    )
  }

  return (
    <div className='flex flex-col gap-4'>
      <div className='toolbar'>
        <h2>
          {isUpcoming(session)
            ? loc.no.session.attendance
            : loc.no.session.participants}
        </h2>
        {canPlanPoll && (
          <div className='ml-auto flex flex-wrap items-center gap-2'>
            {!!session.dateOptions?.length && (
              <ConfirmationButton
                size='sm'
                variant='outline'
                disabled={disabled}
                onClick={reopen}>
                <RotateCcwIcon data-icon='inline-start' />
                {loc.no.session.datePoll.reopen}
              </ConfirmationButton>
            )}
            <DateOptionsDialog session={session} />
          </div>
        )}
        {!isPollOpen && canManageSignups && (
          <ManageSessionParticipantsDialog
            availableUsers={availableUsers}
            disabled={disabled}
            session={session.id}
          />
        )}
      </div>
      {!isPollOpen &&
        !isPast(session) &&
        loggedInUser &&
        !signedUpUserIds.has(loggedInUser.id) && (
          <div className='flex flex-wrap gap-2'>
            {RESPONSE_OPTIONS.map(({ response, Icon, variant }) => (
              <Button
                key={response}
                size='sm'
                variant={variant}
                disabled={disabled}
                onClick={() => handleRsvp(response)}>
                <Icon data-icon='inline-start' />
                {loc.no.session.rsvp.responses[response]}
              </Button>
            ))}
          </div>
        )}
      {!isPollOpen && isUpcoming(session) && (
        <SignupProgress session={session} />
      )}
      {sortedSignups.length === 0 && <NoItems />}

      {RESPONSE_OPTIONS.map(({ response }) => {
        const responseSignups = sortedSignups.filter(
          s => s.response === response
        )
        if (responseSignups.length === 0) return undefined
        return (
          <SessionUserGroup
            session={isUpcoming(session) ? undefined : session.id}
            key={response}
            title={loc.no.session.rsvp.responses[response]}
            items={responseSignups.map(({ id, user }) => ({
              key: id,
              user,
              highlight: loggedInUser?.id === user.id,
              actions: renderActions(id, user, response),
            }))}
          />
        )
      })}
    </div>
  )
}

function getPollResponse(
  session: SessionWithSignups,
  signup: SessionWithSignups['signups'][number]
): SessionResponse {
  const options = session.dateOptions ?? []
  const vote = session.dateVotes.find(v => v.user.id === signup.user.id)
  if (!vote) return signup.response

  const checked = options.filter(date => vote.dates.includes(date)).length
  if (checked === 0) return 'no'
  if (checked === options.length) return 'yes'
  return 'maybe'
}

export function SignupProgress({
  session,
}: Readonly<{ session: SessionWithSignups }>) {
  return (
    <SegmentedProgress
      segments={RESPONSE_OPTIONS.map(({ response }) => ({
        label: loc.no.session.rsvp.responses[response],
        value: session.signups.filter(s => s.response === response).length,
      }))}
    />
  )
}
