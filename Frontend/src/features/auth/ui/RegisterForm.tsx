import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { authService } from '../api/auth.service';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { ROUTES } from '@/shared/config';

// Schemas
const requestEmailSchema = z.object({
  email: z.string().email('Invalid email address'),
});

const registerSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const RegisterForm = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const step = searchParams.get('step');
  const verifiedEmail = searchParams.get('email');
  const errorParam = searchParams.get('error');

  const [isLoading, setIsLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(errorParam || null);

  // Form 1: Request Email
  const requestForm = useForm({
    resolver: zodResolver(requestEmailSchema),
    defaultValues: { email: '' },
  });

  // Form 2: Final Registration
  const registerForm = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: verifiedEmail || '', password: '' },
  });

  useEffect(() => {
    if (verifiedEmail) {
      registerForm.setValue('email', verifiedEmail);
    }
  }, [verifiedEmail, registerForm]);

  const onRequestSubmit = async (data: { email: string }) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const msg = await authService.requestVerifyEmail(data.email);
      setSuccessMessage(msg);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err.message || 'Failed to request email verification');
    } finally {
      setIsLoading(false);
    }
  };

  const onRegisterSubmit = async (data: z.infer<typeof registerSchema>) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      await authService.register(data);
      navigate(ROUTES.LOGIN, { replace: true, state: { message: 'Registration successful. You can now log in.' } });
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err.message || 'Registration failed');
    } finally {
      setIsLoading(false);
    }
  };

  // --- VIEW 2: FINAL REGISTRATION ---
  if (step === 'verify_success') {
    return (
      <div className="flex flex-col gap-6 w-full max-w-md mx-auto">
        <Card>
          <CardHeader>
            <CardTitle>Complete Profile</CardTitle>
            <CardDescription>Your email has been verified. Set up your account.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={registerForm.handleSubmit(onRegisterSubmit)}>
              <FieldGroup>
                <Controller name="name" control={registerForm.control} render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="name">Full Name</FieldLabel>
                    <Input {...field} id="name" placeholder="John Doe" disabled={isLoading} aria-invalid={fieldState.invalid} />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )} />

                <Controller name="email" control={registerForm.control} render={({ field }) => (
                  <Field>
                    <FieldLabel htmlFor="reg-email">Email Address</FieldLabel>
                    <Input {...field} id="reg-email" readOnly className="bg-gray-100" />
                  </Field>
                )} />

                <Controller name="password" control={registerForm.control} render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="reg-password">Password</FieldLabel>
                    <Input {...field} id="reg-password" type="password" placeholder="••••••••" disabled={isLoading} aria-invalid={fieldState.invalid} />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )} />

                {errorMessage && (
                  <div className="text-sm text-red-500 text-center p-2 bg-red-50 rounded">
                    {errorMessage}
                  </div>
                )}

                <Field>
                  <Button type="submit" disabled={isLoading} className="w-full">
                    {isLoading ? "Completing..." : "Complete Registration"}
                  </Button>
                </Field>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  // --- VIEW 1: REQUEST EMAIL ---
  return (
    <div className="flex flex-col gap-6 w-full max-w-md mx-auto">
      <Card>
        <CardHeader>
          <CardTitle>Create an account</CardTitle>
          <CardDescription>Enter your email to receive a verification link</CardDescription>
        </CardHeader>
        <CardContent>
          {successMessage ? (
            <div className="flex flex-col items-center justify-center p-6 text-center space-y-4">
              <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mb-2">
                <span className="text-blue-500 text-2xl">✓</span>
              </div>
              <h3 className="text-xl font-bold">Check your email</h3>
              <p className="text-sm text-gray-500">
                {successMessage}
              </p>
            </div>
          ) : (
            <form onSubmit={requestForm.handleSubmit(onRequestSubmit)}>
              <FieldGroup>
                <Controller name="email" control={requestForm.control} render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="req-email">Email address</FieldLabel>
                    <Input {...field} id="req-email" type="email" placeholder="m@example.com" disabled={isLoading} aria-invalid={fieldState.invalid} />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )} />

                {errorMessage && (
                  <div className="text-sm text-red-500 text-center p-2 bg-red-50 rounded">
                    {errorMessage}
                  </div>
                )}

                <Field>
                  <Button type="submit" disabled={isLoading} className="w-full">
                    {isLoading ? "Sending..." : "Send Verification Email"}
                  </Button>
                  <FieldDescription className="text-center">
                    Already have an account?{" "}
                    <Link to={ROUTES.LOGIN} className="underline">Sign in</Link>
                  </FieldDescription>
                </Field>
              </FieldGroup>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
