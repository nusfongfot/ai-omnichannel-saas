import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal server error';
    let errors: string[] = [error];
    let errorCode = 'INTERNAL_ERROR';

    if (exception instanceof HttpException) {
      // 1. กรณีเป็น HttpException ของ NestJS (เช่น Unauthorized, NotFound, BadRequest, ValidationPipe)
      status = exception.getStatus();
      const res = exception.getResponse();
      const rawMessage =
        typeof res === 'string'
          ? res
          : (res as any).message || exception.message;
      if (Array.isArray(rawMessage)) {
        error = rawMessage[0];
        errors = rawMessage;
      } else {
        error = String(rawMessage);
        errors = [error];
      }

      errorCode = (res as any).error || HttpStatus[status];
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      // 2. กรณีเป็น Error จาก Prisma Database (แปลงรหัส Prisma เป็น HTTP Status อัตโนมัติ)
      switch (exception.code) {
        case 'P2002': // Unique constraint failed (ข้อมูลซ้ำ)
          status = HttpStatus.CONFLICT;
          error = `Duplicate field value: ${(exception.meta?.target as string[])?.join(', ')}`;
          errorCode = 'DUPLICATE_ENTRY';
          break;
        case 'P2025': // Record not found (หาข้อมูลที่จะอัปเดต/ลบไม่เจอ)
          status = HttpStatus.NOT_FOUND;
          error = 'Record not found';
          errorCode = 'NOT_FOUND';
          break;
        case 'P2003': // Foreign key constraint failed
          status = HttpStatus.BAD_REQUEST;
          error = 'Invalid reference ID';
          errorCode = 'INVALID_REFERENCE';
          break;
        default:
          status = HttpStatus.BAD_REQUEST;
          error = `Database error (${exception.code})`;
          errorCode = 'DATABASE_ERROR';
      }
      errors = [error];
    } else if (exception instanceof Error) {
      // 3. กรณีเป็น System Error อื่นๆ ที่ไม่คาดคิด (Bug / Code พัง)
      this.logger.error(
        `[${request.method}] ${request.url} - ${exception.message}`,
        exception.stack,
      );
    }

    response.status(status).json({
      success: false,
      statusCode: status,
      errorCode,
      message: {
        error,
        errors,
      },
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
