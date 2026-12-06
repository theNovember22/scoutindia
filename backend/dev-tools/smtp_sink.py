"""Zero-dependency local SMTP sink + /inbox web viewer for testing email delivery without Docker.

Usage:
    python backend/dev-tools/smtp_sink.py
    SMTP listens on 127.0.0.1:1025
    Web UI: http://127.0.0.1:8025/inbox
    JSON API: http://127.0.0.1:8025/api/messages
"""

from __future__ import annotations

import asyncio
import html
import json
import threading
from datetime import datetime, timezone
from email.parser import Parser
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Any

MESSAGES: list[dict[str, Any]] = []
LOCK = threading.Lock()


class SmtpSinkProtocol(asyncio.Protocol):
    def __init__(self) -> None:
        self.transport: asyncio.Transport | None = None
        self.buffer = b""
        self.in_data = False
        self.mail_from = ""
        self.rcpt_to: list[str] = []
        self.data_lines: list[bytes] = []

    def connection_made(self, transport: asyncio.BaseTransport) -> None:
        self.transport = transport  # type: ignore[assignment]
        self.transport.write(b"220 scoutindia-smtp-sink Ready\r\n")

    def data_received(self, data: bytes) -> None:
        self.buffer += data
        while b"\r\n" in self.buffer:
            line, self.buffer = self.buffer.split(b"\r\n", 1)
            if self.in_data:
                if line == b".":
                    self.in_data = False
                    raw_msg = b"\r\n".join(self.data_lines).decode("utf-8", errors="replace")
                    parsed = Parser().parsestr(raw_msg)
                    with LOCK:
                        MESSAGES.insert(
                            0,
                            {
                                "received_at": datetime.now(timezone.utc).isoformat(),
                                "mail_from": self.mail_from,
                                "rcpt_to": list(self.rcpt_to),
                                "subject": parsed.get("Subject", ""),
                                "reply_to": parsed.get("Reply-To", ""),
                                "message_id": parsed.get("Message-ID", ""),
                                "raw": raw_msg,
                            },
                        )
                    self.data_lines = []
                    self.transport.write(b"250 OK queued\r\n")  # type: ignore[union-attr]
                else:
                    self.data_lines.append(line[1:] if line.startswith(b"..") else line)
                continue

            cmd = line.decode("utf-8", errors="replace")
            upper = cmd.upper()
            if upper.startswith("EHLO") or upper.startswith("HELO"):
                self.transport.write(b"250-scoutindia-smtp-sink\r\n250 OK\r\n")  # type: ignore[union-attr]
            elif upper.startswith("MAIL FROM:"):
                self.mail_from = cmd[10:].strip(" <>")
                self.rcpt_to = []
                self.transport.write(b"250 OK\r\n")  # type: ignore[union-attr]
            elif upper.startswith("RCPT TO:"):
                self.rcpt_to.append(cmd[8:].strip(" <>"))
                self.transport.write(b"250 OK\r\n")  # type: ignore[union-attr]
            elif upper == "DATA":
                self.in_data = True
                self.data_lines = []
                self.transport.write(b"354 End data with <CR><LF>.<CR><LF>\r\n")  # type: ignore[union-attr]
            elif upper == "QUIT":
                self.transport.write(b"221 Bye\r\n")  # type: ignore[union-attr]
                self.transport.close()  # type: ignore[union-attr]
            else:
                self.transport.write(b"250 OK\r\n")  # type: ignore[union-attr]


class InboxHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        if self.path == "/api/messages":
            with LOCK:
                body = json.dumps(MESSAGES, indent=2).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(body)
            return

        with LOCK:
            items_html = "".join(
                f"<div style='border:1px solid #ddd;border-radius:8px;padding:12px;margin:10px 0'>"
                f"<div><strong>To:</strong> {html.escape(', '.join(m['rcpt_to']))} | "
                f"<strong>Subject:</strong> {html.escape(m['subject'])}</div>"
                f"<div style='color:#666;font-size:12px'>ID: {html.escape(m['message_id'])} · {m['received_at']}</div>"
                f"<pre style='background:#f7f7f7;padding:8px;overflow:auto;font-size:12px'>{html.escape(m['raw'])}</pre>"
                f"</div>"
                for m in MESSAGES
            ) or "<p>No messages received yet.</p>"

        page = f"<!doctype html><html><body style='font-family:sans-serif;max-width:820px;margin:24px auto'><h1>ScoutIndia Local SMTP Sink (/inbox)</h1>{items_html}</body></html>".encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(page)

    def log_message(self, format: str, *args: Any) -> None:
        return


async def run_smtp() -> None:
    loop = asyncio.get_running_loop()
    server = await loop.create_server(SmtpSinkProtocol, "127.0.0.1", 1025)
    async with server:
        await server.serve_forever()


def main() -> None:
    http_srv = HTTPServer(("127.0.0.1", 8025), InboxHandler)
    threading.Thread(target=http_srv.serve_forever, daemon=True).start()
    print("SMTP sink listening on 127.0.0.1:1025 | Inbox UI: http://127.0.0.1:8025/inbox", flush=True)
    asyncio.run(run_smtp())


if __name__ == "__main__":
    main()
