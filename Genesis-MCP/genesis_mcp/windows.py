"""APIs Win32 para testar a sessão e enviar texto Unicode sem usar o clipboard."""
from array import array
import ctypes as ct
from ctypes import wintypes as wt
from functools import wraps
import sys
from threading import Lock

from .runtime import ToolFailure

desktop_lock = Lock()


def desktop_action(handler):
    """A thread que executa a ação mantém a trava mesmo se o cliente cancelar a espera."""
    @wraps(handler)
    def guarded(*args, **kwargs):
        if not desktop_lock.acquire(blocking=False):
            raise ToolFailure("Outra ação gráfica em andamento. Confira o foco antes de repetir.")
        try:
            require_desktop()
            return handler(*args, **kwargs)
        finally:
            desktop_lock.release()
    return guarded


def require_desktop() -> None:
    if sys.platform != "win32":
        raise ToolFailure("Esta ação exige uma sessão interativa do Windows.")
    user = ct.WinDLL("user32")
    user.OpenInputDesktop.restype = wt.HANDLE
    user.CloseDesktop.argtypes = [wt.HANDLE]
    user.GetForegroundWindow.restype = wt.HWND
    desktop = user.OpenInputDesktop(0, False, 0x0001)  # DESKTOP_READOBJECTS
    if not desktop:
        raise ToolFailure("Área de trabalho indisponível. Verifique se a sessão está desbloqueada.")
    try:
        if not user.GetForegroundWindow():
            raise ToolFailure("Nenhuma janela ativa na sessão do Windows.")
    finally:
        user.CloseDesktop(desktop)


class KeyboardInput(ct.Structure):
    _fields_ = [("vk", wt.WORD), ("scan", wt.WORD), ("flags", wt.DWORD),
                ("time", wt.DWORD), ("extra", ct.c_size_t)]


class MouseInput(ct.Structure):
    # O tamanho de INPUT inclui a maior variante da união Win32.
    _fields_ = [("x", wt.LONG), ("y", wt.LONG), ("data", wt.DWORD),
                ("flags", wt.DWORD), ("time", wt.DWORD), ("extra", ct.c_size_t)]


class Payload(ct.Union):
    _fields_ = [("keyboard", KeyboardInput), ("mouse", MouseInput)]


class Input(ct.Structure):
    _fields_ = [("kind", wt.DWORD), ("payload", Payload)]


def send_character(char: str) -> None:
    units = array("H", char.encode("utf-16-le"))
    events = (Input * (2 * len(units)))()
    for i, unit in enumerate(units):
        for up in (0, 1):
            event = events[2 * i + up]
            event.kind = 1  # INPUT_KEYBOARD
            event.payload.keyboard = KeyboardInput(0, unit, 4 | (up * 2), 0, 0)  # UNICODE | KEYUP
    sent = ct.windll.user32.SendInput(len(events), events, ct.sizeof(Input))
    if sent != len(events):
        raise ToolFailure("Envio Unicode incompleto. Confira a janela e seus privilégios.")
