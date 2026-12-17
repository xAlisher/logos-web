import { z } from 'zod'

const RELEASES_URL =
  'https://api.github.com/repos/logos-co/logos-basecamp/releases/latest'
const RELEASE_ROOT = 'https://github.com/logos-co/logos-basecamp/releases/'
const DOWNLOAD_ROOT = `${RELEASE_ROOT}download/`
const FULL_VERSION =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\+[\da-zA-Z.-]+)?$/
const DOWNLOAD_ASSET_PREFIX = /^(?:LogosBasecamp-Desktop|logos-basecamp)-/
const MAC_ARM64_ARCHIVE = /-aarch64-unsigned\.app\.tar\.gz$/
const CHECKSUMS_ASSET = 'SHA256SUMS.txt'
const CHECKSUM_LINE = /^([\da-f]{64})\s+\*?(\S.*?)\s*$/i
const WHATS_NEW_HEADING = /^##\s+what['’]s new\s*$/i
const BOLD_LEAD_IN = /^\s*[-*]\s+\*\*(.+?)\*\*/
const WHATS_NEW_LIMIT = 3

const releaseSchema = z.object({
  tag_name: z.string(),
  draft: z.boolean(),
  prerelease: z.boolean(),
  published_at: z.string().datetime(),
  body: z.string().nullish(),
  assets: z.array(
    z.object({
      name: z.string(),
      browser_download_url: z.string().url(),
      state: z.string(),
      size: z.number().int().nonnegative(),
    })
  ),
})

const PLATFORM_ASSETS = {
  linuxArm64: /-aarch64\.AppImage$/,
  linuxX64: /-x86_64\.AppImage$/,
  macArm64: /-aarch64\.dmg$/,
  windowsX64: /-x86_64-(?:windows-)?setup\.exe$/,
} as const

export type BasecampDownloadKey = keyof typeof PLATFORM_ASSETS

export interface BasecampFiles {
  readonly linuxArm64: string
  readonly linuxX64: string
  readonly macArm64: string
  readonly windowsX64: string
}

export interface BasecampRelease {
  readonly tag: string
  readonly publishedAt: string
  readonly notesUrl: string
  /** Bold lead-ins of the first items under the notes' "What's new" heading. */
  readonly whatsNew: readonly string[]
  readonly checksumsUrl: string
  readonly downloads: BasecampFiles
}

export interface BasecampReleaseDownloads extends BasecampRelease {
  readonly sha256: BasecampFiles
}

export interface FetchBasecampReleaseOptions {
  readonly token?: string
  readonly fetcher?: typeof fetch
}

export function parseBasecampWhatsNew(body: string): string[] {
  const lines = body.split(/\r?\n/)
  const start = lines.findIndex((line) => WHATS_NEW_HEADING.test(line.trim()))
  if (start === -1) return []
  const end = lines.findIndex(
    (line, index) => index > start && /^#{1,2}\s/.test(line)
  )
  return lines
    .slice(start + 1, end === -1 ? undefined : end)
    .map((line) => BOLD_LEAD_IN.exec(line)?.[1]?.replace(/:$/, '').trim())
    .filter((item): item is string => Boolean(item))
    .slice(0, WHATS_NEW_LIMIT)
}

