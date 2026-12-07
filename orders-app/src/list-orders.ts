import { listOrders } from './orders.ts';

const orders = await listOrders();
console.table(
  orders.map(({ orderId, customer, item, amount, status }) => ({ orderId, customer, item, amount, status })),
);