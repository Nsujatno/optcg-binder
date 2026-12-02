// @vitest-environment node

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const backendDir = fileURLToPath(new URL("../../backend/", import.meta.url));
const isWindows = process.platform === "win32";
const localPython = join(backendDir, "venv", isWindows ? "Scripts/python.exe" : "bin/python");
const python = existsSync(localPython) ? localPython : isWindows ? "python" : "python3";
const backendAvailable = spawnSync(python, ["-B", "-c", "import fastapi, httpx, dotenv, cachetools"], {
  cwd: backendDir,
  timeout: 15000,
}).status === 0;

it.skipIf(!backendAvailable)("exports only premium cards when the backend flag is enabled", () => {
  const result = execFileSync(python, ["-B", "-c", `
import json
import os
import sys
from contextlib import closing, redirect_stdout
from unittest.mock import patch

os.environ.pop("ENABLE_PREMIUM_EXPORT", None)
with patch("dotenv.load_dotenv"), redirect_stdout(sys.stderr):
    from app.main import app, create_app
    from app.dependencies import get_backend_dependencies

    os.environ["ENABLE_PREMIUM_EXPORT"] = "true"
    get_backend_dependencies.cache_clear()
    enabled_app = create_app()

from app.contracts.models import CardRecord
from app.optcg_client import OptcgClient

premium = CardRecord(
    id="premium-card", setId="OP01", setName="Romance Dawn", cardSetId="OP01-001",
    name="Roronoa Zoro", imageUrl="https://example.com/premium.jpg", marketPrice=None,
    rarity="SEC", color="Red", type="Leader", cost=None, power=None, life=None,
    counter=None, attribute=None, subTypes=[], text="", scrapedAt=None,
)
common = premium.model_copy(update={"id": "common-card", "rarity": "C"})

async def test_dependencies():
    return get_backend_dependencies()

async def request_export(api):
    messages = []

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        messages.append(message)

    await api({
        "type": "http", "method": "GET", "path": "/api/ai/premium-cards/export",
        "headers": [], "query_string": b"",
    }, receive, send)
    return messages[0]["status"], json.loads(messages[1]["body"])

async def compare_exports():
    enabled_app.dependency_overrides[get_backend_dependencies] = test_dependencies
    with patch.object(OptcgClient, "fetch_all_set_cards", return_value=[premium, common]):
        disabled_status, _ = await request_export(app)
        enabled_status, data = await request_export(enabled_app)
    return {"disabledStatus": disabled_status, "enabledStatus": enabled_status, "export": data}

# The mocked ASGI requests complete in memory without a socket-backed event loop.
with closing(compare_exports()) as request:
    try:
        request.send(None)
    except StopIteration as complete:
        print(json.dumps(complete.value))
    else:
        raise RuntimeError("Export request unexpectedly waited for I/O")
`], {
    cwd: backendDir,
    encoding: "utf8",
    timeout: 15000,
    env: {
      ...process.env,
      UPSTASH_REDIS_REST_URL: "https://redis.example.com",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
      UPSTASH_VECTOR_NAMESPACE: "premium-test",
      VOYAGE_EMBEDDING_MODEL: "test-model",
      PREMIUM_RARITY_ALLOWLIST: "SEC",
    },
  });

  expect(JSON.parse(result)).toMatchObject({
    disabledStatus: 404,
    enabledStatus: 200,
    export: {
      version: "1-premium-test",
      namespace: "premium-test",
      embeddingModel: "test-model",
      cards: [{
        id: "premium-card",
        cardSetId: "OP01-001",
        vectorId: expect.stringMatching(/^card:op01-001:[0-9a-f]{12}$/),
      }],
    },
  });
});
