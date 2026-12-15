import { requireActor } from '@/server/auth';
import { agentRequests } from '@/server/vendorreqs';
import { route } from '@/server/http';
export const dynamic = 'force-dynamic';
export const GET = route(async (req) => agentRequests(await requireActor(req), Object.fromEntries(new URL(req.url).searchParams)));
