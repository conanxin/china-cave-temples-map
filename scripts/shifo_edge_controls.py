"""Check how often 2011 roof edges also score on nearby, displaced 2016 strips."""
import csv
import json
import sys
from math import cos, sin, pi

from PIL import Image
from shifo_review import HERE, audit


def main(path):
    data = json.loads((HERE / "shifo2011.json").read_text())
    plan = json.loads((HERE / "shifoCourts.json").read_text())
    first = json.loads((HERE / "shifoEdges.json").read_text())
    writer = csv.writer(sys.stdout)
    writer.writerow(["dx_px", "dy_px", "threshold", "strong_2011", "same_2016", "near_2016"])
    with Image.open(path) as image:
        for dx, dy in [(0, 0)] + [(12*cos(i*pi/4), 12*sin(i*pi/4)) for i in range(8)]:
            shifted = [[x+dx, y+dy, *tail] for x, y, *tail in data["roofs"]]
            other = audit(image, shifted, plan, data["matrix"])
            for threshold in (10, 12, 16):
                scores = [other[r][i] for r in first for i, edge in enumerate(first[r])
                          if edge[0] >= threshold]
                writer.writerow([round(dx, 3), round(dy, 3), threshold, len(scores),
                                 sum(v[0] >= threshold for v in scores),
                                 sum(v[2] >= threshold for v in scores)])


if __name__ == "__main__":
    main(sys.argv[1])
