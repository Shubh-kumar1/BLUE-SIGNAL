#!/usr/bin/env python3

import argparse
import asyncio
import json
import random
import sys
import threading
import time
from dataclasses import dataclass, field

import httpx


@dataclass
class RunResults:
    mode: str
    requests: int = 0
    created_at: dict[int, float] = field(default_factory=dict)
    pending_seen_at: dict[int, float] = field(default_factory=dict)
    delays_ms: list[float] = field(default_factory=list)
    lock: threading.Lock = field(default_factory=threading.Lock)

    def report_created(self, report_id: int, created_at: float) -> None:
        with self.lock:
            self.created_at[report_id] = created_at
            seen_at = self.pending_seen_at.pop(report_id, None)
            if seen_at is not None:
                self.delays_ms.append((seen_at - created_at) * 1000)

    def reports_seen(self, payload: object, cache_unknown: bool = False) -> None:
        now = time.perf_counter()
        reports = payload if isinstance(payload, list) else [payload]
        with self.lock:
            for report in reports:
                if not isinstance(report, dict):
                    continue
                report_id = report.get("id")
                if not isinstance(report_id, int):
                    continue
                if report_id in self.created_at:
                    self.delays_ms.append((now - self.created_at[report_id]) * 1000)
                    del self.created_at[report_id]
                elif cache_unknown:
                    self.pending_seen_at.setdefault(report_id, now)

    def observed_count(self) -> int:
        with self.lock:
            return len(self.delays_ms)

    def request_started(self) -> None:
        with self.lock:
            self.requests += 1


def raise_for_api_error(response: httpx.Response, operation: str) -> None:
    try:
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        body = response.text[:500]
        raise RuntimeError(
            f"{operation} failed with HTTP {response.status_code}: {body}"
        ) from exc


async def create_reports(
    client: httpx.AsyncClient,
    base_url: str,
    token: str,
    offsets: list[float],
    run_started: float,
    results: RunResults,
) -> None:
    for index, offset in enumerate(offsets, start=1):
        wait_seconds = run_started + offset - time.perf_counter()
        if wait_seconds > 0:
            await asyncio.sleep(wait_seconds)

        created_at = time.perf_counter()
        response = await client.post(
            f"{base_url}/api/auth/citizen/posts",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "title": f"SSE benchmark flood report {index}",
                "description": (
                    "Benchmark report: flooding observed on the street after "
                    "heavy rain. Water is blocking traffic."
                ),
                "latitude": 19.076,
                "longitude": 72.8777,
                "location_name": "Mumbai",
            },
        )
        raise_for_api_error(response, f"Creating flood report {index}")
        report_id = response.json().get("report_id")
        if not isinstance(report_id, int):
            raise RuntimeError(
                f"Creating flood report {index} returned no integer report_id"
            )
        results.report_created(report_id, created_at)


async def run_polling(
    base_url: str,
    authority_token: str,
    citizen_token: str,
    duration: float,
    interval: float,
    visibility_timeout: float,
    offsets: list[float],
    timeout: float,
) -> RunResults:
    results = RunResults(mode="Polling")
    endpoint = f"{base_url}/api/auth/authority/hotspots"
    headers = {"Authorization": f"Bearer {authority_token}"}
    request_timeout = httpx.Timeout(timeout)

    async with (
        httpx.AsyncClient(timeout=request_timeout) as dashboard,
        httpx.AsyncClient(timeout=request_timeout) as producer,
    ):
        started = time.perf_counter()
        deadline = started + duration
        producer_task = asyncio.create_task(
            create_reports(
                producer, base_url, citizen_token, offsets, started, results
            )
        )
        next_poll = started
        observation_deadline = deadline + visibility_timeout

        while True:
            now = time.perf_counter()
            if now < next_poll:
                await asyncio.sleep(next_poll - now)
                now = time.perf_counter()
            if now >= observation_deadline:
                break
            if now >= deadline and producer_task.done() and results.observed_count() == len(offsets):
                break

            results.request_started()
            response = await dashboard.get(endpoint, headers=headers)
            raise_for_api_error(response, "Polling hotspots")
            results.reports_seen(response.json().get("hotspots", []))
            next_poll = max(next_poll + interval, time.perf_counter())

        await producer_task

    return results


