"""Email delivery: SMTP when configured, stdout logging otherwise."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest

from app.core.config import settings
from app.services import email as email_module
from app.services.email import EmailDeliveryError, EmailService, send_verification_email


class FakeSMTP:
    instances: list["FakeSMTP"] = []

    def __init__(self, host, port, timeout=None, context=None):
        self.host = host
        self.port = port
        self.timeout = timeout
        self.context = context
        self.calls: list[tuple] = []
        self.message = None
        self.quit_called = False
        FakeSMTP.instances.append(self)

    def ehlo(self):
        self.calls.append(("ehlo",))

    def starttls(self, context=None):
        self.calls.append(("starttls", context is not None))

    def login(self, username, password):
        self.calls.append(("login", username, password))

    def send_message(self, message):
        self.message = message
        self.calls.append(("send_message",))

    def quit(self):
        self.quit_called = True

    def close(self):
        pass


@pytest.fixture(autouse=True)
def reset_fake_smtp():
    FakeSMTP.instances.clear()
    yield
    FakeSMTP.instances.clear()


def test_logs_instead_of_sending_without_smtp(monkeypatch, capsys):
    monkeypatch.setattr(settings, "smtp_host", None)
    monkeypatch.setattr(settings, "email_log_enabled", True)

    EmailService().send("user@example.com", "Hello", "<p>Hi</p>", "Hi")

    out = capsys.readouterr().out
    assert "user@example.com" in out
    assert "Hello" in out


def test_sends_via_smtp_with_starttls_and_login(monkeypatch):
    monkeypatch.setattr(settings, "smtp_host", "smtp.example.com")
    monkeypatch.setattr(settings, "smtp_port", 587)
    monkeypatch.setattr(settings, "smtp_username", "smtp-user")
    monkeypatch.setattr(settings, "smtp_password", "smtp-pass")
    monkeypatch.setattr(settings, "smtp_starttls", True)
    monkeypatch.setattr(settings, "smtp_ssl", False)
    monkeypatch.setattr(email_module.smtplib, "SMTP", FakeSMTP)

    EmailService().send("user@example.com", "Verify", "<p>Link</p>", "Link")

    server = FakeSMTP.instances[0]
    assert server.host == "smtp.example.com"
    assert server.port == 587
    assert ("starttls", True) in server.calls
    assert ("login", "smtp-user", "smtp-pass") in server.calls
    assert ("send_message",) in server.calls
    assert server.quit_called is True
    assert server.message["To"] == "user@example.com"
    assert server.message["Subject"] == "Verify"
    body = server.message.get_body(preferencelist=("plain",))
    assert "Link" in body.get_content()


def test_smtp_failure_raises_without_leaking_link(monkeypatch, capsys):
    class BrokenSMTP(FakeSMTP):
        def send_message(self, message):
            raise OSError("relay refused")

    monkeypatch.setattr(settings, "smtp_host", "smtp.example.com")
    monkeypatch.setattr(settings, "smtp_starttls", True)
    monkeypatch.setattr(settings, "smtp_ssl", False)
    monkeypatch.setattr(settings, "smtp_username", None)
    monkeypatch.setattr(settings, "email_log_enabled", True)
    monkeypatch.setattr(email_module.smtplib, "SMTP", BrokenSMTP)

    with pytest.raises(EmailDeliveryError, match="relay refused"):
        EmailService().send("user@example.com", "Verify", "<p>Link</p>", "Link")

    # With SMTP configured, the one-time link must not fall back to stdout.
    assert "user@example.com" not in capsys.readouterr().out


def test_verification_email_builds_frontend_link(monkeypatch, capsys):
    monkeypatch.setattr(settings, "smtp_host", None)
    monkeypatch.setattr(settings, "email_log_enabled", True)
    monkeypatch.setattr(settings, "frontend_url", "https://www.initai.site")

    send_verification_email("user@example.com", "Maria", "token-123")

    out = capsys.readouterr().out
    assert "https://www.initai.site/verify-email?token=token-123" in out
