import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty'
import loc from '@common/locale/locales'
import { type FallbackProps } from 'react-error-boundary'
import { Link } from 'react-router'
import { Header } from '../Layout'

export function ErrorPage({
  error,
  resetErrorBoundary,
}: Readonly<FallbackProps>) {
  const message =
    error instanceof Error ? error.message : loc.no.error.description

  return (
    <div className='mx-auto min-h-dvh max-w-[1216px] border-x bg-background'>
      <Header />
      <div className='flex min-h-[80dvh] items-center justify-center'>
        <Empty className='panel m-safe-or-4 max-w-xl'>
          <EmptyHeader>
            <EmptyTitle className='font-f1 font-bold uppercase'>
              {loc.no.error.title}
            </EmptyTitle>
            <EmptyDescription>{message}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant='outline' asChild>
              <Link to='/' onClick={resetErrorBoundary}>
                {loc.no.error.retryAction}
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    </div>
  )
}
