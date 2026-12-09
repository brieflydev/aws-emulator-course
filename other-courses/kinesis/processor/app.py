import base64
import json


def lambda_handler(event, context):
    records = event["Records"]
    purchases = 0

    for record in records:
        sequence_number = record["kinesis"]["sequenceNumber"]
        try:
            click = json.loads(base64.b64decode(record["kinesis"]["data"]))
            if click["event_type"] == "purchase":
                purchases += 1
                print(f"purchase user={click['user_id']} product={click['product_id']} price={click['price']}")
        except (ValueError, KeyError) as error:
            print(f"failed to process record {sequence_number}: {error!r}")
            return {"batchItemFailures": [{"itemIdentifier": sequence_number}]}

    shard = records[0]["eventID"].split(":")[0]
    print(f"processed {len(records)} records from {shard}, {purchases} purchases")
    return {"batchItemFailures": []}