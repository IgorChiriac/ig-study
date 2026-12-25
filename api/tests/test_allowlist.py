"""Signing in with Google proves who you are, not that this is your app."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app import auth
from app.config import settings


def _request() -> Request:
    return Request({"type": "http", "headers": [(b"authorization", b"Bearer token")]})


@pytest.fixture
def sign_in(monkeypatch: pytest.MonkeyPatch):
    """Configure the allowlist and the claims a verified token would carry."""

    def configure(allowed: str, **claims: Any) -> None:
        async def app() -> None:
            return None

        monkeypatch.setenv("ALLOWED_EMAILS", allowed)
        settings.cache_clear()
        monkeypatch.setattr(auth, "_firebase_app", app)
        monkeypatch.setattr(
            auth.firebase_auth, "verify_id_token", lambda _: {"uid": "user-123", **claims}
        )

    yield configure
    settings.cache_clear()


async def test_owner_gets_in_regardless_of_case_and_spacing(sign_in) -> None:
    sign_in("other@example.com, Owner@Example.com", email="owner@example.com", email_verified=True)
    assert await auth.current_uid(_request()) == "user-123"


@pytest.mark.parametrize(
    "claims",
    [
        {"email": "stranger@example.com", "email_verified": True},
        {"email": "owner@example.com", "email_verified": False},
        {"email": "owner@example.com"},
        {},
    ],
)
async def test_everyone_else_is_refused(sign_in, claims: dict[str, Any]) -> None:
    sign_in("owner@example.com", **claims)
    with pytest.raises(HTTPException) as caught:
        await auth.current_uid(_request())
    assert caught.value.status_code == 403


@pytest.mark.parametrize("allowed", ["", " , "])
async def test_an_empty_allowlist_lets_nobody_in(sign_in, allowed: str) -> None:
    sign_in(allowed, email="owner@example.com", email_verified=True)
    with pytest.raises(HTTPException) as caught:
        await auth.current_uid(_request())
    assert caught.value.status_code == 503
