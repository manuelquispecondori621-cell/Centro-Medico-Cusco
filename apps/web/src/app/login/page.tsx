'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@/lib/zod-form-resolver';
import { useQueryClient } from '@tanstack/react-query';
import { Check, KeyRound, Loader2, Lock, ShieldCheck, Stethoscope, Wallet } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { BrandLogo } from '@/components/brand';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { PasswordInput } from '@/components/ui/password-input';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { solveAltchaChallenge } from '@/lib/altcha-solver';
import { clinicalApi } from '@/lib/clinical-api';

const loginSchema = z.object({
  username: z.string().trim().min(2, 'Ingrese su nombre de usuario'),
  password: z.string().min(1, 'Ingrese su contraseña'),
  workstationName: z.string().trim().max(100).optional(),
});

const strongPasswordSchema = z.string().min(6, 'Mínimo 6 caracteres').max(128);

const changePasswordSchema = z
  .object({
    newPassword: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  });

const requestRecoverySchema = z.object({
  usernameOrEmail: z.string().trim().min(3, 'Ingrese usuario o correo electrónico'),
  reason: z.string().trim().max(255).optional(),
});

const completeRecoverySchema = z.object({
  username: z.string().trim().min(3, 'Ingrese su usuario'),
  recoveryCode: z.string().trim().min(6, 'Ingrese el código emitido por administración'),
  newPassword: strongPasswordSchema,
});

type LoginValues = z.infer<typeof loginSchema>;
type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
type RequestRecoveryValues = z.infer<typeof requestRecoverySchema>;
type CompleteRecoveryValues = z.infer<typeof completeRecoverySchema>;

