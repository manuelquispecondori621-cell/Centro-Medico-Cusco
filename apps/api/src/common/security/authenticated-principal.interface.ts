import type { UserStatus } from '@prisma/client';

export interface AuthenticatedPrincipal {
  userId: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  sessionId: string;
  csrfTokenHash: string;
  status: UserStatus;
  mustChangePassword: boolean;
  roles: string[];
  permissions: string[];
  doctorId: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedPrincipal;
    }
  }
}
