import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  fetchBasecampReleaseDownloads,
  parseBasecampChecksums,
  parseBasecampReleaseDownloads,
  parseBasecampWhatsNew,
} from '../releases'

const releaseNotes = [
  '## Download',
  '',
  '- **macOS** (Apple Silicon): unpack it first.',
  '',
  "## What's new",
  '',
  '- **App backends can run as core modules.** Each backend is its own process.',
  '- **Package Manager is built in.** It ships with Basecamp.',
  '- Plain items without a lead-in are skipped.',
  '- **Package trust.** Signed packages show who published them.',
  '- **Themes and a responsive layout.** Pick themes in Settings.',
  '',
  '## Known issues',
  '',
  "- **Packages aren't signed yet.** Expected for now.",
].join('\n')

function releaseWithAssets(tag: string, names: readonly string[]) {
  return {
    tag_name: tag,
    draft: false,
    prerelease: false,
    published_at: '2026-12-01T00:16:19Z',
    body: releaseNotes,
    assets: names.map((name) => ({
      name,
      browser_download_url: `https://github.com/logos-co/logos-basecamp/releases/download/${tag}/${name}`,
      state: 'uploaded',
      size: 1024,
    })),
  }
}

function releaseFixture(tag = '0.3.2', windowsSuffix = 'x86_64-setup.exe') {
  return releaseWithAssets(tag, [
    `LogosBasecamp-Desktop-v${tag}-f2fae6-aarch64.AppImage`,
    `LogosBasecamp-Desktop-v${tag}-f2fae6-x86_64.AppImage`,
    `LogosBasecamp-Desktop-v${tag}-f2fae6-aarch64.dmg`,
    `LogosBasecamp-Desktop-v${tag}-f2fae6-${windowsSuffix}`,
    'SHA256SUMS.txt',
  ])
}

const hashFor = (name: string) =>
  Array.from(name)
    .reduce((sum, char) => sum + char.charCodeAt(0), 0)
    .toString(16)
    .padStart(64, 'a')

function checksumsFor(release: ReturnType<typeof releaseWithAssets>): string {
  return release.assets
    .filter((asset) => asset.name !== 'SHA256SUMS.txt')
    .map((asset) => `${hashFor(asset.name)}  ${asset.name}`)
    .join('\n')
}

function releaseFetcher(
  release: ReturnType<typeof releaseWithAssets>,
  check: (input: unknown, init?: RequestInit) => void = () => {}
): typeof fetch {
  return async (input, init) => {
    check(input, init)
    return String(input).endsWith('/SHA256SUMS.txt')
      ? new Response(checksumsFor(release))
      : Response.json(release)
  }
}

const currentReleaseAssets = [
  'logos-basecamp-aarch64.AppImage',
  'logos-basecamp-x86_64.AppImage',
  'logos-basecamp-aarch64-unsigned.app.tar.gz',
  'logos-basecamp-0.4.0-x86_64-setup.exe',
  'SHA256SUMS.txt',
]

