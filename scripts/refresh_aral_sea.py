"""Build comparable late-summer Aral Sea mosaics from public Landsat data."""

import argparse
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from functools import partial
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

import numpy as np
import rasterio
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_geom
from scipy.ndimage import binary_dilation, binary_erosion

OUTPUT = Path(__file__).resolve().parents[1] / "web/public/studies/aral-sea"
HOST = "https://planetarycomputer.microsoft.com/api"
COLLECTION = "landsat-c2-l2"
BBOX = "57.45,43.58,62.10,46.93"
CRS = rasterio.crs.CRS.from_string(
    "+proj=laea +lat_0=45.3 +lon_0=59.8 +datum=WGS84 +units=m"
)
CELL = 240
WIDTH, HEIGHT = 1540, 1610
GRID = from_origin(-184800, 192000, CELL, CELL)
START, END = "07-15", "09-21"
HISTORY = (
    1987,
    1993,
    1999,
    2000,
    2001,
    2003,
    2004,
    2005,
    2006,
    2007,
    2009,
    2010,
    2011,
    2013,
    2014,
    2016,
    2017,
    2019,
    2021,
    2023,
    2024,
    2025,
    2026,
)
BANDS = ("red", "green", "blue", "nir08", "swir16", "qa_pixel")
# Fixed accounting regions. The southern boundary excludes adjacent delta lakes.
REGIONS = {
    "north": [
        (59.00, 46.05),
        (60.05, 46.05),
        (60.66, 46.05),
        (61.08, 46.03),
        (61.86, 46.12),
        (61.92, 46.88),
        (59.7, 46.96),
        (59.00, 46.47),
    ],
    "west": [
        (57.72, 43.98),
        (58.25, 43.77),
        (59.41, 43.77),
        (59.57, 44.51),
        (59.58, 45.54),
        (60.06, 46.05),
        (59.00, 46.05),
        (58.38, 45.64),
        (57.70, 45.28),
    ],
    "east": [
        (59.41, 43.77),
        (60.04, 43.76),
        (60.55, 43.79),
        (61.10, 44.02),
        (61.55, 44.57),
        (61.68, 45.38),
        (61.20, 45.90),
        (61.08, 46.03),
        (60.66, 46.05),
        (60.06, 46.05),
        (59.58, 45.54),
        (59.57, 44.51),
    ],
}
VRT = {
    "crs": CRS,
    "transform": GRID,
    "width": WIDTH,
    "height": HEIGHT,
    "src_nodata": 0,
    "nodata": 0,
}


