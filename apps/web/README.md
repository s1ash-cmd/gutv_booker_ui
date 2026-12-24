# gutv_booker_ui — `apps/web`

Основное веб-приложение **GUtv booker** на Next.js 16 (App Router) и React 19.

Полная документация по архитектуре, экосистеме, переменным окружения, сессиям, тестам и деплою находится в корневом [README.md](../../README.md).

## Быстрые команды (из каталога `apps/web`)

```bash
npm ci                           # установка зависимостей
npm run dev                      # локальный запуск на http://localhost:3000
npm test                         # graphql:check + регрессионные тесты (бэкенд не нужен)
npx next typegen && npx tsc --noEmit
npm run lint                     # biome check
npm run format                   # biome format --write
npm run build                    # production-сборка (next build --webpack)
```

## Обновление GraphQL-типов

```bash
# После изменения graphql/operations.graphql:
npm run graphql:generate
npm test

# Если изменилась схема GUtv_backend_dotnet (запущенного локально в Development на :5143):
curl -fsS 'http://localhost:5143/graphql?sdl' -o graphql/schema.graphql
npm run graphql:generate
npm test
```
