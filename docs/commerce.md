# Commerce setup

The published site's store button opens a storefront on `RUNTIME_URL`. The seller configures the shop from **Management → Store**. Create a product row for each sellable variant, with its own price, stock or digital file, and Stripe Tax code.

## Stripe sandbox

1. Set the API's `STRIPE_SECRET_KEY` to the platform's sandbox key. Enable Connect in the platform account.
2. Register `/api/stripe/connect/webhook` on the Studio API host as a connected account event destination. Subscribe to `checkout.session.completed`, `checkout.session.expired`, `charge.refunded` and `charge.dispute.created`. Set `STRIPE_CONNECT_WEBHOOK_SECRET` to its signing secret. Use the Connect mode of Stripe CLI when forwarding those events to localhost.
3. Set `SHOP_ACCESS_SECRET` to a stable, random secret of at least 32 characters. Keep the same value across replicas and restarts so the order links remain valid.
4. In Studio, save a country, currency, shipping rates and terms. Follow **Set up Stripe**. Complete the connected account and Stripe Tax setup. Configure a physical and a digital product, enable sales, and publish the site.
5. Place a mixed order. Confirm payment, open the status page, download the file, enter a tracking number and request a refund. Repeat the payment webhook and check that the order and inventory stay consistent. Try the same flow on a second connected account.

Use a test installation for sandbox orders. Live installations require live Connect credentials, HTTPS, SMTP and `STRIPE_LIVE_ENABLED=1`. The seller configures the countries served, delivery rates, tax registrations, product tax codes and the terms accepted by their customers.

## Live voice and image generation

Set `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` on the API. Studio requests a temporary token for Azure when a user starts a live conversation. Configure `STUDIO_ASSISTANT_URL` with the private base URL of the agent service. The API checks the user's project permissions before forwarding chat and artwork requests. The agent uses its own provider configuration for site proposals and image generation.
