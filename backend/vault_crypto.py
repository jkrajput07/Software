import os
from argon2.low_level import Type, hash_secret_raw
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def seal(key, plaintext, context):
    nonce = os.urandom(12)
    return nonce + AESGCM(key).encrypt(nonce, plaintext, context)


def unseal(key, ciphertext, context):
    return AESGCM(key).decrypt(ciphertext[:12], ciphertext[12:], context)


def wrapping_key(passphrase, salt):
    return hash_secret_raw(passphrase.encode(), salt, time_cost=3, memory_cost=65536,
                           parallelism=2, hash_len=32, type=Type.ID)


def wrap(passphrase, key):
    salt = os.urandom(16)
    return salt, seal(wrapping_key(passphrase,salt),key,b"devvault/envelope/v1")


def unwrap(passphrase, salt, blob):
    return unseal(wrapping_key(passphrase,salt),blob,b"devvault/envelope/v1")
