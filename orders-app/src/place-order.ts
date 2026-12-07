import { placeOrder } from './orders.ts';

const [customer = 'alice', item = 'keyboard', amount = '49.90'] =
  process.argv.slice(2);

const order = await placeOrder({ customer, item, amount: Number(amount) });
console.log(`Placed order ${order.orderId} for ${order.customer}: ${order.item} (${order.amount})`);
console.log(`Receipt: ${order.receiptKey}`);