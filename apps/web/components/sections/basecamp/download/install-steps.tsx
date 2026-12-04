'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState, type ReactNode } from 'react'

import {
  BASECAMP_BUILDS_UNSIGNED,
  BASECAMP_INSTALL_SCRIPT_URL,
} from '@/constants/basecamp-download'
import { EXTERNAL_URLS } from '@/constants/routes'
import {
  BASECAMP_DOWNLOAD_PLATFORM,
  type BasecampDownloadKey,
} from '@/lib/basecamp-download-target'

import { Command } from './command'
import { openVerify } from './file-details'

const MAC_APP = 'LogosBasecamp.app'
const LINK = 'cursor-pointer underline underline-offset-2'

function Steps({ children }: { children: ReactNode }) {
  return (
    <ol className="flex list-decimal flex-col gap-4 pl-5 text-body-sans marker:font-mono marker:text-[13px]">
      {children}
    </ol>
  )
}

function Step({ children }: { children: ReactNode }) {
  return (
    <li className="pl-1">
      <div className="flex flex-col gap-3">{children}</div>
    </li>
  )
}

// "SHA-256" in a step's text: opens the verify section below the steps.
const verifyLink = (chunks: ReactNode) => (
  <button
    type="button"
    onClick={openVerify}
    className="inline cursor-pointer underline underline-offset-2"
  >
    {chunks}
  </button>
)

function Note({ children }: { children: ReactNode }) {
  return <p className="text-mono-s text-brand-dark-green/70">{children}</p>
}

function LinuxSteps({ fileName }: { fileName: string }) {
  const t = useTranslations('basecampDownload.steps.linux')
  const app = `~/Applications/${fileName}`
  // A path is resolved against this site's origin, which is known only in the
  // browser.
  const [script, setScript] = useState(BASECAMP_INSTALL_SCRIPT_URL)
  useEffect(() => {
    setScript(new URL(BASECAMP_INSTALL_SCRIPT_URL, window.location.origin).href)
  }, [])

  return (
    <>
      <div className="flex flex-col gap-4">
        <h3 className="text-h4-sans">{t('appHeading')}</h3>
        <p className="text-body-sans">{t('appIntro')}</p>
        <Command value="mkdir -p ~/Applications" />
        <Command
          value={`mv ~/Downloads/${fileName} ~/Applications/ && chmod +x ${app}`}
        />
        <Command value={`setsid -f ${app} > /dev/null 2>&1`} />
        <p className="text-body-sans">{t('appNext')}</p>
        <Note>{t('requirements')}</Note>
      </div>
      <div className="flex flex-col gap-4">
        <h3 className="text-h4-sans">{t('scriptHeading')}</h3>
        <p className="text-body-sans">{t('scriptIntro')}</p>
        <Command value={`wget -qO- ${script} | sh`} />
        <p className="text-body-sans">{t('scriptCurl')}</p>
        <Command value={`curl -fsSL ${script} | sh`} />
        <a href={script} className={`text-body-sans ${LINK}`}>
          {t('viewScript')}
        </a>
      </div>
    </>
  )
}

function MacSteps() {
  const t = useTranslations('basecampDownload.steps.macos')

  return (
    <>
      <Note>{t('chip')}</Note>
      <Steps>
        <Step>{t('unpack')}</Step>
        {BASECAMP_BUILDS_UNSIGNED ? (
          <Step>
            {t('terminal')}
            <Command value="cd /Applications" />
            <Command
              value={`chmod -R u+w ${MAC_APP} && xattr -cr ${MAC_APP} && open ${MAC_APP}`}
            />
            <Note>{t.rich('unsignedWhy', { verify: verifyLink })}</Note>
          </Step>
        ) : (
          <Step>{t('open')}</Step>
        )}
        <Step>{t('next')}</Step>
      </Steps>
    </>
  )
}

function WindowsSteps() {
  const t = useTranslations('basecampDownload.steps.windows')

  return (
    <>
      <Steps>
        <Step>{t('run')}</Step>
        {BASECAMP_BUILDS_UNSIGNED ? (
          <Step>
            {/* One element, so the link stays inside the sentence. */}
            <p>{t.rich('smartScreen', { verify: verifyLink })}</p>
          </Step>
        ) : null}
        <Step>{t('next')}</Step>
      </Steps>
      <p className="text-body-sans">
        {t.rich('wsl', {
          guide: (chunks) => (
            <a
              href={EXTERNAL_URLS.basecampWindowsBlockchainGuide}
              target="_blank"
              rel="noopener noreferrer"
              className={LINK}
            >
              {chunks}
            </a>
          ),
        })}
      </p>
    </>
  )
}

export function InstallSteps({
  selected,
  fileName,
}: {
  selected: BasecampDownloadKey
  fileName: string
}) {
  const t = useTranslations('basecampDownload.steps')
  const platform = BASECAMP_DOWNLOAD_PLATFORM[selected]

  return (
    <section className="flex flex-col gap-6">
      <h2 className="text-h3-sans">{t('heading')}</h2>
      {platform === 'linux' ? (
        <LinuxSteps fileName={fileName} />
      ) : platform === 'macos' ? (
        <MacSteps />
      ) : (
        <WindowsSteps />
      )}
    </section>
  )
}
