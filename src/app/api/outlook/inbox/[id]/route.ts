import { requireActor } from '@/server/auth';
import { fileByHand, ignoreEmail, markRead } from '@/server/inbox';
import { route, body } from '@/server/http';
/** File a waiting email on a shipment ({ action: 'file', ref }), hide it ({ action: 'ignore' }) or mark it read / unread. */
export const POST = route(async (req, { params }) => {
  const actor = await requireActor(req);
  const b = await body(req);
  if (b.action === 'read' || b.action === 'unread') return markRead(actor, params.id, b.action === 'read');
  return b.action === 'ignore' ? ignoreEmail(actor, params.id) : fileByHand(actor, params.id, b);
});
