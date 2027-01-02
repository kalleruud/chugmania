import { Input } from '@/components/ui/input'
import {
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type DragEventHandler,
} from 'react'
import { Button } from './ui/button'
import { Spinner } from './ui/spinner'

type FileDropProps = {
  accept?: string
  isLoading?: boolean
  onSelect: (files: File[]) => void
} & Omit<ComponentProps<typeof Button>, 'asChild' | 'onSelect'>

export default function FileDrop({
  accept,
  isLoading,
  onSelect,
  children,
  ...props
}: Readonly<FileDropProps>) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState<boolean>(false)

  const handleFiles = (fileList: FileList | null) => {
    onSelect(Array.from(fileList ?? []))
  }

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleFiles(event.target.files)
    // Allow selecting the same file again
    event.target.value = ''
  }

  const handleDragOver: DragEventHandler<HTMLButtonElement> = event => {
    event.preventDefault()
    setIsDragging(true)
    event.dataTransfer.dropEffect = 'copy'
  }

  const handleDragLeave: DragEventHandler<HTMLButtonElement> = event => {
    event.preventDefault()
    setIsDragging(false)
  }

  const handleDrop: DragEventHandler<HTMLButtonElement> = event => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)
    handleFiles(event.dataTransfer.files)
  }

  return (
    <>
      <Button
        type='button'
        className='relative'
        aria-busy={isLoading}
        onClick={() => inputRef.current?.click()}
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        {...props}>
        {(isLoading || isDragging) && (
          <span
            aria-hidden='true'
            className='absolute flex size-full items-center justify-center bg-background/25 p-0.5'>
            {isLoading && <Spinner />}
          </span>
        )}
        {children}
      </Button>

      <Input
        ref={inputRef}
        type='file'
        accept={accept}
        hidden
        onChange={handleInputChange}
      />
    </>
  )
}
