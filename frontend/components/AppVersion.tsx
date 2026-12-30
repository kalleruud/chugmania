import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import { useEffect, useState } from 'react'

const pageVersion = import.meta.env.VITE_VERSION

async function getLatestRelease(
  repository: string
): Promise<string | undefined> {
  const response = await fetch(
    `https://api.github.com/repos/${repository}/releases/latest`
  )
  if (!response.ok) return undefined
  const release = (await response.json()) as { tag_name: string }
  return release.tag_name
}

function isNewer(version: string, than: string): boolean {
  return version.localeCompare(than, undefined, { numeric: true }) > 0
}

export default function AppVersion() {
  const { loggedInUser } = useAuth()
  const { serverVersion, repository } = useConnection()
  const [latestRelease, setLatestRelease] = useState<string>()
  const isAdmin = loggedInUser?.role === 'admin'

  useEffect(() => {
    if (!isAdmin || !serverVersion || !repository) return
    getLatestRelease(repository).then(setLatestRelease, console.warn)
  }, [isAdmin, serverVersion, repository])

  if (!pageVersion || !serverVersion || !repository) return null

  const mustRefresh = serverVersion !== pageVersion
  const isServerOutdated =
    isAdmin && !!latestRelease && isNewer(latestRelease, serverVersion)

  return (
    <footer className='mt-8 flex flex-col items-center gap-2 text-center text-xs text-muted-foreground tabular-nums'>
      <a
        className='hover:underline'
        href={`https://github.com/${repository}/releases/tag/${pageVersion}`}
        rel='noopener noreferrer'
        target='_blank'>
        {pageVersion}
      </a>
      {mustRefresh && (
        <Button
          variant='outline'
          size='sm'
          onClick={() => window.location.reload()}>
          {loc.no.version.refresh(serverVersion)}
        </Button>
      )}
      {isServerOutdated && (
        <p className='text-yellow-500'>
          {loc.no.version.serverOutdated(serverVersion, latestRelease)}
        </p>
      )}
    </footer>
  )
}
