"""Adaptação de tools/clipboard.py, somente texto."""
from .. import schemas, windows
from ..runtime import ToolFailure, dependency


@windows.desktop_action
def clipboard_read(_: schemas.Empty) -> dict:
    """Lê o texto do clipboard. Pode expor segredos ao cliente e ao modelo."""
    clip = dependency("pyperclip")
    try:
        text = clip.paste()
    except Exception as exc:
        raise ToolFailure("Falha ao ler o clipboard. Verifique a sessão e o acesso.") from exc
    if not isinstance(text, str):
        raise ToolFailure("Clipboard textual indisponível.")
    if len(text) > schemas.CLIPBOARD_LIMIT:
        raise ToolFailure("Texto do clipboard acima de 32768 caracteres.")
    return {"text": text, "length": len(text)}


@windows.desktop_action
def clipboard_write(args: schemas.Clipboard) -> dict:
    """Substitui o clipboard por texto. Uma string vazia apaga o conteúdo atual."""
    clip = dependency("pyperclip")
    try:
        clip.copy(args.text)
    except Exception as exc:
        raise ToolFailure("Falha ao escrever no clipboard. Verifique a sessão e o acesso.") from exc
    return {"length": len(args.text)}
