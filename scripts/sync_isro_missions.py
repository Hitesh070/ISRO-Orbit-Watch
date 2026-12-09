#!/usr/bin/env python3
"""Merge official ISRO SpacecraftMissions.html (137 missions) into isro-objects.json and isro-meta.json."""
from __future__ import annotations

import html
import json
import re
from datetime import datetime, timezone
from pathlib import Path
import httpx

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "frontend" / "public" / "data"
OBJECTS_PATH = DATA_DIR / "isro-objects.json"
META_PATH = DATA_DIR / "isro-meta.json"
ISRO_MISSIONS_URL = "https://www.isro.gov.in/SpacecraftMissions.html"


def norm_name(name: str) -> str:
    s = name.upper().strip()
    s = re.sub(r"\(.*?\)", "", s)
    s = re.sub(r"[^A-Z0-9]", "", s)
    return s


def map_purpose(category: str) -> str:
    c = category.lower()
    if "earth observation" in c:
        return "Earth Observation"
    if "communication" in c:
        return "Communications"
    if "navigation" in c:
        return "Navigation"
    if "science" in c:
        return "Space Science"
    return "Technology & Other"


def map_vehicle_family(vehicle: str) -> str:
    v = vehicle.upper()
    if "LVM3" in v or "GSLV MK III" in v or "GSLV-MK III" in v or "LVM-3" in v:
        return "LVM3"
    if "SSLV" in v:
        return "SSLV"
    if "GSLV" in v:
        return "GSLV"
    if "PSLV" in v:
        return "PSLV"
    if "SLV" in v or "ASLV" in v:
        return "SLV / ASLV"
    return "Foreign / Other"


def parse_dd_mm_yyyy(date_str: str) -> str | None:
    m = re.match(r"^(\d{2})-(\d{2})-(\d{4})$", date_str.strip())
    if not m:
        return None
    dd, mm, yyyy = m.groups()
    return f"{yyyy}-{mm}-{dd}"


def infer_orbit_class(name: str, category: str) -> str:
    n = name.upper()
    if any(k in n for k in ("INSAT", "GSAT", "CMS-", "IRNSS", "NVS-", "KALPANA", "EDUSAT", "HAMSAT")):
        return "GEO"
    if "CHANDRAYAAN" in n or "MANGALYAAN" in n or "ADITYA" in n or "MOM" in n:
        return "HEO"
    if "COMMUNICATION" in category.lower() or "NAVIGATION" in category.lower():
        return "GEO"
    return "LEO"


def main() -> None:
    existing: list[dict] = json.loads(OBJECTS_PATH.read_text(encoding="utf-8"))
    meta: dict = json.loads(META_PATH.read_text(encoding="utf-8"))

    r = httpx.get(ISRO_MISSIONS_URL, timeout=15)
    r.raise_for_status()
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", r.text, re.S)

    cat = "Technology Demonstration Missions"
    missions = []
    for row in rows[1:]:
        cells = [
            re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", c))).strip()
            for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S)
        ]
        cells = [c for c in cells if c]
        if len(cells) == 1:
            cat = cells[0]
        elif len(cells) >= 4 and cells[0].isdigit():
            missions.append({
                "sl": int(cells[0]),
                "name": cells[1].strip(),
                "date": parse_dd_mm_yyyy(cells[2]),
                "vehicle": cells[3].strip(),
                "status": cells[4].strip() if len(cells) > 4 else "Unknown",
                "category": cat,
            })

    by_norm: dict[str, dict] = {}
    for obj in existing:
        by_norm[norm_name(obj["name"])] = obj

    added = 0
    enriched = 0
    for m in missions:
        key = norm_name(m["name"])
        match = by_norm.get(key)
        if not match:
            # Try substring match for cases like "EOS-08 ( Microsat-2C)" vs "EOS-08"
            short_key = norm_name(m["name"].split("(")[0])
            for k, obj in by_norm.items():
                if short_key and (k == short_key or (len(short_key) >= 5 and short_key in k)):
                    match = obj
                    break

        purpose = map_purpose(m["category"])
        v_fam = map_vehicle_family(m["vehicle"])
        if match:
            if match.get("rocket") in (None, "", "ISRO Launch Vehicle"):
                match["rocket"] = m["vehicle"]
            if match.get("vehicleFamily") in (None, "", "Other", "Foreign / Other"):
                match["vehicleFamily"] = v_fam
            if not match.get("launchDate") and m["date"]:
                match["launchDate"] = m["date"]
            if match.get("purpose") in (None, "", "Technology & Other"):
                match["purpose"] = purpose
            enriched += 1
        else:
            new_obj = {
                "id": f"ISRO-HIST-{m['sl']}",
                "noradId": None,
                "cosparId": None,
                "name": m["name"],
                "owner": "ISRO",
                "objectType": "PAY",
                "purpose": purpose,
                "orbitClass": infer_orbit_class(m["name"], m["category"]),
                "rocket": m["vehicle"],
                "vehicleFamily": v_fam,
                "launchSite": "Satish Dhawan Space Centre, Sriharikota" if "PSLV" in m["vehicle"].upper() or "GSLV" in m["vehicle"].upper() or "LVM3" in m["vehicle"].upper() or "SSLV" in m["vehicle"].upper() or "SLV" in m["vehicle"].upper() else "Foreign / International",
                "launchDate": m["date"],
                "decayDate": None,
                "status": m["status"] or "Historical",
                "inOrbit": False,
                "massKg": None,
                "size": None,
                "spanM": None,
                "perigeeKm": None,
                "apogeeKm": None,
                "inclinationDeg": None,
                "periodMin": None,
                "omm": None,
            }
            existing.append(new_obj)
            by_norm[key] = new_obj
            added += 1

    in_orbit_count = sum(1 for o in existing if o.get("inOrbit"))
    payloads_in_orbit = sum(1 for o in existing if o.get("inOrbit") and o.get("objectType") == "PAY")

    meta["in_orbit"] = in_orbit_count
    meta["payloads_in_orbit"] = payloads_in_orbit
    meta["launched_to_date"] = len(existing)
    meta["fetch_time_utc"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    meta["source"] = "CelesTrak GP + ISRO SpacecraftMissions"

    OBJECTS_PATH.write_text(json.dumps(existing, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    META_PATH.write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Merged {len(missions)} ISRO missions: enriched={enriched}, added={added}, total={len(existing)}, in_orbit={in_orbit_count}")


if __name__ == "__main__":
    main()
