import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { API_PREFIX, REQUEST_ID_HEADER } from '@clinica/shared';
import type { ApiEnv } from '@clinica/validations';

export function configureNestApp(app: INestApplication): void {
  const configService = app.get(ConfigService<ApiEnv, true>);
  const corsOrigins = configService.get('CORS_ORIGINS', { infer: true });
  const swaggerEnabled = configService.get('SWAGGER_ENABLED', { infer: true });
  const sessionCookieName = configService.get('SESSION_COOKIE_NAME', { infer: true });

  const httpAdapter = app.getHttpAdapter();
  const instance = httpAdapter.getInstance() as { set?: (key: string, val: unknown) => void };
  if (typeof instance.set === 'function') {
    instance.set('trust proxy', 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(cookieParser());

  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: false,
      },
    }),
  );

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin || corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept', 'x-csrf-token', REQUEST_ID_HEADER],
    exposedHeaders: [REQUEST_ID_HEADER, 'x-csrf-token'],
  });

  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Sistema de Gestión Clínica Ambulatoria (Perú) — API')
      .setDescription(
        'API REST del monolito modular clínico. Autenticación stateful mediante cookie HttpOnly y protección CSRF por sesión.',
      )
      .setVersion('0.2.0')
      .addCookieAuth(sessionCookieName, {
        type: 'apiKey',
        in: 'cookie',
        name: sessionCookieName,
      })
      .addApiKey(
        {
          type: 'apiKey',
          in: 'header',
          name: 'x-csrf-token',
        },
        'csrf-token',
      )
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }
}
