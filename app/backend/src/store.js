const COLUMNS = "id, title, done, created_at";

/** Data-access layer. Takes anything with a pg-style query(), so tests can use a fake. */
export function createTaskStore(pool) {
  return {
    async ping() {
      await pool.query("SELECT 1");
    },

    async list() {
      const { rows } = await pool.query(
        `SELECT ${COLUMNS} FROM tasks ORDER BY created_at DESC, id DESC`
      );
      return rows;
    },

    async create(title) {
      const { rows } = await pool.query(
        `INSERT INTO tasks (title) VALUES ($1) RETURNING ${COLUMNS}`,
        [title]
      );
      return rows[0];
    },

    async update(id, { title, done }) {
      const { rows } = await pool.query(
        `UPDATE tasks
            SET title = COALESCE($2, title),
                done  = COALESCE($3, done)
          WHERE id = $1
      RETURNING ${COLUMNS}`,
        [id, title ?? null, done ?? null]
      );
      return rows[0] ?? null;
    },

    async remove(id) {
      const { rowCount } = await pool.query("DELETE FROM tasks WHERE id = $1", [id]);
      return rowCount > 0;
    },
  };
}
