from pydantic_ai import exceptions as ai_errors

_MODEL_ERRORS: list[tuple[type[Exception], str]] = [
    (ai_errors.UserError, 'Agent nicht vollständig eingerichtet (z. B. fehlender API-Key) – siehe Agent-Log.'),
    (ai_errors.ModelAuthenticationError, 'Der Modell-Anbieter lehnt den API-Key ab. Bitte DEEPSEEK_API_KEY prüfen.'),
    (ai_errors.ModelQuotaExceededError, 'Guthaben oder Kontingent beim Modell-Anbieter ist aufgebraucht.'),
    (ai_errors.ModelRateLimitError, 'Zu viele Anfragen an den Modell-Anbieter. Bitte kurz warten.'),
    (ai_errors.ModelNotFoundError, 'Das Modell aus SMILE_MODEL gibt es beim Anbieter nicht.'),
    (
        ai_errors.ModelConnectionError,
        'Der Modell-Anbieter ist nicht erreichbar (Internet, Proxy oder Firewall prüfen).',
    ),
    (ai_errors.ModelRequestTimeout, 'Der Modell-Anbieter hat nicht rechtzeitig geantwortet.'),
    (ai_errors.ModelUnavailableError, 'Der Modell-Anbieter ist gerade überlastet. Bitte später erneut versuchen.'),
    (ai_errors.ModelServerError, 'Der Modell-Anbieter hat gerade Probleme. Bitte später erneut versuchen.'),
]
_HTTP_STATUS_MESSAGES = {
    401: 'Der Modell-Anbieter lehnt den API-Key ab. Bitte DEEPSEEK_API_KEY prüfen.',
    402: 'Guthaben beim Modell-Anbieter ist aufgebraucht (DeepSeek: „Insufficient Balance“).',
    403: 'Der API-Key hat keinen Zugriff auf dieses Modell.',
}


def model_error_message(exc: BaseException) -> str:
    for error_type, message in _MODEL_ERRORS:
        if isinstance(exc, error_type):
            return message
    if isinstance(exc, ai_errors.ModelHTTPError) and exc.status_code in _HTTP_STATUS_MESSAGES:
        return _HTTP_STATUS_MESSAGES[exc.status_code]
    return 'SMILE konnte gerade nicht antworten.'
