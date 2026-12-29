#!/usr/bin/env python3
"""Create/update the nexara.cssltd.ai A record via Cloudflare API (run on the web host)."""
import json, sys, urllib.request

NAME = sys.argv[1] if len(sys.argv) > 1 else "nexara.cssltd.ai"
IP = sys.argv[2] if len(sys.argv) > 2 else "188.245.246.208"
token = None
for line in open("/root/.secrets/certbot/cloudflare.ini"):
    k, _, v = line.partition("=")
    if "token" in k.strip().lower():
        token = v.strip()
if not token:
    sys.exit("no token")

def api(method, path, body=None):
    req = urllib.request.Request("https://api.cloudflare.com/client/v4" + path, method=method,
                                 data=json.dumps(body).encode() if body else None,
                                 headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)

zone = api("GET", "/zones?name=cssltd.ai")["result"][0]["id"]
recs = api("GET", f"/zones/{zone}/dns_records?type=A&name={NAME}")["result"]
body = {"type": "A", "name": NAME, "content": IP, "proxied": False, "ttl": 300}
if recs:
    r = api("PUT", f"/zones/{zone}/dns_records/{recs[0]['id']}", body)
else:
    r = api("POST", f"/zones/{zone}/dns_records", body)
print("ok" if r.get("success") else r.get("errors"), r["result"]["name"], r["result"]["content"], "proxied=", r["result"]["proxied"])
