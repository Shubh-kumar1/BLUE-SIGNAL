#!/usr/bin/env python3

import argparse
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def percentile(values: list[float], percentage: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = (len(ordered) - 1) * percentage
    lower = int(index)
    upper = min(lower + 1, len(ordered) - 1)
    fraction = index - lower
    return ordered[lower] * (1 - fraction) + ordered[upper] * fraction


def run_request(url: str, timeout_seconds: float) -> dict:
    started = time.perf_counter()
    try:
        with urlopen(Request(url, method="GET"), timeout=timeout_seconds) as response:
            body = response.read()
            elapsed_ms = (time.perf_counter() - started) * 1000
            return {
                "status": response.status,
                "elapsed_ms": elapsed_ms,
                "response_bytes": len(body),
            }
    except HTTPError as exc:
        elapsed_ms = (time.perf_counter() - started) * 1000
        try:
            body = exc.read()
            response_bytes = len(body)
        except Exception:
            response_bytes = 0
        return {
            "status": exc.code,
            "elapsed_ms": elapsed_ms,
            "response_bytes": response_bytes,
        }
    except (URLError, TimeoutError, OSError) as exc:
        elapsed_ms = (time.perf_counter() - started) * 1000
        return {
            "status": None,
            "elapsed_ms": elapsed_ms,
            "response_bytes": 0,
            "error": str(exc),
        }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run a real HTTP GET benchmark and save raw JSON results."
    )
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--endpoint", default="/api/health")
    parser.add_argument("--requests", type=int, default=100)
    parser.add_argument("--concurrency", type=int, default=10)
    parser.add_argument("--timeout", type=float, default=15.0)
    parser.add_argument("--name", default="http-get")
    args = parser.parse_args()

    if args.requests < 1:
        parser.error("--requests must be at least 1")
    if args.concurrency < 1:
        parser.error("--concurrency must be at least 1")
    if args.timeout <= 0:
        parser.error("--timeout must be greater than 0")

    url = args.base_url.rstrip("/") + "/" + args.endpoint.lstrip("/")
    benchmark_started = time.perf_counter()
    raw_results = []

    with ThreadPoolExecutor(max_workers=args.concurrency) as executor:
        futures = [
            executor.submit(run_request, url, args.timeout)
            for _ in range(args.requests)
        ]
        for future in as_completed(futures):
            raw_results.append(future.result())

    wall_time_ms = (time.perf_counter() - benchmark_started) * 1000
    elapsed_values = [item["elapsed_ms"] for item in raw_results]
    status_counts = {}
    error_counts = {}
    response_bytes = 0

    for item in raw_results:
        if item["status"] is not None:
            key = str(item["status"])
            status_counts[key] = status_counts.get(key, 0) + 1
        else:
            error_counts[item["error"]] = error_counts.get(item["error"], 0) + 1
        response_bytes += item["response_bytes"]

    result = {
        "name": args.name,
        "started_at": datetime.now(timezone.utc).isoformat(),
        "method": "GET",
        "url": url,
        "requested_count": args.requests,
        "concurrency": args.concurrency,
        "timeout_seconds": args.timeout,
        "completed_count": len(raw_results),
        "wall_time_ms": wall_time_ms,
        "status_counts": status_counts,
        "error_counts": error_counts,
        "response_bytes": response_bytes,
        "timings_ms": elapsed_values,
        "timing_summary_ms": {
            "min": min(elapsed_values) if elapsed_values else 0.0,
            "mean": sum(elapsed_values) / len(elapsed_values) if elapsed_values else 0.0,
            "p50": percentile(elapsed_values, 0.50),
            "p95": percentile(elapsed_values, 0.95),
            "p99": percentile(elapsed_values, 0.99),
            "max": max(elapsed_values) if elapsed_values else 0.0,
        },
        "raw_results": raw_results,
    }

    results_dir = Path(__file__).resolve().parent / "results"
    results_dir.mkdir(parents=True, exist_ok=True)
    output_path = results_dir / f"{args.name}.json"
    output_path.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")

    print(json.dumps(result, indent=2))
    print(f"Saved raw results to {output_path}")

    if error_counts:
        print(
            "Error: one or more requests could not reach the server. "
            "Start the backend or verify --base-url.",
            file=sys.stderr,
        )
        return 1
    if not status_counts:
        print("Error: no HTTP responses were received.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
