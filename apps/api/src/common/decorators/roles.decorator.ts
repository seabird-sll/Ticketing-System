import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

export enum Role {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMIN = 'ADMIN',
  SENIOR_EXEC = 'SENIOR_EXEC',
  EXEC = 'EXEC',
  CUSTOMER = 'CUSTOMER',
  VENDOR = 'VENDOR',
}

export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
