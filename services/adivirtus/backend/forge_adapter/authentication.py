"""Forge Invocation Token (FIT) authentication for Django REST Framework.

RS256 against the Forge JWKS, issuer ``forge/invocation-token``, audience and ``app.id`` equal
to the configured app id. Tenant identity comes only from the verified token. Local mode uses
a JWKS file from the local dev scripts and is refused when ``ADIVIRTUS_ENV=production``.

Applied only to the adapter's views; the existing Supabase authentication is untouched.
"""
import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

import jwt
from django.conf import settings
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

FIT_ISSUER = "forge/invocation-token"
CLOCK_SKEW_SECONDS = 60  # a laptop or container clock a few seconds behind Atlassian's would reject fresh tokens


@dataclass(frozen=True)
class ForgeContext:
    app_id: str
    installation_id: str
    cloud_id: Optional[str]
    principal: Optional[str]


class ForgePrincipal:
    is_authenticated = True
    is_anonymous = False

    def __init__(self, context: ForgeContext):
        self.context = context
        self.pk = context.principal or context.installation_id


def _cloud_id(claims: dict[str, Any]) -> Optional[str]:
    context = claims.get("context") or {}
    if context.get("cloudId"):
        return context["cloudId"]
    for entry in ((claims.get("app") or {}).get("installation") or {}).get("contexts") or []:
        if entry.get("cloudId"):
            return entry["cloudId"]
    return None


def context_from_claims(claims: dict[str, Any], expected_app_id: str) -> ForgeContext:
    app = claims.get("app") or {}
    if app.get("id") != expected_app_id:
        raise AuthenticationFailed({"error_code": "app_mismatch", "message": "Token issued for a different app."})
    installation_id = app.get("installationId") or (app.get("installation") or {}).get("id")
    if not installation_id:
        raise AuthenticationFailed({"error_code": "missing_installation", "message": "Token has no installation id."})
    return ForgeContext(expected_app_id, installation_id, _cloud_id(claims), claims.get("principal"))


def assert_safe_for_environment() -> None:
    if settings.ADIVIRTUS_ENV != "production":
        return
    problems = []
    if settings.FORGE_AUTH_MODE == "local" or settings.FORGE_LOCAL_JWKS_FILE:
        problems.append("local Forge token verification is not allowed")
    if settings.ADIVIRTUS_LOCAL_BACKENDS:
        problems.append("ADIVIRTUS_LOCAL_BACKENDS replaces Supabase and OpenAI with fakes")
    if not settings.FORGE_APP_ID:
        problems.append("FORGE_APP_ID is required")
    if problems:
        raise RuntimeError("Unsafe production configuration: " + "; ".join(problems))


class FitVerifier:
    def __init__(self, app_id: Optional[str], auth_mode: str, jwks_url: str, local_jwks_file: Optional[str]):
        if not app_id:
            raise AuthenticationFailed({"error_code": "not_configured", "message": "FORGE_APP_ID is not configured."})
        self._app_id = app_id
        self._client = None
        self._jwk_set = None
        if auth_mode == "local":
            if not local_jwks_file:
                raise AuthenticationFailed({"error_code": "not_configured", "message": "FORGE_LOCAL_JWKS_FILE missing."})
            self._jwk_set = jwt.PyJWKSet.from_dict(json.loads(Path(local_jwks_file).read_text("utf-8")))
        else:
            self._client = jwt.PyJWKClient(jwks_url, cache_keys=True, lifespan=3600)

    def _key(self, token: str) -> Any:
        if self._client is not None:
            return self._client.get_signing_key_from_jwt(token).key
        kid = jwt.get_unverified_header(token).get("kid")
        for key in self._jwk_set.keys:
            if key.key_id == kid:
                return key.key
        raise AuthenticationFailed({"error_code": "unknown_key", "message": "Token signed with an unknown key."})

    def verify(self, token: str) -> ForgeContext:
        try:
            claims = jwt.decode(
                token,
                self._key(token),
                algorithms=["RS256"],
                audience=self._app_id,
                issuer=FIT_ISSUER,
                leeway=CLOCK_SKEW_SECONDS,
                options={"require": ["exp", "iat", "iss", "aud"]},
            )
        except AuthenticationFailed:
            raise
        except jwt.ExpiredSignatureError as exc:
            raise AuthenticationFailed({"error_code": "expired", "message": "Invocation token expired."}) from exc
        except (jwt.PyJWKClientError, jwt.InvalidTokenError) as exc:
            raise AuthenticationFailed({"error_code": "invalid_token", "message": "Token could not be verified."}) from exc
        return context_from_claims(claims, self._app_id)


@lru_cache
def get_verifier() -> FitVerifier:
    assert_safe_for_environment()
    return FitVerifier(
        settings.FORGE_APP_ID, settings.FORGE_AUTH_MODE, settings.FORGE_JWKS_URL, settings.FORGE_LOCAL_JWKS_FILE
    )


class ForgeInvocationAuthentication(BaseAuthentication):
    def authenticate(self, request):
        header = request.headers.get("Authorization", "")
        scheme, _, token = header.partition(" ")
        if scheme.lower() != "bearer" or not token:
            raise AuthenticationFailed({"error_code": "missing_token", "message": "Bearer token required."})
        context = get_verifier().verify(token)
        return ForgePrincipal(context), context

    def authenticate_header(self, request):
        return 'Bearer realm="forge"'
