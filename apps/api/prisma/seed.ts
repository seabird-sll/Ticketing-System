import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const ROLES = ['SUPER_ADMIN', 'ADMIN', 'SENIOR_EXEC', 'EXEC', 'CUSTOMER', 'VENDOR'];

async function main() {
  for (const name of ROLES) {
    await prisma.role.upsert({
      where: { name },
      update: {},
      create: { name, description: `${name} role` },
    });
  }

  const superAdminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'SUPER_ADMIN' } });
  const email = 'admin@sll.local';
  const passwordHash = await argon2.hash('ChangeMe123!');

  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    const user = await prisma.user.create({
      data: { email, passwordHash, fullName: 'Super Admin' },
    });
    await prisma.userRole.create({ data: { userId: user.id, roleId: superAdminRole.id } });
    console.log(`Seeded super admin: ${email} / ChangeMe123!`);
  }

  const companies = [{ name: 'Seabird Logisolutions', code: 'SLL' }];
  for (const c of companies) {
    await prisma.company.upsert({ where: { name: c.name }, update: {}, create: c });
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
