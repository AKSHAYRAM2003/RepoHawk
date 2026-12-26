"""The chat model as the harness sees it: messages and tools in, chunks out."""


class ChatModel:
    def __init__(self, llm, backups=()):
        """`backups` are tried, in order, when a reply fails before its first piece arrives."""
        self._llm = llm
        self._backups = list(backups)
        # Without this, OpenAI-compatible streams report no token counts.
        self._options = {"stream_usage": True} if hasattr(llm, "stream_usage") else {}

    async def stream(self, messages, tools):
        bound = [llm.bind_tools(tools) if tools else llm for llm in (self._llm, *self._backups)]
        runnable = bound[0].with_fallbacks(bound[1:]) if self._backups else bound[0]
        async for chunk in runnable.astream(messages, **self._options):
            yield chunk
