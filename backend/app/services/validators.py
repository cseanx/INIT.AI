"""Shared validation helpers for account flows."""

import re
import unicodedata

# Supported roles (exact strings stored in DB)
ALLOWED_ROLES = {"LGU Administrator", "Climate Analyst", "Field Coordinator"}
# Public registration may only create these roles. LGU Administrator requires out-of-band promotion.
PUBLIC_ROLES = {"Climate Analyst", "Field Coordinator"}
DEFAULT_ROLE = "Climate Analyst"

# Minimum password: 8 chars; must contain something beyond whitespace.
# We keep it simple but production-friendly: 8+ chars, not entirely whitespace.
# The spec says "minimum password requirements" — enforce 8 chars and not trivial.
MIN_PASSWORD_LENGTH = 8

# Display name rules shared by registration and Settings. Names are not unique:
# email is the login identifier; this is how a person appears in the workspace.
FULL_NAME_MIN_LENGTH = 2
FULL_NAME_MAX_LENGTH = 40
_FULL_NAME_PUNCTUATION = frozenset(" .'-")
FULL_NAME_CHARACTER_ERROR = "Use 2-40 characters: letters, spaces, and . ' - only."


def normalize_full_name(value: str) -> str:
    """Trim outer spaces and collapse repeated ASCII spaces."""
    return re.sub(r" {2,}", " ", value.strip(" "))


def full_name_error(value: str) -> str | None:
    """Return the first rule violation for a display name, or None."""
    for char in value:
        if char in _FULL_NAME_PUNCTUATION:
            continue
        category = unicodedata.category(char)
        if category.startswith(("L", "M")):
            continue
        return FULL_NAME_CHARACTER_ERROR
    normalized = normalize_full_name(value)
    if len(normalized) < FULL_NAME_MIN_LENGTH:
        return f"Full name must be at least {FULL_NAME_MIN_LENGTH} characters."
    if len(normalized) > FULL_NAME_MAX_LENGTH:
        return f"Full name must be {FULL_NAME_MAX_LENGTH} characters or fewer."
    if not any(unicodedata.category(char).startswith("L") for char in normalized):
        return "Full name must include at least one letter."
    return None


def validate_full_name(value: str) -> str:
    """Validate and normalize a full name; raise ValueError with a readable rule."""
    error = full_name_error(value)
    if error:
        raise ValueError(error)
    return normalize_full_name(value)


def validate_password(password: str) -> str | None:
    """Return error message if password is weak, else None."""
    if len(password) < MIN_PASSWORD_LENGTH:
        return f"Password must be at least {MIN_PASSWORD_LENGTH} characters."
    if password.strip() == "":
        return "Password must not be empty."
    # Simple strength: at least one letter + one digit encourages not "password"
    # but we allow any if they meet length to avoid over-strictness.
    # Uncomment to enforce:
    # has_letter = any(c.isalpha() for c in password)
    # has_digit = any(c.isdigit() for c in password)
    # if not (has_letter and has_digit):
    #     return "Password must contain at least one letter and one number."
    return None


def normalize_role(requested: str | None) -> str:
    """Return safe role for registration. Defaults to Climate Analyst; blocks LGU Administrator."""
    if not requested:
        return DEFAULT_ROLE
    cleaned = requested.strip()
    if cleaned not in ALLOWED_ROLES:
        return DEFAULT_ROLE
    if cleaned == "LGU Administrator":
        # Prototype-friendly: do not allow self-promotion. Downgrade to default.
        return DEFAULT_ROLE
    return cleaned


def is_valid_organization(org: str | None) -> bool:
    if org is None:
        return False
    return len(org.strip()) >= 2


_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")

def is_valid_email(email: str) -> bool:
    return bool(_EMAIL_RE.match(email.strip()))
