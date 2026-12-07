from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL, create_engine


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="DEVVAULT_", env_file=".env",hide_input_in_errors=True)
    db_host: Literal["127.0.0.1", "::1"] = "127.0.0.1"
    db_port: int = Field(default=5432, ge=1, le=65535)
    db_name: Literal["devvault", "devvault_test"] = "devvault"
    db_user: str = "devvault_app"
    db_password: SecretStr = Field(min_length=1)


@lru_cache
def database():
    config = Settings()
    expected_role = f"{config.db_name}_app"
    if config.db_user != expected_role:
        raise ValueError("Database and runtime role do not match")
    url = URL.create("postgresql+psycopg", username=config.db_user,
                     password=config.db_password.get_secret_value(),
                     host=config.db_host, port=config.db_port, database=config.db_name)
    return create_engine(url, pool_pre_ping=True, hide_parameters=True,
                         connect_args={"connect_timeout": 3})
