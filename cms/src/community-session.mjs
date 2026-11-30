import { createHash, randomBytes } from 'node:crypto';
import { extractJWT, JWTAuthentication } from 'payload';
import { communityStaffRole } from '../../src/community/account/identity.js';

const unauthenticated = { user: null };

export function isOperationsUser(user) {
  return user?.collection === 'staff' && ['owner', 'operator'].includes(user.role) &&
    (!user.communityUserId || user._strategy === 'community-session');
}

export const operationsActorId = user => user.communityUserId ? 'community:' + user.communityUserId : user.id;

export async function verifyCommunitySession(headers) {
  const requestOrigin = headers.get('origin');
  if (requestOrigin) {
    try {
      if (new URL(requestOrigin).host !== headers.get('host')) return null;
    } catch { return null; }
  }
  const session = headers.get('cookie')?.match(/(?:^|;\s*)lingyi_session=([a-f0-9]{64})(?=;|$)/)?.[1];
  if (!session) return null;
  const origin = process.env.COMMUNITY_INTERNAL_ORIGIN || 'http://127.0.0.1:5173';
  const response = await fetch(new URL('/api/community/session', origin), {
    headers: { cookie: 'lingyi_session=' + session },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) return null;
  const { user } = await response.json();
  const role = communityStaffRole(user?.identity);
  if (!role || !/^[a-zA-Z0-9_-]{1,120}$/.test(user.id) || typeof user.email !== 'string') return null;
  return { id: user.id, email: user.email, role };
}

export async function communityStaffUser(payload, account) {
  const read = async () => (await payload.find({
    collection: 'staff',
    where: { communityUserId: { equals: account.id } },
    limit: 1, depth: 0, select: { communityUserId: true, createdAt: true, updatedAt: true }, overrideAccess: true,
  })).docs[0];
  let linked = await read();
  if (!linked) {
    // Payload's preferences and document locks need a numeric subject ID.
    const reference = createHash('sha256').update(account.id).digest('hex');
    try {
      linked = await payload.create({
        collection: 'staff', overrideAccess: true, disableVerificationEmail: true,
        data: { communityUserId: account.id, email: reference + '@login.01player.invalid',
          password: randomBytes(48).toString('base64url'), role: 'player' },
      });
    } catch (error) {
      linked = await read();
      if (!linked) throw error;
    }
  }
  return {
    id: linked.id, communityUserId: account.id, email: account.email,
    createdAt: linked.createdAt, updatedAt: linked.updatedAt,
    collection: /** @type {const} */ ('staff'), role: account.role, _strategy: 'community-session',
  };
}

export async function authenticateCommunity(args) {
  // Explicit API credentials are handled by the native strategy.
  if (args.headers.has('authorization')) return unauthenticated;
  if (extractJWT(args)) {
    const legacy = await JWTAuthentication({ ...args, strategyName: 'local-jwt' });
    if (legacy.user) return legacy;
  }
  try {
    const account = await verifyCommunitySession(args.headers);
    return account ? { user: await communityStaffUser(args.payload, account) } : unauthenticated;
  } catch {
    return unauthenticated;
  }
}
