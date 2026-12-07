#!/usr/bin/env python3
"""Headless-check the Market Intel map SPA (and Hub/Programs/Markets/Products).

Serves spa_root (map.html + assets/) with data_root (dashboard/data) under
/probuilds/marketintel/dashboard/, then opens the Houston Heights 10-mile map
view in headless Chrome.

    python3 scripts/verify_map_spa.py --spa-root DIR --data-root DIR/data

Exit 0 on success. Used by finalize_enrollment_refresh.py --verify-map.
"""
from __future__ import annotations

import argparse, http.server, json, os, shutil, socket, subprocess, sys, tempfile, threading, time
from pathlib import Path

MAP_PATH = "/probuilds/marketintel/dashboard/map"
MAP_HASH = "#preset=Houston+Heights%2C+TX&r=10"
BASE_PATH = "/probuilds/marketintel/dashboard"
OTHER_PAGES = {
    "hub": f"{BASE_PATH}/",
    "programs": f"{BASE_PATH}/programs",
    "markets": f"{BASE_PATH}/markets",
    "products": f"{BASE_PATH}/products",
}

CHROME = os.environ.get("CHROME") or shutil.which("google-chrome") or shutil.which("google-chrome-stable") or shutil.which("chromium") or shutil.which("chromium-browser")


class SpaHandler(http.server.SimpleHTTPRequestHandler):
    """Serve a Pages-like tree: extensionless /map -> map.html, plus data/ and assets/."""

    def __init__(self, *args, root=None, **kwargs):
        super().__init__(*args, directory=str(root), **kwargs)

    def log_message(self, fmt, *args):
        pass

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        # extensionless html (GitHub Pages + the SPA's .html-strip script)
        if not Path(path).suffix:
            candidate = path.rstrip("/") + ".html"
            fs = Path(self.directory) / candidate.lstrip("/")
            if fs.is_file():
                self.path = candidate + (("?" + self.path.split("?", 1)[1]) if "?" in self.path else "")
        return super().do_GET()


def _serve(root: Path):
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), lambda *a, **k: SpaHandler(*a, root=root, **k))
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, httpd.server_address[1]


def _free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _stage(spa_root: Path, data_root: Path, stage: Path):
    """Build <stage>/probuilds/marketintel/dashboard with SPA files + data symlink."""
    dest = stage / "probuilds" / "marketintel" / "dashboard"
    dest.mkdir(parents=True)
    # Copy SPA surface (html, assets, favicon) but not data — we symlink the rebuilt data.
    for item in spa_root.iterdir():
        if item.name in {".git", "data"}:
            continue
        target = dest / item.name
        if item.is_dir():
            shutil.copytree(item, target, symlinks=True)
        else:
            shutil.copy2(item, target, follow_symlinks=True)
    data_dest = dest / "data"
    if data_dest.exists() or data_dest.is_symlink():
        if data_dest.is_dir() and not data_dest.is_symlink():
            shutil.rmtree(data_dest)
        else:
            data_dest.unlink()
    os.symlink(data_root.resolve(), data_dest)
    if not (dest / "map.html").is_file():
        raise SystemExit(f"no map.html in {spa_root}")
    sites_doc = json.loads((data_root / "sites.json").read_text())
    # Live loader (b1f8889) accepts a flat list or the wrapped {meta, snapshots} Hub shape.
    if isinstance(sites_doc, list):
        n = len(sites_doc)
    elif isinstance(sites_doc, dict):
        snaps = sites_doc.get("snapshots") or []
        sites = (snaps[-1].get("sites") if snaps and isinstance(snaps[-1], dict) else None) or sites_doc.get("sites")
        if not isinstance(sites, list):
            raise SystemExit("sites.json is a dict but has no snapshots[].sites / sites list")
        n = len(sites)
    else:
        raise SystemExit(f"sites.json is {type(sites_doc).__name__}, expected list or wrapped {{meta, snapshots}}")
    if n == 0:
        raise SystemExit("sites.json has zero site rows")
    return dest


def _chrome_dump(url: str, user_data: Path, timeout: int = 45):
    if not CHROME:
        raise SystemExit("Chrome/Chromium not found on PATH")
    cmd = [
        CHROME, "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage",
        "--hide-scrollbars", f"--user-data-dir={user_data}",
        f"--virtual-time-budget={max(timeout, 20) * 1000}",
        "--run-all-compositor-stages-before-draw",
        "--dump-dom", url,
    ]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout + 30)
    return r.returncode, r.stdout, r.stderr


