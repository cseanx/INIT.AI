"""Email delivery abstraction.

When ``SMTP_HOST`` is configured, messages are delivered over SMTP
(stdlib only) through any provider that exposes SMTP. Without it, messages
are logged to stdout so verification/reset flows remain fully testable in
development without credentials.

Delivery failure raises ``EmailDeliveryError`` after logging, so callers can
choose whether a failed send should fail the request. One-time links are only
printed to logs when ``EMAIL_LOG_ENABLED`` is true (keep it false in
production when SMTP is configured).
"""

import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr

from app.core.config import settings

logger = logging.getLogger(__name__)


class EmailDeliveryError(RuntimeError):
    """Raised when a configured SMTP server could not accept the message."""


class EmailService:
    """SMTP sender when configured; development-safe logger otherwise."""

    def send(self, to: str, subject: str, html_body: str, text_body: str | None = None) -> None:
        if settings.smtp_host:
            try:
                self._send_smtp(to, subject, html_body, text_body)
            except Exception as exc:  # noqa: BLE001 - normalize provider errors
                # Never print the message body here: with SMTP configured the
                # body contains a one-time token that must not leak to logs.
                logger.exception(
                    "[EMAIL] SMTP delivery failed to=%s subject=%s", to, subject
                )
                raise EmailDeliveryError(
                    f"Email delivery to {to} failed: {exc}"
                ) from exc
            logger.info("[EMAIL] sent to=%s subject=%s via SMTP", to, subject)
            # Do not echo the one-time link to logs after a real delivery.
            return

        self._log(to, subject, text_body or html_body)

    def _log(self, to: str, subject: str, body: str) -> None:
        if not settings.email_log_enabled:
            logger.info("[EMAIL] to=%s subject=%s (log output disabled)", to, subject)
            return
        logger.info("[EMAIL] to=%s subject=%s", to, subject)
        print(f"\n[INIT.AI email] To: {to}")
        print(f"Subject: {subject}")
        print(f"{body}\n")

    def _send_smtp(
        self,
        to: str,
        subject: str,
        html_body: str,
        text_body: str | None = None,
    ) -> None:
        message = EmailMessage()
        message["From"] = formataddr((settings.email_from, settings.email_from))
        message["To"] = to
        message["Subject"] = subject
        message.set_content(text_body or html_body)
        if text_body is not None:
            message.add_alternative(html_body, subtype="html")

        context = ssl.create_default_context()
        timeout = settings.smtp_timeout_seconds
        if settings.smtp_ssl:
            server = smtplib.SMTP_SSL(
                settings.smtp_host,
                settings.smtp_port,
                timeout=timeout,
                context=context,
            )
        else:
            server = smtplib.SMTP(
                settings.smtp_host,
                settings.smtp_port,
                timeout=timeout,
            )

        try:
            server.ehlo()
            if not settings.smtp_ssl and settings.smtp_starttls:
                server.starttls(context=context)
                server.ehlo()
            if settings.smtp_username:
                server.login(settings.smtp_username, settings.smtp_password or "")
            server.send_message(message)
        finally:
            try:
                server.quit()
            except Exception:  # noqa: BLE001 - connection may already be closed
                server.close()


email_service = EmailService()


def send_verification_email(to_email: str, name: str, token: str) -> None:
    link = f"{settings.frontend_url.rstrip('/')}/verify-email?token={token}"
    subject = "Verify your INIT.AI account"
    text = (
        f"Hi {name},\n\n"
        f"Thanks for registering on INIT.AI.\n"
        f"Please verify your email by clicking the link below:\n"
        f"{link}\n\n"
        f"This link expires in {settings.email_verification_ttl_hours} hours.\n"
        f"If you did not create this account, you can ignore this email.\n"
    )
    html = (
        f"<p>Hi {name},</p>"
        f"<p>Thanks for registering on INIT.AI. Please verify your email:</p>"
        f'<p><a href="{link}">{link}</a></p>'
        f"<p>This link expires in {settings.email_verification_ttl_hours} hours.</p>"
    )
    email_service.send(to_email, subject, html, text)


def send_password_reset_email(to_email: str, name: str, token: str) -> None:
    link = f"{settings.frontend_url.rstrip('/')}/reset-password?token={token}"
    subject = "Reset your INIT.AI password"
    text = (
        f"Hi {name},\n\n"
        f"We received a request to reset your INIT.AI password.\n"
        f"Click the link below to choose a new password:\n"
        f"{link}\n\n"
        f"This link expires in {settings.password_reset_ttl_hours} hour(s).\n"
        f"If you did not request this, you can ignore this email — your password will not change.\n"
    )
    html = (
        f"<p>Hi {name},</p>"
        f"<p>We received a request to reset your INIT.AI password.</p>"
        f'<p><a href="{link}">{link}</a></p>'
        f"<p>This link expires in {settings.password_reset_ttl_hours} hour(s).</p>"
    )
    email_service.send(to_email, subject, html, text)


def send_email_change_verification(to_email: str, name: str, token: str) -> None:
    link = f"{settings.frontend_url.rstrip('/')}/verify-email-change?token={token}"
    subject = "Confirm your new email for INIT.AI"
    text = (
        f"Hi {name},\n\n"
        f"You requested to change your INIT.AI email to {to_email}.\n"
        f"Please confirm by clicking the link below:\n"
        f"{link}\n\n"
        f"This link expires in {settings.email_change_ttl_hours} hours.\n"
        f"If you did not request this, you can ignore this email.\n"
    )
    html = (
        f"<p>Hi {name},</p>"
        f"<p>You requested to change your email to {to_email}.</p>"
        f'<p><a href="{link}">{link}</a></p>'
        f"<p>This link expires in {settings.email_change_ttl_hours} hours.</p>"
    )
    email_service.send(to_email, subject, html, text)
