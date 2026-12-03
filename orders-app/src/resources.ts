import { GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import { sts } from './clients.ts';

const appName = process.env.APP_NAME ?? 'orders';

export interface Resources {
  accountId: string;
  region: string;
  tableName: string;
  bucketName: string;
  topicName: string;
  topicArn: string;
  queueName: string;
}

let cached: Promise<Resources> | undefined;

export function getResources(): Promise<Resources> {
  cached ??= (async () => {
    const { Account } = await sts.send(new GetCallerIdentityCommand({}));
    const accountId = Account!;
    const region = await sts.config.region();
    return {
      accountId,
      region,
      tableName: appName,
      bucketName: `${appName}-receipts-${accountId}`,
      topicName: `${appName}-events`,
      topicArn: `arn:aws:sns:${region}:${accountId}:${appName}-events`,
      queueName: `${appName}-confirmations`,
    };
  })();
  return cached;
}