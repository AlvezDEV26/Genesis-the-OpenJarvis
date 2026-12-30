"""Adaptação de tools/system_info.py."""
import platform
import time

from .. import schemas
from ..runtime import ToolFailure, dependency


def system_info(_: schemas.Empty) -> dict:
    """Consulta versão do sistema e Python, arquitetura, CPU, memória e último boot local."""
    info = {"os": platform.platform(), "python": platform.python_version(), "machine": platform.machine()}
    try:
        ps = dependency("psutil")
        mem = ps.virtual_memory()
        info.update(
            cpu_percent=ps.cpu_percent(interval=0.1),
            memory_total_mb=mem.total // (1024 * 1024),
            memory_used_percent=mem.percent,
            boot_time=time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(ps.boot_time())),
        )
    except Exception:
        info["warning"] = "Métricas do psutil indisponíveis. Dados parciais."
    return info


def list_processes(args: schemas.Processes) -> list[dict]:
    """Lista PID, nome e memória residente em MiB dos processos de maior RSS."""
    ps = dependency("psutil")
    rows = []
    try:
        for proc in ps.process_iter(["pid", "name", "memory_info"]):
            try:
                info = proc.info
                memory = info["memory_info"]
                if info["name"] and memory is not None:
                    rows.append((memory.rss, info["pid"], info["name"]))
            except (ps.AccessDenied, ps.NoSuchProcess):
                continue
    except (ps.Error, OSError) as exc:
        raise ToolFailure("O Windows não permitiu enumerar os processos.") from exc
    rows.sort(key=lambda row: row[0], reverse=True)
    return [{"pid": pid, "name": name, "rss_mb": rss // (1024 * 1024)}
            for rss, pid, name in rows[:args.limit]]
