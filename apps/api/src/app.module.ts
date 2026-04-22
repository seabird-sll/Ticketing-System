import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { BullModule } from '@nestjs/bullmq';
import { APP_GUARD } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { validationSchema } from './config/validation.schema';
import { appConfig } from './config/app.config';
import { PrismaModule } from './shared/prisma/prisma.module';
import { HealthController } from './common/health/health.controller';

import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { TicketsModule } from './modules/tickets/tickets.module';
import { AttachmentsModule } from './modules/attachments/attachments.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { MastersModule } from './modules/masters/masters.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { FeedbackModule } from './modules/feedback/feedback.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig],
      validationSchema,
      validationOptions: { abortEarly: true },
    }),
    LoggerModule.forRootAsync({
      useFactory: () => {
        const c = appConfig();
        return {
          pinoHttp: {
            level: c.logLevel,
            transport: c.logPretty
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
            redact: ['req.headers.authorization', 'req.headers.cookie'],
          },
        };
      },
    }),
    ThrottlerModule.forRootAsync({
      useFactory: () => {
        const c = appConfig();
        return [{ ttl: c.throttleTtl * 1000, limit: c.throttleLimit }];
      },
    }),
    BullModule.forRootAsync({
      useFactory: () => {
        const c = appConfig();
        return {
          connection: {
            host: c.redisHost,
            port: c.redisPort,
            password: c.redisPassword || undefined,
            db: c.redisDb,
          },
        };
      },
    }),
    EventEmitterModule.forRoot({ wildcard: true, maxListeners: 20 }),

    PrismaModule,

    AuthModule,
    UsersModule,
    TicketsModule,
    AttachmentsModule,
    NotificationsModule,
    MastersModule,
    DashboardModule,
    FeedbackModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
