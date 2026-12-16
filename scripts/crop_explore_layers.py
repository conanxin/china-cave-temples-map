"""Build optional field atlas layers using GDAL 3, curl and public sources. No user locations."""
import json
import os
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1] / "src/features/explore"
DEST = ROOT / "layers"
SCENES = {
    "west": "50/T/MK/2024/10/S2A_50TMK_20241028_0_L2A",
    "07A": "50/S/KF/2024/10/S2B_50SKF_20241003_0_L2A",
    "07B": "50/S/KF/2024/10/S2B_50SKF_20241003_0_L2A",
    "20": "50/S/PD/2024/10/S2A_50SPD_20241002_0_L2A",
}
SAT = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/"
SCAN = "https://maps.lib.utexas.edu/maps/ams/china/txu-oclc-10552568-nj50-2.jpg"

def run(*args):
    subprocess.run(list(map(str, args)), check=True)

def crop(src, region, output, cols, rows, *opts):
    data = json.loads((ROOT / "dem" / (region + ".json")).read_text())
    x, y = data["west"], data["north"]
    bounds = [x, y - (data["h"] - 1)/3600, x + (data["w"] - 1)/3600, y]
    run("gdalwarp", "-overwrite", "-q", "-te", *bounds, "-t_srs", "EPSG:4326",
        "-r", "bilinear", "-ts", cols, rows, *opts, src, output)

def save(src, name, *opts):
    run("gdal_translate", "-q", "--config", "GDAL_PAM_ENABLED", "NO", "-of", "WEBP", "-co", "QUALITY=91", *opts,
        src, DEST / (name + ".webp"))

def build(tmp):
    DEST.mkdir(exist_ok=True)
    os.environ["GDAL_DISABLE_READDIR_ON_OPEN"] = "EMPTY_DIR"
    for region, scene in SCENES.items():
        # Optical TCI is sampled at 10 m. Keep approximately its original resolution.
        src = "/vsicurl/" + SAT + scene + "/TCI.tif"
        crop(src, region, tmp / "sat.tif", {"west":380, "07A":398, "07B":398, "20":408}[region], 278)
        save(tmp / "sat.tif", region)
    run("curl", "-fsSL", SCAN, "-o", tmp/"sheet.jpg")
    # Printed black 10 km UTM grid. Local approximation only. No datum shift inferred.
    run("gdal_translate", "-q", "-of", "VRT", "-a_srs", "+proj=utm +zone=50 +ellps=intl +units=m +no_defs",
        "-gcp", 1825, 430, 420000, 4420000, "-gcp", 2102, 431, 430000, 4420000,
        "-gcp", 1829, 707, 420000, 4410000, "-gcp", 2107, 708, 430000, 4410000,
        tmp / "sheet.jpg", tmp / "geo.vrt")
    crop(tmp / "geo.vrt", "west", tmp / "old.tif", 106, 78, "-order", 1)
    save(tmp / "old.tif", "peiping")
    save(tmp / "sheet.jpg", "vicinity", "-srcwin", 1600, 320, 660, 456)

if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        build(Path(tmp))
