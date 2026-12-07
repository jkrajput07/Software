import pytest
from backend.connection_test import target


def test_authorized_loopback_target_is_pinned_read_only():
    details={"engine":"PostgreSQL","host":"127.0.0.1","port":"5432","database":"example","username":"reader"}
    allowed=[dict(details,port=5432)]
    options=target(details,allowed)
    assert options["hostaddr"]=="127.0.0.1" and "default_transaction_read_only=on" in options["options"]


def test_target_requires_exact_allowlist_entry():
    with pytest.raises(ValueError):
        target({"engine":"PostgreSQL","host":"example.test","database":"example","username":"reader"},[])
