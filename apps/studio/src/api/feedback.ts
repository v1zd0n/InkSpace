import { api, type Schemas, unwrap } from './client';

export type FeedbackRequest = Schemas['FeedbackRequest'];
export type FeedbackReceipt = Schemas['FeedbackReceipt'];

/** Sends a report about an accessibility problem; works without logging in. */
export async function sendFeedback(report: FeedbackRequest): Promise<FeedbackReceipt> {
  return unwrap(await api.POST('/feedback', { body: report }));
}
