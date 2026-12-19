"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth, userFromAccessToken } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api";
import { type AuthSession, authApi } from "@/lib/authApi";
import { userApi } from "@/lib/userApi";

export function isSameActiveAuthSession(
  expected: AuthSession,
  current: AuthSession,
): boolean {
  return (
    expected.signedIn &&
    current.signedIn &&
    expected.sessionId !== null &&
    current.sessionId === expected.sessionId
  );
}

export function isTemporaryProfileError(error: unknown): boolean {
  if (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "SessionChangedError"
  ) {
    return false;
  }
  if (error instanceof ApiError) {
    return error.status === 0 || error.status >= 500;
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof (error as { status?: unknown }).status === "number"
  ) {
    const status = (error as { status: number }).status;
    return status === 0 || status >= 500;
  }
  return true;
}

export function RegisterForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { setUser } = useAuth();

  const currentYear = new Date().getFullYear();

  const validateForm = (formData: FormData): Record<string, string> => {
    const newErrors: Record<string, string> = {};

    const firstName = formData.get("firstName") as string;
    const lastName = formData.get("lastName") as string;
    const login = formData.get("login") as string;
    const password = formData.get("password") as string;
    const confirmPassword = formData.get("confirmPassword") as string;

    const trimmedFirst = firstName?.trim() ?? "";
    const trimmedLast = lastName?.trim() ?? "";
    const fullName = `${trimmedFirst} ${trimmedLast}`.trim();

    if (!trimmedFirst) {
      newErrors.firstName = "Имя не может быть пустым";
    } else if (/\s/.test(trimmedFirst)) {
      newErrors.firstName = "Имя не должно содержать пробелы";
    }

    if (!trimmedLast) {
      newErrors.lastName = "Фамилия не может быть пустой";
    } else if (/\s/.test(trimmedLast)) {
      newErrors.lastName = "Фамилия не должна содержать пробелы";
    } else if (fullName.length > 120) {
      newErrors.lastName = "Имя и фамилия не должны превышать 120 символов";
    }

    const trimmedLogin = login?.trim() ?? "";
    if (!trimmedLogin) {
      newErrors.login = "Логин не может быть пустым";
    } else if (/\s/.test(trimmedLogin)) {
      newErrors.login = "Логин не должен содержать пробелы";
    } else if (trimmedLogin.length < 4) {
      newErrors.login = "Логин должен содержать не менее 4 символов";
    } else if (trimmedLogin.length > 64) {
      newErrors.login = "Логин не должен превышать 64 символа";
    }

    if (!password || password.trim() === "") {
      newErrors.password = "Пароль не может быть пустым";
    } else if (/\s/.test(password)) {
      newErrors.password = "Пароль не должен содержать пробелы";
    } else if (password.length < 8) {
      newErrors.password = "Пароль должен содержать не менее 8 символов";
    } else if (new TextEncoder().encode(password).length > 72) {
      newErrors.password =
        "Пароль слишком длинный. Используйте до 72 байт в UTF-8.";
    }

    if (!confirmPassword || confirmPassword.trim() === "") {
      newErrors.confirmPassword = "Подтвердите пароль";
    } else if (password !== confirmPassword) {
      newErrors.confirmPassword = "Пароли не совпадают";
    }

    return newErrors;
  };

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const formData = new FormData(e.currentTarget);
    const validationErrors = validateForm(formData);

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setIsLoading(true);

    try {
      const firstName = formData.get("firstName") as string;
      const lastName = formData.get("lastName") as string;
      const name = `${firstName.trim()} ${lastName.trim()}`;
      const login = formData.get("login") as string;
      const password = formData.get("password") as string;

      // Registration already signs the new account in; no second login is needed.
      const auth = await authApi.register({
        login,
        password,
        name,
        joinYear: currentYear,
      });
      const registeredSession = authApi.readSession();
      if (!registeredSession.signedIn || !registeredSession.sessionId) {
        return;
      }

      try {
        const registeredUser = await userApi.get_me();
        if (
          !isSameActiveAuthSession(registeredSession, authApi.readSession())
        ) {
          return;
        }
        setUser({
          id: String(registeredUser.id),
          login: registeredUser.login,
          name: registeredUser.name,
          role: registeredUser.role,
          isTelegramLinked: registeredUser.isTelegramLinked,
          avatarSeed: registeredUser.avatarSeed,
          avatarUrl: registeredUser.avatarUrl,
        });
      } catch (profileError) {
        // Restore from the issued JWT ONLY when the registered session is still active
        // and get_me failed due to a transient network/server error (never after logout,
        // account switch, SessionChangedError, or auth rejection).
        if (
          !isSameActiveAuthSession(registeredSession, authApi.readSession()) ||
          !isTemporaryProfileError(profileError)
        ) {
          return;
        }
        const tokenUser = userFromAccessToken(auth.accessToken);
        if (!tokenUser) {
          return;
        }
        setUser(tokenUser);
      }

      if (!isSameActiveAuthSession(registeredSession, authApi.readSession())) {
        return;
      }
      router.push("/");
    } catch (error) {
      setErrors({
        form: error instanceof Error ? error.message : "Ошибка при регистрации",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const clearError = (field: string) => {
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  return (
    <div className="flex w-full items-center justify-center p-4">
      <Card className="w-full max-w-[750px] md:max-w-[500px] lg:max-w-[750px]">
        <CardContent className="pt-6">
          <div className="flex justify-center mb-6">
            <BrandLogo className="h-[180px] w-[180px]" />
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            {errors.form && (
              <div
                className="text-sm text-destructive bg-destructive/10 p-3 rounded-md border border-destructive/20"
                role="alert"
              >
                {errors.form}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="firstName" className="md:text-lg lg:text-lg">
                  Имя <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="firstName"
                  name="firstName"
                  type="text"
                  placeholder="Иван"
                  autoComplete="given-name"
                  onChange={() => clearError("firstName")}
                  className={`${errors.firstName ? "border-destructive" : ""} text-base lg:text-lg`}
                  disabled={isLoading}
                  aria-invalid={Boolean(errors.firstName)}
                  aria-describedby={
                    errors.firstName ? "first-name-error" : undefined
                  }
                />
                {errors.firstName && (
                  <p
                    id="first-name-error"
                    className="text-sm md:text-base lg:text-base text-destructive"
                    role="alert"
                  >
                    {errors.firstName}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="lastName" className="md:text-lg lg:text-lg">
                  Фамилия <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="lastName"
                  name="lastName"
                  type="text"
                  placeholder="Иванов"
                  autoComplete="family-name"
                  onChange={() => clearError("lastName")}
                  className={`${errors.lastName ? "border-destructive" : ""} text-base lg:text-lg`}
                  disabled={isLoading}
                  aria-invalid={Boolean(errors.lastName)}
                  aria-describedby={
                    errors.lastName ? "last-name-error" : undefined
                  }
                />
                {errors.lastName && (
                  <p
                    id="last-name-error"
                    className="text-sm md:text-base lg:text-base text-destructive"
                    role="alert"
                  >
                    {errors.lastName}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="login" className="md:text-lg lg:text-lg">
                Логин <span className="text-destructive">*</span>
              </Label>
              <Input
                id="login"
                name="login"
                type="text"
                placeholder="Ваш логин"
                autoComplete="username"
                onChange={() => clearError("login")}
                className={`${errors.login ? "border-destructive" : ""} text-base lg:text-lg`}
                disabled={isLoading}
                aria-invalid={Boolean(errors.login)}
                aria-describedby={
                  errors.login ? "register-login-error" : undefined
                }
              />
              {errors.login && (
                <p
                  id="register-login-error"
                  className="text-sm md:text-base lg:text-base text-destructive"
                  role="alert"
                >
                  {errors.login}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="md:text-lg lg:text-lg">
                Пароль <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Не менее 8 символов"
                  autoComplete="new-password"
                  onChange={() => clearError("password")}
                  className={`pr-10 ${errors.password ? "border-destructive" : ""} text-base lg:text-lg`}
                  disabled={isLoading}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={
                    errors.password ? "register-password-error" : undefined
                  }
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  disabled={isLoading}
                  aria-label={
                    showPassword ? "Скрыть пароль" : "Показать пароль"
                  }
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && (
                <p
                  id="register-password-error"
                  className="text-sm md:text-base lg:text-base text-destructive"
                  role="alert"
                >
                  {errors.password}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="confirmPassword"
                className="md:text-lg lg:text-lg"
              >
                Повторите пароль <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Введите пароль ещё раз"
                  autoComplete="new-password"
                  onChange={() => clearError("confirmPassword")}
                  className={`pr-10 ${errors.confirmPassword ? "border-destructive" : ""} text-base lg:text-lg`}
                  disabled={isLoading}
                  aria-invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={
                    errors.confirmPassword
                      ? "confirm-password-error"
                      : undefined
                  }
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  disabled={isLoading}
                  aria-label={
                    showConfirmPassword
                      ? "Скрыть подтверждение пароля"
                      : "Показать подтверждение пароля"
                  }
                  aria-pressed={showConfirmPassword}
                >
                  {showConfirmPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
              {errors.confirmPassword && (
                <p
                  id="confirm-password-error"
                  className="text-sm md:text-base lg:text-base text-destructive"
                  role="alert"
                >
                  {errors.confirmPassword}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full text-base lg:text-lg"
              size="lg"
              disabled={isLoading}
            >
              {isLoading ? "Регистрация..." : "Зарегистрироваться"}
            </Button>
          </form>

          <div className="text-center mt-6 text-sm md:text-base lg:text-lg">
            <span className="text-muted-foreground">Уже есть аккаунт? </span>
            <Link
              href="/login"
              className="text-primary hover:underline font-medium"
            >
              Войти
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
