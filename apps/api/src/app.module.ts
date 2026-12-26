import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import type { ApiEnv } from '@clinica/validations';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { HttpLoggingInterceptor } from './common/interceptors/http-logging.interceptor';
import { RequestIdInterceptor } from './common/interceptors/request-id.interceptor';
import { StructuredLoggerService } from './common/logger/structured-logger.service';
import { AppThrottlerGuard } from './common/security/guards/app-throttler.guard';
import { CsrfGuard } from './common/security/guards/csrf.guard';
import { PermissionsGuard } from './common/security/guards/permissions.guard';
import { ResourcePolicyGuard } from './common/security/guards/resource-policy.guard';
import { SessionAuthGuard } from './common/security/guards/session-auth.guard';
import { ResourcePolicyService } from './common/security/policies/resource-policy.service';
import { AppConfigModule } from './config/app-config.module';
import { DatabaseModule } from './core/database/database.module';
import { StorageModule } from './core/storage/storage.module';
import { AncillaryModule } from './modules/ancillary/ancillary.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { CashModule } from './modules/cash/cash.module';
import { ClinicalCatalogsModule } from './modules/clinical-catalogs/clinical-catalogs.module';
import { ConsultationsModule } from './modules/consultations/consultations.module';
import { DoctorsModule } from './modules/doctors/doctors.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { ElectronicBillingModule } from './modules/electronic-billing/electronic-billing.module';
import { HealthModule } from './modules/health/health.module';
import { IdentityLookupModule } from './modules/identity-lookup/identity-lookup.module';
import { PatientsModule } from './modules/patients/patients.module';
import { PermissionsModule } from './modules/permissions/permissions.module';
import { PrescriptionsModule } from './modules/prescriptions/prescriptions.module';
import { RolesModule } from './modules/roles/roles.module';
import { SchedulesModule } from './modules/schedules/schedules.module';
import { SpecialtiesModule } from './modules/specialties/specialties.module';
import { SupportModule } from './modules/support/support.module';
import { SystemConfigModule } from './modules/system-config/system-config.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    AppConfigModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) => ({
        throttlers: [
          {
            name: 'default',
            ttl: config.get('THROTTLE_TTL_MS', { infer: true }),
            limit: config.get('THROTTLE_LIMIT', { infer: true }),
          },
          {
            name: 'auth',
            ttl: config.get('THROTTLE_TTL_MS', { infer: true }),
            limit: config.get('AUTH_THROTTLE_LIMIT', { infer: true }),
          },
        ],
      }),
    }),
    DatabaseModule,
    StorageModule,
    AuditModule,
    AuthModule,
    UsersModule,
    RolesModule,
    PermissionsModule,
    SpecialtiesModule,
    DoctorsModule,
    PatientsModule,
    SchedulesModule,
    AppointmentsModule,
    ClinicalCatalogsModule,
    ConsultationsModule,
    PrescriptionsModule,
    DocumentsModule,
    AncillaryModule,
    IdentityLookupModule,
    ElectronicBillingModule,
    CashModule,
    SupportModule,
    SystemConfigModule,
    HealthModule,
  ],
  providers: [
    StructuredLoggerService,
    ResourcePolicyService,
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: RequestIdInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: HttpLoggingInterceptor,
    },
    {
      provide: APP_GUARD,
      useClass: AppThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: SessionAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ResourcePolicyGuard,
    },
  ],
})
export class AppModule {}
