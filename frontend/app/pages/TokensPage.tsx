import ApiTokenRow, {
  type ApiTokenRowProps,
} from '@/components/apiToken/ApiTokenRow'
import {
  getOwnActiveTokens,
  isAtTokenLimit,
} from '@/components/apiToken/apiTokens'
import CreateApiTokenDialog from '@/components/apiToken/CreateApiTokenDialog'
import TokenLimitDialog from '@/components/apiToken/TokenLimitDialog'
import TokenValueDialog from '@/components/apiToken/TokenValueDialog'
import GroupedList from '@/components/grouped-list/GroupedList'
import type { Grouping } from '@/components/grouped-list/grouping'
import { PageHeader } from '@/components/PageHeader'
import PageSpinner from '@/components/PageSpinner'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import { isApiTokenExpired, type ApiToken } from '@common/models/apiToken'
import { getUserFullName, type UserInfo } from '@common/models/user'
import { PlusIcon } from '@heroicons/react/24/solid'
import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'

type Scope = 'mine' | 'all'

function userGrouping(users: UserInfo[]): Grouping<ApiToken> {
  return {
    key: token => token.user,
    label: key => {
      const user = users.find(u => u.id === key)
      return user ? getUserFullName(user) : key
    },
  }
}

function byStatusAndAge(a: ApiToken, b: ApiToken) {
  const expired = Number(isApiTokenExpired(a)) - Number(isApiTokenExpired(b))
  return expired || b.createdAt - a.createdAt
}

export default function TokensPage({
  embedded = false,
}: Readonly<{ embedded?: boolean }>) {
  const { isLoading, loggedInUser } = useAuth()
  const { apiTokens, users } = useData()
  const [searchParams] = useSearchParams()
  const [scope, setScope] = useState<Scope>(
    embedded && searchParams.get('scope') === 'all' ? 'all' : 'mine'
  )
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [revealedValue, setRevealedValue] = useState<string>()

  if (isLoading || (loggedInUser && apiTokens === undefined)) {
    return <PageSpinner compact />
  }

  if (!loggedInUser) throw new Error(loc.no.user.notLoggedIn)

  const isAdmin = loggedInUser.role === 'admin'
  if (!embedded && isAdmin && searchParams.get('scope') === 'all')
    return <Navigate replace to='/admin?scope=all' />
  const ownActive = getOwnActiveTokens(apiTokens, loggedInUser)
  const visibleTokens = (apiTokens ?? [])
    .filter(
      token => (isAdmin && scope === 'all') || token.user === loggedInUser.id
    )
    .toSorted(byStatusAndAge)

  const atLimit = isAtTokenLimit(apiTokens, loggedInUser)

  const rowProps = (token: ApiToken): ApiTokenRowProps => ({
    token,
    canCopy: token.user === loggedInUser.id,
    onShowValue: setRevealedValue,
  })

  return (
    <div>
      {!embedded && (
        <PageHeader
          title={loc.no.apiTokens.title}
          description={loc.no.apiTokens.description}>
          <Button onClick={() => setIsCreateOpen(true)}>
            <PlusIcon data-icon='inline-start' />
            Opprett
          </Button>
        </PageHeader>
      )}
      <div className='section grid gap-5'>
        <div className='toolbar'>
          <h2>Nøkler</h2>
          <span className='font-kh-interface text-sm text-muted-foreground uppercase'>
            {isAdmin && scope === 'all'
              ? visibleTokens.length
              : `${ownActive.length} aktive`}
          </span>
        </div>
        {isAdmin && embedded && (
          <div className='toolbar'>
            <Tabs
              value={scope}
              onValueChange={value => {
                if (value === 'mine' || value === 'all') setScope(value)
              }}>
              <TabsList variant='line'>
                <TabsTrigger value='mine'>{loc.no.apiTokens.mine}</TabsTrigger>
                <TabsTrigger value='all'>
                  {loc.no.apiTokens.allUsers}
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <Button onClick={() => setIsCreateOpen(true)}>
              <PlusIcon data-icon='inline-start' />
              Opprett
            </Button>
          </div>
        )}

        <GroupedList
          items={visibleTokens}
          Row={ApiTokenRow}
          rowProps={rowProps}
          getKey={token => token.id}
          itemsClassName='panel gap-0 divide-y'
          grouping={scope === 'all' && users ? userGrouping(users) : undefined}
        />
      </div>

      <CreateApiTokenDialog
        open={isCreateOpen && !atLimit}
        onOpenChange={setIsCreateOpen}
        onCreated={setRevealedValue}
      />
      <TokenLimitDialog
        open={isCreateOpen && atLimit}
        onOpenChange={setIsCreateOpen}
        tokens={ownActive}
      />
      <TokenValueDialog
        value={revealedValue}
        onClose={() => setRevealedValue(undefined)}
      />
    </div>
  )
}
