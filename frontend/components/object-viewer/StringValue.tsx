import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import loc from '@common/locale/locales'
import CopyValueButton from './CopyValueButton'

export default function StringValue({ value }: Readonly<{ value: string }>) {
  const link = httpLink(value)
  if (link)
    return (
      <div className='flex min-w-0 items-start gap-2'>
        <a
          href={link}
          target='_blank'
          rel='noopener noreferrer'
          className='min-w-0 [overflow-wrap:anywhere] break-words text-primary underline underline-offset-4'>
          {value}
        </a>
        <CopyValueButton value={value} />
      </div>
    )
  if (GUID.test(value))
    return (
      <div className='flex min-w-0 items-center gap-2'>
        <span className='min-w-0 truncate font-code text-xs'>{value}</span>
        <CopyValueButton value={value} />
      </div>
    )
  return (
    <div className='flex min-w-0 items-center gap-2'>
      {value.length > 240 ? (
        <Collapsible className='min-w-0'>
          <CollapsibleTrigger
            type='button'
            className='cursor-pointer [overflow-wrap:anywhere] break-words'>
            {value.slice(0, 160)}…{' '}
            <span className='text-muted-foreground'>
              {loc.no.objectViewer.expand}
            </span>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <p className='mt-2 [overflow-wrap:anywhere] break-words whitespace-pre-wrap'>
              {value}
            </p>
          </CollapsibleContent>
        </Collapsible>
      ) : (
        <span className='min-w-0 [overflow-wrap:anywhere] break-words whitespace-pre-wrap'>
          {value}
        </span>
      )}
      <CopyValueButton value={value} />
    </div>
  )
}

const GUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

function httpLink(value: string): string | undefined {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href
  } catch {
    return undefined
  }
}
