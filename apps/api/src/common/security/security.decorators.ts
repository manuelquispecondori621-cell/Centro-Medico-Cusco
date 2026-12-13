import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from './authenticated-principal.interface';
import type { ResourcePolicyName } from './policies/resource-policy.types';

export const IS_PUBLIC_KEY = 'security:is_public';
export const SKIP_CSRF_KEY = 'security:skip_csrf';
export const ALLOW_PASSWORD_CHANGE_REQUIRED_KEY = 'security:allow_password_change_required';
export const REQUIRED_PERMISSIONS_KEY = 'security:required_permissions';
export const ANY_PERMISSIONS_KEY = 'security:any_permissions';
export const RESOURCE_POLICY_KEY = 'security:resource_policy';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);
export const AllowPasswordChangeRequired = () =>
  SetMetadata(ALLOW_PASSWORD_CHANGE_REQUIRED_KEY, true);
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);
export const RequireAnyPermission = (...permissions: string[]) =>
  SetMetadata(ANY_PERMISSIONS_KEY, permissions);
export const CheckResourcePolicy = (policy: ResourcePolicyName) =>
  SetMetadata(RESOURCE_POLICY_KEY, policy);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedPrincipal => {
    const request = ctx.switchToHttp().getRequest<Request>();
    if (!request.user) {
      throw new Error('CurrentUser decorator used on an unauthenticated route');
    }
    return request.user;
  },
);
