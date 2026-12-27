import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty'
import loc from '@common/locale/locales'
import type { ReactNode } from 'react'
import CloseButton from './CloseButton'

type BroadcastNoticeProps = {
  title: string
  description?: string
  closeTo: string
  actions?: ReactNode
}

export default function BroadcastNotice({
  title,
  description,
  closeTo,
  actions,
}: Readonly<BroadcastNoticeProps>) {
  return (
    <main className='grid min-h-dvh place-items-center'>
      <Empty className='m-safe-or-4 max-w-2xl border border-dashed'>
        <EmptyHeader>
          <EmptyTitle>{title}</EmptyTitle>
          {description && <EmptyDescription>{description}</EmptyDescription>}
        </EmptyHeader>
        <EmptyContent>
          {actions}
          <CloseButton fallback={closeTo} variant='outline'>
            {loc.no.broadcast.close}
          </CloseButton>
        </EmptyContent>
      </Empty>
    </main>
  )
}
