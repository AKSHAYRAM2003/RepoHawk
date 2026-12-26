"""Answers being written right now. Each belongs to the server, so pages can leave and come back."""
import asyncio
from typing import Awaitable, Callable, Dict, Optional


class ChatRun:
    def __init__(self):
        self.events: list = []
        self.finished = False
        self.watchers = 0
        self.task: Optional[asyncio.Task] = None
        self._news = asyncio.Event()

    def publish(self, event: dict):
        self.events.append(event)
        self._wake()

    def _wake(self):
        news, self._news = self._news, asyncio.Event()
        news.set()

    def finish(self):
        self.finished = True
        self._wake()

    async def follow(self):
        """Everything so far, then the rest as it comes."""
        self.watchers += 1
        seen = 0
        try:
            while True:
                news = self._news
                while seen < len(self.events):
                    seen += 1
                    yield self.events[seen - 1]
                if self.finished:
                    return
                await news.wait()
        finally:
            self.watchers -= 1


_active: Dict[str, ChatRun] = {}


def active(session_id: str) -> Optional[ChatRun]:
    return _active.get(session_id)


def start(session_id: str, work: Callable[[ChatRun], Awaitable[None]]) -> ChatRun:
    run = _active[session_id] = ChatRun()

    def ended(_task):
        _active.pop(session_id, None)
        run.finish()

    run.task = asyncio.create_task(work(run))
    run.task.add_done_callback(ended)
    return run


def stop(session_id: str) -> bool:
    run = _active.get(session_id)
    return bool(run and run.task.cancel())
