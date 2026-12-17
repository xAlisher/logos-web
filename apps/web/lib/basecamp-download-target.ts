import type { BasecampDownloadKey } from '@repo/content/basecamp'

import { EXTERNAL_URLS } from '@/constants/routes'

export type { BasecampDownloadKey } from '@repo/content/basecamp'
export type BasecampPlatform = 'linux' | 'macos' | 'windows' | 'unknown'
export type BasecampDesktopPlatform = Exclude<BasecampPlatform, 'unknown'>
export type BasecampArchitecture = 'arm64' | 'x86_64' | 'unknown'
export type BasecampInstallationPurpose = 'blockchain'

export interface BasecampClientPlatform {
  readonly architecture?: string
  readonly bitness?: string
  readonly maxTouchPoints?: number
  readonly mobile?: boolean
  readonly platform?: string
  readonly preferredPlatform?: string | null
  readonly userAgent?: string
  readonly purpose?: BasecampInstallationPurpose
}

export interface BasecampClient {
  readonly platform: BasecampPlatform
  readonly architecture: BasecampArchitecture
  /** Phones and tablets: Basecamp has no build for them. */
  readonly mobile: boolean
}

/**
 * On phones an install link keeps its release-page fallback with this fragment
 * added, and the download dialog answers it with the desktop-only notice. A
 * fragment survives every link renderer (the nav overlay passes only hrefs).
 */
export const BASECAMP_DESKTOP_ONLY_HASH = 'basecamp-desktop-only'

/**
 * A Mac's install link when its chip is unknown: the download dialog asks
 * which Mac it is. Without the dialog, the link opens the release page.
 */
export const BASECAMP_WHICH_MAC_HASH = 'basecamp-which-mac'

/** The four release files. */
export const BASECAMP_DOWNLOAD_KEYS = [
  'linuxX64',
  'linuxArm64',
  'macArm64',
  'windowsX64',
] as const satisfies readonly BasecampDownloadKey[]

export const BASECAMP_DOWNLOAD_PLATFORM: Record<
  BasecampDownloadKey,
  BasecampDesktopPlatform
> = {
  linuxX64: 'linux',
  linuxArm64: 'linux',
  macArm64: 'macos',
  windowsX64: 'windows',
}

/** The file to offer for an OS when the visitor's architecture is unknown. */
const DEFAULT_DOWNLOAD: Record<BasecampDesktopPlatform, BasecampDownloadKey> = {
  linux: 'linuxX64',
  macos: 'macArm64',
  windows: 'windowsX64',
}

function detectPlatform({
  platform = '',
  userAgent = '',
}: BasecampClientPlatform): BasecampPlatform {
  const value = `${platform} ${userAgent}`.toLowerCase()

  if (/android|iphone|ipad|ipod/.test(value)) return 'unknown'
  if (/windows|win32|win64/.test(value)) return 'windows'
  if (/macintosh|mac os|macos|macintel/.test(value)) return 'macos'
  if (/linux|x11/.test(value)) return 'linux'

  return 'unknown'
}

function detectArchitecture({
  architecture = '',
  bitness = '',
  platform = '',
  userAgent = '',
}: BasecampClientPlatform): BasecampArchitecture {
  const highEntropyArchitecture = architecture.toLowerCase()

  if (bitness === '32') return 'unknown'

  if (
    /aarch64|arm64|armv8/.test(highEntropyArchitecture) ||
    (highEntropyArchitecture === 'arm' && bitness === '64')
  ) {
    return 'arm64'
  }

  if (
    /x86_64|x64|amd64/.test(highEntropyArchitecture) ||
    (/^x86$/.test(highEntropyArchitecture) && bitness === '64')
  ) {
    return 'x86_64'
  }

  const fallback = `${platform} ${userAgent}`.toLowerCase()

  if (/aarch64|arm64|armv8/.test(fallback)) return 'arm64'
  if (/x86_64|x64|amd64|win64|wow64|macintel/.test(fallback)) {
    return 'x86_64'
  }

  return 'unknown'
}

function detectMobile(client: BasecampClientPlatform): boolean {
  const value = `${client.platform ?? ''} ${client.userAgent ?? ''}`
  return (
    client.mobile === true ||
    /android|iphone|ipad|ipod/i.test(value) ||
    // iPadOS reports itself as a Mac; only the touch screen gives it away.
    (/macintosh|macintel/i.test(value) && (client.maxTouchPoints ?? 0) > 1)
  )
}

export function detectBasecampClient(
  client: BasecampClientPlatform
): BasecampClient {
  const mobile = detectMobile(client)
  return {
    platform: mobile ? 'unknown' : detectPlatform(client),
    architecture: detectArchitecture(client),
    mobile,
  }
}

/** The release file built for exactly this OS and architecture, if any. */
export function resolveBasecampDownloadKey(
  platform: BasecampPlatform,
  architecture: BasecampArchitecture
): BasecampDownloadKey | null {
  if (platform === 'linux' && architecture === 'x86_64') return 'linuxX64'
  if (platform === 'linux' && architecture === 'arm64') return 'linuxArm64'
  if (platform === 'macos' && architecture === 'arm64') return 'macArm64'
  if (platform === 'windows' && architecture === 'x86_64') return 'windowsX64'
  return null
}

const DOWNLOAD_URLS: Record<BasecampDownloadKey, string> = {
  linuxX64: EXTERNAL_URLS.basecampLinuxX64Download,
  linuxArm64: EXTERNAL_URLS.basecampLinuxArm64Download,
  macArm64: EXTERNAL_URLS.basecampMacArm64Download,
  windowsX64: EXTERNAL_URLS.basecampWindowsX64Download,
}

/** Which release file a link downloads, if it downloads one. */
export function basecampDownloadKeyForUrl(
  url: string
): BasecampDownloadKey | null {
  return (
    BASECAMP_DOWNLOAD_KEYS.find((key) => DOWNLOAD_URLS[key] === url) ?? null
  )
}

export function resolveBasecampDownloadTarget(
  client: BasecampClientPlatform
): string {
  const detected = detectBasecampClient(client)
  const preferredPlatform =
    client.preferredPlatform === 'linux' ||
    client.preferredPlatform === 'macos' ||
    client.preferredPlatform === 'windows'
      ? client.preferredPlatform
      : null
  const platform = preferredPlatform ?? detected.platform

  if (platform === 'unknown') return EXTERNAL_URLS.basecampRelease

  // A link for another OS can't know that machine's architecture.
  const otherMachine = platform !== detected.platform
  const architecture = otherMachine ? 'unknown' : detected.architecture

  // Blockchain modules require the Linux AppImage under WSL2, not the native installer.
  if (
    platform === 'windows' &&
    architecture === 'x86_64' &&
    client.purpose === 'blockchain'
  ) {
    return EXTERNAL_URLS.basecampWindowsBlockchainGuide
  }

  // The only macOS build is for Apple silicon, and Safari and Firefox report
  // every Mac as Intel: unless the browser reports an Arm chip, ask.
  if (platform === 'macos' && architecture !== 'arm64') {
    return `${EXTERNAL_URLS.basecampRelease}#${BASECAMP_WHICH_MAC_HASH}`
  }

  const key =
    resolveBasecampDownloadKey(platform, architecture) ??
    (otherMachine ? DEFAULT_DOWNLOAD[platform] : null)
  return key ? DOWNLOAD_URLS[key] : EXTERNAL_URLS.basecampRelease
}
