import { business } from '../bridge.mjs';
import { playerIdentityForRole } from '../../../src/community/account/identity.js';
import { text } from '../../../server/community-input.mjs';
import { operationsActorId } from '../community-session.mjs';
import { PLAYER_BIO_MAX_LENGTH } from '../../../src/community/account/profile.js';

const pageSize = 20;
const rolesByIdentity = { head: 'owner', pioneer: 'operator', player: 'player' };

function administratorRow(account) {
  return {
    id: String(account.id),
    name: account.profile?.name || account.email,
    email: account.email,
    role: account.role === 'player' ? 'player' : 'admin',
    identity: playerIdentityForRole(account.role),
    status: 'active',
    source: 'staff',
    createdAt: account.createdAt,
  };
}

const staffDetailSelect = { email: true, role: true, createdAt: true, updatedAt: true, profile: true, communityUserId: true };
const changedProfile = '玩家资料已更新，请读取最新资料后再保存。';

function staffDetail(account) {
  const profile = account.profile || {};
  return {
    ...administratorRow(account),
    role: account.role,
    profileName: profile.name || '',
    university: profile.university || '',
    bio: profile.bio || '',
    avatar: profile.avatar || '',
    profileRevision: account.updatedAt,
  };
}

export async function staffPlayerProfile(req, action) {
  const write = action !== 'read';
  const id = Number(req.routeParams?.id);
  if (!Number.isSafeInteger(id) || id < 1) return { status: 404, data: { error: '用户不存在。' } };
  if (req.user.role !== 'owner' && String(req.user.id) !== String(id))
    return { status: 403, data: { error: '你只能查看和维护自己的运营账号。' } };
  if (action === 'level' && req.user.role !== 'owner')
    return { status: 403, data: { error: '仅头号玩家可以调整玩家级别。' } };
  if (write && req.headers.get('x-01-desk') !== '1')
    return { status: 403, data: { error: '请求来源无效' } };
  try {
    const account = await req.payload.findByID({
      collection: 'staff', id, depth: 0, select: staffDetailSelect, req, overrideAccess: false,
    });
    if (account.communityUserId) return { status: 404, data: { error: '用户不存在。' } };
    if (!write) return { status: 200, data: staffDetail(account) };

    const input = await req.json().catch(() => null);
    if (!input || typeof input.expectedProfileRevision !== 'string')
      return { status: 400, data: { error: '玩家资料版本无效。' } };
    if (input.expectedProfileRevision !== account.updatedAt)
      return { status: 409, data: { error: changedProfile } };
    const profile = action === 'profile' && {
      ...account.profile,
      name: text(input.name, '昵称', 40),
      university: text(input.university ?? '', '大学', 100, false),
      bio: text(input.bio ?? account.profile?.bio ?? '', '玩家简介', PLAYER_BIO_MAX_LENGTH, false),
      ...(input.avatar !== undefined && { avatar: input.avatar }),
    };
    const role = action === 'level' && Object.hasOwn(rolesByIdentity, input.identity) && rolesByIdentity[input.identity];
    if (action === 'level' && !role) return { status: 400, data: { error: '玩家级别无效。' } };
    if (action === 'level' && account.role === role) return { status: 200, data: staffDetail(account) };
    // This endpoint authorizes edits to the profile fields only. Login credentials and role use the collection's owner-only API.
    const saved = await req.payload.update({
      collection: 'staff', id, data: role ? { role } : { profile }, depth: 0, select: staffDetailSelect, req, overrideAccess: true,
      context: { staffProfileVersion: account.updatedAt },
    });
    return { status: 200, data: staffDetail(saved) };
  } catch (error) {
    const status = error.status;
    if (status === 409) return { status, data: { error: changedProfile } };
    if (status === 400 || status === 404) return { status, data: { error: error.data?.errors?.[0]?.message || error.message } };
    return { status: 503, data: { error: '暂时无法读取或保存玩家资料，请重试。' } };
  }
}

export async function readPlayerDirectory(req, { q, status, role, page }) {
  const search = q.normalize('NFKC').toLowerCase();
  const matches = [{ email: { like: search } }, { 'profile.name': { like: search } }];
  if (/^\d+$/.test(search) && Number.isSafeInteger(Number(search))) matches.push({ id: { equals: Number(search) } });
  const searchFilter = search ? { or: matches } : undefined;
  const staffRole = rolesByIdentity[role];
  const roleFilter = role === 'admin' ? { role: { not_equals: 'player' } } : staffRole && { role: { equals: staffRole } };
  const where = { and: [{ communityUserId: { exists: false } }, ...[searchFilter, roleFilter].filter(Boolean)] };
  // Staff records precede community accounts, so one offset can address both lists.
  while (true) {
    const administrators = status === 'disabled'
      ? { docs: [], totalDocs: 0 }
      : await req.payload.find({
          collection: 'staff', where, sort: '-id', page, limit: pageSize, depth: 0,
          select: { email: true, role: true, createdAt: true, profile: { name: true } },
          req, overrideAccess: false,
        });
    const staffCount = administrators.totalDocs;
    const items = administrators.docs.map(administratorRow);
    const remaining = pageSize - items.length;
    const offset = Math.max(0, (page - 1) * pageSize - staffCount);
    const query = new URLSearchParams({
      q, status, role: role === 'admin' ? role : 'all', identity: staffRole ? role : 'all',
      offset: String(offset), pageSize: String(remaining || 1),
    });
    const response = await business('staff/users', { query: query.toString(), actorId: operationsActorId(req.user), role: req.user.role, signal: req.signal });
    if (!response.ok) throw Error('暂时无法读取社区账号');
    const community = await response.json();
    const total = staffCount + community.total;
    const totalPages = Math.ceil(total / pageSize);
    const availablePage = Math.min(page, totalPages || 1);
    if (availablePage === page) {
      return {
        items: [...items, ...community.items.slice(0, remaining).map(account => ({
          ...account, source: 'community',
        }))],
        total, totalPages, page, pageSize,
      };
    }
    page = availablePage;
  }
}
