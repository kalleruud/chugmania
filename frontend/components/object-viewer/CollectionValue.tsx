import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import loc from '@common/locale/locales'
import ObjectValue from './ObjectValue'

export default function CollectionValue({
  value,
  ancestors,
  links,
  expanded = false,
}: Readonly<{
  value: object
  ancestors: object[]
  links?: Record<string, string>
  expanded?: boolean
}>) {
  if (ancestors.includes(value))
    return (
      <span className='text-sm text-muted-foreground'>
        {loc.no.objectViewer.circular}
      </span>
    )
  const entries: [string, unknown][] = Object.entries(value)
  if (entries.length === 0)
    return (
      <code className='text-sm text-muted-foreground'>
        {Array.isArray(value) ? '[]' : '{}'}
      </code>
    )
  const fields = (
    <dl className='min-w-0 divide-y rounded-md border bg-background-secondary/40'>
      {entries.map(([key, entry]) => (
        <div
          key={key}
          className='grid min-w-0 gap-1 px-4 py-2.5 sm:grid-cols-[minmax(8rem,1fr)_minmax(0,3fr)] sm:items-center sm:gap-4'>
          <dt
            title={key}
            className='text-xs font-medium tracking-wide break-words text-muted-foreground'>
            {fieldLabel(key)}
          </dt>
          <dd className='min-w-0 text-sm'>
            <ObjectValue
              value={entry}
              fieldName={key}
              href={links?.[key]}
              ancestors={[...ancestors, value]}
            />
          </dd>
        </div>
      ))}
    </dl>
  )
  if (expanded) return fields
  return (
    <Collapsible className='min-w-0'>
      <CollapsibleTrigger
        type='button'
        className='w-fit cursor-pointer rounded-sm text-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring'>
        {Array.isArray(value)
          ? loc.no.objectViewer.items(entries.length)
          : loc.no.objectViewer.fields(entries.length)}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className='mt-3'>{fields}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

function fieldLabel(key: string) {
  const label = key
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
  return label.charAt(0).toUpperCase() + label.slice(1)
}
