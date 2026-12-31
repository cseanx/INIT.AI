"""Full-name rules shared by registration and Settings."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from pydantic import ValidationError

from app.schemas.auth import ChangeNameRequest, RegisterRequest
from app.services.validators import (
    FULL_NAME_CHARACTER_ERROR,
    full_name_error,
    normalize_full_name,
    validate_full_name,
)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("  Maria   Santos  ", "Maria Santos"),
        ("Juan Dela Cruz", "Juan Dela Cruz"),
        ("Ma. Cristina O'Neil-Santos", "Ma. Cristina O'Neil-Santos"),
        ("José María", "José María"),
        ("Ana Ñ.", "Ana Ñ."),
        ("A" * 40, "A" * 40),
        ("A\u0301" * 20, "A\u0301" * 20),
    ],
)
def test_valid_full_names_normalize(raw, expected):
    assert validate_full_name(raw) == expected
    assert full_name_error(raw) is None


@pytest.mark.parametrize(
    ("raw", "message"),
    [
        ("A", "Full name must be at least 2 characters."),
        ("   ", "Full name must be at least 2 characters."),
        ("A" * 41, "Full name must be 40 characters or fewer."),
        ("12345", FULL_NAME_CHARACTER_ERROR),
        ("Maria 2", FULL_NAME_CHARACTER_ERROR),
        ("Maria 😀", FULL_NAME_CHARACTER_ERROR),
        ("Maria\nSantos", FULL_NAME_CHARACTER_ERROR),
        ("Maria\tSantos", FULL_NAME_CHARACTER_ERROR),
        ("Maria <Santos>", FULL_NAME_CHARACTER_ERROR),
        ("...", "Full name must include at least one letter."),
    ],
)
def test_invalid_full_names_report_the_rule(raw, message):
    assert full_name_error(raw) == message
    with pytest.raises(ValueError, match="Full name|Use 2-40"):
        validate_full_name(raw)


def test_change_name_request_uses_shared_rules():
    parsed = ChangeNameRequest(name="  Maria   Santos  ")
    assert parsed.name == "Maria Santos"

    with pytest.raises(ValidationError):
        ChangeNameRequest(name="Maria 2")
    with pytest.raises(ValidationError):
        ChangeNameRequest(name="A" * 41)


def test_register_request_uses_shared_rules():
    valid = RegisterRequest(
        name="  Juan   Dela Cruz ",
        email="juan@lgu.gov.ph",
        password="correct-horse",
        confirm_password="correct-horse",
        organization="Quezon City LGU",
        role="Climate Analyst",
    )
    assert valid.name == "Juan Dela Cruz"

    with pytest.raises(ValidationError):
        RegisterRequest(
            name="12345",
            email="juan@lgu.gov.ph",
            password="correct-horse",
            confirm_password="correct-horse",
            organization="Quezon City LGU",
        )


def test_normalize_full_name_only_collapses_spaces():
    assert normalize_full_name("  A   B  ") == "A B"
    assert normalize_full_name("A\nB") == "A\nB"
