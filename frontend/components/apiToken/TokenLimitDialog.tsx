import { AppDialogContent, DialogCancel } from '@/components/AppDialog'
import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import { MAX_API_TOKENS, type ApiToken } from '@common/models/apiToken'
import { useState } from 'react'
import ConfirmationButton from '../ConfirmationButton'
import { Dialog, DialogFooter } from '../ui/dialog'
import { Item, ItemActions, ItemContent, ItemTitle } from '../ui/item'
import { LastUsed } from './ApiTokenRow'
import { revokeApiToken } from './apiTokens'

function byLeastRecentlyUsed(a: ApiToken, b: ApiToken) {
  return (a.lastUsedAt ?? 0) - (b.lastUsedAt ?? 0)
}

export default function TokenLimitDialog({
  open,
  onOpenChange,
  tokens,
}: Readonly<{
  open: boolean
  onOpenChange: (open: boolean) => void
  tokens: ApiToken[]
}>) {
  const { socket } = useConnection()
  const [isRevoking, setIsRevoking] = useState(false)
  const requiredRevocations = tokens.length - MAX_API_TOKENS + 1

  const handleRevoke = async (id: string) => {
    setIsRevoking(true)
    await revokeApiToken(socket, id).catch(() => undefined)
    setIsRevoking(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <AppDialogContent
        heading={loc.no.apiTokens.limitTitle(MAX_API_TOKENS)}
        description={loc.no.apiTokens.limitDescription(requiredRevocations)}>
        <div className='flex max-h-96 flex-col gap-1 overflow-y-auto'>
          {tokens.toSorted(byLeastRecentlyUsed).map(token => (
            <Item key={token.id} size='sm' variant='outline'>
              <ItemContent className='min-w-0'>
                <ItemTitle className='truncate'>{token.name}</ItemTitle>
                <LastUsed
                  lastUsedAt={token.lastUsedAt}
                  className='text-xs text-muted-foreground'
                />
              </ItemContent>
              <ItemActions>
                <ConfirmationButton
                  size='sm'
                  variant='destructive'
                  disabled={isRevoking}
                  onClick={() => handleRevoke(token.id)}>
                  {loc.no.apiTokens.revoke}
                </ConfirmationButton>
              </ItemActions>
            </Item>
          ))}
        </div>

        <DialogFooter>
          <DialogCancel />
        </DialogFooter>
      </AppDialogContent>
    </Dialog>
  )
}
