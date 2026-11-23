import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { uploadMedia } from '../../api/blog';
import { apiUrl, toApiError } from '../../api/client';
import { dataUrlBlob, paintOne } from '../../editor/assistant/siteArt';
import { useProjectData } from '../../projects/loaders';
import { Panel, PanelPart } from '../parts';

const euCountries =
  'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ');
const currencies = ['eur', 'dkk', 'sek', 'pln', 'czk', 'huf', 'ron'];
interface Settings {
  country: string;
  currency: string;
  shipping: Record<string, number>;
  terms: string;
  enabled: boolean;
  accountId?: string | null;
}
interface Product {
  id: string;
  name: string;
  description: string;
  collection: string;
  variant: string;
  taxCode: string;
  image: string;
  price: number;
  stock: number | null;
  digital: boolean;
  active: boolean;
  fileName?: string;
}
interface Order {
  id: string;
  email: string | null;
  total: number;
  refunded: number;
  currency: string;
  status: 'pending' | 'paid' | 'expired' | 'refunded' | 'disputed';
  address: { name?: string; address?: Record<string, string | null> } | null;
  tracking: string | null;
  withdrawalAt: string | null;
  withdrawalNote: string | null;
  carrier: string | null;
  lines: { name: string; quantity: number; fileName?: string | null }[];
}
interface Store {
  configured: boolean;
  shop?: Settings;
  storefront: string | null;
  products: Product[];
  orders: Order[];
}

const emptySettings: Settings = {
  country: 'BG',
  currency: 'eur',
  shipping: {},
  terms: '',
  enabled: false,
};
const formText = (data: FormData, key: string) => String(data.get(key) ?? '').trim();

async function request<T>(projectId: string, suffix = '', method = 'GET', body?: unknown) {
  const multipart = body instanceof FormData;
  const response = await fetch(apiUrl(`/projects/${projectId}/shop${suffix}`), {
    method,
    credentials: 'include',
    ...(body === undefined
      ? {}
      : {
          headers: multipart ? {} : { 'content-type': 'application/json' },
          body: multipart ? body : JSON.stringify(body),
        }),
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) throw toApiError(response, data);
  return data as T;
}

function Field({ children, label }: { children: ReactNode; label: string }) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      {children}
    </label>
  );
}

function useLocale() {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'bg';
  const price = (amount: number, currency: string) => {
    const formatter = new Intl.NumberFormat(language, { style: 'currency', currency });
    return formatter.format(
      amount / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2),
    );
  };
  return { language, t, price };
}

