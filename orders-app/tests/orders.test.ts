import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { processConfirmations } from '../src/confirmations.ts';
import { confirmOrder, getOrder, getReceipt, placeOrder } from '../src/orders.ts';
import { getResources } from '../src/resources.ts';
import { setup } from '../src/setup.ts';

describe('orders app', () => {
  before(async () => {
    const { accountId } = await getResources();
    if (accountId !== '000000000000' && process.env.TEST_AGAINST_AWS !== 'true') {
      throw new Error(`Refusing to run against real AWS account ${accountId}`);
    }
    await setup();
  });

  it('stores a new order as PENDING', async () => {
    const placed = await placeOrder({ customer: 'alice', item: 'keyboard', amount: 49.9 });

    const stored = await getOrder(placed.orderId);
    assert.equal(stored?.status, 'PENDING');
    assert.equal(stored?.amount, 49.9);
  });

  it('writes a JSON receipt to S3', async () => {
    const placed = await placeOrder({ customer: 'bob', item: 'monitor', amount: 199 });

    const receipt = JSON.parse(await getReceipt(placed));
    assert.equal(receipt.orderId, placed.orderId);
    assert.equal(receipt.item, 'monitor');
  });

  it('confirms orders from OrderPlaced events', async () => {
    const placed = await placeOrder({ customer: 'carol', item: 'mouse', amount: 25 });

    const confirmedIds: string[] = [];
    for (let attempt = 0; attempt < 5 && !confirmedIds.includes(placed.orderId); attempt++) {
      const confirmed = await processConfirmations(2);
      confirmedIds.push(...confirmed.map((order) => order.orderId));
    }

    assert.ok(confirmedIds.includes(placed.orderId));
    assert.equal((await getOrder(placed.orderId))?.status, 'CONFIRMED');
  });

  it('rejects confirming an unknown order', async () => {
    await assert.rejects(confirmOrder('does-not-exist'), { name: 'ConditionalCheckFailedException' });
  });
});