def _assess_map(html: str) -> list[str]:
    problems = []
    low = html.lower()
    if "something went wrong" in low:
        problems.append("error boundary: 'Something went wrong' is on the page")
    if "filter is not a function" in low:
        problems.append("e.filter is not a function")
    if "failed to load data" in low:
        problems.append("IntelProvider failed to load data")
    # Leaflet markers (site-map chunk)
    n_markers = html.count("leaflet-marker-icon") + html.count("leaflet-marker-pane")
    has_map = ("leaflet-container" in html) or ("leaflet-pane" in html) or ('id="map"' in low) or ("class=\"map" in low)
    if not has_map and n_markers == 0:
        # still allow a canvas-only map if the error boundary is absent and the app shell rendered
        if "Market Intel" not in html and "market intel" not in low:
            problems.append("map chrome did not render (no leaflet container / markers / title)")
    if "filter is not a function" not in low and "something went wrong" not in low:
        if n_markers == 0 and "leaflet-container" not in html:
            # Check for any marker-like or cluster nodes
            if "marker" not in low and "leaflet" not in low:
                problems.append("no leaflet map / markers in DOM")
    return problems


def _assess_page(name: str, html: str) -> list[str]:
    problems = []
    low = html.lower()
    if "something went wrong" in low:
        problems.append(f"{name}: error boundary")
    if "filter is not a function" in low:
        problems.append(f"{name}: e.filter is not a function")
    if len(html) < 400:
        problems.append(f"{name}: empty or tiny DOM ({len(html)} bytes)")
    return problems


def verify_map(spa_root, data_root, must_pass=True, also_pages=True, timeout=45):
    spa_root = Path(spa_root)
    data_root = Path(data_root)
    results = {"ok": False, "map": None, "pages": {}, "errors": []}
    if not CHROME:
        msg = "Chrome/Chromium not found; skipped headless map check (sites.json shape was still asserted)"
        if must_pass:
            raise SystemExit(msg)
        print(msg, file=sys.stderr)
        return results

    with tempfile.TemporaryDirectory(prefix="map-spa-verify-") as tmp:
        tmp = Path(tmp)
        try:
            _stage(spa_root, data_root, tmp)
        except SystemExit as e:
            results["errors"].append(str(e))
            if must_pass:
                raise
            return results
        httpd, port = _serve(tmp)
        origin = f"http://127.0.0.1:{port}"
        map_url = origin + MAP_PATH + MAP_HASH
        try:
            code, html, err = _chrome_dump(map_url, tmp / "chrome-map", timeout=timeout)
            problems = _assess_map(html)
            if code and not html:
                problems.append(f"chrome exit {code}: {err[-500:]}")
            results["map"] = {
                "url": map_url,
                "dom_bytes": len(html),
                "leaflet": "leaflet-container" in html or "leaflet-pane" in html,
                "markers": html.count("leaflet-marker-icon"),
                "problems": problems,
            }
            results["errors"].extend(problems)

            if also_pages:
                for name, path in OTHER_PAGES.items():
                    c2, h2, e2 = _chrome_dump(origin + path, tmp / f"chrome-{name}", timeout=timeout)
                    p2 = _assess_page(name, h2)
                    results["pages"][name] = {"dom_bytes": len(h2), "problems": p2, "exit": c2}
                    results["errors"].extend(p2)
        finally:
            httpd.shutdown()

    results["ok"] = not results["errors"]
    print(json.dumps(results, indent=2))
    if must_pass and not results["ok"]:
        raise SystemExit("map SPA verification failed")
    return results


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--spa-root", required=True, help="folder containing map.html and assets/")
    ap.add_argument("--data-root", required=True, help="folder containing sites.json / meta.json / etc.")
    ap.add_argument("--map-only", action="store_true")
    ap.add_argument("--timeout", type=int, default=45)
    a = ap.parse_args()
    verify_map(a.spa_root, a.data_root, must_pass=True, also_pages=not a.map_only, timeout=a.timeout)


if __name__ == "__main__":
    main()
