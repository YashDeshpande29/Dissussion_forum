from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/auth_db"
    JWT_SECRET: str = "LetsBlog247"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_DAYS: int = 15

    # Inter-service URLs (for stats aggregation)
    COMMUNITY_SERVICE_URL: str = "http://localhost:5002"

    class Config:
        env_file = ".env"


settings = Settings()
