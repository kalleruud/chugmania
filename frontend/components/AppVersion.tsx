import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import { useEffect, useState } from 'react'

const REPOSITORY = 'kalleruud/chugmania'
const pageVersion = import.meta.env.VITE_VERSION

async function getLatestRelease(): Promise<string | undefined> {
  const response = await fetch(
    `https://api.github.com/repos/${REPOSITORY}/releases/latest`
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
  const { serverVersion } = useConnection()
  const [latestRelease, setLatestRelease] = useState<string>()
  const isAdmin = loggedInUser?.role === 'admin'

  useEffect(() => {
    if (!isAdmin || !serverVersion) return
    getLatestRelease().then(setLatestRelease, console.warn)
  }, [isAdmin, serverVersion])

  if (!pageVersion) return null

  const mustRefresh = !!serverVersion && serverVersion !== pageVersion
  const isServerOutdated =
    isAdmin &&
    !!serverVersion &&
    !!latestRelease &&
    isNewer(latestRelease, serverVersion)

  return (
    <footer className='mt-8 flex flex-col items-center gap-2 text-center text-xs text-muted-foreground tabular-nums'>
      <a
        className='hover:underline'
        href={`https://github.com/${REPOSITORY}/releases/tag/${pageVersion}`}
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
