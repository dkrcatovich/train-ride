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
# Metro Detroit is crowded, so the map swells a little around it.
# (latitude, longitude, radius in map units, strength)
MAGNIFY = (42.36, -83.38, 150, 1.3)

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
    "PLY": ("Plymouth", 42.37, -83.47, "N"),
    "DET": ("Detroit", 42.33, -83.05, "E"),
    "MON": ("Monroe", 41.92, -83.40, "E"),
}

# (from, to, color). "any" means any one color works. Two colors make a double track.
# Colors: red orange yellow green blue purple black white
ROUTES = [
    ("IRO", "HOU", "white"),
    ("IRO", "MQT", "any"),
    ("IRO", "IMT", "blue"),
    ("HOU", "MQT", "any any"),
    ("IMT", "MQT", "green"),
    ("IMT", "ESC", "any"),
    ("MQT", "ESC", "purple"),
    ("MQT", "NEW", "any"),
    ("MQT", "MNQ", "yellow"),
    ("ESC", "MNQ", "any"),
    ("MNQ", "NEW", "any"),
    ("MNQ", "STI", "white"),
    ("NEW", "STI", "red"),
    ("NEW", "SSM", "any"),
    ("STI", "SSM", "black blue"),
    ("STI", "DTR", "green"),
    ("SSM", "DTR", "orange"),
    ("SSM", "DRM", "green"),
    ("DTR", "DRM", "purple"),
    ("STI", "MKC", "any any"),
    ("MNQ", "NOR", "any"),
    ("ALP", "DRM", "any"),
    ("MKC", "PET", "any any"),
    ("MKC", "ALP", "any"),
    ("PET", "TVC", "red black"),
    ("PET", "GRY", "any"),
    ("NOR", "TVC", "blue"),
    ("NOR", "EMP", "purple"),
    ("EMP", "TVC", "any"),
    ("EMP", "LUD", "yellow"),
    ("TVC", "LUD", "any"),
    ("TVC", "BIG", "any any"),
    ("TVC", "GRY", "white"),
    ("GRY", "ALP", "black"),
    ("GRY", "TAW", "purple"),
    ("GRY", "MEC", "orange red"),
    ("ALP", "TAW", "blue"),
    ("TAW", "FLI", "orange"),
    ("TAW", "MEC", "black"),
    ("LUD", "MUS", "red green"),
    ("LUD", "BIG", "white"),
    ("BIG", "MEC", "purple"),
    ("BIG", "GRR", "black"),
    ("BIG", "MUS", "orange"),
    ("MEC", "ELA", "yellow blue"),
    ("MEC", "FLI", "white yellow"),
    ("BAD", "FLI", "any"),
    ("BAD", "PTH", "orange"),
    ("FLI", "PTH", "any"),
    ("FLI", "ELA", "green"),
    ("FLI", "DET", "black"),
    ("PTH", "DET", "green"),
    ("DET", "PLY", "white yellow"),
    ("PLY", "ANN", "purple green"),
    ("FLI", "PLY", "red"),
    ("PLY", "MON", "blue"),
    ("ANN", "MON", "red"),
    ("DET", "MON", "orange"),
    ("ELA", "ANN", "black"),
    ("ELA", "GRR", "purple white"),
    ("ELA", "PLY", "red"),
    ("GRR", "MUS", "yellow"),
    ("GRR", "ALG", "orange"),
    ("MUS", "ALG", "blue"),
    ("ALG", "KAL", "any"),
    ("ALG", "STJ", "green"),
    ("KAL", "STJ", "yellow"),
    ("KAL", "ANN", "any any"),
    ("KAL", "ELA", "any"),
    ("ANN", "CLD", "any"),
    ("KAL", "CLD", "any"),
    ("STJ", "CLD", "purple"),
    ("CLD", "MON", "any"),
]

# Tickets: pairs of cities to connect. build.py works out what each is worth
# (the number of train cars on the shortest path between them).
TICKETS = """
DET-SSM IRO-DET HOU-ELA MQT-GRR DET-MQT IRO-TVC STJ-SSM ANN-DRM PLY-MKC
PLY-TVC PLY-LUD DET-NOR ELA-PET ALG-MKC KAL-EMP ANN-TVC GRR-MKC DTR-FLI
PTH-MEC PLY-BIG BIG-ELA GRY-ELA DET-ELA ANN-DET DET-GRR ANN-MEC GRY-FLI
BIG-DET MEC-TVC ALG-FLI EMP-MEC NOR-MUS TVC-DRM PET-DTR SSM-EMP LUD-ALG
HOU-STI IRO-SSM IMT-NEW MQT-DRM ESC-TVC MNQ-LUD HOU-ALP MEC-SSM MEC-ALG
ALP-DET BAD-GRR PTH-KAL TAW-ELA CLD-FLI STJ-PLY KAL-DET ALP-BIG MUS-FLI
PET-GRR DTR-MEC NOR-BIG PLY-PTH BAD-PLY EMP-GRR SSM-MNQ MNQ-MKC STJ-GRR
MUS-ELA NOR-GRY EMP-PET ALG-CLD
""".split()
