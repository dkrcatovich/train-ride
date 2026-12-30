"""The USA map: cities, routes and tickets. Edit this file, then run  python3 content/build.py

Route lengths and ticket values are worked out by build.py from the real
distances, so you never have to type them.
"""

NAME = "USA"
OUTLINE = ("us-states.json", "states")
SKIP = {"02", "15", "60", "66", "69", "72", "78"}   # Alaska, Hawaii, territories
NORTH_EDGE = 90
PARALLELS = (29.5, 45.5)    # Albers projection settings for the lower 48
CENTER = (37.5, -96)
SCALE = 1290                # bigger = bigger map
UNITS_PER_CAR = 37          # map units covered by one train car; smaller = longer routes
MARGINS = (90, 28, 28)      # left (room for the San Francisco label), right, top and bottom
MAGNIFY = None

# code: (name, latitude, longitude, where the label sits: N, S, E or W of the dot)
CITIES = {
    "SEA": ("Seattle", 47.6, -122.3, "N"),
    "POR": ("Portland", 45.5, -122.9, "W"),
    "BOI": ("Boise", 43.6, -116.2, "S"),
    "SFO": ("San Francisco", 37.9, -122.3, "W"),
    "LAX": ("Los Angeles", 34.2, -118.4, "W"),
    "SAN": ("San Diego", 32.6, -117.0, "W"),
    "LAS": ("Las Vegas", 36.3, -115.1, "N"),
    "PHX": ("Phoenix", 33.4, -112.1, "S"),
    "SLC": ("Salt Lake City", 40.8, -111.9, "N"),
    "BIL": ("Billings", 45.8, -108.5, "N"),
    "ABQ": ("Albuquerque", 35.1, -106.6, "N"),
    "ELP": ("El Paso", 31.8, -106.4, "S"),
    "DEN": ("Denver", 39.7, -105.0, "N"),
    "RAP": ("Rapid City", 44.1, -103.2, "N"),
    "FAR": ("Fargo", 46.9, -96.8, "N"),
    "MSP": ("Minneapolis", 45.0, -93.3, "N"),
    "OMA": ("Omaha", 41.3, -95.9, "N"),
    "KCY": ("Kansas City", 39.0, -94.7, "S"),
    "OKC": ("Oklahoma City", 35.5, -97.5, "N"),
    "DAL": ("Dallas", 32.8, -96.8, "W"),
    "HOU": ("Houston", 29.8, -95.2, "S"),
    "SAT": ("San Antonio", 29.3, -98.7, "S"),
    "NOL": ("New Orleans", 30.0, -90.1, "S"),
    "MEM": ("Memphis", 35.1, -90.0, "S"),
    "STL": ("St. Louis", 38.6, -90.3, "S"),
    "CHI": ("Chicago", 41.8, -87.7, "S"),
    "GRB": ("Green Bay", 44.5, -88.0, "N"),
    "IND": ("Indianapolis", 39.7, -86.1, "S"),
    "DET": ("Detroit", 42.4, -83.2, "N"),
    "NSH": ("Nashville", 36.1, -86.7, "N"),
    "ATL": ("Atlanta", 33.7, -84.4, "S"),
    "CLT": ("Charlotte", 35.2, -80.8, "S"),
    "JAX": ("Jacksonville", 30.4, -81.7, "E"),
    "TPA": ("Tampa", 27.9, -82.5, "W"),
    "MIA": ("Miami", 25.8, -80.3, "S"),
    "PIT": ("Pittsburgh", 40.4, -80.1, "N"),
    "BUF": ("Buffalo", 42.9, -78.8, "N"),
    "WAS": ("Washington, DC", 38.8, -77.0, "E"),
    "NYC": ("New York", 40.8, -73.9, "E"),
    "BOS": ("Boston", 42.4, -71.1, "N"),
}


