from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # URLs of backend microservices
    AUTH_SERVICE_URL: str = "http://auth_service:5001"
    COMMUNITY_SERVICE_URL: str = "http://community_service:5002"
    NOTIFICATION_SERVICE_URL: str = "http://notification_service:5003"

    class Config:
        env_file = ".env"


settings = Settings()

# Which URL prefix maps to which microservice
SERVICE_MAP: dict[str, str] = {
    "/api/auth":           settings.AUTH_SERVICE_URL,
    "/api/users":          settings.AUTH_SERVICE_URL,
    "/api/communities":    settings.COMMUNITY_SERVICE_URL,
    "/api/threads":        settings.COMMUNITY_SERVICE_URL,
    "/api/comments":       settings.COMMUNITY_SERVICE_URL,
    "/api/likes":          settings.COMMUNITY_SERVICE_URL,
    "/api/notifications":  settings.NOTIFICATION_SERVICE_URL,
}
