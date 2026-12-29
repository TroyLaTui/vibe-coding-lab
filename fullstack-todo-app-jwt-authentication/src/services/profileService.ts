import { CURRENCY_NAME } from '../config/currency';
import { prisma } from '../config/prisma';
import { unauthorized } from '../errors/httpError';
import { publicName } from './displayName';

const gone = () => unauthorized('Tài khoản không còn hoạt động.');

/** The single source of the balance. It does not depend on the shop being configured. */
export async function getWallet(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { coinBalance: true } });
  if (!user) throw gone();
  return { balance: user.coinBalance, currency: CURRENCY_NAME };
}

const profile = (user: { id: string; email: string; role: string; displayName: string | null }) =>
  ({ email: user.email, role: user.role, displayName: user.displayName ?? '', publicName: publicName(user) });

export async function getProfile(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw gone();
  return profile(user);
}

export async function updateProfile(userId: string, displayName: string) {
  return profile(await prisma.user.update({ where: { id: userId }, data: { displayName: displayName || null } }));
}
