from fastapi import FastAPI
from app.routes.auth import router
from app.database import Base, engine

Base.metadata.create_all(bind=engine)

app = FastAPI(title="BlogIT Auth Service", version="3.0.0")

app.include_router(router, prefix="/api/auth", tags=["Auth"])
app.include_router(router, prefix="/api/users", tags=["Users"])


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "auth_service"}
