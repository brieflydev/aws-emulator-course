import argparse
import json
import os
import time
from datetime import datetime, timedelta, timezone

import boto3

STREAM_NAME = os.environ.get("STREAM_NAME", "clickstream")

kinesis = boto3.client("kinesis")


def get_iterator(shard_id, iterator_type, minutes_ago):
    params = {
        "StreamName": STREAM_NAME,
        "ShardId": shard_id,
        "ShardIteratorType": iterator_type,
    }
    if iterator_type == "AT_TIMESTAMP":
        params["Timestamp"] = datetime.now(timezone.utc) - timedelta(minutes=minutes_ago)
    return kinesis.get_shard_iterator(**params)["ShardIterator"]


def main():
    parser = argparse.ArgumentParser(description="Read clickstream events with shard iterators")
    parser.add_argument("--iterator", default="LATEST", choices=["TRIM_HORIZON", "LATEST", "AT_TIMESTAMP"])
    parser.add_argument("--minutes-ago", type=int, default=5, help="start point for AT_TIMESTAMP")
    args = parser.parse_args()

    shards = kinesis.list_shards(StreamName=STREAM_NAME)["Shards"]
    iterators = {
        shard["ShardId"]: get_iterator(shard["ShardId"], args.iterator, args.minutes_ago)
        for shard in shards
    }
    print(f"Reading {len(iterators)} shards of {STREAM_NAME} from {args.iterator} (Ctrl+C to stop)")

    total = 0
    try:
        while iterators:
            for shard_id, iterator in list(iterators.items()):
                response = kinesis.get_records(ShardIterator=iterator, Limit=500)
                for record in response["Records"]:
                    total += 1
                    try:
                        event = json.loads(record["Data"])
                    except ValueError:
                        print(f"{shard_id} seq=...{record['SequenceNumber'][-8:]} not JSON: {record['Data'][:40]!r}")
                        continue
                    print(
                        f"{shard_id} seq=...{record['SequenceNumber'][-8:]} "
                        f"{event['user_id']} {event['event_type']:<11} {event['page']}"
                    )
                if response["Records"]:
                    print(f"  {shard_id}: {len(response['Records'])} records, {response['MillisBehindLatest']} ms behind latest")

                next_iterator = response.get("NextShardIterator")
                if next_iterator:
                    iterators[shard_id] = next_iterator
                else:
                    print(f"  {shard_id} is closed, no more records")
                    del iterators[shard_id]
            time.sleep(1)
    except KeyboardInterrupt:
        pass
    print(f"Read {total} records")


if __name__ == "__main__":
    main()