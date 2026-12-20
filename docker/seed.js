// Local demo only. The marker and all rows commit together.
const {Client} = require('pg');
const bcrypt = require('bcrypt');
const {randomBytes} = require('node:crypto');

async function seed() {
  const env = process.env;
  if (env.PGHOST !== 'db' || env.PGDATABASE !== 'dide_demo' || !env.DEMO_PASSWORD ||
      !/^[A-Z2-7]{40}$/.test(env.DEMO_BASE32 || '')) throw Error('Missing demo configuration');
  const db = new Client();
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query('CREATE TABLE IF NOT EXISTS demo_seed (version integer PRIMARY KEY)');
    const inserted = await db.query('INSERT INTO demo_seed VALUES (1) ON CONFLICT DO NOTHING');
    if (inserted.rowCount) {
      const existing = await db.query('SELECT 1 FROM users UNION ALL SELECT 1 FROM event_type LIMIT 1');
      if (existing.rowCount) throw Error('Demo initialization requires an empty database');
      async function account(name, role, password, secret) {
        const result = await db.query(`INSERT INTO users
          (username,role,name,email,email_verified,is_verified,registration_date,
           password_hash,two_factor_enabled,two_factor_secret)
          VALUES ($1,$2,$1,$3,true,true,now(),$4,$5,$6) RETURNING id`,
          [name,role,name+'@example.com',await bcrypt.hash(password,10),!!secret,secret]);
        return result.rows[0].id;
      }
      const admin = await account('demo_admin','supervisor',env.DEMO_PASSWORD,env.DEMO_BASE32);
      const author = await account('demo_user','user',randomBytes(32).toString('hex'),null);
      const labels = [['Çevre Kirliliği','Environmental pollution'],['Yol Hasarı','Road damage'],
        ['Su Baskını','Flooding'],['Altyapı Arızası','Infrastructure failure']];
      for (const [i,[tr,en]] of labels.entries()) {
        const type = await db.query(`INSERT INTO event_type
          (event_type_name,event_type_name_translations,public_,created_by_name,created_by_role_name,created_by_id)
          VALUES ($1,$2,true,'demo_admin','supervisor',$3) RETURNING event_type_id`,[tr,en,admin]);
        await db.query(`WITH points AS (
          SELECT n, 32.72 + (n%4)*0.08 + sin(n*7.0+$3::int)*0.008 AS x,
            39.87 + (n%3)*0.06 + cos(n*3.0+$3::int)*0.006 AS y
          FROM generate_series(1,25) AS g(n))
          INSERT INTO event (longitude,latitude,geom,event_type,description,
            created_by_id,created_by_name,created_by_role_name,created_at,active)
          SELECT x,y,ST_SetSRID(ST_MakePoint(x,y),4326),$1,'Demo ' || n,
            $2,'demo_user','user',now() - n*interval '1 day',n%5<>0 FROM points`,
          [type.rows[0].event_type_id,author,i]);
      }
      await db.query('UPDATE users SET num_events=100 WHERE id=$1',[author]);
    }
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    await db.end();
  }
}
seed().catch(error=>{console.error('Demo seed failed',error.message);process.exitCode=1;});