async def consume_sse(
    client: httpx.AsyncClient,
    endpoint: str,
    token: str,
    results: RunResults,
    stop: asyncio.Event,
) -> None:
    results.request_started()
    async with client.stream(
        "GET",
        endpoint,
        params={"token": token},
        headers={"Accept": "text/event-stream"},
    ) as response:
        raise_for_api_error(response, "Connecting to hotspot SSE stream")
        async for line in response.aiter_lines():
            if stop.is_set():
                break
            if not line.startswith("data:"):
                continue
            try:
                message = json.loads(line[5:].strip())
            except json.JSONDecodeError as exc:
                raise RuntimeError(f"Invalid JSON received from SSE stream: {line}") from exc
            if isinstance(message, dict) and "data" in message:
                results.reports_seen(
                    message["data"],
                    cache_unknown=message.get("type") == "hotspot",
                )


async def run_sse(
    base_url: str,
    authority_token: str,
    citizen_token: str,
    duration: float,
    visibility_timeout: float,
    offsets: list[float],
    timeout: float,
) -> RunResults:
    results = RunResults(mode="SSE")
    endpoint = f"{base_url}/api/auth/authority/hotspots/stream"
    request_timeout = httpx.Timeout(timeout, read=None)
    stop = asyncio.Event()

    async with (
        httpx.AsyncClient(timeout=request_timeout) as dashboard,
        httpx.AsyncClient(timeout=httpx.Timeout(timeout)) as producer,
    ):
        started = time.perf_counter()
        producer_task = asyncio.create_task(
            create_reports(
                producer, base_url, citizen_token, offsets, started, results
            )
        )
        stream_task = asyncio.create_task(
            consume_sse(dashboard, endpoint, authority_token, results, stop)
        )
        observation_deadline = started + duration + visibility_timeout

        while time.perf_counter() < observation_deadline:
            if producer_task.done():
                await producer_task
            if stream_task.done():
                await stream_task
                raise RuntimeError("The SSE stream closed before the run completed")
            if producer_task.done() and results.observed_count() == len(offsets):
                break
            await asyncio.sleep(0.05)

        stop.set()
        stream_task.cancel()
        try:
            await stream_task
        except asyncio.CancelledError:
            pass
        await producer_task

    return results


def print_results(results: list[RunResults], expected_reports: int) -> None:
    print(
        f"{'Mode':<12} {'Client HTTP requests':>20} "
        f"{'Reports seen':>14} {'Avg delay (ms)':>16} {'Max delay (ms)':>16}"
    )
    print("-" * 82)
    for result in results:
        delays = result.delays_ms
        average = f"{sum(delays) / len(delays):.1f}" if delays else "n/a"
        maximum = f"{max(delays):.1f}" if delays else "n/a"
        print(
            f"{result.mode:<12} {result.requests:>20} "
            f"{len(delays):>8}/{expected_reports:<5} {average:>16} {maximum:>16}"
        )
    print(
        "\nRequest counts include dashboard hotspot GETs only; "
        "the separate report-creation POSTs are excluded."
    )
    print("Delays are measured from the start of each report POST to first visibility.")


async def async_main(args: argparse.Namespace) -> int:
    base_url = args.base_url.rstrip("/")
    rng = random.Random(args.seed)
    offsets = sorted(rng.uniform(0, args.duration) for _ in range(args.reports))

    polling = await run_polling(
        base_url,
        args.authority_token,
        args.citizen_token,
        args.duration,
        args.poll_interval,
        args.visibility_timeout,
        offsets,
        args.timeout,
    )
    sse = await run_sse(
        base_url,
        args.authority_token,
        args.citizen_token,
        args.duration,
        args.visibility_timeout,
        offsets,
        args.timeout,
    )
    print_results([polling, sse], args.reports)
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Compare dashboard hotspot polling and SSE visibility."
    )
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--citizen-token", required=True)
    parser.add_argument("--authority-token", required=True)
    parser.add_argument("--duration", type=float, default=60.0)
    parser.add_argument("--poll-interval", type=float, default=2.0)
    parser.add_argument("--reports", type=int, default=10)
    parser.add_argument("--visibility-timeout", type=float, default=30.0)
    parser.add_argument("--timeout", type=float, default=15.0)
    parser.add_argument("--seed", type=int)
    args = parser.parse_args()

    if args.duration <= 0:
        parser.error("--duration must be greater than 0")
    if args.poll_interval <= 0:
        parser.error("--poll-interval must be greater than 0")
    if args.reports < 1:
        parser.error("--reports must be at least 1")
    if args.visibility_timeout <= 0:
        parser.error("--visibility-timeout must be greater than 0")
    if args.timeout <= 0:
        parser.error("--timeout must be greater than 0")

    try:
        return asyncio.run(async_main(args))
    except (httpx.HTTPError, RuntimeError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