function ProductForm({
  product,
  projectId,
  changed,
}: {
  product?: Product;
  projectId: string;
  changed(): void;
}) {
  const { t } = useLocale();
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState(false);
  const [pendingId, setPendingId] = useState<string>();
  const [reference, setReference] = useState<File>();
  const [original, setOriginal] = useState('');
  const [scene, setScene] = useState('');
  const [approved, setApproved] = useState(false);
  const [painting, setPainting] = useState(false);
  const [sceneProblem, setSceneProblem] = useState(false);
  const job = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      if (original) URL.revokeObjectURL(original);
    },
    [original],
  );
  useEffect(() => () => job.current?.abort(), []);

  const showScene = async () => {
    if (!reference || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setPainting(true);
    setSceneProblem(false);
    try {
      const bitmap = await createImageBitmap(reference);
      const ratio = Math.min(1, 768 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const context = canvas.getContext('2d');
      if (!context) {
        bitmap.close();
        throw new Error('Image unavailable');
      }
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const result = await paintOne(
        projectId,
        {
          slot: 'scene',
          page: 0,
          blockId: 'product',
          prop: 'image',
          kind: 'scene',
          kit: 'flat',
          reference: canvas.toDataURL('image/webp', 0.86),
          subject:
            `A polished product campaign scene with a restrained studio backdrop. Keep the product shown in the reference accurate in shape, materials, markings and colors. ${product?.name ?? ''}`.slice(
              0,
              800,
            ),
          palette: '',
        },
        controller.signal,
        () => {},
      );
      if (!controller.signal.aborted) setScene(result.image.dataUrl);
    } catch {
      if (!controller.signal.aborted) setSceneProblem(true);
    } finally {
      if (job.current === controller) {
        job.current = null;
        setPainting(false);
      }
    }
  };

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const picture = data.get('image');
    const file = data.get('file');
    const hasFile = file instanceof File && file.size > 0;
    const creating = !product && !pendingId;
    setWorking(true);
    setProblem(false);
    try {
      const original =
        picture instanceof File && picture.size > 0
          ? (await uploadMedia(projectId, picture, picture.name)).url
          : (product?.image ?? '');
      const image =
        approved && scene
          ? (await uploadMedia(projectId, await dataUrlBlob(scene), 'product-scene.webp')).url
          : original;
      const input = {
        name: formText(data, 'name'),
        description: formText(data, 'description'),
        collection: formText(data, 'collection'),
        variant: formText(data, 'variant'),
        taxCode: formText(data, 'taxCode'),
        image,
        price: Number(formText(data, 'price')),
        stock: hasFile || product?.digital ? null : Number(formText(data, 'stock')),
        active: data.get('active') === 'on' && !hasFile,
      };
      let id = product?.id ?? pendingId;
      if (!id) {
        id = (await request<{ id: string }>(projectId, '/products', 'POST', input)).id;
        setPendingId(id);
      } else {
        await request(projectId, `/products/${id}`, 'PUT', input);
      }
      if (hasFile) {
        const upload = new FormData();
        upload.set('file', file);
        await request(projectId, `/products/${id}/file`, 'POST', upload);
        if (data.get('active') === 'on') {
          await request(projectId, `/products/${id}`, 'PUT', { ...input, active: true });
        }
      }
      setPendingId(undefined);
      if (creating) form.reset();
      setReference(undefined);
      setOriginal('');
      setScene('');
      setApproved(false);
      changed();
    } catch {
      setProblem(true);
    } finally {
      setWorking(false);
    }
  }
  return (
    <form onSubmit={(event) => void save(event)} className="form-stack">
      <Field label={t('shop.productName')}>
        <input
          name="name"
          className="field__input"
          required
          maxLength={160}
          defaultValue={product?.name}
        />
      </Field>
      <Field label={t('shop.description')}>
        <textarea
          name="description"
          className="field__input"
          maxLength={3000}
          defaultValue={product?.description}
        />
      </Field>
      <Field label={t('shop.categoryOrCollection')}>
        <input
          name="collection"
          className="field__input"
          maxLength={80}
          defaultValue={product?.collection}
        />
      </Field>
      <Field label={t('shop.variantSizeColourOrFormat')}>
        <input
          name="variant"
          className="field__input"
          maxLength={80}
          defaultValue={product?.variant}
        />
      </Field>
      <Field label={t('shop.stripeTaxProductCode')}>
        <input
          name="taxCode"
          className="field__input"
          required
          pattern="txcd_[0-9]{8}"
          defaultValue={product?.taxCode}
        />
      </Field>
      <Field label={t('shop.priceInMinorUnitsForExample')}>
        <input
          name="price"
          className="field__input"
          type="number"
          min={1}
          max={1000000}
          required
          defaultValue={product?.price}
        />
      </Field>
      {!product?.digital && (
        <Field label={t('shop.unitsInStock')}>
          <input
            name="stock"
            className="field__input"
            type="number"
            min={0}
            max={1000000}
            defaultValue={product?.stock ?? 0}
          />
        </Field>
      )}
      <Field label={t('shop.productPhotograph')}>
        <input
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={painting}
          onChange={(event) => {
            const file = event.target.files?.[0];
            setReference(file);
            setOriginal(file ? URL.createObjectURL(file) : '');
            setScene('');
            setApproved(false);
            setSceneProblem(false);
          }}
        />
      </Field>
      {reference && !scene && (
        <button
          type="button"
          className="button"
          disabled={painting}
          onClick={() => void showScene()}
        >
          {painting ? t('shop.creatingScene') : t('shop.createAnAiSceneWithThis')}
        </button>
      )}
      {sceneProblem && <p role="status">{t('shop.theSceneWasNotGeneratedSave')}</p>}
      {scene && (
        <>
          <div className="choice-grid choice-grid--two">
            <figure>
              <img src={original} alt={t('shop.originalPhotograph')} />
            </figure>
            <figure>
              <img src={scene} alt={t('shop.generatedScene')} />
            </figure>
          </div>
          <label>
            <input
              type="checkbox"
              checked={approved}
              onChange={(event) => setApproved(event.target.checked)}
            />{' '}
            {t('shop.useTheSceneInTheCatalogue')}
          </label>
        </>
      )}
      <Field label={t('shop.digitalPurchaseFileOptional')}>
        <input name="file" type="file" />
      </Field>
      {product?.fileName && <p>{product.fileName}</p>}
      <label>
        <input name="active" type="checkbox" defaultChecked={product?.active ?? true} />{' '}
        {t('shop.visibleInStore')}
      </label>
      <button className="button button--primary" disabled={working || painting}>
        {product ? t('shop.saveProduct') : t('shop.addProduct')}
      </button>
      {problem && <p role="alert">{t('shop.theProductCouldNotBeSaved')}</p>}
    </form>
  );
}

