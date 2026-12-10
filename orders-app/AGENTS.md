# Working on the orders app
- Never call real AWS from this repo. Run AWS commands and the app only against AWS Emulator.
- Before any AWS CLI or SDK call, load the emulator settings in the same command:
  `( source ../env.sh && <command> )`. Check with `aws sts get-caller-identity`: the account must be `000000000000`.
- If the emulator isn't running, start it in the background: `nohup aws-emulator > /tmp/aws-emulator.log 2>&1 &`
  (on macOS and Windows: `docker run -d --rm --name aws-emulator ...` as described in the course).
- `npm test` starts its own emulator on port 9400 and runs the integration tests. Run it after every change.
- If an AWS operation answers 501 NotImplemented, stop and tell me. Don't work around it with mocks.
