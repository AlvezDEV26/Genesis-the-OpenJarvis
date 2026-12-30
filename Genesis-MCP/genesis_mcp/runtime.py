"""Falhas previstas e acesso tardio a bibliotecas nativas."""
from importlib import import_module
from types import ModuleType


class ToolFailure(Exception):
    """Mensagem segura para o cliente, sem argumentos nem dados do sistema."""


def dependency(name: str) -> ModuleType:
    try:
        return import_module(name)
    except (ImportError, OSError, RuntimeError, KeyError) as exc:
        raise ToolFailure(f"{name} indisponível. Verifique o ambiente virtual e a sessão.") from exc
