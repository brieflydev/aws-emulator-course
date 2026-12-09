import argparse
import json
import os
import random
import time
import uuid
from datetime import datetime, timezone
from collections import Counter

import boto3

STREAM_NAME = os.environ.get("STREAM_NAME", "clickstream")
MAX_BATCH_SIZE = 500
MAX_ATTEMPTS = 5

kinesis = boto3.client("kinesis")

PAGES = ["/", "/products", "/products/7", "/products/42", "/cart"]
EVENT_TYPES = ["page_view"] * 6 + ["add_to_cart"] * 3 + ["purchase"]


def make_event():
    event_type = random.choice(EVENT_TYPES)
    event = {
        "event_id": str(uuid.uuid4()),
        "event_type": event_type,
        "user_id": f"user-{random.randint(1, 50):03d}",
        "page": random.choice(PAGES),
        "event_time": datetime.now(timezone.utc).isoformat(timespec="milliseconds"),
    }
    if event_type != "page_view":
        product = random.randint(1, 20)
        event["page"] = "/checkout" if event_type == "purchase" else f"/products/{product}"
        event["product_id"] = f"p-{product:02d}"
        event["price"] = round(random.uniform(5, 120), 2)
    return event


def send_batch(events, hot_key=None):
    entries = [
        {"Data": json.dumps(event).encode("utf-8"), "PartitionKey": hot_key or event["user_id"]}
        for event in events
    ]

    for attempt in range(1, MAX_ATTEMPTS + 1):
        response = kinesis.put_records(StreamName=STREAM_NAME, Records=entries)
        if response["FailedRecordCount"] == 0:
            return 0

        failed = [
            (entry, result)
            for entry, result in zip(entries, response["Records"])
            if "ErrorCode" in result
        ]
        codes = Counter(result["ErrorCode"] for _, result in failed)
        print(f"  attempt {attempt}: {len(failed)} of {len(entries)} records failed {dict(codes)}")

        entries = [entry for entry, _ in failed]
        time.sleep(min(0.1 * 2**attempt, 2.0) + random.uniform(0, 0.1))

    print(f"  giving up on {len(entries)} records after {MAX_ATTEMPTS} attempts")
    return len(entries)


def main():
    parser = argparse.ArgumentParser(description="Send fake clickstream events to Kinesis")
    parser.add_argument("--count", type=int, default=100, help="total number of events")
    parser.add_argument("--batch-size", type=int, default=100, help=f"events per PutRecords call (max {MAX_BATCH_SIZE})")
    parser.add_argument("--delay", type=float, default=1.0, help="seconds to wait between batches")
    parser.add_argument("--hot-key", help="send every event with this one partition key")

    args = parser.parse_args()

    batch_size = min(args.batch_size, MAX_BATCH_SIZE)
    sent = lost = 0
    while sent + lost < args.count:
        size = min(batch_size, args.count - sent - lost)
        batch = [make_event() for _ in range(size)]
        failed = send_batch(batch, args.hot_key)
        sent += size - failed
        lost += failed
        print(f"sent {sent} events to {STREAM_NAME} ({lost} lost)")
        if sent + lost < args.count:
            time.sleep(args.delay)


if __name__ == "__main__":
    main()