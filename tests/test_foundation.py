import pytest
from pydantic import ValidationError

from backend.db import Settings, database


@pytest.mark.parametrize("address", ["localhost.example", "192.168.1.2", "0.0.0.0"])
def test_remote_address_rejected(address):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, db_host=address, db_password="synthetic")


def test_empty_password_rejected():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, db_password="")


def test_unknown_database_rejected():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, db_name="postgres", db_password="synthetic")


def test_runtime_role_isolation(monkeypatch):
    monkeypatch.setenv("DEVVAULT_DB_NAME", "devvault_test")
    monkeypatch.setenv("DEVVAULT_DB_USER", "devvault_app")
    monkeypatch.setenv("DEVVAULT_DB_PASSWORD", "synthetic")
    database.cache_clear()
    with pytest.raises(ValueError, match="runtime role"):
        database()
