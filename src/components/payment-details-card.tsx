'use client'

import { Button } from '@/components/ui/button'
import { copyText } from '@/lib/copy-text'
import {
  isSafePayLink,
  maskAccountNumber,
  PaymentDetails,
} from '@/lib/payment-account'
import { Check, Copy, ExternalLink, Eye } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

/**
 * Where to send the money: the bank account (masked until asked, copied as
 * digits only, which every banking app accepts) and/or a payment link.
 */
export function PaymentDetailsCard({
  details,
  label,
}: {
  details: PaymentDetails
  label: string
}) {
  const t = useTranslations('PaymentAccount')
  const [shown, setShown] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timeout = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timeout)
  }, [copied])

  const link =
    details.payLink && isSafePayLink(details.payLink) ? details.payLink : null

  return (
    <div
      className="rounded-lg border p-3 flex flex-col gap-2"
      data-testid="payment-details"
    >
      <span className="text-xs text-muted-foreground">{label}</span>
      {details.accountNumber && (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-medium tabular-nums break-all">
              {details.bankName}{' '}
              <span data-testid="payment-account-number">
                {shown
                  ? details.accountNumber
                  : maskAccountNumber(details.accountNumber)}
              </span>
            </div>
            {details.accountHolder && (
              <div className="text-xs text-muted-foreground">
                {t('holderLine', { name: details.accountHolder })}
              </div>
            )}
          </div>
          <div className="flex gap-1 flex-shrink-0">
            {!shown && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                title={t('show')}
                aria-label={t('show')}
                onClick={() => setShown(true)}
              >
                <Eye className="w-4 h-4" />
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              data-testid="copy-account"
              onClick={async () => {
                const ok = await copyText(
                  details.accountNumber!.replace(/\D/g, ''),
                )
                setCopied(ok)
                setCopyFailed(!ok)
                if (!ok) setShown(true)
              }}
            >
              {copied ? (
                <Check className="w-4 h-4 mr-1" />
              ) : (
                <Copy className="w-4 h-4 mr-1" />
              )}
              {copied ? t('copied') : t('copy')}
            </Button>
          </div>
        </div>
      )}
      {copyFailed && (
        <p className="text-xs text-muted-foreground" role="status">
          {t('copyFailed')}
        </p>
      )}
      {link && (
        <Button type="button" variant="outline" size="sm" asChild>
          <a href={link} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="w-4 h-4 mr-1.5" />
            {t('openLink')}
          </a>
        </Button>
      )}
    </div>
  )
}
