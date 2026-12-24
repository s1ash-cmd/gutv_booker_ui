import {
  formatStudioDateKey,
  formatStudioTime,
  STUDIO_TIME_ZONE,
} from "./dateFormat";

export type ScheduleMoment = {
  startsToday: boolean;
  endsToday: boolean;
  label: string;
};

export function describeTodayScheduleItem(
  startTime: string,
  endTime: string,
  referenceIso: string,
): ScheduleMoment {
  const referenceDate = new Date(referenceIso);
  const todayKey = formatStudioDateKey(referenceDate);
  const startDate = new Date(startTime);
  const endDate = new Date(endTime);
  const startsToday =
    !Number.isNaN(startDate.getTime()) &&
    formatStudioDateKey(startDate) === todayKey;
  const endsToday =
    !Number.isNaN(endDate.getTime()) &&
    formatStudioDateKey(endDate) === todayKey;

  if (startsToday && endsToday) {
    return {
      startsToday,
      endsToday,
      label: `Выдача ${formatStudioTime(startDate)} · возврат до ${formatStudioTime(endDate)}`,
    };
  }
  if (startsToday) {
    return {
      startsToday,
      endsToday,
      label: `Выдача в ${formatStudioTime(startDate)}`,
    };
  }
  if (endsToday) {
    return {
      startsToday,
      endsToday,
      label: `Возврат до ${formatStudioTime(endDate)}`,
    };
  }
  return {
    startsToday: false,
    endsToday: false,
    label: `${formatStudioTime(startDate)} — ${formatStudioTime(endDate)}`,
  };
}

export function formatOverdueDuration(
  endTime: string,
  referenceIso: string,
): string {
  const endMs = Date.parse(endTime);
  const refMs = Date.parse(referenceIso);
  if (Number.isNaN(endMs) || Number.isNaN(refMs)) {
    return "Срок возврата прошёл";
  }
  const diffMinutes = Math.max(1, Math.floor((refMs - endMs) / 60_000));
  if (diffMinutes < 60) {
    return `Просрочено на ${diffMinutes} мин`;
  }
  const hours = Math.floor(diffMinutes / 60);
  if (hours < 24) {
    const minutes = diffMinutes % 60;
    return minutes > 0
      ? `Просрочено на ${hours} ч ${minutes} мин`
      : `Просрочено на ${hours} ч`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0
    ? `Просрочено на ${days} д ${remHours} ч`
    : `Просрочено на ${days} д`;
}

const dashboardHeaderDayFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: STUDIO_TIME_ZONE,
  day: "numeric",
  month: "long",
});

export function formatDashboardHeaderDate(referenceIso: string): string {
  const date = new Date(referenceIso);
  if (Number.isNaN(date.getTime())) return "";
  const day = dashboardHeaderDayFormatter.format(date);
  return `${day} · обновлено в ${formatStudioTime(date)} МСК`;
}
