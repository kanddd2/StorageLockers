import { pool } from '../db.js';

const columns = 'customer_id, full_name, phone, email';

export async function list(req, res) {
  const { full_name } = req.query;
  if (full_name !== undefined && (typeof full_name !== 'string' || full_name.includes('\0'))) {
    return res.status(400).json({ error: 'Параметр full_name должен быть строкой' });
  }

  const { rows } = await pool.query(
    `SELECT ${columns} FROM customers
     WHERE ($1::text IS NULL OR strpos(lower(full_name), lower($1)) > 0)
     ORDER BY customer_id`,
    [full_name?.trim() || null],
  );
  res.json(rows);
}

export async function getById(req, res) {
  const { rows: [customer] } = await pool.query(
    `SELECT ${columns} FROM customers WHERE customer_id = $1`, [res.locals.id],
  );
  if (!customer) return res.status(404).json({ error: 'Клиент не найден' });
  res.json(customer);
}

export async function create(req, res) {
  const { full_name, phone, email } = req.body;
  const { rows: [customer] } = await pool.query(
    `INSERT INTO customers (full_name, phone, email) VALUES ($1, $2, $3) RETURNING ${columns}`,
    [full_name, phone, email],
  );
  res.location(`${req.baseUrl}/${customer.customer_id}`).status(201).json(customer);
}

export async function update(req, res) {
  const { full_name, phone, email } = req.body;
  const { rows: [customer] } = await pool.query(
    `UPDATE customers SET full_name = $1, phone = $2, email = $3
     WHERE customer_id = $4 RETURNING ${columns}`, [full_name, phone, email, res.locals.id],
  );
  if (!customer) return res.status(404).json({ error: 'Клиент не найден' });
  res.json(customer);
}

export async function remove(req, res) {
  try {
    const { rowCount } = await pool.query('DELETE FROM customers WHERE customer_id = $1', [res.locals.id]);
    if (!rowCount) return res.status(404).json({ error: 'Клиент не найден' });
    res.status(204).end();
  } catch (error) {
    if (error.code !== '23503') throw error;
    res.status(409).json({ error: 'У клиента есть история аренды' });
  }
}
