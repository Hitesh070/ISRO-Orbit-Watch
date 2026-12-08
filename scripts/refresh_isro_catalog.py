#!/usr/bin/env python3
"""Build verified India & ISRO orbital catalog, GCAT metadata, and daily recap.

Combines CelesTrak (live GP/OMM orbital elements + SATCAT) with Jonathan
McDowell's public GCAT catalog (satcat.tsv + psatcat.tsv) and Launch Library 2
upcoming Indian launches. CelesTrak 2-hour rate policy and offline fallbacks
are strictly enforced.
"""
from __future__ import annotations

import csv
import io
import json
import math
import os
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import httpx
from sgp4.api import Satrec, jday
from sgp4.omm import initialize

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "frontend" / "public" / "data"
CACHE_DIR = ROOT / "scripts" / ".cache"

CATALOG_PATH = DATA_DIR / "catalog.json"
META_PATH = DATA_DIR / "meta.json"
SATCAT_PATH = DATA_DIR / "satcat-india.json"
ISRO_OBJECTS_PATH = DATA_DIR / "isro-objects.json"
ISRO_META_PATH = DATA_DIR / "isro-meta.json"
ISRO_RECAP_PATH = DATA_DIR / "isro-recap.json"
GP_CACHE_PATH = CACHE_DIR / "gp-active.json"

GP_URL = "https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=json"
DEBRIS_GP_URL = "https://celestrak.org/NORAD/elements/gp.php?GROUP=last-30-days&FORMAT=json"
SATCAT_INDIA_URL = "https://celestrak.org/satcat/records.php?GROUP=ACTIVE&FORMAT=JSON&ONORBIT=1"
GCAT_SATCAT_URL = "https://planet4589.org/space/gcat/tsv/cat/satcat.tsv"
GCAT_PSATCAT_URL = "https://planet4589.org/space/gcat/tsv/cat/psatcat.tsv"
LL2_INDIA_UPCOMING_URL = "https://ll.thespacedevs.com/2.2.0/launch/upcoming/?search=ISRO&limit=10&format=json"