def get_json(url, body=None):
    headers = {"User-Agent": "onetil.de Aral Sea study"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    request = Request(
        url, data=None if body is None else json.dumps(body).encode(), headers=headers
    )
    for attempt in range(4):
        try:
            with urlopen(request, timeout=40) as response:
                return json.load(response)
        except HTTPError as error:
            if error.code not in {429, 502, 503, 504} or attempt == 3:
                raise
            delay = error.headers.get("Retry-After", "")
            time.sleep(min(int(delay), 60) if delay.isdecimal() else 3 * 2**attempt)


def region_geometry(points):
    return {"type": "Polygon", "coordinates": [[*points, points[0]]]}


def footprint(geometry, shrink=1):
    projected = transform_geom("EPSG:4326", CRS, geometry)
    grid = GRID * GRID.scale(shrink, shrink)
    return rasterize(
        [projected], out_shape=(HEIGHT // shrink, WIDTH // shrink), transform=grid
    ).astype(bool)


def candidates(year):
    base = f"{HOST}/stac/v1/search"
    dates = f"{year}-{START}T00:00:00Z/{year}-{END}T23:59:59Z"
    item_list = []
    payload = {
        "collections": [COLLECTION],
        "bbox": list(map(float, BBOX.split(","))),
        "datetime": dates,
        "limit": 100,
        "query": {"eo:cloud_cover": {"lt": 40}},
    }
    url, body = base, payload
    while url:
        page = get_json(url, body)
        item_list.extend(page["features"])
        next_link = next(
            (link for link in page["links"] if link["rel"] == "next"), None
        )
        if not next_link:
            break
        url = next_link["href"]
        body = (
            {**payload, **next_link.get("body", {})}
            if next_link.get("method") == "POST"
            else None
        )
    return [
        item
        for item in item_list
        if item["id"].endswith("T1")
        and set(BANDS) <= item["assets"].keys()
        and item.get("geometry")
    ]


def landsat_token():
    # The public catalog issues one short-lived token for the entire collection.
    return get_json(f"{HOST}/sas/v1/token/landsateuwest/landsat-c2")["token"]


def read_item(item, token):
    images = []
    with rasterio.Env(
        GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
        GDAL_HTTP_TIMEOUT=35,
        GDAL_HTTP_MAX_RETRY=2,
        CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".TIF,.tif",
    ):
        for band in BANDS:
            href = item["assets"][band]["href"]
            url = urlsplit(href)
            if (
                url.scheme != "https"
                or url.netloc != "landsateuwest.blob.core.windows.net"
                or not url.path.startswith("/landsat-c2/")
            ):
                raise ValueError("Unexpected Landsat asset host")
            with (
                rasterio.open(f"{href}?{token}", overview_level=2) as dataset,
                WarpedVRT(dataset, **VRT) as vrt,
            ):
                images.append(vrt.read(1))
    return np.stack(images)


def plan(items, target):
    center_day = date.fromisoformat(f"{items[0]['properties']['datetime'][:4]}-08-25")
    scored = []
    for item in items:
        p = item["properties"]
        distance = abs((date.fromisoformat(p["datetime"][:10]) - center_day).days)
        cost = 0.5 + (100 - max(p["eo:cloud_cover"], 0)) / 100 - min(distance, 50) / 125
        scored.append((item, footprint(item["geometry"], shrink=10), cost))
    needs = target.copy()
    selected = []
    while scored and needs.any():
        index = max(
            range(len(scored)),
            key=lambda i: (
                np.count_nonzero(scored[i][1] & needs) * scored[i][2],
                scored[i][0]["id"],
            ),
        )
        item, cover, _ = scored.pop(index)
        if not (cover & needs).any():
            break
        selected.append(item)
        needs &= ~cover
    # Remaining items can fill clouds and scan-line gaps in the first pass.
    selected.extend(x[0] for x in sorted(scored, key=lambda x: (-x[2], x[0]["id"])))
    return selected


def build_frame(year, token):
    items = candidates(year)
    if not items:
        print(f"{year}: no eligible scenes", flush=True)
        return None
    masks = {key: footprint(region_geometry(points)) for key, points in REGIONS.items()}
    coarse = np.logical_or.reduce(
        [footprint(region_geometry(points), shrink=10) for points in REGIONS.values()]
    )
    focus = np.logical_or.reduce(list(masks.values()))
    selected = plan(items, coarse)
    mosaic = np.zeros((len(BANDS), HEIGHT, WIDTH), dtype=np.uint16)
    valid = np.zeros((HEIGHT, WIDTH), dtype=bool)
    used = []
    for item in selected[:24]:
        arrays = read_item(item, token)
        qa = arrays[-1]
        added = ~valid & (arrays[:-1] > 0).all(axis=0) & ((qa & 63) == 0)
        if (added & focus).sum() < 20:
            continue
        mosaic[:, added] = arrays[:, added]
        valid |= added
        used.append(item)
        if all(valid[mask].mean() >= 0.998 for mask in masks.values()):
            break

    coverage = {key: round(float(valid[mask].mean()), 5) for key, mask in masks.items()}
    print(f"{year}: {len(used)} scenes, coverage {coverage}", flush=True)
    if min(coverage.values()) < 0.98:
        return None
    red, green, blue, nir, swir = mosaic[:-1].astype(np.float32) * 0.0000275 - 0.2
    # Positive modified NDWI, with nonpositive/noisy reflectance excluded.
    # The sign of (green - SWIR) equals that of MNDWI when the sum is positive.
    # Bright evaporite deposits can also have a positive index.
    # Open water absorbs strongly in both infrared bands.
    water = (
        valid & (green > swir) & (green + swir > 0.008) & (nir < 0.12) & (swir < 0.06)
    )
    # Remove isolated pixels while keeping narrow connected inlets.
    # Require one other water pixel in the four-connected neighborhood.
    adjacent = np.zeros_like(water)
    adjacent[1:] = water[:-1]
    adjacent[:-1] |= water[1:]
    adjacent[:, 1:] |= water[:, :-1]
    adjacent[:, :-1] |= water[:, 1:]
    water &= adjacent & focus
    area = {
        k: round(float((water & mask).sum() * CELL**2 / 1e6))
        for k, mask in masks.items()
    }
    rgb = np.stack([red, green, blue], axis=-1)
    rgb = np.clip(rgb * np.array([1.06, 1.05, 1.14]) / 0.39, 0, 1) ** 0.84
    rgb[~valid] = np.array([0.21, 0.22, 0.23])
    Image.fromarray(np.round(rgb * 255).astype(np.uint8)).save(
        OUTPUT / f"{year}.webp", quality=86, method=5
    )
    edge = binary_dilation(water) & ~binary_erosion(water)
    rgba = np.zeros((HEIGHT, WIDTH, 4), dtype=np.uint8)
    rgba[water] = [71, 163, 192, 68]
    rgba[edge] = [166, 231, 244, 205]
    Image.fromarray(rgba).save(OUTPUT / f"{year}-water.webp", lossless=True, method=4)
    scenes = sorted(
        ({"id": s["id"], "date": s["properties"]["datetime"][:10]} for s in used),
        key=lambda s: (s["date"], s["id"]),
    )
    return {
        "year": year,
        "first": scenes[0]["date"],
        "last": scenes[-1]["date"],
        "area": area,
        "coverage": coverage,
        "scenes": scenes,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--history", action="store_true", help="Build the historical checkpoints"
    )
    parser.add_argument(
        "--years", type=int, nargs="+", help="Build a particular set of years"
    )
    args = parser.parse_args()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    path = OUTPUT / "frames.json"
    frames = json.loads(path.read_text())["frames"] if path.exists() else []
    today = date.today()
    latest_year = (
        today.year
        if today >= date.fromisoformat(f"{today.year}-{END}")
        else today.year - 1
    )
    years = set(args.years or (HISTORY if args.history else (latest_year,)))
    years.difference_update(f["year"] for f in frames)
    if not years:
        print("The latest complete late-summer window is already published.")
        return
    previous_count = len(frames)
    build = partial(build_frame, token=landsat_token())
    with ThreadPoolExecutor(
        max_workers=int(os.environ.get("ARAL_WORKERS", "3"))
    ) as pool:
        for frame in pool.map(build, sorted(years)):
            if frame:
                frames.append(frame)
    if previous_count == len(frames):
        raise RuntimeError("No new Aral Sea frame passed the coverage check")
    data = {
        "version": 1,
        "resolutionMeters": CELL,
        "width": WIDTH,
        "height": HEIGHT,
        "boundsProjection": list(GRID)[:6],
        "season": [START, END],
        "regions": REGIONS,
        "frames": sorted(frames, key=lambda f: f["year"]),
    }
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2) + "\n")
    tmp.replace(path)


if __name__ == "__main__":
    main()