export default function LoginPage(): React.JSX.Element {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [mustChange, setMustChange] = React.useState(false);
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = React.useState<string | null>(null);
  const [captchaStatus, setCaptchaStatus] = React.useState<'idle' | 'verifying' | 'verified'>(
    'idle',
  );
  const [captchaError, setCaptchaError] = React.useState<string | null>(null);

  const [recoveryOpen, setRecoveryOpen] = React.useState(false);
  const [recoveryFeedback, setRecoveryFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '', workstationName: '' },
  });

  async function handleVerifyHuman(): Promise<void> {
    if (captchaStatus === 'verifying') return;
    if (captchaStatus === 'verified') {
      setCaptchaStatus('idle');
      setCaptchaToken(null);
      return;
    }
    setCaptchaError(null);
    setCaptchaStatus('verifying');
    try {
      const res = await clinicalApi.getLoginCaptcha();
      if (!res.ok || !res.data?.challenge) {
        setCaptchaStatus('idle');
        setCaptchaError('No se pudo iniciar la verificación ALTCHA. Intente nuevamente.');
        return;
      }
      const solvedBase64 = await solveAltchaChallenge(res.data);
      setCaptchaToken(solvedBase64);
      setCaptchaStatus('verified');
    } catch {
      setCaptchaStatus('idle');
      setCaptchaError('Error al verificar. Vuelva a marcar la casilla.');
    }
  }

  const changeForm = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const reqRecoveryForm = useForm<RequestRecoveryValues>({
    resolver: zodResolver(requestRecoverySchema),
    defaultValues: { usernameOrEmail: '', reason: '' },
  });

  const compRecoveryForm = useForm<CompleteRecoveryValues>({
    resolver: zodResolver(completeRecoverySchema),
    defaultValues: { username: '', recoveryCode: '', newPassword: '' },
  });

  async function onLoginSubmit(values: LoginValues): Promise<void> {
    setError(null);
    setCaptchaError(null);
    if (captchaStatus !== 'verified' || !captchaToken) {
      setCaptchaError('Marque la casilla "No soy un robot" para continuar.');
      return;
    }

    const res = await clinicalApi.login({
      username: values.username.trim(),
      password: values.password,
      captchaToken,
      captchaAnswer: 'HUMAN_VERIFIED',
      ...(values.workstationName?.trim() ? { workstationName: values.workstationName.trim() } : {}),
    });

    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo iniciar sesión. Verifique sus credenciales.');
      setCaptchaStatus('idle');
      setCaptchaToken(null);
      return;
    }

    if (res.data.user.mustChangePassword) {
      setCurrentPassword(values.password);
      setMustChange(true);
      return;
    }

    queryClient.clear();
    router.push('/panel/dashboard');
  }

  async function onChangePasswordSubmit(values: ChangePasswordValues): Promise<void> {
    setError(null);
    const res = await clinicalApi.changePassword({
      currentPassword,
      newPassword: values.newPassword,
    });

    if (!res.ok) {
      setError(res.error ?? 'No se pudo actualizar la contraseña.');
      return;
    }

    queryClient.clear();
    router.push('/panel/dashboard');
  }

  async function onRequestRecovery(values: RequestRecoveryValues): Promise<void> {
    setRecoveryFeedback(null);
    const res = await clinicalApi.requestRecovery({
      usernameOrEmail: values.usernameOrEmail,
      ...(values.reason ? { reason: values.reason } : {}),
    });
    if (!res.ok) {
      setRecoveryFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo registrar la solicitud.',
      });
      return;
    }
    setRecoveryFeedback({
      variant: 'success',
      text:
        res.data?.message ??
        'Solicitud registrada. Solicite el código de un solo uso al administrador de la clínica.',
    });
    reqRecoveryForm.reset();
  }

  async function onCompleteRecovery(values: CompleteRecoveryValues): Promise<void> {
    setRecoveryFeedback(null);
    const res = await clinicalApi.completeRecovery(values);
    if (!res.ok) {
      setRecoveryFeedback({
        variant: 'error',
        text: res.error ?? 'Código inválido o expirado.',
      });
      return;
    }
    setRecoveryFeedback({
      variant: 'success',
      text: 'Contraseña restablecida correctamente. Ya puede iniciar sesión.',
    });
    compRecoveryForm.reset();
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Institutional Panel — Centro Médico Cusco */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#0C2947] p-12 text-[#F5F7F8] lg:flex">
        {/* Subtle geometric Andean silhouette hairline */}
        <svg
          aria-hidden="true"
          viewBox="0 0 600 220"
          className="pointer-events-none absolute right-0 bottom-0 w-full opacity-[0.06]"
        >
          <path
            d="M 0 220 L 140 90 L 230 155 L 340 45 L 450 140 L 530 85 L 600 175 L 600 220 Z"
            fill="#66C6C2"
          />
        </svg>

        <div className="relative z-10 flex items-center justify-between">
          <Badge variant="outline" className="border-[#239E9C]/40 bg-[#123D67]/70 text-[#66C6C2]">
            Red Local Segura · HttpOnly + CSRF + Argon2id
          </Badge>
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D9B96C]">
            DESDE 2026
          </span>
        </div>

        <div className="relative z-10 space-y-8 py-6">
          <BrandLogo
            orientation="horizontal"
            theme="dark"
            secondaryVariant="tagline"
            symbolSize={76}
          />

          <div className="space-y-3">
            <h1 className="font-brand text-3xl font-bold leading-tight tracking-tight text-white">
              Gestión clínica, historia electrónica y control financiero en un entorno confiable.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-[#C7DAE6]">
              Agenda sin doble reserva, consultorio SOAP con recetas PDF institucionales,
              laboratorio e imágenes en almacenamiento privado y caja con precisión exacta en PEN.
            </p>
          </div>

          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <div className="rounded-xl border border-[#1B466E] bg-[#123D67]/60 p-4">
              <Stethoscope className="mb-2 h-5 w-5 text-[#66C6C2]" />
              <p className="text-sm font-semibold text-white">Historia Clínica &amp; Recetas</p>
              <p className="mt-1 text-xs text-[#9AB3C6]">
                Catálogo CIE-10, vademécum Excel, addendas y auditoría clínica inmutable.
              </p>
            </div>
            <div className="rounded-xl border border-[#1B466E] bg-[#123D67]/60 p-4">
              <Wallet className="mb-2 h-5 w-5 text-[#D9B96C]" />
              <p className="text-sm font-semibold text-white">Caja &amp; Reportes PEN</p>
              <p className="mt-1 text-xs text-[#9AB3C6]">
                Efectivo, Yape, Plin, POS y Transferencia con arqueos y cierres protegidos.
              </p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-[#8BB0C8]">
          Centro Médico Cusco · PostgreSQL 16 + MinIO Privado · America/Lima (es-PE)
        </p>
      </aside>

      {/* Right Authentication Form */}
      <main className="flex flex-col items-center justify-center bg-[#F5F7F8] px-6 py-10">
        <div className="w-full max-w-md space-y-6">
          <div className="flex justify-center lg:hidden">
            <BrandLogo
              orientation="horizontal"
              theme="light"
              secondaryVariant="none"
              symbolSize={50}
            />
          </div>

          <Card className="overflow-hidden border-[#E2E9ED] bg-white shadow-[var(--shadow-float)]">
            <div className="flex h-1.5 w-full">
              <div className="h-full w-3/5 bg-[#123D67]" />
              <div className="h-full w-[28%] bg-[#239E9C]" />
              <div className="h-full w-[12%] bg-[#D9B96C]" />
            </div>

            <CardHeader className="space-y-1.5 pt-6">
              <div className="flex items-center gap-2 text-[#239E9C]">
                <ShieldCheck className="h-4 w-4" />
                <span className="text-[11px] font-bold uppercase tracking-[0.14em]">
                  Centro Médico Cusco · Acceso Autenticado
                </span>
              </div>
              <CardTitle className="font-brand text-2xl font-bold text-[#123D67]">
                {mustChange ? 'Cambio Obligatorio de Contraseña' : 'Iniciar Sesión'}
              </CardTitle>
              <CardDescription>
                {mustChange
                  ? 'Por política de seguridad clínica debe definir una contraseña personal robusta antes de ingresar.'
                  : 'Ingrese con su usuario y contraseña asignados para acceder a los módulos de su rol.'}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 pb-6">
              {error ? <Alert variant="error">{error}</Alert> : null}

              {!mustChange ? (
                <form
                  onSubmit={loginForm.handleSubmit(onLoginSubmit)}
                  className="space-y-4"
                  noValidate
                >
                  <FormField
                    label="Usuario"
                    htmlFor="username"
                    required
                    error={loginForm.formState.errors.username?.message}
                  >
                    <Input
                      id="username"
                      autoComplete="username"
                      placeholder="Ej. admin o recepcion.garcia"
                      {...loginForm.register('username')}
                    />
                  </FormField>

                  <FormField
                    label="Contraseña"
                    htmlFor="password"
                    required
                    error={loginForm.formState.errors.password?.message}
                  >
                    <PasswordInput
                      id="password"
                      autoComplete="current-password"
                      placeholder="••••••••"
                      {...loginForm.register('password')}
                    />
                  </FormField>

                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => void handleVerifyHuman()}
                      className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-3 text-left transition-colors ${
                        captchaStatus === 'verified'
                          ? 'border-emerald-400 bg-emerald-50/70'
                          : captchaError
                            ? 'border-red-400 bg-red-50/40'
                            : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#163F73]/50'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded border-2 transition-colors ${
                            captchaStatus === 'verified'
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-[#94A3B8] bg-white'
                          }`}
                        >
                          {captchaStatus === 'verifying' ? (
                            <Loader2 className="h-4 w-4 animate-spin text-[#163F73]" />
                          ) : captchaStatus === 'verified' ? (
                            <Check className="h-4 w-4 stroke-[3]" />
                          ) : null}
                        </span>
                        <span className="text-sm font-medium text-[#142638]">
                          {captchaStatus === 'verifying'
                            ? 'Verificando...'
                            : 'No soy un robot'}
                        </span>
                      </span>
                      <span className="flex flex-col items-center text-[10px] text-[#64748B]">
                        <ShieldCheck
                          className={`h-5 w-5 ${
                            captchaStatus === 'verified' ? 'text-emerald-600' : 'text-[#138092]'
                          }`}
                        />
                        <span>ALTCHA</span>
                      </span>
                    </button>
                    {captchaError ? (
                      <p className="text-xs font-medium text-red-600">{captchaError}</p>
                    ) : null}
                  </div>

                  <FormField label="Estación de trabajo (opcional)" htmlFor="workstation">
                    <Input
                      id="workstation"
                      placeholder="Ej. ADMISION-PC-01"
                      {...loginForm.register('workstationName')}
                    />
                  </FormField>

                  <PrimaryButton
                    type="submit"
                    className="w-full"
                    disabled={loginForm.formState.isSubmitting}
                  >
                    <Lock className="h-4 w-4" />
                    {loginForm.formState.isSubmitting ? 'Verificando credenciales...' : 'Ingresar'}
                  </PrimaryButton>

                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setRecoveryFeedback(null);
                        setRecoveryOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#245B85] transition-colors hover:text-[#239E9C] hover:underline"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Recuperación local administrada de acceso
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={changeForm.handleSubmit(onChangePasswordSubmit)}
                  className="space-y-4"
                  noValidate
                >
                  <FormField
                    label="Nueva contraseña (mín. 6 caracteres)"
                    htmlFor="newPassword"
                    required
                    error={changeForm.formState.errors.newPassword?.message}
                  >
                    <PasswordInput
                      id="newPassword"
                      placeholder="Mínimo 6 caracteres"
                      {...changeForm.register('newPassword')}
                    />
                  </FormField>

                  <FormField
                    label="Confirmar nueva contraseña"
                    htmlFor="confirmPassword"
                    required
                    error={changeForm.formState.errors.confirmPassword?.message}
                  >
                    <PasswordInput
                      id="confirmPassword"
                      placeholder="Repita la nueva contraseña"
                      {...changeForm.register('confirmPassword')}
                    />
                  </FormField>

                  <PrimaryButton
                    type="submit"
                    className="w-full"
                    disabled={changeForm.formState.isSubmitting}
                  >
                    {changeForm.formState.isSubmitting
                      ? 'Actualizando contraseña...'
                      : 'Guardar nueva contraseña y continuar'}
                  </PrimaryButton>
                </form>
              )}
            </CardContent>
          </Card>

          <p className="text-center text-[11px] text-muted-foreground">
            Centro Médico Cusco · Plataforma Clínica Interna
          </p>
        </div>
      </main>

      {/* Local Recovery Modal */}
      <Modal
        open={recoveryOpen}
        onOpenChange={setRecoveryOpen}
        title="Recuperación local de acceso"
        description="Operación 100% en red local (LAN): solicite un código de un solo uso al administrador o complételo si ya dispone de uno."
        size="sm"
      >
        <div className="space-y-4">
          {recoveryFeedback ? (
            <Alert variant={recoveryFeedback.variant}>{recoveryFeedback.text}</Alert>
          ) : null}

          <Tabs defaultValue="request">
            <TabsList className="w-full">
              <TabsTrigger value="request" className="flex-1">
                1. Solicitar código
              </TabsTrigger>
              <TabsTrigger value="complete" className="flex-1">
                2. Ingresar código
              </TabsTrigger>
            </TabsList>

            <TabsContent value="request">
              <form
                onSubmit={reqRecoveryForm.handleSubmit(onRequestRecovery)}
                className="space-y-3"
                noValidate
              >
                <FormField
                  label="Usuario o correo"
                  htmlFor="rec-user"
                  required
                  error={reqRecoveryForm.formState.errors.usernameOrEmail?.message}
                >
                  <Input id="rec-user" {...reqRecoveryForm.register('usernameOrEmail')} />
                </FormField>
                <FormField label="Motivo (opcional)" htmlFor="rec-reason">
                  <Input
                    id="rec-reason"
                    placeholder="Olvido de contraseña en estación de recepción"
                    {...reqRecoveryForm.register('reason')}
                  />
                </FormField>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={reqRecoveryForm.formState.isSubmitting}
                >
                  Enviar solicitud a Administración
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="complete">
              <form
                onSubmit={compRecoveryForm.handleSubmit(onCompleteRecovery)}
                className="space-y-3"
                noValidate
              >
                <FormField
                  label="Usuario"
                  htmlFor="comp-user"
                  required
                  error={compRecoveryForm.formState.errors.username?.message}
                >
                  <Input id="comp-user" {...compRecoveryForm.register('username')} />
                </FormField>
                <FormField
                  label="Código temporal (un solo uso)"
                  htmlFor="comp-code"
                  required
                  error={compRecoveryForm.formState.errors.recoveryCode?.message}
                >
                  <Input id="comp-code" {...compRecoveryForm.register('recoveryCode')} />
                </FormField>
                <FormField
                  label="Nueva contraseña (mín. 6 caracteres)"
                  htmlFor="comp-pass"
                  required
                  error={compRecoveryForm.formState.errors.newPassword?.message}
                >
                  <PasswordInput
                    id="comp-pass"
                    placeholder="Mínimo 6 caracteres"
                    {...compRecoveryForm.register('newPassword')}
                  />
                </FormField>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={compRecoveryForm.formState.isSubmitting}
                >
                  Restablecer contraseña
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </div>
      </Modal>
    </div>
  );
}
