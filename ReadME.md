Prompts for copilot:

1. Task 2:

- Generate a csv file containing 15 synthetic customers with fields:    customer_id, name, email, city. Customer IDs must be 1–15.

- Generate a csv file with 10 products.
    Fields: product_id, name, price.
    Product IDs must be 1–10.

- Generate a csv file of 20 orders.
    Fields: order_id, customer_id, order_date (YYYY-MM-DD).
    Customer_id must map to customers.json.

- Generate an order_items csv file with 20 entries.
    Fields: order_item_id, order_id, product_id, quantity.
    Values must match orders.json and products.json.

- Generate payments csv file with 20 entries.
    Fields: payment_id, order_id, amount, method.
    Use simple values and valid order_id references.

2. Task3:
- Create a SQLite database file at: `./db/ecom.db`
- Using sqlite3, create a script that:
    Creates all tables with proper primary keys, foreign keys, auto-increment fields, and correct datatypes.
    Reads all CSV files from ./data.
    Ingests the CSV data into the tables in ecom.db.
    Use sqlite3 and csv-parser. No ORM.

3. Task 4:
    - Generate a query that joins all the 5 tables i.e., customers, products, orders, order_items, payments and generate output as follows:
    customer_name, product_name, quantity, price, amount, method, order-date.