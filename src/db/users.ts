import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export type DbUser = typeof users.$inferSelect;

const BOOTSTRAP_ADMIN_EMAIL = (
  process.env.INITIAL_ADMIN_EMAIL || 'gagangowda31ku@gmail.com'
).toLowerCase();

export async function getOrCreateUser(
  uid: string,
  email: string,
  fullName: string
): Promise<DbUser> {
  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existing.length > 0) {
      return existing[0];
    }

    const adminCountResult = await db
      .select({ value: count() })
      .from(users)
      .where(eq(users.role, 'admin'));
    const hasAdmin = Number(adminCountResult[0]?.value || 0) > 0;

    const isBootstrapAdmin =
      email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL || !hasAdmin;

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        fullName,
        role: isBootstrapAdmin ? 'admin' : 'student',
        onboarded: isBootstrapAdmin,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export function canSwitchToAdmin(email: string, currentRole: string): boolean {
  return (
    currentRole === 'admin' || email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL
  );
}
