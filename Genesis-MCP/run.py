"""Entrada STDIO independente do diretório de trabalho do cliente."""
import asyncio
import logging
import sys

from genesis_mcp.server import serve


if __name__ == "__main__":
    logging.basicConfig(stream=sys.stderr, level=logging.WARNING)
    asyncio.run(serve())
