# AI TeamLead · backend для демонстрации 5 декабря

Один сервер FastAPI хранит общую историю проекта для нескольких клиентов Electron. На старте у Backend есть черновик решения о формате API, а у Артёма заблокирована FE-12. После подтверждения Артём получает сводку с причиной разблокировки, источником и следующим шагом. Основной сценарий работает без ключа модели.

## Первый запуск на Windows

Нужны Python 3.12+ и PowerShell. Выполните из корня репозитория. Все последующие команды выполняются из `backend`. Виртуальное окружение можно использовать без активации.

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m scripts.seed_demo
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

В macOS и Linux создайте окружение через `python3.12 -m venv .venv`, скопируйте конфигурацию через `cp .env.example .env` и используйте `.venv/bin/python` в остальных командах.

- API работает по адресу [http://127.0.0.1:8000/api](http://127.0.0.1:8000/api/health).
- Интерактивная документация — [Swagger UI](http://127.0.0.1:8000/docs). Машиночитаемая схема — [OpenAPI](http://127.0.0.1:8000/openapi.json).
- Тесты запускаются отдельно через `.\.venv\Scripts\python -m pytest -q`. Для каждого теста создаётся временная БД. Тестовые запросы к модели используют подмену SDK.

## Деморежим

| X-Demo-User-Id | Роль в демонстрации |
| --- | --- |
| backend | Автор решения, подтверждает решения и предложения |
| frontend | Артём, исполнитель FE-12, читает свою сводку и сдаёт результат |
| outsider | Демопользователь вне проекта, получает 403 при обращении к проекту |

Заголовок выбирает личность в деморежиме. Каждый ответ API помечен `X-Identity-Mode: demo`. Любой клиент доверенной локальной сети может выбрать любую демоличность. Для публичного сервера требуются HTTPS и настоящая авторизация. Личные настройки помощи и доступ к изменениям проекта хранятся отдельно.

## Сценарий в curl

Команды ниже рассчитаны на **Bash** (в Windows подойдёт Git Bash). Оставьте сервер в первом терминале. Начните со свежей демобазы. Повторный seed сохраняет уже достигнутый прогресс. Для новой репетиции укажите в `DATABASE_URL` новое имя файла, примените миграции, выполните seed и перезапустите сервер.

```bash
base=http://127.0.0.1:8000/api
be='X-Demo-User-Id: backend'
fe='X-Demo-User-Id: frontend'
json='Content-Type: application/json'
key='Idempotency-Key: decision-17-confirm-backend'
project="$base/projects/project-1"
task="$base/tasks/FE-12"
decision="$base/decisions/decision-17"

curl -sS "$base/health"
curl -sS -H "$fe" "$base/me"
curl -sS -H "$fe" "$base/projects"
curl -sS -H "$fe" "$project/team"
curl -sS -H "$fe" "$project/sprint"
curl -sS -H "$be" "$decision"
curl -sS -H "$fe" "$task"
curl -sS -H "$fe" "$project/recap"

curl -sS -X POST -H "$be" -H "$key" "$decision/confirm"
curl -sS -X POST -H "$be" -H "$key" "$decision/confirm"
curl -sS -H "$fe" "$project/recap"
curl -sS -H "$fe" "$base/documents/doc-1"
curl -sS -X POST -H "$fe" "$task/agent-brief"

# На свежей базе у первого события throughEventId = 1.
# При повторном показе подставьте throughEventId из только что полученной сводки.
curl -sS -X POST -H "$fe" -H "$json" -d '{"throughEventId":1}' "$project/recap/read"
curl -sS -H "$fe" "$project/recap"

curl -sS -X PATCH -H "$fe" -H "$json" -d '{"status":"in_progress"}' "$task"
curl -sS -X POST -H "$fe" -H "$json" -d '{"description":"Подключил загрузку сводки","comment":"Готово к проверке"}' "$task/submissions"
curl -sS -H "$fe" "$task/submissions"
curl -sS -X PATCH -H "$fe" -H "$json" -d '{"status":"review"}' "$task"

# Вручную создайте ещё один черновик. Подставьте его id в новый запрос подтверждения.
curl -sS -X POST -H "$be" -H "$json" -d '{"title":"Пагинация","description":"Размер страницы согласован","documentId":"doc-1"}' "$project/decisions"
curl -sS -i -H 'X-Demo-User-Id: outsider' "$project"
```

Для проверки сохранения остановите uvicorn через Ctrl+C и запустите той же командой из той же директории. Повторите GET решения, задачи, submissions и сводки. Сохраняются статус, результат участника и персональная отметка просмотра. После смены статуса задачи в сводке появятся новые события. Подтверждение с прежним ключом можно повторить и после перезапуска.

## Контракт Electron

Задайте в клиенте базу API, например `API_BASE_URL=http://127.0.0.1:8000/api`. Точка интеграции в ветке `work_frontend` — `frontend/src/data/workspace.ts:loadWorkspace()`. В текущей сборке она возвращает статический объект. Для подключения frontend-команде потребуется заменить загрузчик, передавать заголовок демопользователя и разрешить адрес сервера в директиве CSP `connect-src` Electron.

| Поле экрана | Данные сервера |
| --- | --- |
| user, project, sprint | Одноимённые поля сводки. У спринта упорядоченные milestones |
| briefing | status определяет экран. summary может быть null. Дату показа форматирует клиент |
| change, decision, source | changes, graph.nodes, decision.document. Открывать относительный url документа на origin сервера, передавая демозаголовок |
| task | nextTask. Кнопка подготовки поручения берёт promptText из POST agent-brief |
| отметка просмотра | Отправить throughEventId отображённой сводки. Позже поступившие события останутся непрочитанными |

До подтверждения frontend видит `needsClarification` и ответственного. Карточка закрытого черновика и его текст скрыты. После прочтения интерфейс должен обработать `empty` и пустой массив изменений. Примеры ответов приведены в [контракте](docs/frontend-contract.json), отдельный сценарий — в [карте QA](docs/qa-scenario.md).

## Сеть и хранилище

Для двух компьютеров запустите `.\.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000`. Укажите на клиентах адрес компьютера с сервером, например `http://192.168.1.20:8000/api`. При необходимости разрешите входящий TCP-порт 8000 в частной сети Windows. Все клиенты используют один сервер и файл БД.

В `.env` параметр `ALLOWED_ORIGINS` содержит список origin клиентов через запятую, включая схему и порт, например `http://localhost:5173,teamlead://app`. Перезапустите сервер после изменения. Credentials отключены. На LAN в список входит фактический origin страницы клиента.

По умолчанию `DATABASE_URL=sqlite:///./teamlead.db`. Относительный путь отсчитывается от рабочего каталога. Для PostgreSQL установите драйвер `.\.venv\Scripts\python -m pip install "psycopg[binary]>=3,<4"`, создайте БД и задайте `DATABASE_URL=postgresql+psycopg://user:password@localhost/teamlead`. Выполните миграции и seed в этой БД. Смена URL переключает хранилище. Процедура демонстрации проверяется на SQLite.

## Опциональный ИИ

Задайте в серверном `.env` переменные `OPENAI_API_KEY=<ваш ключ>` и `OPENAI_MODEL=gpt-4.1-mini` (либо доступную вашему аккаунту модель со структурированными ответами). На клиент ключ не передаётся. Без ключа операции с моделью возвращают 503 с кодом `AI_UNAVAILABLE`. Поручение внешнему агенту собирается из данных задачи и доступных источников.

Чат получает контекст выбранного проекта и последние 12 сообщений владельца в выбранной беседе. Сервер сопоставляет упомянутые моделью ID с доступными документами и решениями. Текст ответа помечен как `aiSuggestion`. В `message.evidence.confirmedDecisions` и `unconfirmedDecisions` записан статус цитируемых решений на момент ответа. В первом запросе достаточно передать проект и вопрос. Для продолжения передайте полученный `conversationId` в следующем POST.

```bash
curl -sS -X POST -H "$fe" -H "$json" -d '{"projectId":"project-1","text":"Почему стала доступна FE-12?"}' "$base/chat/messages"
# Вместо ID используйте conversationId из ответа.
curl -sS -H "$fe" "$base/chat/conversations/ID"
# Вместо ID сдачи подставьте id из POST submissions.
curl -sS -X POST -H "$fe" "$base/submissions/ID/review"
```

Проверка сдачи использует переданные текстовые материалы. Возвращает `reviewedMaterials` и замечания по критериям. Для сдачи только со ссылкой статус — `insufficientMaterials`. Окончательный переход в `done` выполняет человек.

Коды ответов и ошибки описаны в [справочнике API](docs/api-errors.md).