describe('Basecamp release downloads', () => {
  it('uses the actual asset URLs for all four platforms from one full release', () => {
    const release = releaseFixture()
    const result = parseBasecampReleaseDownloads(release)
    assert.equal(result.tag, '0.3.2')
    assert.deepEqual(
      Object.values(result.downloads),
      release.assets.slice(0, 4).map((asset) => asset.browser_download_url)
    )
  })

  it('uses the 0.4.0 download for each platform, including the macOS archive', () => {
    const release = releaseWithAssets('0.4.0', currentReleaseAssets)
    const [linuxArm64, linuxX64, macArm64, windowsX64, checksumsUrl] =
      release.assets.map((asset) => asset.browser_download_url)

    assert.deepEqual(parseBasecampReleaseDownloads(release), {
      tag: '0.4.0',
      publishedAt: '2026-12-01T00:16:19Z',
      notesUrl: 'https://github.com/logos-co/logos-basecamp/releases/tag/0.4.0',
      whatsNew: [
        'App backends can run as core modules.',
        'Package Manager is built in.',
        'Package trust.',
      ],
      checksumsUrl,
      downloads: { linuxArm64, linuxX64, macArm64, windowsX64 },
    })
  })

  it('prefers the macOS disk image if the release also includes the archive', () => {
    const release = releaseWithAssets('0.4.0', [
      ...currentReleaseAssets,
      'logos-basecamp-aarch64.dmg',
    ])
    assert.equal(
      parseBasecampReleaseDownloads(release).downloads.macArm64,
      release.assets.at(-1)?.browser_download_url
    )
  })

  it('accepts the previous Windows filename without constructing an installer URL', () => {
    const release = releaseFixture('0.3.1', 'x86_64-windows-setup.exe')
    assert.equal(
      parseBasecampReleaseDownloads(release).downloads.windowsX64,
      release.assets[3]!.browser_download_url
    )
  })

  for (const overrides of [
    { draft: true },
    { prerelease: true },
    { tag_name: '0.3.3-rc.1' },
    { tag_name: 'v0.3.3-beta.2' },
    { tag_name: 'pre-release-f2fae63-1239' },
  ]) {
    it(`rejects non-full releases even if GitHub's flags are wrong: ${JSON.stringify(overrides)}`, () => {
      assert.throws(
        () =>
          parseBasecampReleaseDownloads({ ...releaseFixture(), ...overrides }),
        /published full version/
      )
    })
  }

  it('rejects an incomplete release rather than mixing old and new platform URLs', () => {
    const release = releaseFixture()
    assert.throws(
      () =>
        parseBasecampReleaseDownloads({
          ...release,
          assets: release.assets.slice(0, 3),
        }),
      /windowsX64.*found 0/
    )
  })

  it('rejects ambiguous platform assets', () => {
    const release = releaseFixture()
    assert.throws(
      () =>
        parseBasecampReleaseDownloads({
          ...release,
          assets: [...release.assets, release.assets[0]],
        }),
      /linuxArm64.*found 2/
    )
  })

  it('rejects unfinished and empty downloads', () => {
    const release = releaseFixture()
    for (const overrides of [{ state: 'starter' }, { size: 0 }]) {
      assert.throws(
        () =>
          parseBasecampReleaseDownloads({
            ...release,
            assets: release.assets.map((asset, index) =>
              index === 0 ? { ...asset, ...overrides } : asset
            ),
          }),
        /linuxArm64.*found 0/
      )
    }
  })

  it('rejects URLs from another release or host', () => {
    const release = releaseFixture()
    for (const url of [
      release.assets[0]!.browser_download_url.replace('/0.3.2/', '/0.3.1/'),
      'https://example.com/installer',
    ]) {
      assert.throws(
        () =>
          parseBasecampReleaseDownloads({
            ...release,
            assets: release.assets.map((asset, index) =>
              index === 0 ? { ...asset, browser_download_url: url } : asset
            ),
          }),
        /does not belong/
      )
    }
  })

  it('rejects malformed API responses', () => {
    assert.throws(() =>
      parseBasecampReleaseDownloads({ message: 'API rate limit exceeded' })
    )
  })

  it('queries latest without caching and can authenticate only the build request', async () => {
    const requests: string[] = []
    const fetcher = releaseFetcher(releaseFixture(), (input, init) => {
      requests.push(String(input))
      assert.equal(init?.cache, 'no-store')
      assert.ok(init?.signal)
      assert.equal(
        new Headers(init?.headers).get('Authorization'),
        String(input).startsWith('https://api.github.com/')
          ? 'Bearer test-token'
          : null
      )
    })
    const result = await fetchBasecampReleaseDownloads({
      token: 'test-token',
      fetcher,
    })
    assert.deepEqual(requests, [
      'https://api.github.com/repos/logos-co/logos-basecamp/releases/latest',
      'https://github.com/logos-co/logos-basecamp/releases/download/0.3.2/SHA256SUMS.txt',
    ])
    assert.equal(result.tag, '0.3.2')
    assert.ok(!JSON.stringify(result).includes('test-token'))
  })

  it('supports unauthenticated public release queries', async () => {
    const fetcher = releaseFetcher(releaseFixture(), (_input, init) => {
      assert.equal(new Headers(init?.headers).get('Authorization'), null)
    })
    assert.equal(
      (await fetchBasecampReleaseDownloads({ fetcher })).tag,
      '0.3.2'
    )
  })

  it('fails on HTTP and network errors instead of reusing a previous release', async () => {
    const forbidden: typeof fetch = async () =>
      new Response(null, { status: 403 })
    await assert.rejects(
      fetchBasecampReleaseDownloads({ fetcher: forbidden }),
      /HTTP 403/
    )
    const unavailable: typeof fetch = async () => {
      throw new Error('network unavailable')
    }
    await assert.rejects(
      fetchBasecampReleaseDownloads({ fetcher: unavailable }),
      /network unavailable/
    )
  })

  it("keeps only the bold lead-ins of the first three What's new items", () => {
    assert.deepEqual(parseBasecampWhatsNew(releaseNotes), [
      'App backends can run as core modules.',
      'Package Manager is built in.',
      'Package trust.',
    ])
    assert.deepEqual(
      parseBasecampWhatsNew('## What’s new\r\n\r\n- **Fixes:** a crash\r\n'),
      ['Fixes']
    )
    assert.deepEqual(parseBasecampWhatsNew('## Download\n\n- **Linux**'), [])
  })

  it('rejects a release without SHA256SUMS.txt', () => {
    const release = releaseFixture()
    assert.throws(
      () =>
        parseBasecampReleaseDownloads({
          ...release,
          assets: release.assets.filter(
            (asset) => asset.name !== 'SHA256SUMS.txt'
          ),
        }),
      /must publish SHA256SUMS\.txt/
    )
  })

  it('reads one SHA-256 per download from SHA256SUMS.txt', () => {
    const release = releaseWithAssets('0.4.0', currentReleaseAssets)
    const { downloads } = parseBasecampReleaseDownloads(release)
    assert.deepEqual(
      parseBasecampChecksums(
        `${checksumsFor(release).replace(/^\w+/gm, (hash) => hash.toUpperCase())}\nnot a checksum line\n`,
        downloads
      ),
      {
        linuxArm64: hashFor('logos-basecamp-aarch64.AppImage'),
        linuxX64: hashFor('logos-basecamp-x86_64.AppImage'),
        macArm64: hashFor('logos-basecamp-aarch64-unsigned.app.tar.gz'),
        windowsX64: hashFor('logos-basecamp-0.4.0-x86_64-setup.exe'),
      }
    )
  })

  it('rejects SHA256SUMS.txt that misses or repeats a download', () => {
    const release = releaseWithAssets('0.4.0', currentReleaseAssets)
    const { downloads } = parseBasecampReleaseDownloads(release)
    const [first, ...rest] = checksumsFor(release).split('\n')
    assert.throws(
      () => parseBasecampChecksums(rest.join('\n'), downloads),
      /logos-basecamp-aarch64\.AppImage; found 0/
    )
    assert.throws(
      () =>
        parseBasecampChecksums(
          [first, first!.replace(/^./, '0'), ...rest].join('\n'),
          downloads
        ),
      /logos-basecamp-aarch64\.AppImage; found 2/
    )
  })

  it('returns the checksums with the downloads and fails when they cannot be fetched', async () => {
    const release = releaseWithAssets('0.4.0', currentReleaseAssets)
    const result = await fetchBasecampReleaseDownloads({
      fetcher: releaseFetcher(release),
    })
    assert.equal(
      result.sha256.linuxX64,
      hashFor('logos-basecamp-x86_64.AppImage')
    )

    const missingChecksums: typeof fetch = async (input) =>
      String(input).endsWith('/SHA256SUMS.txt')
        ? new Response(null, { status: 404 })
        : Response.json(release)
    await assert.rejects(
      fetchBasecampReleaseDownloads({ fetcher: missingChecksums }),
      /SHA256SUMS\.txt: HTTP 404/
    )
  })
})
