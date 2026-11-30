export default function EmptyValue({
  value,
}: Readonly<{ value: null | undefined | '' }>) {
  return (
    <code className='font-code text-xs text-muted-foreground'>
      {value === '' ? '""' : String(value)}
    </code>
  )
}
