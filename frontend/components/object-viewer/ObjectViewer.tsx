import ObjectValue from './ObjectValue'

export default function ObjectViewer({
  value,
  links,
}: Readonly<{ value: unknown; links?: Record<string, string> }>) {
  return <ObjectValue value={value} ancestors={[]} links={links} expanded />
}
