from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql://postgres:postgres@notification_db:5432/notification_db"

    # JWT settings (same secret as auth service, used to verify tokens)
    JWT_SECRET: str = "LetsBlog247"
    ALGORITHM: str = "HS256"

    # RabbitMQ for receiving events from community service
    RABBITMQ_URL: str = "amqp://guest:guest@rabbitmq:5672/"

    # Redis for WebSocket fan-out across multiple instances (optional)
    REDIS_URL: str = ""

    # Auth service URL for looking up usernames
    AUTH_SERVICE_URL: str = "http://auth_service:5001"

    class Config:
        env_file = ".env"


settings = Settings()
