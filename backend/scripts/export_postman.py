"""Write docs/postman/calibo.postman_collection.json from the live OpenAPI schema.

    cd backend && python scripts/export_postman.py

Variables: {{baseUrl}} (default http://localhost:8000), {{token}} (set automatically by the
"Login" request's test script), {{cronSecret}} for the cron endpoint. Folders follow the API tags.
"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from app.main import app  # noqa: E402

OUT = pathlib.Path(__file__).resolve().parents[2] / "docs" / "postman" / "calibo.postman_collection.json"
PUBLIC = {"/api/health", "/api/auth/login", "/api/auth/forgot-password", "/api/auth/reset-password/check",
          "/api/auth/reset-password", "/api/auth/request-admin-reset"}
SAMPLE_STRINGS = {"date": "2026-12-07", "email": "learner@calibo.demo", "date-time": "2026-12-07T09:30:00+05:30"}
NAMED = {"approve": True, "login": "admin@calibo.demo", "password": "Calibo@123", "new_password": "NewPassword#2026",
         "current_password": "Calibo@123", "month": "2026-12", "class_start_time": "09:30",
         "full_name": "Priya Reddy", "name": "DIET Path-3 Batch-1", "course_name": "Data Engineering",
         "reason": "Family function at home", "remarks": "Approved", "note": "Learner was present",
         "mobile": "9876543210", "token": "paste-token-from-email-link"}

spec = app.openapi()
schemas = spec["components"]["schemas"]


def resolve(s):
    while "$ref" in s:
        s = schemas[s["$ref"].split("/")[-1]]
    return s


def example(s, name=None, depth=0):
    s = resolve(s)
    if name in NAMED:
        return NAMED[name]
    if "default" in s and s["default"] is not None:
        return s["default"]
    if "anyOf" in s:
        options = [o for o in s["anyOf"] if o.get("type") != "null"]
        return example(options[0], name, depth) if options else None
    if "enum" in s:
        return s["enum"][0]
    t = s.get("type")
    if t == "object" or "properties" in s:
        if depth > 3:
            return {}
        return {k: example(v, k, depth + 1) for k, v in s.get("properties", {}).items()}
    if t == "array":
        return [example(s.get("items", {}), name, depth + 1)]
    if t == "integer":
        return 1
    if t == "number":
        return 1.0
    if t == "boolean":
        return False
    return SAMPLE_STRINGS.get(s.get("format"), "text")


def request_item(path, method, op):
    segments, variables = [], []
    for seg in path.strip("/").split("/"):
        if seg.startswith("{"):
            key = seg.strip("{}")
            segments.append(f":{key}")
            variables.append({"key": key, "value": "1"})
        else:
            segments.append(seg)
    query = []
    headers = []
    for p in op.get("parameters", []):
        if p["in"] == "query":
            query.append({"key": p["name"], "value": str(example(p.get("schema", {}), p["name"])),
                          "disabled": not p.get("required", False),
                          "description": p.get("description", "")})
    req = {"method": method.upper(), "header": headers,
           "url": {"raw": "{{baseUrl}}/" + "/".join(segments), "host": ["{{baseUrl}}"], "path": segments,
                   "query": query, "variable": variables},
           "description": (op.get("description") or op.get("summary") or "").strip()}
    content = op.get("requestBody", {}).get("content", {})
    if "application/json" in content:
        body = example(content["application/json"]["schema"])
        req["body"] = {"mode": "raw", "raw": json.dumps(body, indent=2, default=str),
                       "options": {"raw": {"language": "json"}}}
        headers.append({"key": "Content-Type", "value": "application/json"})
    elif "multipart/form-data" in content:
        form = resolve(content["multipart/form-data"]["schema"])
        req["body"] = {"mode": "formdata", "formdata": [
            {"key": k, "type": "file", "src": ""} if v.get("format") == "binary" or v.get("contentMediaType")
            else {"key": k, "type": "text", "value": "1", "disabled": k not in form.get("required", [])}
            for k, v in form.get("properties", {}).items()]}
    if path in PUBLIC:
        req["auth"] = {"type": "noauth"}
    if path.startswith("/api/cron/"):
        req["auth"] = {"type": "noauth"}
        headers.append({"key": "X-Cron-Secret", "value": "{{cronSecret}}"})
    item = {"name": op.get("summary") or f"{method.upper()} {path}", "request": req}
    if path == "/api/auth/login":
        item["name"] = "Login (sets {{token}})"
        item["event"] = [{"listen": "test", "script": {"type": "text/javascript", "exec": [
            "pm.test('logged in', () => pm.response.to.have.status(200));",
            "pm.collectionVariables.set('token', pm.response.json().access_token);",
        ]}}]
    return item


folders: dict[str, list] = {}
for path, methods in spec["paths"].items():
    for method, op in methods.items():
        tag = (op.get("tags") or ["meta"])[0]
        folders.setdefault(tag, []).append(request_item(path, method, op))

collection = {
    "info": {
        "name": "Calibo Attendance API",
        "description": "Generated from the FastAPI OpenAPI schema by backend/scripts/export_postman.py.\n\n"
                       "1. Set {{baseUrl}} (default http://localhost:8000).\n"
                       "2. Run auth → Login (sets {{token}}). Demo logins: admin@calibo.demo, "
                       "ravi.trainer@calibo.demo, priya@calibo.demo — password Calibo@123 after `python seed.py --reset`.\n"
                       "3. Path variables default to 1; change them to real ids.",
        "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    "auth": {"type": "bearer", "bearer": [{"key": "token", "value": "{{token}}", "type": "string"}]},
    "variable": [{"key": "baseUrl", "value": "http://localhost:8000"}, {"key": "token", "value": ""},
                 {"key": "cronSecret", "value": ""}],
    "item": [{"name": tag, "item": items} for tag, items in folders.items()],
}
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(collection, indent=2, default=str) + "\n", encoding="utf-8")
print(f"Wrote {sum(len(v) for v in folders.values())} requests in {len(folders)} folders to {OUT}")