export function parseBasecampReleaseDownloads(
  payload: unknown
): BasecampRelease {
  const release = releaseSchema.parse(payload)
  if (
    release.draft ||
    release.prerelease ||
    !FULL_VERSION.test(release.tag_name)
  ) {
    throw new Error('Latest Basecamp release must be a published full version')
  }

  const releaseDownloadRoot = `${DOWNLOAD_ROOT}${encodeURIComponent(release.tag_name)}/`
  const uploadedAssets = release.assets.filter(
    (asset) => asset.state === 'uploaded' && asset.size > 0
  )
  const uploadedDownloads = uploadedAssets.filter((asset) =>
    DOWNLOAD_ASSET_PREFIX.test(asset.name)
  )

  function releaseAssetUrl(name: string, url: string, label: string): string {
    if (url !== `${releaseDownloadRoot}${encodeURIComponent(name)}`) {
      throw new Error(
        `Basecamp ${label} download does not belong to ${release.tag_name}`
      )
    }
    return url
  }

  function assetUrl(platform: BasecampDownloadKey): string {
    const platformDownloads = uploadedDownloads.filter((asset) =>
      PLATFORM_ASSETS[platform].test(asset.name)
    )
    const matches =
      platform === 'macArm64' && platformDownloads.length === 0
        ? uploadedDownloads.filter((asset) =>
            MAC_ARM64_ARCHIVE.test(asset.name)
          )
        : platformDownloads
    if (matches.length !== 1) {
      throw new Error(
        `Basecamp ${release.tag_name} must have exactly one ${platform} download; found ${matches.length}`
      )
    }
    const asset = matches[0]!
    return releaseAssetUrl(asset.name, asset.browser_download_url, platform)
  }

  const downloads = {
    linuxArm64: assetUrl('linuxArm64'),
    linuxX64: assetUrl('linuxX64'),
    macArm64: assetUrl('macArm64'),
    windowsX64: assetUrl('windowsX64'),
  }
  const checksums = uploadedAssets.find(
    (asset) => asset.name === CHECKSUMS_ASSET
  )
  if (!checksums) {
    throw new Error(
      `Basecamp ${release.tag_name} must publish ${CHECKSUMS_ASSET}`
    )
  }

  return {
    tag: release.tag_name,
    publishedAt: release.published_at,
    notesUrl: `${RELEASE_ROOT}tag/${encodeURIComponent(release.tag_name)}`,
    whatsNew: parseBasecampWhatsNew(release.body ?? ''),
    checksumsUrl: releaseAssetUrl(
      checksums.name,
      checksums.browser_download_url,
      CHECKSUMS_ASSET
    ),
    downloads,
  }
}

export function parseBasecampChecksums(
  text: string,
  downloads: BasecampFiles
): BasecampFiles {
  const sums = new Map<string, string[]>()
  for (const line of text.split(/\r?\n/)) {
    const match = CHECKSUM_LINE.exec(line)
    if (!match) continue
    const [, hash, name] = match
    sums.set(name!, [...(sums.get(name!) ?? []), hash!.toLowerCase()])
  }

  function sha256(platform: BasecampDownloadKey): string {
    const name = decodeURIComponent(downloads[platform].split('/').at(-1)!)
    const hashes = sums.get(name) ?? []
    if (hashes.length !== 1) {
      throw new Error(
        `${CHECKSUMS_ASSET} must list exactly one checksum for ${name}; found ${hashes.length}`
      )
    }
    return hashes[0]!
  }

  return {
    linuxArm64: sha256('linuxArm64'),
    linuxX64: sha256('linuxX64'),
    macArm64: sha256('macArm64'),
    windowsX64: sha256('windowsX64'),
  }
}

export async function fetchBasecampReleaseDownloads({
  token,
  fetcher = fetch,
}: FetchBasecampReleaseOptions = {}): Promise<BasecampReleaseDownloads> {
  // GitHub excludes drafts and prereleases here; parsing also rejects RC tags
  // whose release flags have been set incorrectly.
  const response = await fetcher(RELEASES_URL, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) {
    throw new Error(
      `Unable to fetch latest Basecamp release: HTTP ${response.status}`
    )
  }
  const release = parseBasecampReleaseDownloads(await response.json())

  // The checksums file is a public release asset; the API token stays on the
  // API request above.
  const checksums = await fetcher(release.checksumsUrl, {
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  })
  if (!checksums.ok) {
    throw new Error(
      `Unable to fetch Basecamp ${release.tag} ${CHECKSUMS_ASSET}: HTTP ${checksums.status}`
    )
  }
  return {
    ...release,
    sha256: parseBasecampChecksums(await checksums.text(), release.downloads),
  }
}
