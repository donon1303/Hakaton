# Ошибки API

Клиент читает HTTP-статус и стабильный `error.code`. Поле `message` можно показать участнику. Значения из невалидных запросов и сообщения провайдера модели в тело ошибки не включаются. В деморежиме ответ также содержит заголовок `X-Identity-Mode: demo`.

```json
{
  "error": {
    "code": "PROJECT_ACCESS_DENIED",
    "message": "Пользователь не является участником проекта",
    "responsible": null,
    "details": {}
  }
}
```

| HTTP | Код | Когда возникает |
| --- | --- | --- |
| 401 | DEMO_USER_REQUIRED | Отсутствует X-Demo-User-Id |
| 401 | USER_NOT_FOUND | Неизвестный демопользователь |
| 403 | PROJECT_ACCESS_DENIED | Пользователь вне команды |
| 403 | DECISION_CREATE_FORBIDDEN, DECISION_CONFIRMATION_FORBIDDEN | Недостаточно прав создать или подтвердить решение |
| 403 | TASK_WRITE_FORBIDDEN | Изменение задачи или сдача результата другим участником |
| 403 | PROPOSAL_CONFIRMATION_FORBIDDEN | Недостаточно прав подтвердить предложение |
| 404 | PROJECT_NOT_FOUND, TASK_NOT_FOUND | Объект не найден по указанному ID |
| 404 | DECISION_NOT_FOUND, DOCUMENT_NOT_FOUND | Объект отсутствует либо закрыт для текущего участника |
| 404 | CONVERSATION_NOT_FOUND | У пользователя нет такой беседы в указанном контексте |
| 404 | PROPOSAL_NOT_FOUND, SUBMISSION_NOT_FOUND | Неизвестный ID предложения или сдачи |
| 409 | DECISION_ALREADY_REJECTED | Попытка подтвердить отклонённое решение |
| 409 | DECISION_ALREADY_CONFIRMED | Решение уже подтверждено с другим ключом |
| 409 | IDEMPOTENCY_CONFLICT | Участник уже использовал этот ключ для другого решения |
| 409 | INVALID_TASK_TRANSITION | Переход недоступен из текущего состояния либо зависимость ещё открыта |
| 409 | INVALID_PROPOSAL_STATE | Предложение нельзя применить в этом состоянии |
| 409 | NEEDS_CLARIFICATION | Для рецензирования текста сдачи нужно определить критерии приёмки |
| 422 | INVALID_REQUEST | Отсутствуют обязательные поля или Idempotency-Key, неверный тип или лишнее поле тела |
| 422 | INVALID_RECAP_CURSOR | Предложенная новая позиция курсора не соответствует видимому событию проекта |
| 503 | AI_UNAVAILABLE | Нет серверного ключа, недоступна модель либо получен непригодный ответ |
| 503 | STORAGE_UNAVAILABLE | Сбой доступа к хранилищу. Проверьте DATABASE_URL и миграции |
| 404, 405 | HTTP_ERROR | Неизвестный путь или неподдерживаемый метод |

В успешной сводке `briefing.status = needsClarification` означает, что задача ожидает решения. Клиент получает HTTP 200 и поле `briefing.responsible`. Для повторного подтверждения после потери связи отправьте прежний `Idempotency-Key` от той же демоличности.
