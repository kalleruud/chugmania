import RecycleBin from '@/components/admin/RecycleBin'
import FileDrop from '@/components/FileDrop'
import { PageHeader, PageSubheader } from '@/components/PageHeader'
import PageSpinner from '@/components/PageSpinner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Item, ItemActions, ItemTitle } from '@/components/ui/item'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import {
  csvTables as tableNames,
  type CsvTable as Table,
} from '@common/models/importCsv'
import {
  CloudArrowDownIcon,
  CloudArrowUpIcon,
  DocumentIcon,
} from '@heroicons/react/24/solid'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import TokensPage from './TokensPage'

export default function AdminPage() {
  const [search] = useSearchParams()
  const { isLoading, loggedInUser } = useAuth()

  if (isLoading) {
    return <PageSpinner compact />
  }

  // Check admin access
  if (loggedInUser?.role !== 'admin') {
    throw new Error(loc.no.error.messages.insufficient_permissions)
  }

  return (
    <div>
      <PageHeader
        title={loc.no.admin.title}
        description={loc.no.admin.description}
      />

      <Tabs
        defaultValue={
          search.get('scope') === 'all' ? 'keys' : loc.no.admin.recycleBin.title
        }>
        <TabsList variant='line' className='w-full gutter'>
          <TabsTrigger value={loc.no.admin.recycleBin.title}>
            {loc.no.admin.recycleBin.title}
          </TabsTrigger>
          <TabsTrigger value={loc.no.admin.importExport}>
            {loc.no.admin.importExport}
          </TabsTrigger>
          <TabsTrigger value='keys'>API-nøkler</TabsTrigger>
        </TabsList>
        <TabsContent value='keys'>
          <TokensPage embedded />
        </TabsContent>
        <TabsContent className='section' value={loc.no.admin.recycleBin.title}>
          <RecycleBin />
        </TabsContent>
        <TabsContent
          className='section grid gap-0'
          value={loc.no.admin.importExport}>
          <PageSubheader
            title='Tabeller'
            className='mb-5 text-2xl font-bold text-foreground'
            description={`${tableNames.length}`}
          />
          {tableNames.map(t => (
            <TableRow key={t} table={t} />
          ))}
        </TabsContent>
      </Tabs>
    </div>
  )
}

function TableRow({ table }: Readonly<{ table: Table }>) {
  const { socket } = useConnection()

  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])

  async function importFile(file: File) {
    const r = await socket.emitWithAck('import_csv', {
      table,
      content: await file.text(),
    })
    if (!r.success) throw new Error(r.message)
    toast.success(
      loc.no.admin.importRequest.success(file.name, r.created, r.updated)
    )
  }

  async function handleImport() {
    if (isLoading || !selectedFiles.length) return
    setIsLoading(true)
    try {
      await Promise.all(
        selectedFiles.map(file =>
          importFile(file).catch((error: unknown) =>
            toast.error(
              error instanceof Error
                ? loc.no.admin.importRequest.error(error)
                : loc.no.error.messages.unknown_error
            )
          )
        )
      )
      setSelectedFiles([])
    } finally {
      setIsLoading(false)
    }
  }

  function handleExport() {
    if (isLoading) return
    setIsLoading(true)
    toast.promise(
      socket
        .emitWithAck('export_csv', { table })
        .then(r => {
          if (!r.success) throw new Error(r.message)
          downloadFile(table, r.csv)
        })
        .finally(() => setIsLoading(false)),
      loc.no.admin.exportRequest
    )
  }

  return (
    <Item className='import-row'>
      <ItemTitle>{loc.no.admin.tables[table]}</ItemTitle>

      <ItemActions className='flex-wrap justify-end gap-1'>
        {selectedFiles.map(f => (
          <Badge
            key={f.name}
            variant='outline'
            className='max-w-36 truncate font-mono'>
            {f.name}
          </Badge>
        ))}

        <FileDrop
          size='icon'
          variant='ghost'
          onSelect={setSelectedFiles}
          accept='.csv'
          isLoading={isLoading}
          disabled={isLoading}>
          <DocumentIcon data-icon='inline-start' />
          <span className='sr-only'>{loc.no.admin.selectFiles}</span>
        </FileDrop>

        <Button
          size='icon'
          variant='ghost'
          onClick={handleImport}
          disabled={isLoading || selectedFiles.length === 0}>
          <CloudArrowUpIcon data-icon='inline-start' />
          <span className='sr-only'>{loc.no.admin.import}</span>
        </Button>

        <Button
          size='icon'
          variant='ghost'
          onClick={handleExport}
          disabled={isLoading}>
          <CloudArrowDownIcon data-icon='inline-start' />
          <span className='sr-only'>{loc.no.admin.export}</span>
        </Button>
      </ItemActions>
    </Item>
  )
}

function downloadFile(filename: string, content: string) {
  const element = document.createElement('a')
  element.setAttribute(
    'href',
    'data:text/csv;charset=utf-8,' + encodeURIComponent(content)
  )
  element.setAttribute('download', `${filename}.csv`)
  element.style.display = 'none'
  document.body.appendChild(element)
  element.click()
  element.remove()
}
