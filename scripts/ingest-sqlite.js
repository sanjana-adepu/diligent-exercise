#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const sqlite3 = require('sqlite3').verbose();

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_DIR = path.join(__dirname, '..', 'db');
const DB_PATH = path.join(DB_DIR, 'ecom.db');

function openDb() {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  return new sqlite3.Database(DB_PATH);
}

function run(db, sql, params = []) {
  return new Promise((res, rej) => db.run(sql, params, function (err) {
    if (err) rej(err); else res(this);
  }));
}

function exec(db, sql) {
  return new Promise((res, rej) => db.exec(sql, err => err ? rej(err) : res()));
}

function readCSVRows(filePath) {
  return new Promise((resolve, reject) => {
    const rows = [];
    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (data) => rows.push(data))
      .on('end', () => resolve(rows))
      .on('error', (err) => reject(err));
  });
}

async function createTables(db) {
  const sql = `PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS customers (
    customer_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE,
    city TEXT
  );

  CREATE TABLE IF NOT EXISTS products (
    product_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price REAL
  );

  CREATE TABLE IF NOT EXISTS orders (
    order_id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL,
    order_date TEXT,
    FOREIGN KEY (customer_id) REFERENCES customers(customer_id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS order_items (
    order_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS payments (
    payment_id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    amount REAL,
    method TEXT,
    FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE
  );
  `;

  await exec(db, sql);
}

async function ingestTable(db, csvFile, tableName, columns, mapRow) {
  const csvPath = path.join(DATA_DIR, csvFile);
  if (!fs.existsSync(csvPath)) {
    console.warn(`Skipping ${csvFile} — file not found`);
    return;
  }

  const rows = await readCSVRows(csvPath);
  if (!rows.length) return;

  const placeholders = columns.map(() => '?').join(',');
  // Use INSERT OR REPLACE so repeated runs won't cause duplicates for same PKs
  const insertSql = `INSERT OR REPLACE INTO ${tableName}(${columns.join(',')}) VALUES(${placeholders})`;

  await new Promise((resolve, reject) => {
    db.serialize(() => {
      db.run('BEGIN TRANSACTION');
      const stmt = db.prepare(insertSql);
      for (const r of rows) {
        const vals = mapRow(r);
        stmt.run(vals, (err) => {
          if (err) {
            console.error('Insert error', err, 'for row', r);
          }
        });
      }
      stmt.finalize((err) => {
        if (err) return reject(err);
        db.run('COMMIT', (err2) => err2 ? reject(err2) : resolve());
      });
    });
  });
}

function readProductsCustom(csvFile) {
  const csvPath = path.join(DATA_DIR, csvFile);
  if (!fs.existsSync(csvPath)) return [];
  const txt = fs.readFileSync(csvPath, 'utf8');
  const lines = txt.split(/\r?\n/).filter(l => l.trim());
  // remove header
  lines.shift();
  const rows = lines.map(l => {
    const first = l.indexOf(',');
    const last = l.lastIndexOf(',');
    const id = l.slice(0, first).trim();
    let name = l.slice(first + 1, last).trim();
    const price = l.slice(last + 1).trim();
    // strip surrounding quotes if any
    if (name.startsWith('"') && name.endsWith('"')) name = name.slice(1, -1);
    return { product_id: id, name, price };
  });
  return rows;
}

async function main() {
  const db = openDb();

  try {
    await createTables(db);

    // Ingest customers
    await ingestTable(db, 'customers.csv', 'customers', ['customer_id', 'name', 'email', 'city'], (r) => [
      r.customer_id ? parseInt(r.customer_id, 10) : null,
      r.name || null,
      r.email || null,
      r.city || null,
    ]);

    // Ingest products (custom parser to tolerate unescaped quotes)
    const productRows = readProductsCustom('products.csv');
    if (productRows.length) {
      const insertSql = `INSERT OR REPLACE INTO products(product_id,name,price) VALUES(?,?,?)`;
      await new Promise((resolve, reject) => {
        db.serialize(() => {
          db.run('BEGIN TRANSACTION');
          const stmt = db.prepare(insertSql);
          for (const r of productRows) {
            stmt.run([
              r.product_id ? parseInt(r.product_id, 10) : null,
              r.name || null,
              r.price ? parseFloat(r.price) : null,
            ], (err) => {
              if (err) console.error('Product insert error', err, 'for', r);
            });
          }
          stmt.finalize((err) => {
            if (err) return reject(err);
            db.run('COMMIT', (err2) => err2 ? reject(err2) : resolve());
          });
        });
      });
    }

    // Ingest orders
    await ingestTable(db, 'orders.csv', 'orders', ['order_id', 'customer_id', 'order_date'], (r) => [
      r.order_id ? parseInt(r.order_id, 10) : null,
      r.customer_id ? parseInt(r.customer_id, 10) : null,
      r.order_date || null,
    ]);

    // Ingest order_items
    await ingestTable(db, 'order_items.csv', 'order_items', ['order_item_id', 'order_id', 'product_id', 'quantity'], (r) => [
      r.order_item_id ? parseInt(r.order_item_id, 10) : null,
      r.order_id ? parseInt(r.order_id, 10) : null,
      r.product_id ? parseInt(r.product_id, 10) : null,
      r.quantity ? parseInt(r.quantity, 10) : null,
    ]);

    // Ingest payments
    await ingestTable(db, 'payments.csv', 'payments', ['payment_id', 'order_id', 'amount', 'method'], (r) => [
      r.payment_id ? parseInt(r.payment_id, 10) : null,
      r.order_id ? parseInt(r.order_id, 10) : null,
      r.amount ? parseFloat(r.amount) : null,
      r.method || null,
    ]);

    console.log(`Ingestion complete — database written to ${DB_PATH}`);
  } catch (err) {
    console.error('Ingestion failed:', err);
  } finally {
    db.close();
  }
}

if (require.main === module) main();
