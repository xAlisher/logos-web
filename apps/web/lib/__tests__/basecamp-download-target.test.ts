import { describe, expect, it } from 'vitest'

import { EXTERNAL_URLS } from '@/constants/routes'
import {
  BASECAMP_WHICH_MAC_HASH,
  basecampDownloadKeyForUrl,
  detectBasecampClient,
  resolveBasecampDownloadKey,
  resolveBasecampDownloadTarget,
} from '@/lib/basecamp-download-target'

describe('resolveBasecampDownloadTarget', () => {
  it('selects the x86_64 AppImage for x86_64 Linux', () => {
    expect(
      resolveBasecampDownloadTarget({
        platform: 'Linux x86_64',
        preferredPlatform: 'linux',
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64)',
      })
    ).toBe(EXTERNAL_URLS.basecampLinuxX64Download)
  })

  it('selects the ARM64 AppImage for ARM64 Linux', () => {
    expect(
      resolveBasecampDownloadTarget({
        architecture: 'arm',
        bitness: '64',
        platform: 'Linux',
        preferredPlatform: 'linux',
      })
    ).toBe(EXTERNAL_URLS.basecampLinuxArm64Download)
  })

  it('selects the Apple silicon archive when high-entropy data matches', () => {
    expect(
      resolveBasecampDownloadTarget({
        architecture: 'arm',
        bitness: '64',
        platform: 'macOS',
        preferredPlatform: 'macos',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      })
    ).toBe(EXTERNAL_URLS.basecampMacArm64Download)
  })

  it.each([
    {
      platform: 'MacIntel',
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    },
    {
      architecture: 'x86',
      bitness: '64',
      platform: 'macOS',
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    },
    {
      architecture: 'x86',
      bitness: '64',
      platform: 'Windows',
      preferredPlatform: 'macos',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    },
  ])(
    'asks which Mac it is when the browser reports no Arm chip: %j',
    (client) => {
      expect(resolveBasecampDownloadTarget(client)).toBe(
        `${EXTERNAL_URLS.basecampRelease}#${BASECAMP_WHICH_MAC_HASH}`
      )
    }
  )

  it('selects the Windows x86_64 installer', () => {
    expect(
      resolveBasecampDownloadTarget({
        architecture: 'x86',
        bitness: '64',
        platform: 'Windows',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      })
    ).toBe(EXTERNAL_URLS.basecampWindowsX64Download)
  })

  it('selects the Windows installer for the explicit Windows link', () => {
    expect(
      resolveBasecampDownloadTarget({
        architecture: 'arm',
        bitness: '64',
        platform: 'macOS',
        preferredPlatform: 'windows',
      })
    ).toBe(EXTERNAL_URLS.basecampWindowsX64Download)
  })

  it.each([
    { architecture: 'x86', bitness: '64' },
    { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
  ])('directs Windows blockchain users to WSL2 guidance: %j', (hardware) => {
    expect(
      resolveBasecampDownloadTarget({
        ...hardware,
        platform: 'Windows',
        purpose: 'blockchain',
      })
    ).toBe(EXTERNAL_URLS.basecampWindowsBlockchainGuide)
  })

  it.each([
    { architecture: 'arm', bitness: '64' },
    { architecture: 'x86', bitness: '32' },
    {},
  ])(
    'keeps the release fallback for unsupported Windows blockchain clients: %j',
    (hardware) => {
      expect(
        resolveBasecampDownloadTarget({
          ...hardware,
          platform: 'Windows',
          purpose: 'blockchain',
        })
      ).toBe(EXTERNAL_URLS.basecampRelease)
    }
  )

  it('keeps the direct Linux download for blockchain users', () => {
    expect(
      resolveBasecampDownloadTarget({
        platform: 'Linux x86_64',
        purpose: 'blockchain',
      })
    ).toBe(EXTERNAL_URLS.basecampLinuxX64Download)
  })

  it('uses the Apple silicon archive for blockchain users', () => {
    expect(
      resolveBasecampDownloadTarget({
        platform: 'macOS',
        architecture: 'arm',
        bitness: '64',
        purpose: 'blockchain',
      })
    ).toBe(EXTERNAL_URLS.basecampMacArm64Download)
  })

  it("gives a link for another OS that OS's usual file", () => {
    expect(
      resolveBasecampDownloadTarget({
        architecture: 'x86',
        bitness: '64',
        platform: 'Windows',
        preferredPlatform: 'linux',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      })
    ).toBe(EXTERNAL_URLS.basecampLinuxX64Download)
  })

  it('uses the release page when the platform or architecture is unknown', () => {
    expect(resolveBasecampDownloadTarget({})).toBe(
      EXTERNAL_URLS.basecampRelease
    )
  })
  it.each([
    { platform: 'Linux', architecture: 'arm', bitness: '32' },
    {
      platform: 'Windows',
      architecture: 'x86',
      bitness: '32',
      userAgent: 'Win64; x64',
    },
    { platform: 'Linux', architecture: 'arm' },
    { platform: 'Windows', architecture: 'arm', bitness: '64' },
    {
      platform: 'Linux',
      architecture: 'arm',
      bitness: '64',
      userAgent: 'Android',
    },
    { platform: 'MacIntel', userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0)' },
  ])(
    'uses the release page for unsupported or ambiguous clients: %j',
    (client) => {
      expect(resolveBasecampDownloadTarget(client)).toBe(
        EXTERNAL_URLS.basecampRelease
      )
    }
  )
})

describe('detectBasecampClient', () => {
  it('flags phones and tablets, including iPads that report a Mac', () => {
    expect(
      detectBasecampClient({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)',
      })
    ).toEqual({ platform: 'unknown', architecture: 'unknown', mobile: true })
    expect(
      detectBasecampClient({ platform: 'MacIntel', maxTouchPoints: 5 }).mobile
    ).toBe(true)
    expect(
      detectBasecampClient({ platform: 'Linux', mobile: true }).mobile
    ).toBe(true)
    expect(
      detectBasecampClient({ platform: 'MacIntel', maxTouchPoints: 0 })
    ).toEqual({ platform: 'macos', architecture: 'x86_64', mobile: false })
  })
})

describe('Basecamp download files', () => {
  it('matches a file only to the exact OS and architecture it was built for', () => {
    expect(resolveBasecampDownloadKey('linux', 'x86_64')).toBe('linuxX64')
    expect(resolveBasecampDownloadKey('linux', 'arm64')).toBe('linuxArm64')
    expect(resolveBasecampDownloadKey('macos', 'arm64')).toBe('macArm64')
    expect(resolveBasecampDownloadKey('windows', 'x86_64')).toBe('windowsX64')
    expect(resolveBasecampDownloadKey('macos', 'x86_64')).toBeNull()
    expect(resolveBasecampDownloadKey('windows', 'arm64')).toBeNull()
    expect(resolveBasecampDownloadKey('unknown', 'x86_64')).toBeNull()
  })

  it('knows which file a download link points at', () => {
    expect(
      basecampDownloadKeyForUrl(EXTERNAL_URLS.basecampLinuxArm64Download)
    ).toBe('linuxArm64')
    expect(
      basecampDownloadKeyForUrl(EXTERNAL_URLS.basecampWindowsX64Download)
    ).toBe('windowsX64')
    expect(basecampDownloadKeyForUrl(EXTERNAL_URLS.basecampRelease)).toBeNull()
  })
})
