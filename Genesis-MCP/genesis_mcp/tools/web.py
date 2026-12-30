"""WebOpenTool e validate_url adaptados sem WebScout e sem interpretador de comandos."""
import asyncio
import ipaddress
import os
import re
import socket
from urllib.parse import urlsplit

from .. import schemas, windows
from ..runtime import ToolFailure

LOCAL_SUFFIXES = (".local", ".internal", ".lan", ".home", ".corp", ".localhost", ".home.arpa")
PRIVATE_PREFIX = re.compile(r"^(?:127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)")
LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
UNSAFE = re.compile(r'[\s"<>\\|^`]|%(?![a-f0-9]{2})|%(?:0[0-9a-f]|1[0-9a-f]|7f)', re.I)


def check_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> None:
    if (not ip.is_global or ip.is_reserved or ip.is_multicast or ip.is_loopback
            or ip.is_link_local or ip.is_unspecified or ip.is_private
            or (ip.version == 6 and (ip.is_site_local or ip.ipv4_mapped or ip.sixtofour or ip.teredo))):
        raise ToolFailure("O destino deve ter apenas endereços IP públicos.")


def validate_url(url: str) -> str:
    if UNSAFE.search(url) or not url.isprintable():
        raise ToolFailure("URL com caracteres inválidos. Codifique os espaços como %20.")
    try:
        parts = urlsplit(url)
        host = (parts.hostname or "").lower().removesuffix(".")
        port = parts.port
    except ValueError as exc:
        raise ToolFailure("Host ou porta inválida.") from exc
    if (parts.scheme not in {"http", "https"} or not host or not parts.netloc.isascii()
            or "@" in parts.netloc or "%" in parts.netloc or port == 0 or parts.netloc.endswith(":")):
        raise ToolFailure("Use uma URL HTTP(S) absoluta com host ASCII, sem credenciais.")
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        labels = host.split(".")
        if (len(labels) < 2 or len(host) > 253 or not all(map(LABEL.fullmatch, labels))
                or re.fullmatch(r"(?:\d+|0x[a-f0-9]*)", labels[-1])
                or host == "localhost.localdomain" or host.endswith(LOCAL_SUFFIXES)
                or PRIVATE_PREFIX.match(host)):
            raise ToolFailure("Nome de host local, ambíguo ou inválido.")
        try:
            addresses = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
        except OSError as exc:
            raise ToolFailure("Não foi possível verificar o DNS. Abertura recusada.") from exc
        if not addresses:
            raise ToolFailure("DNS sem endereços verificáveis.")
        for entry in addresses:
            check_ip(ipaddress.ip_address(entry[4][0]))
    else:
        check_ip(ip)
        host = f"[{ip}]" if ip.version == 6 else str(ip)
    authority = host if port is None else f"{host}:{port}"
    if parts.netloc.lower() != authority:
        raise ToolFailure("Use um host e uma porta em formato canônico.")
    return parts._replace(netloc=authority, fragment="").geturl()


@windows.desktop_action
def launch(url: str) -> dict:
    try:
        os.startfile(url, "open")
    except (OSError, NotImplementedError) as exc:
        raise ToolFailure("Falha ao abrir a URL. Verifique o navegador padrão.") from exc
    return {"opened": url}


async def web_open(args: schemas.Web) -> dict:
    """Solicita ao Windows abertura de URL HTTP(S) pública sem fragmento no navegador padrão."""
    try:
        safe = await asyncio.wait_for(asyncio.to_thread(validate_url, args.url), timeout=5)
    except TimeoutError as exc:
        raise ToolFailure("Tempo de validação DNS esgotado. Abertura recusada.") from exc
    return await asyncio.to_thread(launch, safe)
