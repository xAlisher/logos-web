'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { Button } from '@/components/ui'
import { EXTERNAL_URLS } from '@/constants/routes'

const CHOICE = 'min-h-11 cursor-pointer'

/**
 * Safari and Firefox report every Mac as Intel, so the dialog asks. Apple
 * silicon downloads the build in place, and the dialog moves on to its steps.
 */
export function WhichMac({ titleId }: { titleId: string }) {
  const t = useTranslations('basecampDownload.whichMac')
  const [intel, setIntel] = useState(false)

  return (
    <>
      <h2
        id={titleId}
        className="font-display text-[32px] leading-[1.05] tracking-[-0.9px] text-balance md:text-[40px] md:tracking-[-1.2px]"
      >
        {t('heading')}
      </h2>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            href={EXTERNAL_URLS.basecampMacArm64Download}
            target="_self"
            icon={false}
            className={CHOICE}
            data-umami-event-name="Basecamp Mac picker - Apple silicon"
          >
            {t('appleSilicon')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            icon={false}
            aria-pressed={intel}
            onClick={() => setIntel(true)}
            className={CHOICE}
            data-umami-event-name="Basecamp Mac picker - Intel"
          >
            {t('intel')}
          </Button>
        </div>
        <div aria-live="polite">
          {intel ? (
            <p className="text-body-sans">
              {t('intelBody')}{' '}
              <a
                href={EXTERNAL_URLS.basecampRelease}
                target="_blank"
                rel="noopener noreferrer"
                className="cursor-pointer whitespace-nowrap underline underline-offset-2"
                data-umami-event-name="Basecamp Mac picker - View all versions"
              >
                {t('allVersions')}
              </a>
            </p>
          ) : null}
        </div>
      </div>
      <p className="text-mono-s text-brand-dark-green/70">{t('help')}</p>
    </>
  )
}
