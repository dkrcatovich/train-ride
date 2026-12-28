"""The Michigan map: cities, routes and tickets. Edit this file, then run  python3 content/build.py

Route lengths and ticket values are worked out by build.py from the distances
on the drawn map, so you never have to type them.
"""

NAME = "Michigan"
OUTLINE = ("michigan-counties.json", "counties")
SKIP = set()
NORTH_EDGE = 47.6           # leaves out Isle Royale, which would shrink everything else
PARALLELS = (42.5, 46.5)
CENTER = (44.5, -86)
SCALE = 8600                # bigger = bigger map
MARGINS = (40, 60, 34)      # left, right, top and bottom
# Metro Detroit is too crowded to draw to scale, so the map swells around it.
# (latitude, longitude, radius in map units, strength)
MAGNIFY = (42.36, -83.38, 150, 3.4)

# code: (name, latitude, longitude, where the label sits: N, S, E or W of the dot)
# Two more numbers, if given, nudge the dot right and down to make room for track.
CITIES = {
    # Upper Peninsula
    "IRO": ("Ironwood", 46.45, -90.17, "S"),
    "HOU": ("Houghton", 47.12, -88.57, "W"),
    "IMT": ("Iron Mountain", 45.82, -88.07, "W"),
    "MQT": ("Marquette", 46.54, -87.40, "N"),
    "ESC": ("Escanaba", 45.75, -87.06, "E"),
    "MUN": ("Munising", 46.41, -86.65, "N"),
    "MNQ": ("Manistique", 45.96, -86.25, "S"),
    "NEW": ("Newberry", 46.35, -85.51, "N"),
    "SSM": ("Sault Ste. Marie", 46.49, -84.35, "N"),
    "STI": ("St. Ignace", 45.87, -84.73, "W", 0, -14),
    "DTR": ("DeTour", 45.99, -83.90, "S"),
    "DRM": ("Drummond Island", 46.00, -83.65, "N", 22, 0),
    # Northern Lower Peninsula
    "MKC": ("Mackinaw City", 45.78, -84.73, "E", 0, 14),
    "PET": ("Petoskey", 45.37, -84.96, "E"),
    "NOR": ("Northport", 45.13, -85.62, "W", 0, -9),
    "EMP": ("Empire", 44.81, -86.06, "W", -6, 0),
    "TVC": ("Traverse City", 44.76, -85.62, "E"),
    "ALP": ("Alpena", 45.06, -83.43, "E"),
    "GRY": ("Grayling", 44.66, -84.71, "E"),
    "TAW": ("Tawas City", 44.27, -83.51, "E"),
    "CAD": ("Cadillac", 44.25, -85.40, "E"),
    # Middle
    "LUD": ("Ludington", 43.95, -86.45, "W"),
    "BIG": ("Big Rapids", 43.70, -85.48, "W", -6, 0),
    "MEC": ("Mecosta", 43.62, -85.23, "S", 6, 8),
    "MTP": ("Mount Pleasant", 43.60, -84.77, "N"),
    "SAG": ("Saginaw", 43.42, -83.95, "N", -8, -10),
    "BAD": ("Bad Axe", 43.80, -83.00, "N"),
    "MUS": ("Muskegon", 43.23, -86.25, "W"),
    "GRR": ("Grand Rapids", 42.96, -85.66, "W"),
    "FLI": ("Flint", 43.01, -83.69, "W"),
    "PTH": ("Port Huron", 42.97, -82.43, "N"),
    "ELA": ("East Lansing", 42.74, -84.48, "E"),
    # South
    "ALG": ("Allegan", 42.53, -85.85, "W"),
    "STJ": ("St. Joseph", 42.11, -86.48, "W"),
    "KAL": ("Kalamazoo", 42.29, -85.59, "S"),
    "CLD": ("Coldwater", 41.94, -85.00, "S", -10, 4),
    "JAX": ("Jackson", 42.25, -84.40, "S"),
    "ANN": ("Ann Arbor", 42.28, -83.74, "S", -8, 8),
    "PLY": ("Plymouth", 42.37, -83.47, "W"),
    "LIV": ("Livonia", 42.37, -83.35, "N"),
    "WES": ("Westland", 42.32, -83.40, "S", 0, 9),
    "DET": ("Detroit", 42.33, -83.05, "E"),
    "MON": ("Monroe", 41.92, -83.40, "E"),
}

