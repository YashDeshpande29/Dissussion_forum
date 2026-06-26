from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/community_db"
    JWT_SECRET: str = "LetsBlog247"
    ALGORITHM: str = "HS256"
    RABBITMQ_URL: str = "amqp://guest:guest@localhost:5672/"

    # Inter-service URLs
    AUTH_SERVICE_URL: str = "http://localhost:5001"

    class Config:
        env_file = ".env"


settings = Settings()
