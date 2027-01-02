import loc from '@common/locale/locales'
import { Empty } from './ui/empty'
export default function NoItems() {
  return (
    <Empty className='border border-input text-sm text-muted-foreground'>
      {loc.no.common.noItems}
    </Empty>
  )
}
