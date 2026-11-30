# Сторож патчей в Yandex Cloud (24/7)

Функция раз в 5 минут проверяет, не вышел ли новый патч Deadlock, и запускает
деплой сайта. После деплоя telegram-бот сам отправляет пост в канал.

Работает без вашего компьютера. Нужен только аккаунт Yandex Cloud (тот же, где
живёт API статистики).

## Что понадобится

1. **Токен GitHub** с доступом к репозиторию `1YAZVA/deadlockru.ru`.
   Лучше создать fine-grained token (GitHub → Settings → Developer settings →
   Fine-grained tokens → Generate new token):
   - Repository access: Only select repositories → `1YAZVA/deadlockru.ru`
   - Permissions: **Actions — Read and write**, **Contents — Read-only**
   - Expiration: на ваш выбор (например, 1 год)
2. Аккаунт Yandex Cloud с активным каталогом (folder).

## Шаг 1. Создать функцию

Консоль Yandex Cloud → **Cloud Functions** → **Создать функцию**:

| поле | значение |
|---|---|
| Имя | `deadlock-patch-watch` |
| Описание | сторож новых патчей Deadlock |

Внутри функции → **Создать версию**:

| поле | значение |
|---|---|
| Среда выполнения | `Node.js 22` |
| Способ | Редактор кода |
| Файл | `index.js` — вставить содержимое `scripts/yandex-patch-watch/index.js` |
| Точка входа | `index.handler` |
| Таймаут | `60` секунд |
| Память | `128 МБ` |
| Переменные окружения | `GH_TOKEN` = ваш токен, `REPO` = `1YAZVA/deadlockru.ru` |

Сохранить версию и сделать её активной.

## Шаг 2. Проверить вручную

Во вкладке **Тестирование** вызвать функцию с пустым событием `{}`.

В логе должно быть примерно:

```
2026-12-01T... новые постов нет (последний «Minor Update - 11-30-2026»)
```

Если так — функция работает.

## Шаг 3. Таймер каждые 5 минут

1. Создать сервисный аккаунт: **Identity and Access Management** →
   **Сервисные аккаунты** → Создать. Роль: `functions.functionInvoker`
   (можно на каталог).
2. **Cloud Functions** → **Триггеры** → **Создать триггер** → **Таймер**:

| поле | значение |
|---|---|
| Имя | `deadlock-patch-watch-timer` |
| Расписание (cron) | `*/5 * * * *` |
| Функция | `deadlock-patch-watch` |
| Версия | актуальная |
| Сервисный аккаунт | созданный на шаге 1 |

Сохранить.

## Шаг 4. Отключить локальную задачу (если она больше не нужна)

В PowerShell:

```powershell
Disable-ScheduledTask -TaskName "DeadlockruPatchWatch"
```

или удалить совсем:

```powershell
Unregister-ScheduledTask -TaskName "DeadlockruPatchWatch" -Confirm:$false
```

Папку `C:\Users\asita\deadlockru-bot` после этого можно удалить.

## Замечания

- Функция ничего не публикует сама: она только запускает деплой. Перевод и
  отправку в Telegram делает сайт и бот, поэтому дублей не будет.
- Если деплой уже идёт или запускался меньше 10 минут назад, функция ждёт —
  так она не плодит лишние сборки.
- Логи функции: Cloud Functions → функция → **Логи**.
- Стоимость: при вызове раз в 5 минут это единицы рублей в месяц
  (в бесплатном лимите Yandex Cloud обычно укладывается).