# (from, to, color). "any" means any one color works. Two colors make a double track.
# Colors: red orange yellow green blue purple black white
ROUTES = [
    ("SEA", "POR", "any any"),
    ("SEA", "BOI", "any"),
    ("SEA", "BIL", "yellow"),
    ("POR", "BOI", "any"),
    ("POR", "SFO", "any any"),
    ("SFO", "SLC", "purple red"),
    ("SFO", "LAX", "black yellow"),
    ("SFO", "LAS", "blue"),
    ("LAX", "LAS", "green"),
    ("LAX", "SAN", "any"),
    ("SAN", "PHX", "white"),
    ("LAX", "PHX", "red"),
    ("LAS", "SLC", "any"),
    ("LAS", "PHX", "any"),
    ("LAS", "ABQ", "white"),
    ("BOI", "SLC", "black"),
    ("BOI", "BIL", "red"),
    ("SLC", "BIL", "white"),
    ("SLC", "DEN", "orange yellow"),
    ("PHX", "ABQ", "any"),
    ("PHX", "ELP", "orange"),
    ("ABQ", "DEN", "green"),
    ("ABQ", "ELP", "black"),
    ("ABQ", "OKC", "yellow"),
    ("ELP", "DAL", "green"),
    ("ELP", "SAT", "any"),
    ("BIL", "FAR", "blue"),
    ("BIL", "RAP", "black"),
    ("RAP", "DEN", "blue"),
    ("RAP", "OMA", "any"),
    ("RAP", "MSP", "white"),
    ("FAR", "MSP", "any any"),
    ("DEN", "OMA", "purple"),
    ("DEN", "KCY", "black white"),
    ("DEN", "OKC", "red"),
    ("OMA", "MSP", "red"),
    ("OMA", "KCY", "orange yellow"),
    ("OMA", "CHI", "blue"),
    ("MSP", "GRB", "yellow"),
    ("MSP", "CHI", "purple black"),
    ("GRB", "CHI", "orange"),
    ("GRB", "DET", "any"),
    ("KCY", "STL", "blue red"),
    ("KCY", "OKC", "green"),
    ("OKC", "DAL", "any any"),
    ("OKC", "MEM", "orange"),
    ("DAL", "HOU", "blue purple"),
    ("DAL", "SAT", "any"),
    ("SAT", "HOU", "any"),
    ("DAL", "MEM", "yellow"),
    ("HOU", "NOL", "orange"),
    ("NOL", "MEM", "black"),
    ("NOL", "ATL", "green"),
    ("NOL", "JAX", "purple"),
    ("MEM", "STL", "white"),
    ("MEM", "NSH", "any"),
    ("MEM", "ATL", "purple"),
    ("STL", "CHI", "any any"),
    ("STL", "IND", "green"),
    ("STL", "NSH", "any"),
    ("CHI", "IND", "any"),
    ("CHI", "DET", "white"),
    ("IND", "DET", "any"),
    ("IND", "PIT", "purple"),
    ("IND", "NSH", "blue"),
    ("NSH", "ATL", "any"),
    ("NSH", "CLT", "any"),
    ("ATL", "CLT", "any any"),
    ("ATL", "JAX", "orange"),
    ("CLT", "JAX", "green"),
    ("CLT", "WAS", "red orange"),
    ("JAX", "MIA", "white"),
    ("JAX", "TPA", "any"),
    ("TPA", "MIA", "any"),
    ("DET", "BUF", "any"),
    ("DET", "PIT", "black"),
    ("BUF", "PIT", "red"),
    ("BUF", "NYC", "green"),
    ("BUF", "BOS", "orange"),
    ("PIT", "NYC", "blue yellow"),
    ("PIT", "WAS", "any"),
    ("WAS", "NYC", "any any"),
    ("NYC", "BOS", "black purple"),
]

# Tickets: pairs of cities to connect. build.py works out what each is worth
# (the number of train cars on the shortest path between them).
TICKETS = """
SEA-NYC LAX-CHI SFO-ATL SEA-MIA LAX-WAS POR-HOU BOS-DAL SAN-DET BOI-NOL
SFO-MSP PHX-PIT BIL-MEM LAS-CLT NYC-DEN MIA-CHI BUF-OKC SLC-JAX SEA-ELP
DEN-ATL POR-PHX SFO-OMA LAX-DEN SAN-DAL BIL-CHI FAR-HOU MSP-NOL DET-MIA
BOS-NSH NYC-TPA CHI-SAT WAS-STL ELP-KCY SLC-MSP LAS-RAP ABQ-NSH BOI-ABQ
GRB-WAS KCY-CLT PIT-NOL BUF-ATL SEA-SLC POR-LAS DAL-IND MEM-NYC RAP-STL
OMA-DET CHI-NYC HOU-ATL SFO-PHX FAR-IND BOS-WAS MEM-JAX DEN-SAT CLT-DET
""".split()
