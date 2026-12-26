"""Turns a failure into words for the person using the app. The original belongs in the log only:
provider errors carry account ids and billing details."""

BUSY = "The AI service is busy right now. Wait a minute, then ask again."
LIMIT = "RepoHawk's AI service has reached its usage limit. Wait a few minutes, then ask again."
SETUP = "The AI service is not set up correctly. Whoever runs this RepoHawk needs to check its API key."
SLOW = "The answer took too long. Try again, or ask about one file or part."
DOWN = "The AI service is not responding. Check your connection, then ask again in a minute."
UNKNOWN = "Something went wrong while answering. Ask again, and if it keeps happening, start a new chat."

BY_STATUS = {401: SETUP, 402: LIMIT, 403: SETUP, 408: SLOW, 429: BUSY, 504: SLOW}


def friendly_error(error: BaseException) -> str:
    seen = set()
    while error and id(error) not in seen:
        seen.add(id(error))
        status = getattr(error, "status_code", None)
        # A model router answers 502 when every provider is over its free limit.
        if status in (502, 503) and "rate_limit" in str(error):
            return BUSY
        if status in BY_STATUS:
            return BY_STATUS[status]
        if isinstance(status, int) and status >= 500:
            return DOWN
        name = type(error).__name__
        if isinstance(error, TimeoutError) or "Timeout" in name:
            return SLOW
        if isinstance(error, ConnectionError) or "Connect" in name:
            return DOWN
        error = error.__cause__ or error.__context__
    return UNKNOWN