function StoreSettings({
  settings,
  configured,
  projectId,
  changed,
}: {
  settings: Settings;
  configured: boolean;
  projectId: string;
  changed(): void;
}) {
  const { language, t } = useLocale();
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const countries = new Intl.DisplayNames([language], { type: 'region' });
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const shipping = Object.fromEntries(
      euCountries.flatMap((country) => {
        const price = formText(data, country);
        return price ? [[country, Number(price)]] : [];
      }),
    );
    setWorking(true);
    setMessage('');
    try {
      await request(projectId, '', 'PUT', {
        country: formText(data, 'country') || settings.country,
        currency: formText(data, 'currency'),
        terms: formText(data, 'terms'),
        enabled: data.get('enabled') === 'on',
        shipping,
      });
      setMessage(t('shop.settingsSaved'));
      changed();
    } catch {
      setMessage(t('shop.couldNotSaveCheckTheSettings'));
    } finally {
      setWorking(false);
    }
  };
  const connect = async () => {
    setWorking(true);
    setMessage('');
    try {
      const { url } = await request<{ url: string }>(projectId, '/connect', 'POST');
      window.location.assign(url);
    } catch {
      setMessage(t('shop.couldNotOpenStripeSaveThe'));
      setWorking(false);
    }
  };
  return (
    <form className="form-stack" onSubmit={(event) => void submit(event)}>
      <Field label={t('shop.merchantCountry')}>
        <select
          name="country"
          className="field__input"
          defaultValue={settings.country}
          disabled={Boolean(settings.accountId)}
        >
          {euCountries.map((country) => (
            <option key={country} value={country}>
              {countries.of(country)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('shop.currency')}>
        <select name="currency" className="field__input" defaultValue={settings.currency}>
          {currencies.map((currency) => (
            <option key={currency} value={currency}>
              {currency.toUpperCase()}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('shop.merchantDetailsDeliveryAndReturnTerms')}>
        <textarea
          name="terms"
          className="field__input"
          rows={6}
          maxLength={8000}
          defaultValue={settings.terms}
        />
      </Field>
      <details>
        <summary>{t('shop.shippingRatesByCountry')}</summary>
        <p>{t('shop.enterMinorCurrencyUnitsLeaveA')}</p>
        <div className="choice-grid">
          {euCountries.map((country) => (
            <Field key={country} label={countries.of(country) ?? country}>
              <input
                className="field__input"
                name={country}
                type="number"
                min={0}
                max={1000000}
                defaultValue={settings.shipping[country]}
              />
            </Field>
          ))}
        </div>
      </details>
      <label>
        <input
          name="enabled"
          type="checkbox"
          disabled={!configured || !settings.accountId}
          defaultChecked={settings.enabled}
        />{' '}
        {t('shop.enableSales')}
      </label>
      <div className="button-group">
        <button className="button button--primary" disabled={working}>
          {t('shop.saveSettings')}
        </button>
        <button
          className="button"
          type="button"
          disabled={working || !configured}
          onClick={() => void connect()}
        >
          {t('shop.setUpStripe')}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </form>
  );
}

function OrderDetails({
  order,
  projectId,
  changed,
}: {
  order: Order;
  projectId: string;
  changed(): void;
}) {
  const { t, price } = useLocale();
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const [refundKey, setRefundKey] = useState(() => crypto.randomUUID());
  const submit = async (event: FormEvent<HTMLFormElement>, action: 'ship' | 'refund') => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = formText(form, 'amount');
    setWorking(true);
    setMessage('');
    try {
      await request(
        projectId,
        `/orders/${order.id}/${action}`,
        'POST',
        action === 'ship'
          ? { carrier: formText(form, 'carrier'), tracking: formText(form, 'tracking') }
          : { key: refundKey, ...(amount ? { amount: Number(amount) } : {}) },
      );
      if (action === 'refund') setRefundKey(crypto.randomUUID());
      setMessage(
        action === 'refund'
          ? t('shop.stripeReceivedTheRefundRequestRefresh')
          : t('shop.trackingSaved'),
      );
      changed();
    } catch {
      setMessage(t('shop.theOperationCouldNotBeConfirmed'));
    } finally {
      setWorking(false);
    }
  };
  const state = {
    pending: t('shop.awaitingPayment'),
    paid: t('shop.paid'),
    expired: t('shop.expired'),
    refunded: t('shop.refunded'),
    disputed: t('shop.disputed'),
  };
  return (
    <details>
      <summary>
        {order.id.slice(0, 8)} · {state[order.status]} · {price(order.total, order.currency)}
      </summary>
      {order.email && <p>{order.email}</p>}
      {order.withdrawalAt && (
        <p>
          <strong>{t('shop.withdrawalRequested')}</strong>
          {order.withdrawalNote && <span> · {order.withdrawalNote}</span>}
        </p>
      )}
      {order.address && (
        <p>
          {[order.address.name, ...Object.values(order.address.address ?? {})]
            .filter(Boolean)
            .join(', ')}
        </p>
      )}
      <ul>
        {order.lines.map((line, index) => (
          <li key={index}>
            {line.name} × {line.quantity}
          </li>
        ))}
      </ul>
      {order.refunded > 0 && (
        <p>
          {t('shop.refundedAmount')}: {price(order.refunded, order.currency)}
        </p>
      )}
      {order.status === 'paid' && order.lines.some((line) => !line.fileName) && (
        <form className="form-stack" onSubmit={(event) => void submit(event, 'ship')}>
          <Field label={t('shop.carrier')}>
            <input
              className="field__input"
              name="carrier"
              required
              maxLength={80}
              defaultValue={order.carrier ?? ''}
            />
          </Field>
          <Field label={t('shop.trackingNumber')}>
            <input
              className="field__input"
              name="tracking"
              required
              maxLength={120}
              defaultValue={order.tracking ?? ''}
            />
          </Field>
          <button className="button" disabled={working}>
            {t('shop.saveShipment')}
          </button>
        </form>
      )}
      {order.status === 'paid' && (
        <form className="form-stack" onSubmit={(event) => void submit(event, 'refund')}>
          <Field label={t('shop.minorUnitsLeaveBlankForThe')}>
            <input
              className="field__input"
              type="number"
              name="amount"
              min={1}
              max={order.total - order.refunded}
            />
          </Field>
          <button className="button" disabled={working}>
            {t('shop.requestRefund')}
          </button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </details>
  );
}

export function ShopPanel() {
  const { project } = useProjectData();
  const { t } = useLocale();
  const [store, setStore] = useState<Store | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const reload = async () => {
    setBusy(true);
    setProblem(false);
    try {
      setStore(await request<Store>(project.id));
    } catch {
      setProblem(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel title={t('shop.title')}>
      <button className="button" disabled={busy} onClick={() => void reload()}>
        {store ? t('shop.refresh') : t('shop.openStoreManagement')}
      </button>
      {problem && <p role="alert">{t('shop.storeManagementRequiresAnApiConnection')}</p>}
      {store && (
        <>
          {!store.configured && <p role="status">{t('shop.stripeConnectHasNotBeenConfigured')}</p>}
          {store.storefront && (
            <p>
              <a href={store.storefront}>{t('shop.openThePublishedStore')}</a>
            </p>
          )}
          <PanelPart title={t('shop.storeSettings')}>
            <StoreSettings
              configured={store.configured}
              settings={store.shop ?? emptySettings}
              projectId={project.id}
              changed={() => void reload()}
            />
          </PanelPart>
          {store.shop && (
            <>
              <PanelPart title={t('shop.catalogue')}>
                <ProductForm projectId={project.id} changed={() => void reload()} />
                {store.products.map((product) => (
                  <details key={product.id}>
                    <summary>{product.name}</summary>
                    <ProductForm
                      product={product}
                      projectId={project.id}
                      changed={() => void reload()}
                    />
                  </details>
                ))}
              </PanelPart>
              <PanelPart title={t('shop.orders')}>
                {store.orders.length === 0 && <p>{t('shop.noOrdersYet')}</p>}
                {store.orders.map((order) => (
                  <OrderDetails
                    key={order.id}
                    order={order}
                    projectId={project.id}
                    changed={() => void reload()}
                  />
                ))}
              </PanelPart>
            </>
          )}
        </>
      )}
    </Panel>
  );
}
