"""Servidor MCP local, registrado pela API Server do SDK oficial v2."""
import asyncio
from collections.abc import Callable
from dataclasses import dataclass
import inspect
import logging

from mcp import MCPError, stdio_server, types
from mcp.server import Server
from pydantic import ValidationError

from . import schemas
from .runtime import ToolFailure
from .tools import clipboard, desktop, system, web


@dataclass(frozen=True)
class Entry:
    schema: type[schemas.Empty]
    handler: Callable
    tool: types.Tool


CATALOG: dict[str, Entry] = {}


def register(schema: type[schemas.Empty], handler: Callable, *, read=False, external=False) -> None:
    name = handler.__name__
    tool = types.Tool(
        name=name, description=handler.__doc__,
        input_schema=schema.model_json_schema(),
        output_schema=schemas.Result.model_json_schema(),
        annotations=types.ToolAnnotations(
            read_only_hint=read, destructive_hint=not read,
            idempotent_hint=read, open_world_hint=external,
        ),
    )
    CATALOG[name] = Entry(schema, handler, tool)


register(schemas.Move, desktop.mouse_move, external=True)
register(schemas.Click, desktop.mouse_click, external=True)
register(schemas.Text, desktop.type_text, external=True)
register(schemas.Key, desktop.press_key, external=True)
register(schemas.Scroll, desktop.scroll, external=True)
register(schemas.Empty, clipboard.clipboard_read, read=True)
register(schemas.Clipboard, clipboard.clipboard_write)
register(schemas.Web, web.web_open, external=True)
register(schemas.Empty, system.system_info, read=True)
register(schemas.Processes, system.list_processes, read=True)


async def list_tools(ctx, params) -> types.ListToolsResult:
    return types.ListToolsResult(tools=[entry.tool for entry in CATALOG.values()])


def response(result: schemas.Result) -> types.CallToolResult:
    return types.CallToolResult(
        content=[types.TextContent(type="text", text=result.model_dump_json())],
        structured_content=result.model_dump(mode="json"), is_error=not result.ok,
    )


async def invoke(entry: Entry, args: schemas.Empty):
    if inspect.iscoroutinefunction(entry.handler):
        return await entry.handler(args)
    return await asyncio.to_thread(entry.handler, args)


async def call_tool(ctx, params: types.CallToolRequestParams) -> types.CallToolResult:
    entry = CATALOG.get(params.name)
    if entry is None:
        raise MCPError(code=types.INVALID_PARAMS, message="Ferramenta desconhecida.")
    try:
        args = entry.schema.model_validate(params.arguments or {})
        data = await invoke(entry, args)
        return response(schemas.Result(ok=True, data=data))
    except ValidationError as exc:
        issue = exc.errors(include_input=False, include_context=False, include_url=False)[0]
        field = next((k for k in issue["loc"] if k in entry.schema.model_fields), "argumentos")
        reason = issue["msg"] if issue["type"] == "value_error" else issue["type"]
        error = f"Entrada inválida em {field} ({reason}). Consulte o schema da ferramenta."
    except ToolFailure as exc:
        error = str(exc)
    except Exception as exc:
        logging.error("Falha em %s (%s)", params.name, type(exc).__name__)
        error = "Falha na operação. Verifique as dependências, a sessão e o estado do aplicativo."
    return response(schemas.Result(ok=False, error=error))


server = Server("genesis", version="1.0.0", on_list_tools=list_tools, on_call_tool=call_tool)


async def serve() -> None:
    async with stdio_server() as (reader, writer):
        await server.run(reader, writer, server.create_initialization_options())
