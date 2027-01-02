import AchievementToasts from '@/components/achievement/AchievementToasts'
import AppVersion from '@/components/AppVersion'
import { Button } from '@/components/ui/button'
import { Field, FieldTitle } from '@/components/ui/field'
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from '@/components/ui/navigation-menu'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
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
  XIcon,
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
  function links(mobile = false) {
    return (
      <NavigationMenu
        aria-label='Hovedmeny'
        orientation={mobile ? 'vertical' : 'horizontal'}
        viewport={false}
        className={
          mobile ? 'site-nav mt-1 mb-7' : 'site-nav hidden desktop:flex'
        }>
        <NavigationMenuList
          className={mobile ? 'flex-col items-stretch gap-0' : 'gap-0'}>
          {destinations.map(({ to, icon: Icon, label }) => (
            <NavigationMenuItem key={to}>
              <NavigationMenuLink asChild>
                <NavLink className='nav-item' to={to} onClick={close}>
                  <Icon />
                  {label}
                </NavLink>
              </NavigationMenuLink>
            </NavigationMenuItem>
          ))}
        </NavigationMenuList>
      </NavigationMenu>
    )
  }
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
      <Button
        type='button'
        variant='ghost'
        className='nav-item'
        onClick={() => {
          close()
          setEditing(true)
        }}>
        <Pencil data-icon='inline-start' />
        Rediger bruker
      </Button>
      <Field className='my-1 gap-2 border-y py-3'>
        <FieldTitle id='appearance-label' className='px-3'>
          Utseende
        </FieldTitle>
        <ToggleGroup
          className='appearance-options'
          aria-labelledby='appearance-label'
          type='single'
          spacing={1}
          value={theme}
          onValueChange={value => {
            const next = modes.find(mode => mode.key === value)
            if (next) setTheme(next.key)
          }}>
          {modes.map(({ key, label, icon: Icon }) => (
            <ToggleGroupItem key={key} value={key}>
              <Icon data-icon='inline-start' />
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <Button
        type='button'
        variant='ghost'
        onClick={() => {
          close()
          logout()
        }}
        className='nav-item'>
        <LogOut data-icon='inline-start' />
        Logg ut
      </Button>
    </div>
  )
  return (
    <header className='flex h-[65px] items-center gap-6 border-b gutter'>
      <Link
        to='/'
        className='font-f1 text-[clamp(1.4rem,8vw,1.875rem)] font-black text-primary uppercase'>
        Chugmania
      </Link>
      {links()}
      <Popover open={account} onOpenChange={setAccount}>
        <PopoverTrigger asChild>
          <Button className='hidden desktop:flex' variant='ghost'>
            <User data-icon='inline-start' />
            {user.shortName || user.firstName}
            <ChevronDown data-icon='inline-end' />
          </Button>
        </PopoverTrigger>
        <PopoverContent className='w-[268px] p-2' align='end'>
          {actions}
        </PopoverContent>
      </Popover>
      <Sheet open={drawer} onOpenChange={setDrawer}>
        <SheetTrigger asChild>
          <Button
            className='ml-auto desktop:hidden'
            size='icon'
            variant='ghost'
            aria-label='Meny'>
            <Menu data-icon='inline-start' className='size-6' />
          </Button>
        </SheetTrigger>
        <SheetContent
          showCloseButton={false}
          aria-describedby={undefined}
          className='site-sheet'>
          <SheetTitle>Utforsk</SheetTitle>
          {links(true)}
          <div className='px-3 py-2 text-sm font-semibold text-muted-foreground uppercase'>
            Konto
          </div>
          {actions}
          <SheetClose asChild>
            <Button
              className='dialog-dismiss'
              variant='ghost'
              size='icon'
              aria-label='Lukk'>
              <XIcon />
            </Button>
          </SheetClose>
        </SheetContent>
      </Sheet>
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
          className='add-run'>
          <Plus data-icon='inline-start' />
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
