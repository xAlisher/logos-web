'use client'

import { useEffect, useState } from 'react'

import {
  basecampDownloadKeyForUrl,
  detectBasecampClient,
  resolveBasecampDownloadTarget,
  type BasecampClient,
  type BasecampClientPlatform,
  type BasecampInstallationPurpose,
} from '@/lib/basecamp-download-target'
import {
  isBasecampInstallCta,
  resolveBasecampInstallCtaLinkProps,
  resolveBasecampInstallPreferredPlatform,
  type InstallCtaLike,
} from '@/lib/basecamp-release-links'

export interface BasecampInstallLinkProps {
  href: string
  target?: '_blank' | '_self'
  rel?: 'noopener noreferrer'
  /** Phones: the download dialog shows the desktop-only notice instead. */
  'data-basecamp-download'?: 'mobile'
}

interface UserAgentDataValues {
  architecture?: string
  bitness?: string
  platform?: string
}

interface UserAgentData {
  mobile?: boolean
  platform?: string
  getHighEntropyValues?: (
    hints: ReadonlyArray<'architecture' | 'bitness' | 'platform'>
  ) => Promise<UserAgentDataValues>
}

interface NavigatorWithUserAgentData extends Navigator {
  userAgentData?: UserAgentData
}

async function getHighEntropyValues(
  userAgentData: UserAgentData | undefined
): Promise<UserAgentDataValues> {
  if (!userAgentData?.getHighEntropyValues) {
    return { platform: userAgentData?.platform }
  }

  try {
    return await userAgentData.getHighEntropyValues([
      'architecture',
      'bitness',
      'platform',
    ])
  } catch {
    return { platform: userAgentData.platform }
  }
}

async function getClientPlatform(): Promise<BasecampClientPlatform> {
  const userAgentData = (navigator as NavigatorWithUserAgentData).userAgentData
  const values = await getHighEntropyValues(userAgentData)
  return {
    ...values,
    platform: values.platform ?? navigator.platform,
    userAgent: navigator.userAgent,
    mobile: userAgentData?.mobile,
    maxTouchPoints: navigator.maxTouchPoints,
  }
}

/** The visitor's OS and architecture, or `null` until the browser answers. */
export function useBasecampClient(): BasecampClient | null {
  const [client, setClient] = useState<BasecampClient | null>(null)

  useEffect(() => {
    let isCancelled = false
    void getClientPlatform().then((platform) => {
      if (!isCancelled) setClient(detectBasecampClient(platform))
    })
    return () => {
      isCancelled = true
    }
  }, [])

  return client
}

export function useBasecampInstallLink(
  cta: InstallCtaLike,
  purpose?: BasecampInstallationPurpose
): BasecampInstallLinkProps {
  const fallbackLinkProps = resolveBasecampInstallCtaLinkProps(cta)
  const [target, setTarget] = useState<string | null>(null)
  const [mobile, setMobile] = useState(false)

  useEffect(() => {
    // Install CTAs must retain platform detection even when content marks the
    // destination as external; the content URL is only the release fallback.
    if (!isBasecampInstallCta(cta)) return

    let isCancelled = false

    async function resolveDownload(): Promise<void> {
      const client = await getClientPlatform()
      const target = resolveBasecampDownloadTarget({
        ...client,
        preferredPlatform: resolveBasecampInstallPreferredPlatform(cta),
        purpose,
      })

      if (isCancelled) return
      setTarget(target)
      setMobile(detectBasecampClient(client).mobile)
    }

    void resolveDownload()

    return () => {
      isCancelled = true
    }
  }, [cta, purpose])

  if (target === null) return fallbackLinkProps
  if (mobile)
    return { ...fallbackLinkProps, 'data-basecamp-download': 'mobile' }
  // A release file downloads in place, and the download dialog opens over the page.
  if (basecampDownloadKeyForUrl(target))
    return { href: target, target: '_self' }
  return { ...fallbackLinkProps, href: target }
}
