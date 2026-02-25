import json
import time
import ctypes
import threading
from typing import Any, Dict, List, Optional, Tuple

import requests

try:
    import winsound
except Exception:
    winsound = None


# Fill these in before running
APPID = "wx465619152ea6b1ab"
APPSECRET = "ef32003607ac43f38c3095ce938056f8"
ENV_ID = "cloud1-6gex4wu7e8c72bcc"


TOKEN_URL = "https://api.weixin.qq.com/cgi-bin/token"
DB_QUERY_URL = "https://api.weixin.qq.com/tcb/databasequery"

processed_order_ids: List[str] = []


def get_access_token(cache: Dict[str, Any]) -> str:
    now = time.time()
    if cache.get("access_token") and cache.get("expires_at", 0) > now + 60:
        return cache["access_token"]

    params = {
        "grant_type": "client_credential",
        "appid": APPID,
        "secret": APPSECRET,
    }
    resp = requests.get(TOKEN_URL, params=params, timeout=15)
    resp.raise_for_status()
    data = resp.json()
    if "access_token" not in data:
        raise RuntimeError(f"Failed to get access_token: {data}")

    cache["access_token"] = data["access_token"]
    cache["expires_at"] = now + int(data.get("expires_in", 7200))
    return cache["access_token"]


def _notify(message: str) -> None:
    try:
        ctypes.windll.user32.MessageBoxW(0, message, "PAID Order Alert", 0x40)
    except Exception:
        print("=== PAID ORDER ALERT ===")
        print(message)


def _alert(message: str) -> None:
    if winsound is not None:
        try:
            winsound.Beep(1000, 500)
        except Exception:
            pass
    _notify(message)


def _parse_data_list(data_list: List[str]) -> List[Dict[str, Any]]:
    records: List[Dict[str, Any]] = []
    for item in data_list:
        try:
            records.append(json.loads(item))
        except json.JSONDecodeError:
            records.append({"_raw": item})
    return records


def check_orders(cache: Dict[str, Any]) -> Tuple[int, List[Dict[str, Any]]]:
    access_token = get_access_token(cache)
    query = 'db.collection("orders").where({status: "PAID"}).limit(20).get()'
    payload = {"env": ENV_ID, "query": query}
    url = f"{DB_QUERY_URL}?access_token={access_token}"

    resp = requests.post(url, json=payload, timeout=20)
    resp.raise_for_status()
    data = resp.json()
    if data.get("errcode", 0) != 0:
        raise RuntimeError(f"DB query failed: {data}")

    records = _parse_data_list(data.get("data", []))
    return len(records), records


def main() -> None:
    cache: Dict[str, Any] = {}
    while True:
        try:
            count, records = check_orders(cache)
            new_records: List[Dict[str, Any]] = []
            for r in records:
                order_id = str(r.get("_id", "")).strip()
                if not order_id:
                    continue
                if order_id in processed_order_ids:
                    continue
                processed_order_ids.append(order_id)
                new_records.append(r)

            if new_records:
                sample_ids = [str(r.get("_id", "")) for r in new_records[:5]]
                sample_text = ", ".join([s for s in sample_ids if s])
                msg = f"Found {len(new_records)} PAID order(s)"
                if sample_text:
                    msg += f"\nSample IDs: {sample_text}"
                threading.Thread(target=_alert, args=(msg,), daemon=True).start()
            else:
                print(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] No PAID orders found")
        except Exception as exc:
            print(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] Check failed: {exc}")

        time.sleep(30)


if __name__ == "__main__":
    main()
