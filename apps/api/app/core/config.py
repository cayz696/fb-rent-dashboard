from __future__ import annotations
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

def _find_env() -> Path | None:
    """.env лежить у корені репозиторію; у контейнері змінні приходять із середовища."""
    for p in Path(__file__).resolve().parents:
        if (p / ".env").is_file():
            return p / ".env"
    return None



class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=_find_env(), extra="ignore")

    app_env: str = "dev"
    app_tz: str = "Europe/Kyiv"
    secret_key: str
    session_ttl_hours: int = 720
    database_url: str
    cookie_secure: bool = False
    clover_spend_secret: str = ""
    bridge_token: str = ""
    fbm_api_url: str = "https://fbm-pay.com"
    fbm_api_key: str = ""
    fbm_proxy: str = ""
    telegram_bot_token: str = ""
    telegram_admin_chat_id: str = ""
    shop_bot_token: str = ""
    shop_bot_username: str = ""
    shop_admin_chat_id: str = ""
    shop_webapp_url: str = ""
    trongrid_api_key: str = ""
    bscscan_api_key: str = ""
    tonapi_key: str = ""

    @property
    def effective_shop_bot_token(self) -> str:
        return (self.shop_bot_token or self.telegram_bot_token).strip()

    @property
    def effective_shop_admin_chat_id(self) -> str:
        return (self.shop_admin_chat_id or self.telegram_admin_chat_id).strip()


settings = Settings()
