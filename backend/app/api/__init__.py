from app.api.account import router as account_router
from app.api.auth import router as auth_router
from app.api.barangays import router as barangays_router
from app.api.cities import router as cities_router
from app.api.hotspots import router as hotspots_router
from app.api.preferences import router as preferences_router
from app.api.reports import router as reports_router
from app.api.stellar import router as stellar_router
from app.api.wallets import router as wallets_router
from app.api.wallets import transactions_router

api_routers = [
    auth_router,
    account_router,
    cities_router,
    barangays_router,
    hotspots_router,
    preferences_router,
    reports_router,
    stellar_router,
    wallets_router,
    transactions_router,
]

__all__ = ["api_routers"]
