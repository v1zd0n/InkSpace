import { announce } from '@ssb/a11y';
import { Copy, Share2 } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { qrMatrix, qrPath, quietZone } from '../utils/qr';

/**
 * The address of a published site to take along: a QR code to open it on a phone (a picture with
 * the address as its name; the address is written beside it too), "Копирай връзката" and, where
 * the browser can, "Сподели" (the system's share sheet).
 */
export function ShareSite({ url, name }: { url: string; name: string }) {
  const { t } = useTranslation();
  const matrix = useMemo(() => qrMatrix(url), [url]);
  const side = matrix.length + quietZone * 2;
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copy = () => {
    void navigator.clipboard?.writeText(url).then(
      () => announce(t('share.copied')),
      () => announce(t('share.copyFailed')),
    );
  };

  const share = () => {
    void navigator.share({ title: name, text: t('share.text', { name }), url }).catch(() => {
      // Closed without sharing: nothing to say.
    });
  };

  return (
    <div className="share-site">
      <svg
        className="share-site__qr"
        role="img"
        aria-label={t('share.qr', { url })}
        viewBox={`0 0 ${side} ${side}`}
        shapeRendering="crispEdges"
      >
        <rect width={side} height={side} fill="#ffffff" />
        <path d={qrPath(matrix)} fill="#000000" />
      </svg>
      <div className="share-site__side">
        <p className="share-site__hint">{t('share.hint')}</p>
        <div className="share-site__actions">
          <button type="button" className="button button--small" onClick={copy}>
            <Copy className="icon" aria-hidden="true" />
            {t('share.copy')}
          </button>
          {canShare && (
            <button type="button" className="button button--small" onClick={share}>
              <Share2 className="icon" aria-hidden="true" />
              {t('share.share')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
