#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const ROOT = path.join(__dirname, '..');
const DB_PATH = path.join(ROOT, 'db', 'ecom.db');
const SQL_PATH = path.join(__dirname, 'join_all.sql');
const OUT_PATH = path.join(__dirname, 'join_all_output.csv');

if (!fs.existsSync(DB_PATH)) {
  console.error('Database not found at', DB_PATH);
  process.exit(1);
}

const sql = fs.readFileSync(SQL_PATH, 'utf8');
const db = new sqlite3.Database(DB_PATH);

db.all(sql, [], (err, rows) => {
  if (err) {
    console.error('Query failed:', err);
    process.exit(1);
  }

  if (!rows || !rows.length) {
    console.log('Query returned no rows. Writing empty CSV with headers.');
  }

  const header = ['customer_name','product_name','quantity','price','amount','method','order-date'];
  const lines = [header.join(',')];

  for (const r of rows) {
    // simple CSV escaping for quotes and commas
    const vals = header.map(h => {
      let v = r[h];
      if (v === undefined || v === null) return '';
      v = String(v);
      if (v.includes('"')) v = v.replace(/"/g, '""');
      if (v.includes(',') || v.includes('"') || v.includes('\n')) v = `"${v}"`;
      return v;
    });
    lines.push(vals.join(','));
  }

  fs.writeFileSync(OUT_PATH, lines.join('\n'), 'utf8');
  console.log('Wrote output to', OUT_PATH);
  db.close();
});
