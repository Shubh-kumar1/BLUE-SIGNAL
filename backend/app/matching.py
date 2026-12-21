import math


def document(title, description, location):
    return ". ".join(s for s in (location, title if title != description else "", description)
                     if s and s not in ("Pinned location", "Flood report"))[:1500] or "Flood report"


def distance(lat, lon, other_lat, other_lon):
    y, x = math.radians(other_lat-lat), math.radians(other_lon-lon)
    h = math.sin(y/2)**2 + math.cos(math.radians(lat))*math.cos(math.radians(other_lat))*math.sin(x/2)**2
    return 12742000 * math.asin(math.sqrt(min(1, h)))


def possible(similarity, metres, minutes):
    return similarity >= 0.45 and metres <= 300 and minutes <= 120
