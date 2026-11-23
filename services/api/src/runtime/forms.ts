import type { Block, Site } from '@ssb/schema';

/**
 * The address a published contact form sends to: the runtime's contact form endpoint of this
 * site, with the block's id as the form id (the form itself has no field for it).
 */
export function formAction(runtimeUrl: string, siteKey: string, formId: string): string {
  const base = runtimeUrl.replace(/\/+$/, '');
  return `${base}/sites/${siteKey}/m/contact-form/submit?formId=${encodeURIComponent(formId)}`;
}

function withActions(block: Block, runtimeUrl: string, siteKey: string): Block {
  const children = block.children.map((child) => withActions(child, runtimeUrl, siteKey));
  // An address the author typed (e.g. another form service) is kept as it is.
  const own = block.type === 'contact-form' && !block.props.action;
  const shop = block.type === 'button' && block.props.storefront === true;
  return {
    ...block,
    props: own
      ? { ...block.props, action: formAction(runtimeUrl, siteKey, block.id) }
      : shop
        ? { ...block.props, href: `${runtimeUrl.replace(/\/+$/, '')}/shops/${siteKey}` }
        : block.props,
    children,
  };
}

/**
 * The site as it is built for publishing: every contact form without an address of its own
 * sends to the runtime. The saved pages stay as they are.
 */
export function withFormActions(site: Site, runtimeUrl: string, siteKey: string): Site {
  return {
    ...site,
    pages: site.pages.map((page) => ({
      ...page,
      root: withActions(page.root, runtimeUrl, siteKey),
    })),
  };
}
