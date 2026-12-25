"""The chat model as the harness sees it: messages and tools in, chunks out."""


class ChatModel:
    def __init__(self, llm):
        self._llm = llm
        # Without this, OpenAI-compatible streams report no token counts.
        self._options = {"stream_usage": True} if hasattr(llm, "stream_usage") else {}

    async def stream(self, messages, tools):
        runnable = self._llm.bind_tools(tools) if tools else self._llm
        async for chunk in runnable.astream(messages, **self._options):
            yield chunk
