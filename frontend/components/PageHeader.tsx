import loc from '@common/locale/locales'
import type { ReactNode } from 'react'
import { Fragment } from 'react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'
import { SeeMoreLink } from './SeeMoreLink'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from './ui/breadcrumb'

export function PageBreadcrumb({
  title,
  parents = [],
  className,
  hideTitleOnPhone,
}: Readonly<{
  title: string
  parents?: { to: string; title: string }[]
  className?: string
  hideTitleOnPhone?: boolean
}>) {
  const hide = hideTitleOnPhone ? 'max-md:hidden' : undefined
  return (
    <Breadcrumb className={className}>
      <BreadcrumbList>
        {[{ to: '/', title: loc.no.common.home }, ...parents].map(link => (
          <Fragment key={link.to}>
            <BreadcrumbItem className='max-w-full min-w-0 wrap-anywhere'>
              <BreadcrumbLink asChild>
                <Link to={link.to}>{link.title}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator
              className={link === parents.at(-1) ? hide : undefined}
            />
          </Fragment>
        ))}
        <BreadcrumbItem
          className={twMerge('max-w-full min-w-0 wrap-anywhere', hide)}>
          <BreadcrumbPage>{title}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}

type PageHeaderProps = {
  title: string
  description?: string | null
  icon?: ReactNode
  className?: string
}
export function PageHeader({
  title,
  description,
  icon,
  to,
  children,
}: Readonly<PageHeaderProps & { to?: string; children?: ReactNode }>) {
  const Title = to ? 'h2' : 'h1'
  return (
    <>
      {!to && <PageBreadcrumb title={title} />}
      <div
        data-slot='page-heading'
        className={
          to
            ? 'toolbar relative mb-5 items-start [&_h2]:pr-22 [&>a]:absolute [&>a]:top-0 [&>a]:right-0'
            : 'toolbar items-end border-b gutter pb-6 max-md:flex-col max-md:items-start md:pb-8'
        }>
        <div className='min-w-0'>
          <Title className='flex items-center gap-2 wrap-anywhere'>
            {icon}
            {title}
          </Title>
          {description && (
            <p className='mt-1 text-muted-foreground'>{description}</p>
          )}
        </div>
        {to && <SeeMoreLink to={to} />}
        {children}
      </div>
    </>
  )
}
export function PageSubheader({
  title,
  description,
  icon,
  className,
}: Readonly<PageHeaderProps>) {
  return (
    <div
      className={twMerge(
        'flex w-full justify-between p-1 pt-2 font-f1 text-sm font-medium text-muted-foreground uppercase',
        className
      )}>
      <div className='flex items-center gap-2'>
        {icon}
        <p>{title}</p>
      </div>
      {description && <p className='font-kh-interface'>{description}</p>}
    </div>
  )
}
