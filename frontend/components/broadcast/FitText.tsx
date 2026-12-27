import { cn } from '@/lib/utils'
import type { ComponentProps } from 'react'

function trackTextWidth(element: HTMLElement | null) {
  if (!element) return
  const measure = () => {
    const fontSize = parseFloat(getComputedStyle(element).fontSize)
    const width = element.getBoundingClientRect().width / fontSize
    element.style.setProperty('--fit-width', String(width))
  }
  measure()
  const observer = new ResizeObserver(measure)
  observer.observe(element)
  return () => observer.disconnect()
}

// Set the largest font size with `--fit-max` in `className`.
export default function FitText({
  className,
  ...props
}: Readonly<ComponentProps<'span'>>) {
  return (
    <span className='@container relative block w-full'>
      <span
        ref={trackTextWidth}
        className={cn(
          'mx-auto block w-max text-[min(var(--fit-max,1em),calc(98cqi/var(--fit-width,10)))] whitespace-nowrap',
          className
        )}
        {...props}
      />
    </span>
  )
}
