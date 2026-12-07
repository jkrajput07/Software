import os
import pytest
from cryptography.exceptions import InvalidTag
from backend.vault_crypto import seal, unseal, unwrap, wrap


def test_envelope_and_wrong_passphrase():
    key = os.urandom(32)
    salt,blob = wrap("synthetic test passphrase", key)
    assert unwrap("synthetic test passphrase",salt,blob) == key
    with pytest.raises(InvalidTag):
        unwrap("different passphrase",salt,blob)


def test_authenticated_record_and_random_nonce():
    key = os.urandom(32)
    blob = seal(key,b"synthetic",b"entry-1")
    assert blob != seal(key,b"synthetic",b"entry-1")
    assert unseal(key,blob,b"entry-1") == b"synthetic"
    with pytest.raises(InvalidTag):
        unseal(key,blob,b"entry-2")
    with pytest.raises(InvalidTag):
        unseal(key,blob[:-1]+bytes([blob[-1]^1]),b"entry-1")
