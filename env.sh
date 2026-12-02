# Points the AWS CLI and AWS SDKs in this shell at a local AWS Emulator.
# Usage (bash or zsh):  source env.sh          (default port 9297)
#                       source env.sh 9300     (an emulator on another port)

EMULATOR_PORT="${1:-9297}"
EMULATOR_DIR="${HOME}/.aws/emulator/${EMULATOR_PORT}"

export AWS_ENDPOINT_URL="https://127.0.0.1:${EMULATOR_PORT}"
export AWS_SHARED_CREDENTIALS_FILE="${EMULATOR_DIR}/emulator_credentials"
export AWS_CONFIG_FILE="${EMULATOR_DIR}/config"

# AWS CLI and boto3 read AWS_CA_BUNDLE, Node.js reads NODE_EXTRA_CA_CERTS.
export AWS_CA_BUNDLE="${EMULATOR_DIR}/ca.pem"
export NODE_EXTRA_CA_CERTS="${EMULATOR_DIR}/ca.pem"

export AWS_EC2_METADATA_DISABLED=true
export AWS_DISABLE_HOST_PREFIX_INJECTION=true
export AWS_REGION=us-east-1
export AWS_DEFAULT_REGION=us-east-1
export AWS_PAGER=""

# Real credentials in the environment would override the emulator's keys.
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN AWS_PROFILE AWS_DEFAULT_PROFILE

echo "AWS CLI and SDKs now use AWS Emulator at ${AWS_ENDPOINT_URL}"