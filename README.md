# gutv_booker_ui

Веб-интерфейс системы бронирования оборудования студии **ГУтв** (**GUtv booker**, `https://gutvbooker.ru`). Работает поверх GraphQL API [`GUtv_backend_dotnet`](https://github.com/s1ash-cmd/GUtv_backend_dotnet).

## Экосистема GUTV Booker

| Проект | Назначение | Адрес |
| --- | --- | --- |
| [**gutv_booker_ui**](https://github.com/s1ash-cmd/gutv_booker_ui) *(текущий)* | Веб-интерфейс бронирования техники | `https://gutvbooker.ru` |
| [**GUtv_backend_dotnet**](https://github.com/s1ash-cmd/GUtv_backend_dotnet) | GraphQL API, PostgreSQL и Telegram-бот | `https://gutvbooker.ru/graphql` |
| [**gutv_booker_event**](https://github.com/s1ash-cmd/gutv_booker_event) | Отдельный портал заявок на съёмку мероприятий и выездов | `https://event.gutvbooker.ru` |
| [**gutv-server-dashboard**](https://github.com/s1ash-cmd/gutv-server-dashboard) | Приватный дашборд мониторинга сервера и бэкапов | `https://dashboard.gutvbooker.ru` |

## Основные возможности

- **Каталог и карточки техники (`/`, `/equipment/[id]`):** поиск, категории, проверка доступности на выбранные даты, выбор конкретных инвентарных номеров, галерея фото и история использования экземпляров.
- **Корзина и бронирования (`/cart`, `/dashboard/bookings`):** оформление, редактирование и повтор заявок, статусы, история изменений и модерация для администраторов.
- **Календарь (`/calendar`, `/calendar/new`):** месячная сетка бронирований и недельный таймлайн по единицам оборудования.
- **Объявления и обратная связь (`/announcements`, `/feedback`):** лента новостей студии (с публикацией и фото для админов) и отправка обращений с вложениями.
- **Профиль и админ-панель (`/dashboard/profile`, `/dashboard`):** загрузка/обрезка аватара, привязка Telegram, управление активными сессиями, смена и сброс пароля, управление пользователями и каталогом техники.
- **Справочные разделы:** правила студии (`/rules`) и контакты (`/contacts`).

## Стек

- **Next.js 16** (App Router), **React 19**, **TypeScript**
- **Tailwind CSS 4**, **shadcn/ui** (Radix UI), **Uppy** (загрузка и обрезка фото)
- Типизированный **GraphQL**-клиент с кодогенерацией по локальной схеме
- **Biome** (линтер/форматтер), встроенный `node --test`

## Структура

```text
├── Makefile            # Быстрые команды сборки, запуска и проверок
├── apps/web/           # Основное веб-приложение Next.js
│   ├── graphql/        # Снимок схемы бэкенда и GraphQL-операции
│   ├── src/app/        # Страницы (main, auth, dashboard)
│   ├── src/components/ # UI-компоненты по разделам
│   ├── src/contexts/   # Состояние авторизации и корзины
│   ├── src/lib/        # API-клиенты, сгенерированные типы и утилиты
│   └── tests/          # Регрессионные автотесты
└── apps/api/           # Минимальная Go-заглушка (/health), в проде не используется
```

## Локальный запуск

Требуются **Node.js 22+**, **npm** и запущенный локально `GUtv_backend_dotnet` (по умолчанию `http://localhost:5143`).

1. Установите зависимости:
   ```bash
   make install
   ```
2. Создайте `apps/web/.env.local`:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:5143
   # NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=your_bot_username
   ```
3. Запустите dev-сервер (`http://localhost:3000`):
   ```bash
   make dev-web
   ```

## Проверки, GraphQL-типы и деплой

```bash
make test-web    # проверка GraphQL-типов + тесты (живой бэкенд не нужен)
make lint-web    # Biome
make build-web   # production-сборка
```

Обновление типов после изменения схемы бэкенда (из `apps/web`):
```bash
curl -fsS 'http://localhost:5143/graphql?sdl' -o graphql/schema.graphql
npm run graphql:generate
```

- **Деплой:** при пуше в `master` GitHub Actions на self-hosted раннере прогоняет тесты, typecheck, lint и сборку, выкладывает релиз под `gutv-ui.service` и проверяет доступность с автоматическим откатом при ошибке.
