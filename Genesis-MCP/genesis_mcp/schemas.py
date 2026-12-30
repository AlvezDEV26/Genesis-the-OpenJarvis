"""Contratos de entrada compartilhados pela validação e por tools/list."""
from typing import Annotated, Literal, Self
import unicodedata

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CLIPBOARD_LIMIT = 32_768
Coordinate = Annotated[int, Field(ge=0, le=65535, description="Pixel no monitor primário.")]


class Empty(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Move(Empty):
    x: Coordinate
    y: Coordinate
    duration: float = Field(0.0, ge=0, le=5, description="Duração do movimento em segundos.")


class Position(Empty):
    x: Coordinate | None = None
    y: Coordinate | None = None

    @model_validator(mode="after")
    def check_pair(self) -> Self:
        if (self.x is None) != (self.y is None):
            raise ValueError("Informe x e y juntos.")
        return self


class Click(Position):
    button: Literal["left", "right", "middle"] = "left"
    clicks: int = Field(1, ge=1, le=5)


class Scroll(Position):
    amount: int = Field(ge=-100, le=100, description="Passos da roda, positivo para cima.")

    @field_validator("amount")
    @classmethod
    def nonzero(cls, value: int) -> int:
        if not value:
            raise ValueError("Use uma quantidade diferente de zero.")
        return value


class Text(Empty):
    text: str = Field(min_length=1, max_length=2000, description="Texto imprimível, sem Enter ou Tab.")
    interval: float = Field(0.0, ge=0, le=1, description="Segundos por caractere, até 10 s no total.")

    @model_validator(mode="after")
    def check_text(self) -> Self:
        if len(self.text) * self.interval > 10:
            raise ValueError("Intervalo acumulado superior a 10 s.")
        if any(unicodedata.category(c) in {"Cc", "Cs", "Zl", "Zp"} for c in self.text):
            raise ValueError("Use press_key para teclas de controle.")
        return self


class Key(Empty):
    key: str = Field(min_length=1, max_length=64, description="Tecla ou atalho como ctrl+shift+s.")

    @field_validator("key")
    @classmethod
    def normalize(cls, value: str) -> str:
        if not value.isascii() or not value.isprintable():
            raise ValueError("Nome de tecla inválido.")
        keys = [k.strip().lower() for k in value.split("+")]
        modifiers = {"ctrl", "shift", "alt", "win"}
        if (len(keys) > 4 or len(set(keys)) != len(keys) or not all(keys)
                or not set(keys[:-1]) <= modifiers
                or (len(keys) > 1 and keys[-1] in modifiers)):
            raise ValueError("Use até três modificadores e uma tecla.")
        if keys[-1] in {"prtsc", "prtscr", "prntscrn", "printscreen", "print"} or (
            "win" in keys and (keys[-1] == "r" or {"shift", "s"} <= set(keys))
        ):
            raise ValueError("Atalho fora do escopo.")
        return "+".join(keys)


class Clipboard(Empty):
    text: str = Field(max_length=CLIPBOARD_LIMIT, description="Texto Unicode. Vazio limpa o clipboard.")

    @field_validator("text")
    @classmethod
    def valid_string(cls, value: str) -> str:
        if "\0" in value:
            raise ValueError("Texto com NUL.")
        if any(unicodedata.category(c) == "Cs" for c in value):
            raise ValueError("Texto Unicode inválido.")
        return value


class Web(Empty):
    url: str = Field(min_length=1, max_length=2048, description="URL HTTP(S) pública absoluta.")


class Processes(Empty):
    limit: int = Field(30, ge=1, le=100, description="Número máximo de processos por RSS.")


class Result(BaseModel):
    ok: bool
    data: dict | list[dict] | None = None
    error: str | None = None
