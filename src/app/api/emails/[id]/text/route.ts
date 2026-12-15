import { requireActor } from '@/server/auth';
import { emailFullText } from '@/server/emails';
import { route } from '@/server/http';
export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';
export const GET = route(async (req, { params }) => emailFullText(await requireActor(req), params.id));
