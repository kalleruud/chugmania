import AchievementToasts from '@/components/achievement/AchievementToasts'
import AppVersion from '@/components/AppVersion'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { EditPlayer } from '@/components/user/UserCard'
import { useAuth } from '@/contexts/AuthContext'
import { type Theme, useTheme } from '@/contexts/ThemeContext'
import { useTimeEntryInput } from '@/contexts/TimeEntryInputContext'
import {
  Beer,
  Calendar,
  ChevronDown,
  House,
  KeyRound,
  LogOut,
  Map,
  Menu,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Shield,
  Sun,
  User,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import LoginPage from './pages/LoginPage'

const destinations = [
  { to: '/', icon: House, label: 'Hjem' },
  { to: '/sessions', icon: Calendar, label: 'Sessions' },
  { to: '/tracks', icon: Map, label: 'Baner' },
  { to: '/users', icon: Users, label: 'Spillere' },
  { to: '/chugs', icon: Beer, label: 'Chuggetider' },
]
const modes: { key: Theme; icon: typeof Moon; label: string }[] = [
  { key: 'system', icon: Monitor, label: 'System' },
  { key: 'light', icon: Sun, label: 'Lys' },
  { key: 'dark', icon: Moon, label: 'Mørk' },
]
export function Header() {
  const { loggedInUser: user, logout } = useAuth()
  const { open } = useTimeEntryInput()
  const { theme, setTheme } = useTheme()
  const [drawer, setDrawer] = useState(false)
  const [account, setAccount] = useState(false)
  const [editing, setEditing] = useState(false)
  if (!user) return null
  function close() {
    setDrawer(false)
    setAccount(false)
  }
  const links = destinations.map(({ to, icon: Icon, label }) => (
    <NavLink className='nav-item' key={to} to={to} onClick={close}>
      <Icon />
      {label}
    </NavLink>
  ))
  const actions = (
    <div className='flex flex-col font-semibold text-muted-foreground'>
      {user.role === 'admin' && (
        <NavLink to='/admin' className='nav-item' onClick={close}>
          <Shield />
          Admin
        </NavLink>
      )}
      <NavLink to='/tokens' className='nav-item' onClick={close}>
        <KeyRound />
        API-nøkler
      </NavLink>
      <button
        className='nav-item'
        onClick={() => {
          close()
          setEditing(true)
        }}>
        <Pencil />
        Rediger bruker
      </button>
      <fieldset className='my-1 border-y py-3'>
        <legend className='sr-only'>Utseende</legend>
        <div className='mb-2 px-3 text-sm'>Utseende</div>
        <div className='flex justify-around'>
          {modes.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              aria-pressed={theme === key}
              onClick={() => setTheme(key)}
              className='flex h-11 items-center gap-2 rounded-sm px-2 hover:bg-muted aria-pressed:bg-selected-background aria-pressed:text-selected-text aria-pressed:ring-1 aria-pressed:ring-ring'>
              <Icon className='size-4' />
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <button
        onClick={() => {
          close()
          logout()
        }}
        className='nav-item'>
        <LogOut />
        Logg ut
      </button>
    </div>
  )
  return (
    <header className='gutter flex h-[65px] items-center gap-6 border-b'>
      <Link
        to='/'
        className='font-f1 text-[clamp(1.4rem,8vw,1.875rem)] font-black text-primary uppercase'>
        Chugmania
      </Link>
      <nav className='hidden flex-1 desktop:flex'>{links}</nav>
      <Popover open={account} onOpenChange={setAccount}>
        <PopoverTrigger asChild>
          <Button className='hidden desktop:flex' variant='ghost'>
            <User />
            {user.shortName || user.firstName}
            <ChevronDown />
          </Button>
        </PopoverTrigger>
        <PopoverContent className='w-[268px] p-2' align='end'>
          {actions}
        </PopoverContent>
      </Popover>
      <Dialog open={drawer} onOpenChange={setDrawer}>
        <DialogTrigger asChild>
          <Button
            className='ml-auto desktop:hidden'
            size='icon'
            variant='ghost'
            aria-label='Meny'>
            <Menu className='size-6' />
          </Button>
        </DialogTrigger>
        <DialogContent
          aria-describedby={undefined}
          className='top-0 right-0 bottom-auto left-auto block h-dvh w-[min(292px,100%)] translate-x-0 overflow-y-auto rounded-none p-5 md:top-0 md:max-h-dvh md:translate-y-0'>
          <DialogTitle className='px-3 py-1 font-sans text-sm font-semibold text-muted-foreground'>
            Utforsk
          </DialogTitle>
          <nav className='mt-1 mb-7 flex flex-col font-semibold'>{links}</nav>
          <div className='px-3 py-2 text-sm font-semibold text-muted-foreground uppercase'>
            Konto
          </div>
          {actions}
        </DialogContent>
      </Dialog>
      <EditPlayer user={user} open={editing} onOpenChange={setEditing} />
      <div className='fixed right-5 bottom-safe-or-5 z-40 flex flex-col items-end desktop:static'>
        {!import.meta.env.PROD && (
          <span className='rounded bg-card px-1 text-xs text-muted-foreground desktop:absolute desktop:top-0'>
            Development
          </span>
        )}
        <Button
          aria-label='Ny kjøring'
          onClick={() => open()}
          className='size-16 rounded-full desktop:h-9 desktop:w-auto desktop:rounded-sm'>
          <Plus className='max-desktop:size-8' />
          <span className='hidden desktop:inline'>Ny kjøring</span>
        </Button>
      </div>
    </header>
  )
}

export default function Layout({ bare }: Readonly<{ bare?: boolean }>) {
  const { isLoggedIn, isLoading } = useAuth()
  if (isLoading)
    return (
      <main aria-label='Laster' className='mx-auto max-w-304 p-4'>
        <Skeleton className='h-16' />
      </main>
    )
  if (!isLoggedIn) return <LoginPage />
  if (bare) return <Outlet />
  return (
    <div className='mx-auto min-h-dvh max-w-304 bg-background pt-safe pb-safe-or-28 desktop:border-x desktop:pb-safe'>
      <AchievementToasts />
      <Header />
      <main>
        <Outlet />
      </main>
      <AppVersion />
    </div>
  )
}
