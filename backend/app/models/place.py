from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column, validates

from app.services.pilot_areas import CITY_PSGC


class PlaceCoded:
    """Rows about a city also carry its official PSGC code.

    Names repeat across the country; codes do not. The code follows ``city``
    on every assignment, so callers only set the name.
    """

    city_psgc: Mapped[str | None] = mapped_column(String(10), index=True, nullable=True)

    @validates("city")
    def _follow_city(self, _key: str, city: str | None) -> str | None:
        self.city_psgc = CITY_PSGC.get(city or "")
        return city