GP_INTERVAL = timedelta(hours=2)
INDIA_STATES = {"IN", "IND", "ISRO", "IN-SP", "NSIL", "INSPACE"}


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def parse_time(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed.astimezone(timezone.utc)
    except ValueError:
        return None


def read_json(path: Path, fallback: Any) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return fallback


def atomic_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=path.name, suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as stream:
            json.dump(value, stream, ensure_ascii=False, separators=(",", ":"))
            stream.write("\n")
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def fetch_with_retry(client: httpx.Client, url: str, attempts: int = 3) -> httpx.Response:
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            response = client.get(url)
            response.raise_for_status()
            return response
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            last_error = exc
        except httpx.HTTPStatusError as exc:
            last_error = exc
            if exc.response.status_code not in {403, 429, 500, 502, 503, 504}:
                raise
        if attempt < attempts:
            time.sleep(2 ** attempt)
    assert last_error is not None
    raise last_error


def clean_num(val: str | None) -> float | None:
    if not val:
        return None
    txt = val.strip().rstrip("?")
    if not txt or txt in {"-", "?", "unk"}:
        return None
    try:
        num = float(txt)
        return num if math.isfinite(num) else None
    except ValueError:
        return None


def parse_gcat_tsv(text: str) -> list[dict[str, str]]:
    lines = text.splitlines()
    if not lines:
        return []
    header_line = lines[0].lstrip("#").strip()
    headers = header_line.split("\t")
    rows: list[dict[str, str]] = []
    reader = csv.reader(lines[1:], delimiter="\t")
    for cols in reader:
        if not cols or cols[0].startswith("#"):
            continue
        row = {headers[i]: (cols[i].strip() if i < len(cols) else "") for i in range(len(headers))}
        rows.append(row)
    return rows


def normalize_gcat_date(raw: str | None) -> str | None:
    if not raw:
        return None
    s = raw.strip().rstrip("?")
    if not s or s in {"-", "*"}:
        return None
    parts = s.split()
    if len(parts) >= 3:
        months = {
            "Jan": "01", "Feb": "02", "Mar": "03", "Apr": "04", "May": "05", "Jun": "06",
            "Jul": "07", "Aug": "08", "Sep": "09", "Oct": "10", "Nov": "11", "Dec": "12",
        }
        year = parts[0]
        month = months.get(parts[1][:3])
        day = parts[2][:2].zfill(2)
        if year.isdigit() and month and day.isdigit():
            return f"{year}-{month}-{day}"
    if len(s) >= 4 and s[:4].isdigit():
        return s[:10]
    return None


def infer_purpose(name: str, gcat_category: str = "") -> str:
    n = name.upper()
    c = gcat_category.upper()
    if any(k in n for k in ("IRNSS", "NVS-", "NAVIC")):
        return "Navigation"
    if any(k in n for k in ("INSAT", "GSAT", "CMS-", "KALPANA", "EDUSAT", "HAMSAT")):
        return "Communications"
    if any(k in n for k in ("CARTOSAT", "RESOURCESAT", "OCEANSAT", "RISAT", "EOS-", "SARAL", "MEGHA", "SCATSAT", "IRS-", "NISAR", "HYSI", "TES", "BHASKARA")):
        return "Earth Observation"
    if any(k in n for k in ("CHANDRAYAAN", "ADITYA", "ASTROSAT", "MANGALYAAN", "MOM", "XPOSAT", "ARYABHATA")):
        return "Space Science"
    if any(k in n for k in ("SRMSAT", "JUGNU", "SWAYAM", "PRATHAM", "NIUSAT", "INS-", "YOUTHSAT", "STUDSAT", "PIXXEL", "SHAKUNTALA", "ANAND", "THYBOLT", "DHRUVA")):
        return "Tech & Student"
    if "COM" in c:
        return "Communications"
    if "NAV" in c:
        return "Navigation"
    if "IMG" in c or "MET" in c or "OBS" in c or "RDR" in c:
        return "Earth Observation"
    if "SCI" in c or "AST" in c:
        return "Space Science"
    return "Technology & Other"


def infer_vehicle_family(rocket: str) -> str:
    r = rocket.upper()
    if "LVM3" in r or "GSLV MK III" in r or "GSLV-III" in r:
        return "LVM3"
    if "GSLV" in r:
        return "GSLV"
    if "PSLV" in r:
        return "PSLV"
    if "SSLV" in r:
        return "SSLV"
    if "SLV-3" in r or "ASLV" in r:
        return "SLV / ASLV"
    return "Foreign / Other"


def infer_orbit_class(mean_motion: float | None, ecc: float | None, perigee: float | None, apogee: float | None) -> str:
    if ecc is not None and ecc >= 0.25:
        return "HEO"
    if perigee is not None and apogee is not None:
        if apogee > 5000 and perigee < 2000:
            return "HEO"
        avg = (perigee + apogee) / 2
        if avg < 2000:
            return "LEO"
        if avg < 34000:
            return "MEO"
        return "GEO"
    if mean_motion and mean_motion > 0:
        period = 1440 / mean_motion
        if period < 128:
            return "LEO"
        if period < 1300:
            return "MEO"
        return "GEO"
    return "LEO"


def is_valid_gp(record: dict[str, Any], now: datetime) -> bool:
    try:
        norad = int(record["NORAD_CAT_ID"])
        epoch = parse_time(record["EPOCH"])
        motion = float(record["MEAN_MOTION"])
        ecc = float(record["ECCENTRICITY"])
        inc = float(record["INCLINATION"])
        if norad <= 0 or not record.get("OBJECT_NAME") or epoch is None:
            return False
        if epoch > now + timedelta(minutes=10) or epoch < now - timedelta(days=365):
            return False
        if not (0 < motion < 20 and 0 <= ecc < 1 and 0 <= inc <= 180):
            return False
        satrec = Satrec()
        initialize(satrec, record)
        jd, fr = jday(now.year, now.month, now.day, now.hour, now.minute, now.second + now.microsecond / 1e6)
        err, pos, vel = satrec.sgp4(jd, fr)
        return err == 0 and all(math.isfinite(c) for c in (*pos, *vel))
    except (KeyError, TypeError, ValueError, OverflowError):
        return False


def main() -> int:
    now = utcnow()
    old_objects = read_json(ISRO_OBJECTS_PATH, [])
    old_meta = read_json(META_PATH, {})
    old_catalog = read_json(CATALOG_PATH, [])

    gp_by_id: dict[int, dict[str, Any]] = {}
    satcat_india_ids: set[int] = set()
    gcat_rows: list[dict[str, str]] = []
    psat_by_jcat: dict[str, dict[str, str]] = {}
    upcoming_launches: list[dict[str, Any]] = []

    try:
        with httpx.Client(timeout=60, headers={"User-Agent": "ISRO-Orbit-Watch/2.0"}) as client:
            # 1. CelesTrak GP Active (with 2h shared cache)
            cached_gp = read_json(GP_CACHE_PATH, {})
            cached_time = parse_time(cached_gp.get("fetch_time_utc")) if isinstance(cached_gp, dict) else None
            if cached_time and now - cached_time < GP_INTERVAL and isinstance(cached_gp.get("records"), list):
                gp_active = cached_gp["records"]
            else:
                gp_active = fetch_with_retry(client, GP_URL).json()
                atomic_json(GP_CACHE_PATH, {"fetch_time_utc": now.isoformat(timespec="seconds").replace("+00:00", "Z"), "records": gp_active})

            for row in gp_active:
                if is_valid_gp(row, now):
                    gp_by_id[int(row["NORAD_CAT_ID"])] = row

            # 2. CelesTrak SATCAT for Indian ownership across PAY, R/B, DEB
            satcat_rows = fetch_with_retry(client, SATCAT_INDIA_URL).json()
            satcat_by_id: dict[int, dict[str, Any]] = {}
            for row in satcat_rows:
                try:
                    norad = int(row.get("NORAD_CAT_ID", row.get("NORAD_CATID")))
                except (TypeError, ValueError):
                    continue
                owner = str(row.get("OWNER", row.get("OWNER_CODE", ""))).strip().upper()
                if owner in {"IND", "ISRO"}:
                    satcat_india_ids.add(norad)
                    satcat_by_id[norad] = row

            # 3. Optional recent debris/rocket bodies GP
            try:
                debris_gp = fetch_with_retry(client, DEBRIS_GP_URL).json()
                for row in debris_gp:
                    if is_valid_gp(row, now):
                        norad = int(row["NORAD_CAT_ID"])
                        if norad not in gp_by_id:
                            gp_by_id[norad] = row
            except (httpx.HTTPError, ValueError):
                pass

            # 4. Jonathan McDowell GCAT satcat.tsv + psatcat.tsv
            try:
                satcat_tsv = fetch_with_retry(client, GCAT_SATCAT_URL).text
                gcat_rows = parse_gcat_tsv(satcat_tsv)
                psat_tsv = fetch_with_retry(client, GCAT_PSATCAT_URL).text
                for prow in parse_gcat_tsv(psat_tsv):
                    jcat = prow.get("JCAT") or prow.get("#JCAT")
                    if jcat:
                        psat_by_jcat[jcat] = prow
            except (httpx.HTTPError, ValueError) as exc:
                print(f"[WARN] GCAT fetch partial/skipped: {exc}", file=sys.stderr)

            # 5. Launch Library 2 upcoming ISRO launches
            try:
                ll_data = fetch_with_retry(client, LL2_INDIA_UPCOMING_URL).json()
                for launch in ll_data.get("results", []):
                    pad = launch.get("pad") or {}
                    loc = pad.get("location") or {}
                    lsp = launch.get("launch_service_provider") or {}
                    rocket = (launch.get("rocket") or {}).get("configuration") or {}
                    mission = launch.get("mission") or {}
                    status = launch.get("status") or {}
                    upcoming_launches.append({
                        "id": str(launch.get("id", "")),
                        "name": launch.get("name", "ISRO Launch"),
                        "net": launch.get("net") or "",
                        "status": status.get("abbrev") or "TBD",
                        "provider": lsp.get("name") or "ISRO",
                        "rocket": rocket.get("full_name") or rocket.get("name") or "ISRO Launch Vehicle",
                        "mission": mission.get("description") or "Details pending.",
                        "orbit": (mission.get("orbit") or {}).get("abbrev") or "LEO",
                        "padName": pad.get("name") or "SDSC-SHAR",
                        "location": loc.get("name") or "Sriharikota, India",
                        "url": launch.get("url") or "",
                    })
            except (httpx.HTTPError, ValueError):
                pass

    except (httpx.HTTPError, ValueError) as exc:
        if old_objects and old_catalog:
            print(f"[WARN] Catalog refresh skipped; preserving existing data: {exc}", file=sys.stderr)
            return 0
        raise

    # Merge GCAT + CelesTrak
    objects_by_key: dict[str, dict[str, Any]] = {}
    legacy_india_payloads: list[dict[str, Any]] = []

    for row in gcat_rows:
        state = (row.get("State") or "").strip().upper()
        owner = (row.get("Owner") or "").strip().upper()
        if state not in INDIA_STATES and owner not in INDIA_STATES and "ISRO" not in owner:
            continue

        jcat = row.get("JCAT") or ""
        norad_str = row.get("Satcat") or ""
        norad = int(norad_str) if norad_str.isdigit() else None
        raw_type = (row.get("Type") or "").strip().upper()
        obj_type = "PAY" if raw_type.startswith("P") else "R/B" if raw_type.startswith("R") else "DEB" if raw_type.startswith("D") else "PAY"

        psat = psat_by_jcat.get(jcat, {})
        name = row.get("Name") or row.get("PLName") or jcat
        launch_date = normalize_gcat_date(row.get("LDate"))
        decay_date = normalize_gcat_date(row.get("DDate"))
        status_code = (row.get("Status") or "").strip().upper()
        in_orbit = status_code in {"O", "AO", "AR", "OX", "DSO"} or (norad is not None and norad in gp_by_id and not decay_date)

        mass_kg = clean_num(row.get("Mass")) or clean_num(row.get("DryMass"))
        length_m = clean_num(row.get("Length"))
        diam_m = clean_num(row.get("Diameter"))
        span_m = clean_num(row.get("Span"))
        size_str = f"{diam_m:.1f} × {length_m:.1f} m" if diam_m and length_m else (f"{length_m:.1f} m" if length_m else None)

        perigee = clean_num(row.get("Perigee"))
        apogee = clean_num(row.get("Apogee"))
        inc = clean_num(row.get("Inc"))
        gp = gp_by_id.get(norad) if norad else None
        motion = float(gp["MEAN_MOTION"]) if gp else None
        ecc = float(gp["ECCENTRICITY"]) if gp else None
        period_min = round(1440 / motion, 1) if motion and motion > 0 else None

        rocket_name = row.get("LV_Type") or psat.get("Vehicle") or "Unknown"
        launch_site = row.get("Launch_Site") or "Satish Dhawan Space Centre, Sriharikota"
        purpose = infer_purpose(name, psat.get("Category") or "")
        orbit_class = infer_orbit_class(motion, ecc, perigee, apogee)

        entry: dict[str, Any] = {
            "id": jcat or f"NORAD-{norad}",
            "noradId": norad,
            "cosparId": row.get("Piece") or (gp.get("OBJECT_ID") if gp else None),
            "name": name,
            "owner": owner or "ISRO",
            "objectType": obj_type,
            "purpose": purpose,
            "orbitClass": orbit_class,
            "rocket": rocket_name,
            "vehicleFamily": infer_vehicle_family(rocket_name),
            "launchSite": launch_site,
            "launchDate": launch_date,
            "decayDate": decay_date,
            "status": "In orbit" if (gp or in_orbit) else ("Decayed" if decay_date else status_code or "Historical"),
            "inOrbit": bool(gp or in_orbit),
            "massKg": mass_kg,
            "size": size_str,
            "spanM": span_m,
            "perigeeKm": perigee,
            "apogeeKm": apogee,
            "inclinationDeg": float(gp["INCLINATION"]) if gp else inc,
            "periodMin": period_min,
            "omm": gp,
        }
        objects_by_key[str(norad or jcat)] = entry

    # Ensure every CelesTrak active Indian object is included even if missing in GCAT
    for norad in satcat_india_ids:
        gp = gp_by_id.get(norad)
        sc = satcat_by_id.get(norad, {})
        key = str(norad)
        obj_type = str(sc.get("OBJECT_TYPE", "PAY")).upper()
        if gp and obj_type == "PAY":
            legacy_india_payloads.append({
                **gp,
                "NORAD_CAT_ID": norad,
                "OWNER": sc.get("OWNER", "IND"),
                "OBJECT_TYPE": "PAY",
                "OBJECT_ID": sc.get("OBJECT_ID") or gp.get("OBJECT_ID"),
                "LAUNCH_DATE": sc.get("LAUNCH_DATE"),
                "LAUNCH_SITE": sc.get("LAUNCH_SITE"),
                "OPS_STATUS_CODE": sc.get("OPS_STATUS_CODE"),
            })
        if key not in objects_by_key:
            name = (gp or sc).get("OBJECT_NAME") or f"IND-{norad}"
            motion = float(gp["MEAN_MOTION"]) if gp else None
            ecc = float(gp["ECCENTRICITY"]) if gp else None
            objects_by_key[key] = {
                "id": f"NORAD-{norad}",
                "noradId": norad,
                "cosparId": sc.get("OBJECT_ID") or (gp.get("OBJECT_ID") if gp else None),
                "name": name,
                "owner": sc.get("OWNER", "IND"),
                "objectType": obj_type,
                "purpose": infer_purpose(name),
                "orbitClass": infer_orbit_class(motion, ecc, None, None),
                "rocket": "ISRO Launch Vehicle",
                "vehicleFamily": "Other",
                "launchSite": sc.get("LAUNCH_SITE") or "Sriharikota, India",
                "launchDate": sc.get("LAUNCH_DATE"),
                "decayDate": None,
                "status": "In orbit" if gp else "Cataloged",
                "inOrbit": bool(gp),
                "massKg": None,
                "size": None,
                "spanM": None,
                "perigeeKm": None,
                "apogeeKm": None,
                "inclinationDeg": float(gp["INCLINATION"]) if gp else None,
                "periodMin": round(1440 / motion, 1) if motion and motion > 0 else None,
                "omm": gp,
            }

    all_objects = sorted(objects_by_key.values(), key=lambda x: (x.get("launchDate") or "0000", x["name"]), reverse=True)
    in_orbit_count = sum(1 for o in all_objects if o["inOrbit"])
    payloads_in_orbit = sum(1 for o in all_objects if o["inOrbit"] and o["objectType"] == "PAY")
    mass_in_orbit_kg = sum(o["massKg"] for o in all_objects if o["inOrbit"] and isinstance(o["massKg"], (int, float)))

    recent_launches = [o for o in all_objects if o.get("launchDate")][:20]
    recent_decays = sorted([o for o in all_objects if o.get("decayDate")], key=lambda x: x["decayDate"], reverse=True)[:20]

    now_iso = now.isoformat(timespec="seconds").replace("+00:00", "Z")
    isro_meta = {
        "source": "CelesTrak GP/SATCAT + Jonathan McDowell GCAT + Launch Library 2",
        "fetch_time_utc": now_iso,
        "in_orbit": in_orbit_count,
        "payloads_in_orbit": payloads_in_orbit,
        "launched_to_date": len(all_objects),
        "total_mass_in_orbit_kg": round(mass_in_orbit_kg, 1),
    }
    atomic_json(ISRO_OBJECTS_PATH, all_objects)
    atomic_json(ISRO_META_PATH, isro_meta)
    atomic_json(ISRO_RECAP_PATH, {
        "fetch_time_utc": now_iso,
        "recentLaunches": [{k: o[k] for k in ("id", "noradId", "name", "objectType", "purpose", "rocket", "launchDate", "orbitClass", "status")} for o in recent_launches],
        "recentDecays": [{k: o[k] for k in ("id", "noradId", "name", "objectType", "rocket", "launchDate", "decayDate", "status")} for o in recent_decays],
        "upcomingLaunches": upcoming_launches,
    })

    if legacy_india_payloads:
        epochs = [t for r in legacy_india_payloads if (t := parse_time(r["EPOCH"])) is not None]
        atomic_json(CATALOG_PATH, sorted(legacy_india_payloads, key=lambda r: r["OBJECT_NAME"]))
        atomic_json(META_PATH, {
            "source": "CelesTrak SATCAT (India ownership) + GP/OMM orbital elements",
            "fetch_time_utc": now_iso,
            "satcat_time_utc": now_iso,
            "total_objects": len(legacy_india_payloads),
            "stale_after_hours": 6,
            "min_element_epoch_utc": min(epochs).isoformat(timespec="seconds").replace("+00:00", "Z"),
            "max_element_epoch_utc": max(epochs).isoformat(timespec="seconds").replace("+00:00", "Z"),
            "update_interval_hours": 6,
        })

    print(f"Published {len(all_objects)} Indian objects ({in_orbit_count} in orbit, {payloads_in_orbit} payloads).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
