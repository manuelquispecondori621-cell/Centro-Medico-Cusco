import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ResourcePolicyService } from '../policies/resource-policy.service';
import type { ResourcePolicyName } from '../policies/resource-policy.types';
import { RESOURCE_POLICY_KEY } from '../security.decorators';

@Injectable()
export class ResourcePolicyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly policyService: ResourcePolicyService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const policy = this.reflector.getAllAndOverride<ResourcePolicyName>(RESOURCE_POLICY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!policy) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    if (!request.user) {
      return false;
    }

    await this.policyService.enforce(policy, request.user, request);
    return true;
  }
}
