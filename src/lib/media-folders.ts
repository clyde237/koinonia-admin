import type { LibraryMedia, MediaFolder, MediaKind } from './media-library-client.ts'

export function buildFolderMap(folders: MediaFolder[]): Map<string, MediaFolder> {
  return new Map(folders.map((folder) => [folder.id, folder]))
}

/**
 * Returns the ordered ancestor chain from root-level child down to `currentFolderId`,
 * safely stopping on missing references or cycles.
 */
export function buildFolderBreadcrumbs(
  folders: MediaFolder[],
  currentFolderId: string | null | undefined,
): MediaFolder[] {
  if (!currentFolderId) return []
  const byId = buildFolderMap(folders)
  const trail: MediaFolder[] = []
  const visited = new Set<string>()
  let cursor: string | null | undefined = currentFolderId

  while (cursor && !visited.has(cursor)) {
    visited.add(cursor)
    const folder = byId.get(cursor)
    if (!folder) break
    trail.unshift(folder)
    cursor = folder.parentId
  }
  return trail
}

export function buildFolderPathLabel(
  folders: MediaFolder[],
  folderId: string | null | undefined,
): string {
  const breadcrumbs = buildFolderBreadcrumbs(folders, folderId)
  if (!breadcrumbs.length) return 'Racine'
  return breadcrumbs.map((folder) => folder.name).join(' › ')
}

/**
 * Returns true if `candidateParentId` equals `movingFolderId` or is nested inside it.
 */
export function isFolderOrDescendant(
  folders: Pick<MediaFolder, 'id' | 'parentId'>[],
  candidateParentId: string | null | undefined,
  movingFolderId: string,
): boolean {
  if (!candidateParentId) return false
  if (candidateParentId === movingFolderId) return true
  const parentById = new Map(folders.map((folder) => [folder.id, folder.parentId]))
  const visited = new Set<string>([movingFolderId])
  let cursor: string | null | undefined = candidateParentId
  while (cursor) {
    if (visited.has(cursor)) return true
    visited.add(cursor)
    cursor = parentById.get(cursor) ?? null
  }
  return false
}

export type FolderTreeOption = {
  id: string | null
  name: string
  label: string
  depth: number
}

/**
 * Builds an indented hierarchical list of folder destinations (`Racine` first),
 * optionally excluding a folder subtree (e.g. when moving a folder itself).
 */
export function flattenFolderTreeOptions(
  folders: MediaFolder[],
  excludeSubtreeId?: string,
): FolderTreeOption[] {
  const sorted = [...folders].sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }))
  const childrenByParent = new Map<string | null, MediaFolder[]>()
  for (const folder of sorted) {
    const parentKey = folder.parentId ?? null
    const list = childrenByParent.get(parentKey)
    if (list) list.push(folder)
    else childrenByParent.set(parentKey, [folder])
  }

  const options: FolderTreeOption[] = [{ id: null, name: 'Racine', label: 'Racine (hors dossier)', depth: 0 }]
  const visited = new Set<string>()

  function visit(parentId: string | null, depth: number, prefix: string[]) {
    const children = childrenByParent.get(parentId) ?? []
    for (const child of children) {
      if (visited.has(child.id)) continue
      if (excludeSubtreeId && isFolderOrDescendant(folders, child.id, excludeSubtreeId)) continue
      visited.add(child.id)
      const pathParts = [...prefix, child.name]
      options.push({
        id: child.id,
        name: child.name,
        label: pathParts.join(' › '),
        depth,
      })
      visit(child.id, depth + 1, pathParts)
    }
  }

  visit(null, 1, [])
  return options
}

export function countDirectFolderContents(
  folders: MediaFolder[],
  items: LibraryMedia[],
  folderId: string,
): { subfolderCount: number; itemCount: number } {
  let subfolderCount = 0
  let itemCount = 0
  for (const folder of folders) {
    if ((folder.parentId ?? null) === folderId) subfolderCount += 1
  }
  for (const item of items) {
    if ((item.folderId ?? null) === folderId) itemCount += 1
  }
  return { subfolderCount, itemCount }
}

function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr')
}

export function filterMediaBrowserView(
  items: LibraryMedia[],
  folders: MediaFolder[],
  options: {
    currentFolderId: string | null
    activeKind?: MediaKind | ''
    videoMp4Only?: boolean
    searchQuery: string
  },
): {
  isSearching: boolean
  visibleFolders: MediaFolder[]
  visibleItems: LibraryMedia[]
} {
  const query = normalizeSearch(options.searchQuery.trim())
  const isSearching = query.length > 0
  const sortedFolders = [...folders].sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }))

  const visibleFolders = isSearching
    ? sortedFolders.filter((folder) => normalizeSearch(buildFolderPathLabel(folders, folder.id)).includes(query))
    : sortedFolders.filter((folder) => (folder.parentId ?? null) === options.currentFolderId)

  const visibleItems = items.filter((item) => {
    if (options.activeKind && item.kind !== options.activeKind) return false
    if (options.videoMp4Only && !/\.mp4$/i.test(item.key)) return false
    const itemFolderId = item.folderId ?? null
    if (!isSearching) {
      return itemFolderId === options.currentFolderId
    }
    const folderLabel = itemFolderId ? buildFolderPathLabel(folders, itemFolderId) : 'Racine'
    return (
      normalizeSearch(item.name).includes(query)
      || normalizeSearch(item.key).includes(query)
      || normalizeSearch(folderLabel).includes(query)
    )
  })

  return { isSearching, visibleFolders, visibleItems }
}
