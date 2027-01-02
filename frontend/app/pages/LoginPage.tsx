import CreateDialog from '@/components/CreateDialog'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import UserForm from '@/components/user/UserForm'
import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'

export default function LoginPage() {
  const { allowSignups } = useConnection()

  return (
    <main className='min-h-dvh-safe bg-background text-foreground'>
      <div className='flex min-h-dvh-safe flex-col items-center justify-center gap-8 py-safe-or-6 px-safe-or-4'>
        <h1 className='text-[clamp(1.75rem,9vw,2.25rem)] text-primary'>
          {loc.no.chugmania}
        </h1>

        <Card className='w-full max-w-md rounded-sm'>
          <CardHeader>
            <CardTitle className='font-f1 text-2xl font-bold uppercase'>
              {loc.no.user.login.title}
            </CardTitle>
            <CardDescription className='text-base'>
              {loc.no.user.login.description}
            </CardDescription>
          </CardHeader>

          <CardContent>
            <UserForm id='loginForm' variant='login' />
          </CardContent>

          <CardFooter className='flex-col-reverse gap-4 *:w-full'>
            <CreateDialog
              Form={UserForm}
              copy={loc.no.user.register}
              submit={loc.no.user.register.title}>
              <Button
                variant='ghost'
                className='text-muted-foreground'
                title={
                  allowSignups ? undefined : loc.no.user.register.notEnabled
                }
                disabled={!allowSignups}>
                {loc.no.user.register.description}
              </Button>
            </CreateDialog>

            <Button className='w-full' type='submit' form='loginForm'>
              {loc.no.user.login.title}
            </Button>
          </CardFooter>
        </Card>
      </div>
    </main>
  )
}
