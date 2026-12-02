import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface ActiveUser {
  userId: string;
  email: string;
}

export const CurrentUser = createParamDecorator(
  (data: keyof ActiveUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user: ActiveUser = request.user;
    return data ? user?.[data] : user;
  },
);
