"""Adaptação de tools/mouse_keyboard.py para o Windows."""
import re
import time
from contextlib import contextmanager

from .. import schemas, windows
from ..runtime import ToolFailure, dependency

WHEEL_DELTA = 120


@contextmanager
def automation():
    gui = dependency("pyautogui")
    if not gui.FAILSAFE:
        raise ToolFailure("PyAutoGUI sem fail-safe. Reinicie o servidor.")
    try:
        gui.failSafeCheck()
        yield gui
    except gui.FailSafeException as exc:
        raise ToolFailure("Fail-safe acionado. Interrompa a automação e confira o cursor.") from exc


def check_position(gui, x: int | None, y: int | None) -> None:
    if x is None:
        x, y = gui.position()
    width, height = gui.size()
    if not (0 <= x < width and 0 <= y < height):
        raise ToolFailure(f"Posição fora do monitor primário de {width} × {height} pixels.")
    if (x, y) in gui.FAILSAFE_POINTS:
        raise ToolFailure("Canto reservado ao fail-safe do PyAutoGUI.")


@windows.desktop_action
def mouse_move(args: schemas.Move) -> dict:
    """Move o ponteiro para coordenadas absolutas no monitor primário, exceto os cantos."""
    with automation() as gui:
        check_position(gui, args.x, args.y)
        gui.moveTo(args.x, args.y, duration=args.duration)
    return {"x": args.x, "y": args.y}


@windows.desktop_action
def mouse_click(args: schemas.Click) -> dict:
    """Clica na posição atual ou em x e y juntos. Pode ativar controles da janela."""
    with automation() as gui:
        check_position(gui, args.x, args.y)
        position = () if args.x is None else (args.x, args.y)
        gui.click(*position, button=args.button, clicks=args.clicks)
    return {"clicked": args.button, "x": args.x, "y": args.y, "clicks": args.clicks}


@windows.desktop_action
def scroll(args: schemas.Scroll) -> dict:
    """Rola a roda vertical na posição atual ou move para x e y antes de rolar."""
    with automation() as gui:
        check_position(gui, args.x, args.y)
        # No backend Win32 0.9.54 os valores são enviados diretamente a mouse_event.
        if args.x is not None:
            gui.moveTo(args.x, args.y)
        gui.scroll(args.amount * WHEEL_DELTA)
    return {"scrolled": args.amount}


@windows.desktop_action
def type_text(args: schemas.Text) -> dict:
    """Digita texto na janela ativa sem usar o clipboard. Confira o foco antes de autorizar."""
    with automation() as gui:
        if re.fullmatch(r"[a-zA-Z0-9 ]+", args.text):
            gui.typewrite(args.text, interval=args.interval)
        else:
            for char in args.text:
                gui.failSafeCheck()
                windows.send_character(char)
                if args.interval:
                    time.sleep(args.interval)
    return {"typed": len(args.text)}


@windows.desktop_action
def press_key(args: schemas.Key) -> dict:
    """Pressiona uma tecla ou atalho na janela ativa, por exemplo enter ou ctrl+shift+s."""
    keys = args.key.split("+")
    with automation() as gui:
        if not all(gui.isValidKey(k) for k in keys):
            raise ToolFailure("Tecla desconhecida pelo PyAutoGUI no Windows.")
        if len(keys) == 1:
            gui.press(keys[0])
        else:
            gui.hotkey(*keys)
    return {"pressed": args.key}
