-- Join customers, orders, order_items, products, payments
-- Output columns: customer_name, product_name, quantity, price, amount, method, order-date
SELECT
  c.name        AS customer_name,
  p.name        AS product_name,
  oi.quantity   AS quantity,
  p.price       AS price,
  pay.amount    AS amount,
  pay.method    AS method,
  o.order_date  AS "order-date"
FROM customers c
JOIN orders o        ON o.customer_id = c.customer_id
JOIN order_items oi  ON oi.order_id = o.order_id
JOIN products p      ON p.product_id = oi.product_id
LEFT JOIN payments pay ON pay.order_id = o.order_id
ORDER BY c.name, o.order_date, oi.order_item_id;
