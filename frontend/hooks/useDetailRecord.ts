import loc from '@common/locale/locales'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

export function useDetailRecord<T extends { id: string }>(
  records: T[] | undefined,
  list: 'sessions' | 'users',
  removedMessage: string
) {
  const { id } = useParams()
  const navigate = useNavigate()
  const record = records?.find(item => item.id === id)
  const [loadedId, setLoadedId] = useState(record?.id)
  if (record && record.id !== loadedId) setLoadedId(record.id)

  const missing = records !== undefined && !record
  const removed = missing && id !== undefined && loadedId === id
  useEffect(() => {
    if (!removed) return
    toast.success(removedMessage)
    navigate(`/${list}`, { replace: true })
  }, [removed, removedMessage, list, navigate])

  if (missing && !removed)
    throw new Error(loc.no.error.messages.not_in_db(`${list}/${id}`))

  return record
}
