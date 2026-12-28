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
UNITS_PER_CAR = 31          # map units covered by one train car; smaller = longer routes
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
    "MNQ": ("Manistique", 45.96, -86.25, "S"),
    "NEW": ("Newberry", 46.35, -85.51, "N"),
    "SSM": ("Sault Ste. Marie", 46.49, -84.35, "N"),
    "STI": ("St. Ignace", 45.87, -84.73, "W", 0, -14),
    "DTR": ("DeTour", 45.99, -83.90, "S"),
    "DRM": ("Drummond Island", 46.00, -83.65, "N", 32, 0),
    # Northern Lower Peninsula
    "MKC": ("Mackinaw City", 45.78, -84.73, "E", 0, 14),
    "PET": ("Petoskey", 45.37, -84.96, "E", -3, 8),
    "NOR": ("Northport", 45.13, -85.62, "W", 0, -9),
    "EMP": ("Empire", 44.81, -86.06, "W", -12, 0),
    "TVC": ("Traverse City", 44.76, -85.62, "E"),
    "ALP": ("Alpena", 45.06, -83.43, "E"),
    "GRY": ("Grayling", 44.66, -84.71, "E"),
    "TAW": ("Tawas City", 44.27, -83.51, "E"),
    # Middle
    "LUD": ("Ludington", 43.95, -86.45, "W"),
    "BIG": ("Big Rapids", 43.70, -85.48, "W", -6, 0),
    "MEC": ("Mecosta", 43.62, -85.23, "S", 6, 8),
    "MTP": ("Mount Pleasant", 43.60, -84.77, "N"),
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
    "ANN": ("Ann Arbor", 42.28, -83.74, "S", -8, 8),
    "PLY": ("Plymouth", 42.37, -83.47, "W", -14, 0),
    "LIV": ("Livonia", 42.37, -83.35, "N"),
    "WES": ("Westland", 42.32, -83.40, "S", 2, 12),
    "DET": ("Detroit", 42.33, -83.05, "E"),
    "MON": ("Monroe", 41.92, -83.40, "E"),
}

# (from, to, color). "any" means any one color works. Two colors make a double track.
# Colors: red orange yellow green blue purple black white
ROUTES = [
    ("IRO", "HOU", "purple"),
    ("IRO", "MQT", "any"),
    ("IRO", "IMT", "green"),
    ("HOU", "MQT", "any any"),
    ("IMT", "MQT", "purple"),
    ("IMT", "ESC", "any"),
    ("MQT", "ESC", "white"),
    ("MQT", "NEW", "any"),
    ("MQT", "MNQ", "yellow"),
    ("ESC", "MNQ", "any"),
    ("MNQ", "NEW", "any"),
    ("MNQ", "STI", "red"),
    ("NEW", "STI", "white"),
    ("NEW", "SSM", "any"),
    ("STI", "SSM", "orange blue"),
    ("STI", "DTR", "black"),
    ("SSM", "DTR", "white"),
    ("SSM", "DRM", "yellow"),
    ("DTR", "DRM", "red"),
    ("STI", "MKC", "any any"),
    ("MNQ", "NOR", "any"),
    ("ALP", "DRM", "any"),
    ("MKC", "PET", "any any"),
    ("MKC", "ALP", "any"),
    ("PET", "TVC", "red orange"),
    ("PET", "GRY", "any"),
    ("NOR", "TVC", "black"),
    ("NOR", "EMP", "green"),
    ("EMP", "TVC", "any"),
    ("EMP", "LUD", "yellow"),
    ("TVC", "LUD", "any"),
    ("TVC", "BIG", "any any"),
    ("TVC", "GRY", "purple"),
    ("GRY", "ALP", "blue"),
    ("GRY", "TAW", "green"),
    ("GRY", "BIG", "orange"),
    ("GRY", "MTP", "black yellow"),
    ("ALP", "TAW", "red"),
    ("TAW", "FLI", "purple"),
    ("TAW", "MTP", "white"),
    ("LUD", "MUS", "orange black"),
    ("LUD", "BIG", "green"),
    ("BIG", "MEC", "blue"),
    ("MEC", "MTP", "any"),
    ("BIG", "GRR", "white"),
    ("BIG", "MUS", "any"),
    ("MEC", "ELA", "green"),
    ("MTP", "FLI", "white orange"),
    ("MTP", "ELA", "orange purple"),
    ("BAD", "FLI", "green"),
    ("BAD", "PTH", "blue"),
    ("FLI", "PTH", "black"),
    ("FLI", "ELA", "yellow"),
    ("FLI", "DET", "blue"),
    ("PTH", "DET", "red"),
    ("DET", "LIV", "orange yellow"),
    ("DET", "WES", "black"),
    ("LIV", "WES", "green"),
    ("LIV", "PLY", "purple"),
    ("PLY", "WES", "any"),
    ("PLY", "ANN", "yellow blue"),
    ("FLI", "LIV", "red"),
    ("WES", "MON", "red"),
    ("ANN", "MON", "purple"),
    ("DET", "MON", "green"),
    ("ELA", "ANN", "white"),
    ("ELA", "GRR", "black red"),
    ("ELA", "PLY", "any"),
    ("GRR", "MUS", "any"),
    ("GRR", "ALG", "any"),
    ("MUS", "ALG", "any"),
    ("ALG", "KAL", "any"),
    ("ALG", "STJ", "yellow"),
    ("KAL", "STJ", "any"),
    ("KAL", "ANN", "black orange"),
    ("KAL", "ELA", "blue"),
    ("ANN", "CLD", "any"),
    ("KAL", "CLD", "purple"),
    ("STJ", "CLD", "white"),
    ("CLD", "MON", "blue"),
]

# Tickets: pairs of cities to connect. build.py works out what each is worth
# (the number of train cars on the shortest path between them).
TICKETS = """
DET-SSM IRO-DET HOU-ELA MQT-GRR DET-MQT IRO-TVC STJ-SSM ANN-DRM PLY-MKC
LIV-TVC WES-LUD DET-NOR ELA-PET ALG-MKC KAL-EMP ANN-TVC GRR-MKC DTR-FLI
LIV-MTP PLY-BIG WES-ELA LIV-ELA DET-ELA ANN-WES DET-GRR ANN-MEC MEC-GRY
BIG-DET MEC-TVC ALG-FLI EMP-MTP NOR-MUS TVC-DRM PET-DTR SSM-EMP LUD-ALG
HOU-STI IRO-SSM IMT-NEW MQT-DRM ESC-TVC MNQ-LUD HOU-ALP MEC-SSM MTP-ALG
ALP-DET BAD-GRR PTH-KAL TAW-ELA CLD-FLI STJ-PLY KAL-WES ALP-BIG MEC-FLI
PET-GRR DTR-MTP NOR-BIG PLY-PTH BAD-WES EMP-GRR SSM-MNQ MNQ-MKC STJ-GRR
MUS-ELA NOR-GRY EMP-PET ALG-CLD PLY-DET
""".split()
