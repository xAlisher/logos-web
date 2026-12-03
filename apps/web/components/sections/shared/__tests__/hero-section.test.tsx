import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test, vi } from 'vitest'

vi.mock('motion/react', () => ({
  motion: new Proxy(
    {},
    {
      get:
        (_, tag: string) =>
        ({
          children,
          initial: _initial,
          animate: _animate,
          transition: _transition,
          ...props
        }: {
          children?: ReactNode
          initial?: unknown
          animate?: unknown
          transition?: unknown
        }) =>
          createElement(tag, props, children),
    }
  ),
  useScroll: () => ({ scrollYProgress: 0 }),
  useTransform: () => 1,
}))

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, string>) =>
    values ? `${key} ${JSON.stringify(values)}` : key,
}))

vi.mock('@/components/ui', () => ({
  Button: ({
    children,
    href,
    ...props
  }: {
    children: ReactNode
    href: string
  }) => createElement('a', { href, ...props }, children),
}))

import { EXTERNAL_URLS, ROUTES } from '@/constants/routes'
import basecampRelease from '@/lib/data/basecamp-release.snapshot.json' with { type: 'json' }

import HeroSectionView from '../hero-section'

const data = {
  componentType: 'hero' as const,
  key: 'buildTheParallel.atf',
  headline: 'Build the Parallel',
  bodySecondary: 'Supporting copy',
  ctas: [
    { label: 'Join', href: '#circles-map', variant: 'primary' as const },
    {
      label: 'Join the community',
      href: 'https://discord.com/invite/Ykv4eZyHUJ',
      variant: 'secondary' as const,
    },
  ],
}

describe('HeroSectionView', () => {
  test('renders CTA hrefs and stable analytics names', () => {
    const html = renderToStaticMarkup(
      createElement(HeroSectionView, {
        data,
        background: createElement('div'),
        ctaEventNames: ['Join an upcoming circle', 'Join the community'],
      })
    )

    expect(html).toContain('href="#circles-map"')
    expect(html).toContain('data-umami-event-name="Join an upcoming circle"')
    expect(html).toContain('href="https://discord.com/invite/Ykv4eZyHUJ"')
    expect(html).toContain('data-umami-event-name="Join the community"')
  })

  test('turns a Basecamp download CTA into the download for the visitor', () => {
    const html = renderToStaticMarkup(
      createElement(HeroSectionView, {
        data: {
          ...data,
          ctas: [
            {
              label: 'Download Basecamp',
              href: EXTERNAL_URLS.basecampRelease,
              variant: 'primary' as const,
            },
            {
              label: 'Learn more',
              href: ROUTES.basecamp,
              variant: 'secondary' as const,
            },
          ],
        },
        background: createElement('div'),
      })
    )

    // Before the browser reports its OS, the button opens the release page.
    expect(html).toContain(`href="${EXTERNAL_URLS.basecampRelease}"`)
    expect(html).toContain(`href="${ROUTES.basecamp}#get-started"`)
    expect(html).toContain('Download Basecamp')
    expect(html).toContain(`href="${ROUTES.basecamp}"`)
    expect(html).toContain(
      `{&quot;version&quot;:&quot;${basecampRelease.tag}&quot;}`
    )
    expect(html).toContain(`href="${basecampRelease.notesUrl}"`)
  })
})