# (from, to, color). "any" means any one color works. Two colors make a double track.
# Colors: red orange yellow green blue purple black white
ROUTES = [
    ("IRO", "HOU", "yellow"),
    ("IRO", "MQT", "any"),
    ("IRO", "IMT", "green"),
    ("HOU", "MQT", "any any"),
    ("IMT", "MQT", "purple"),
    ("IMT", "ESC", "any"),
    ("MQT", "ESC", "blue"),
    ("MQT", "MUN", "any"),
    ("ESC", "MNQ", "any"),
    ("MUN", "MNQ", "any"),
    ("MUN", "NEW", "any"),
    ("MNQ", "NEW", "orange"),
    ("MNQ", "STI", "red"),
    ("NEW", "STI", "any"),
    ("NEW", "SSM", "yellow"),
    ("STI", "SSM", "blue black"),
    ("STI", "DTR", "yellow"),
    ("SSM", "DTR", "any"),
    ("SSM", "DRM", "orange"),
    ("DTR", "DRM", "any"),
    ("STI", "MKC", "white green"),
    ("MNQ", "NOR", "any"),
    ("ALP", "DRM", "any"),
    ("MKC", "PET", "any any"),
    ("MKC", "ALP", "yellow"),
    ("PET", "TVC", "purple white"),
    ("PET", "GRY", "green"),
    ("NOR", "TVC", "orange"),
    ("NOR", "EMP", "any"),
    ("EMP", "TVC", "black"),
    ("EMP", "LUD", "any"),
    ("TVC", "CAD", "any any"),
    ("TVC", "GRY", "red"),
    ("GRY", "ALP", "black"),
    ("GRY", "TAW", "blue"),
    ("GRY", "CAD", "orange"),
    ("GRY", "MTP", "white purple"),
    ("ALP", "TAW", "orange"),
    ("TAW", "SAG", "purple"),
    ("CAD", "LUD", "green"),
    ("CAD", "BIG", "red"),
    ("CAD", "MTP", "black"),
    ("LUD", "MUS", "white black"),
    ("LUD", "BIG", "purple"),
    ("BIG", "MEC", "blue"),
    ("MEC", "MTP", "any"),
    ("BIG", "GRR", "black"),
    ("BIG", "MUS", "yellow"),
    ("MEC", "ELA", "any"),
    ("MTP", "SAG", "any"),
    ("MTP", "ELA", "any any"),
    ("SAG", "FLI", "green white"),
    ("SAG", "BAD", "yellow"),
    ("BAD", "PTH", "red"),
    ("FLI", "PTH", "blue"),
    ("FLI", "ELA", "black"),
    ("FLI", "DET", "red"),
    ("PTH", "DET", "white"),
    ("DET", "LIV", "green blue"),
    ("DET", "WES", "purple"),
    ("LIV", "WES", "white"),
    ("LIV", "PLY", "any"),
    ("PLY", "WES", "red"),
    ("PLY", "ANN", "purple yellow"),
    ("FLI", "LIV", "orange"),
    ("WES", "MON", "any"),
    ("ANN", "MON", "red"),
    ("DET", "MON", "orange"),
    ("ANN", "JAX", "any any"),
    ("ELA", "JAX", "any"),
    ("ELA", "GRR", "any any"),
    ("ELA", "PLY", "blue"),
    ("GRR", "MUS", "any"),
    ("GRR", "ALG", "any"),
    ("MUS", "ALG", "green"),
    ("ALG", "KAL", "red"),
    ("ALG", "STJ", "any"),
    ("KAL", "STJ", "orange"),
    ("KAL", "JAX", "white"),
    ("KAL", "ELA", "green"),
    ("JAX", "CLD", "purple"),
    ("KAL", "CLD", "yellow"),
    ("STJ", "CLD", "white"),
    ("CLD", "MON", "black"),
    ("GRR", "KAL", "blue"),
]

# Tickets: pairs of cities to connect. build.py works out what each is worth
# (the number of train cars on the shortest path between them).
TICKETS = """
DET-SSM IRO-DET HOU-ELA MQT-GRR DET-MQT IRO-TVC STJ-SSM ANN-DRM PLY-MKC
LIV-TVC WES-LUD DET-NOR ELA-PET ALG-MKC KAL-EMP ANN-TVC GRR-MKC DTR-FLI
LIV-MTP PLY-BIG WES-ELA LIV-ELA DET-ELA ANN-ELA DET-GRR ANN-MEC
BIG-DET MEC-TVC ALG-FLI LUD-SAG EMP-MTP NOR-MUS TVC-DRM PET-DTR SSM-EMP
HOU-STI IRO-SSM IMT-NEW MQT-DRM MUN-PET ESC-TVC MNQ-LUD HOU-ALP MEC-SSM
ALP-DET BAD-GRR PTH-KAL TAW-ELA CLD-SAG MON-FLI STJ-PLY KAL-WES ALP-BIG
LUD-ALG PET-GRR DTR-MTP NOR-BIG PLY-PTH MKC-SAG BAD-WES EMP-GRR
""".split()
