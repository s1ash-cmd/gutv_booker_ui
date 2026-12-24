"use client";

import {
  CalendarDays,
  CheckCircle,
  Copy,
  ExternalLink,
  KeyRound,
  LockKeyhole,
  Shield,
  Unlink,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import type {
  TelegramLinkCodeResponse,
  UserResponseDto,
} from "@/app/models/user/user";
import { ErrorMessage } from "@/components/ErrorMessage";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import {
  ProfileLinkRow,
  ProfileRow,
  ProfileSection,
} from "@/components/profile/ProfileSection";
import { SessionsPanel } from "@/components/profile/SessionsPanel";
import { TelegramPanel } from "@/components/profile/TelegramPanel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { backLabelFor, goBack, readFrom } from "@/lib/backLink";
import { invalidateUserCaches, queryCache } from "@/lib/queryCache";
import { getRoleLabel, hasRoninAccess } from "@/lib/roles";
import { userApi } from "@/lib/userApi";
import { getErrorMessage } from "@/lib/userFacingMessages";

const AvatarEditor = dynamic(
  () =>
    import("@/components/profile/AvatarEditor").then((mod) => mod.AvatarEditor),
  { ssr: false },
);

const PasswordForm = dynamic(
  () =>
    import("@/components/auth/PasswordForm").then((mod) => mod.PasswordForm),
  { ssr: false },
);

const PROFILE_CACHE_KEY = "profile:me";
const PROFILE_CACHE_TTL_MS = 30_000;

export default function ProfilePage() {
  // useSearchParams needs a Suspense boundary on a statically rendered page.
  return (
    <Suspense>
      <ProfileContent />
    </Suspense>
  );
}

function ProfileContent() {
  const { setUser } = useAuth();
  const router = useRouter();
  const from = readFrom(useSearchParams().get("from"));
  const [userData, setUserData] = useState<UserResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [showUnlinkDialog, setShowUnlinkDialog] = useState(false);
  const [telegramCode, setTelegramCode] =
    useState<TelegramLinkCodeResponse | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [sessionsVersion, setSessionsVersion] = useState(0);
  const [showAvatarDialog, setShowAvatarDialog] = useState(false);
  const [copied, setCopied] = useState(false);
  const requestVersion = useRef(0);

  const updateUser = (data: UserResponseDto) => {
    requestVersion.current += 1;
    invalidateUserCaches();
    queryCache.set(PROFILE_CACHE_KEY, data, PROFILE_CACHE_TTL_MS);
    setUserData(data);
    setUser({
      id: String(data.id),
      login: data.login,
      name: data.name,
      role: data.role,
      isTelegramLinked: data.isTelegramLinked,
      avatarSeed: data.avatarSeed,
      avatarUrl: data.avatarUrl,
    });
  };

  useEffect(() => {
    let active = true;
    const cached = queryCache.peek<UserResponseDto>(PROFILE_CACHE_KEY);
    if (cached) {
      setUserData(cached.data);
      setLoading(false);
    }
    const fetchUser = async (background = false) => {
      const version = ++requestVersion.current;
      const isCurrent = () => active && requestVersion.current === version;
      try {
        const data = await userApi.get_me();
        if (isCurrent()) {
          queryCache.set(PROFILE_CACHE_KEY, data, PROFILE_CACHE_TTL_MS);
          setUserData(data);
          setError(null);
          setUser({
            id: String(data.id),
            login: data.login,
            name: data.name,
            role: data.role,
            isTelegramLinked: data.isTelegramLinked,
            avatarSeed: data.avatarSeed,
            avatarUrl: data.avatarUrl,
          });
        }
      } catch (err) {
        if (isCurrent() && !background)
          setError(getErrorMessage(err, "Ошибка загрузки данных"));
      } finally {
        if (isCurrent()) setLoading(false);
      }
    };
    if (!cached?.fresh) {
      void fetchUser(Boolean(cached));
    }
    const onFocus = () => {
      void fetchUser(true);
    };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
    };
  }, [setUser]);

  const handleGenerateTelegramCode = async () => {
    try {
      setActionLoading(true);
      setError(null);
      const result = await userApi.generate_telegram_code();
      setTelegramCode(result);
      setShowLinkDialog(true);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Не удалось сгенерировать код"));
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnlinkTelegram = async () => {
    try {
      setActionLoading(true);
      setError(null);
      await userApi.unlink_telegram();
      setShowUnlinkDialog(false);

      const data = await userApi.get_me();
      updateUser(data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Не удалось отвязать Telegram"));
    } finally {
      setActionLoading(false);
    }
  };

  const handleCopyCode = async () => {
    if (telegramCode?.code) {
      try {
        await navigator.clipboard.writeText(telegramCode.code);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        setError("Не удалось скопировать код. Скопируйте его вручную.");
      }
    }
  };

  const handleOpenTelegram = () => {
    if (telegramCode?.deepLink) {
      window.open(telegramCode.deepLink, "_blank", "noopener,noreferrer");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!userData) {
    return (
      <div className="flex items-center justify-center min-h-screen p-6">
        <ErrorMessage message={error || "Пользователь не найден"} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pb-8">
      <ProfileHeader
        user={userData}
        backHref={from ?? undefined}
        backLabel={from ? backLabelFor(from) : undefined}
        onBack={from ? () => goBack(router, from, from) : undefined}
        action={
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => setShowAvatarDialog(true)}
          >
            <span className="sm:hidden">Аватар</span>
            <span className="hidden sm:inline">Изменить аватар</span>
          </Button>
        }
      />
      {error && <ErrorMessage message={error} className="mb-4" />}
      <div className="space-y-6">
        <ProfileSection title="Аккаунт">
          <ProfileRow
            icon={<Shield />}
            label="Роль"
            value={getRoleLabel(userData.role)}
          />
          <ProfileRow
            icon={<KeyRound />}
            label="Доступ к Ronin"
            value={hasRoninAccess(userData.role) ? "Есть" : "Нет"}
          />
          <ProfileRow
            icon={<LockKeyhole />}
            label="Пароль"
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPasswordDialog(true)}
              >
                Сменить пароль
              </Button>
            }
          />
          <ProfileLinkRow
            href="/dashboard/bookings/my"
            icon={<CalendarDays />}
            label="Мои бронирования"
          />
        </ProfileSection>
        <TelegramPanel
          user={userData}
          ownProfile
          action={
            userData.isTelegramLinked ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={actionLoading}
                onClick={() => setShowUnlinkDialog(true)}
              >
                Отвязать
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={actionLoading}
                onClick={handleGenerateTelegramCode}
              >
                {actionLoading ? "Генерация кода…" : "Подключить"}
              </Button>
            )
          }
        />
        <SessionsPanel key={sessionsVersion} />
      </div>
      {showPasswordDialog && (
        <Dialog open={showPasswordDialog} onOpenChange={setShowPasswordDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Сменить пароль</DialogTitle>
              <DialogDescription>
                Вы останетесь в аккаунте на этом устройстве. Остальные сеансы
                завершатся.
              </DialogDescription>
            </DialogHeader>
            <PasswordForm
              login={userData.login}
              onSaved={() => {
                setShowPasswordDialog(false);
                setSessionsVersion((version) => version + 1);
                toast.success("Пароль изменён");
              }}
            />
          </DialogContent>
        </Dialog>
      )}
      {showAvatarDialog && (
        <AvatarEditor
          user={userData}
          open={showAvatarDialog}
          onOpenChange={setShowAvatarDialog}
          onSaved={updateUser}
        />
      )}

      <Dialog open={showLinkDialog} onOpenChange={setShowLinkDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Привязка Telegram</DialogTitle>
            <DialogDescription>
              Следуйте инструкциям ниже для привязки вашего Telegram аккаунта
            </DialogDescription>
          </DialogHeader>

          {telegramCode && (
            <div className="space-y-4">
              <div className="bg-primary/10 border border-primary/20 rounded-lg p-4">
                <p className="text-sm text-muted-foreground mb-2">
                  Ваш код привязки:
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 bg-background px-3 py-2 rounded text-lg font-mono font-bold">
                    {telegramCode.code}
                  </code>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleCopyCode}
                    aria-label="Скопировать код привязки"
                  >
                    {copied ? (
                      <CheckCircle className="w-4 h-4 text-green-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  Код действителен: {telegramCode.expiresIn}
                </p>
              </div>

              <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-4">
                <p className="text-sm font-medium mb-2">Инструкция:</p>
                <ol className="text-sm space-y-1 list-decimal list-inside">
                  {telegramCode.botUsername && (
                    <li>Откройте бота @{telegramCode.botUsername}</li>
                  )}
                  <li>
                    Отправьте команду:{" "}
                    <code className="bg-background px-1 py-0.5 rounded">
                      /link {telegramCode.code}
                    </code>
                  </li>
                  <li>Или нажмите кнопку ниже для автоматического открытия</li>
                </ol>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowLinkDialog(false);
                setTelegramCode(null);
              }}
            >
              Закрыть
            </Button>
            <Button
              onClick={handleOpenTelegram}
              disabled={!telegramCode?.deepLink}
            >
              <ExternalLink className="w-4 h-4 mr-2" />
              Открыть в Telegram
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showUnlinkDialog} onOpenChange={setShowUnlinkDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Отвязать Telegram?</DialogTitle>
            <DialogDescription>
              Вы уверены, что хотите отвязать свой Telegram аккаунт? Уведомления
              о бронированиях больше не будут приходить.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowUnlinkDialog(false)}
              disabled={actionLoading}
            >
              Отмена
            </Button>
            <Button
              variant="destructive"
              onClick={handleUnlinkTelegram}
              disabled={actionLoading}
            >
              {actionLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
                  Отвязка...
                </>
              ) : (
                <>
                  <Unlink className="w-4 h-4 mr-2" />
                  Отвязать
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
