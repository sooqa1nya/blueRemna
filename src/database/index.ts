import postgres from 'postgres';

const sql = postgres({
    host: process.env.DB_HOST as string,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME as string,
    username: process.env.DB_USER as string,
    password: process.env.DB_PASSWORD as string,
    idle_timeout: 20,
    max_lifetime: 60 * 30
});

const freeTrial = { duration: Number(process.env.FREE_TRIAL_DAYS!) };
const limitExtend = {
    devices: Number(process.env.EXTEND_DEVICE_COUNT!),
    price: Number(process.env.EXTEND_DEVICE_PRICE!)
};
const globalSale = {
    sale: 0
};

export const initDatabase = async () => {
    try {
        await sql`
            CREATE TABLE IF NOT EXISTS users (
                id BIGINT PRIMARY KEY,
                username VARCHAR(32),
                first_name VARCHAR(64),
                register TIMESTAMP DEFAULT NOW(),
                trial_key BOOLEAN DEFAULT FALSE,
                last_activity TIMESTAMP DEFAULT NOW(),
                ref_balance NUMERIC(10, 2) DEFAULT 0.00,
                ref_proc INT DEFAULT 15,
                sale INT DEFAULT 0,
                is_admin BOOLEAN DEFAULT FALSE,
                is_active BOOLEAN DEFAULT TRUE,
                agreed_policy BOOLEAN DEFAULT FALSE,
                payload TEXT
            )
        `;

        await sql`
            CREATE TABLE IF NOT EXISTS sub_plans (
                id SERIAL PRIMARY KEY,
                active BOOLEAN NOT NULL DEFAULT TRUE,
                name VARCHAR(32) NOT NULL,
                tag VARCHAR(32) UNIQUE NOT NULL,
                internal_squad VARCHAR(128),
                info TEXT,
                priority INTEGER DEFAULT 0
            )
        `;

        await sql`
            CREATE TABLE IF NOT EXISTS sub_prices (
                id SERIAL PRIMARY KEY,
                plan_id BIGINT NOT NULL REFERENCES sub_plans(id) ON DELETE CASCADE,
                months INT NOT NULL,
                days INT NOT NULL,
                amount NUMERIC(10, 2) NOT NULL,
                CONSTRAINT uq_plan_months UNIQUE (plan_id, months)
            )
        `;

        await sql`
            CREATE TABLE IF NOT EXISTS user_profiles (
                id SERIAL PRIMARY KEY,
                user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
                rw_user_id INT,
                username TEXT,
                is_limit_extended BOOLEAN DEFAULT FALSE
            )
        `;

        await sql`
            CREATE TABLE IF NOT EXISTS user_sub (
                id BIGINT PRIMARY KEY,
                rw_user_id INT,
                username TEXT,
                sub_plan_id BIGINT REFERENCES sub_plans(id) ON DELETE SET NULL,
                is_limit_extended BOOLEAN DEFAULT FALSE
            )
        `;

        await sql`
            CREATE INDEX IF NOT EXISTS idx_user_sub_plan_id ON user_sub(sub_plan_id)
        `;

        await sql`
            CREATE TABLE IF NOT EXISTS payments (
                id SERIAL PRIMARY KEY,
                user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
                sub_plan_id BIGINT REFERENCES sub_plans(id) ON DELETE SET NULL,
                service VARCHAR(32),
                payment_id TEXT,
                payment_time TIMESTAMP DEFAULT NOW(),
                amount NUMERIC(10, 2),
                status VARCHAR(32) DEFAULT 'pending',
                months INT,
                payload TEXT
            )
        `;

        await sql`
            CREATE INDEX IF NOT EXISTS idx_payments_sub_plan_id ON payments(sub_plan_id)
        `;

        await sql`ALTER TABLE payments ADD COLUMN IF NOT EXISTS traffic_gb INT`;
        await sql`ALTER TABLE user_sub ADD COLUMN IF NOT EXISTS traffic_period VARCHAR(7)`;
        await sql`ALTER TABLE user_sub ADD COLUMN IF NOT EXISTS traffic_warned VARCHAR(32)`;

        const [trialColumn] = await sql`
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'user_sub' AND column_name = 'is_trial'
        `;
        if (!trialColumn) {
            // Один раз: пробными считаем тех, кто брал пробный период и ни разу не оплачивал подписку
            await sql.begin(async tx => {
                await tx`ALTER TABLE user_sub ADD COLUMN is_trial BOOLEAN NOT NULL DEFAULT FALSE`;
                await tx`
                    UPDATE user_sub s SET is_trial = TRUE
                    FROM users u
                    WHERE u.id = s.id AND u.trial_key = TRUE
                      AND NOT EXISTS (
                          SELECT 1 FROM payments p
                          WHERE p.user_id = s.id AND p.months > 0 AND p.status = 'paid'
                      )
                `;
            });
        }

        await sql`
            CREATE TABLE IF NOT EXISTS settings (
                id SERIAL PRIMARY KEY,
                key VARCHAR(64) UNIQUE,
                data JSONB
            )
        `;

        await sql`
            INSERT INTO settings (key, data)
            VALUES
                ('free_trial', ${sql.json(freeTrial)}),
                ('limit_extend', ${sql.json(limitExtend)}),
                ('global_sale', ${sql.json(globalSale)})
            ON CONFLICT (key) DO NOTHING
        `;

        await sql`
            CREATE TABLE IF NOT EXISTS operating_systems (
                id SERIAL PRIMARY KEY,
                name VARCHAR(32) UNIQUE NOT NULL,
                button_style VARCHAR(32),
                priority INTEGER DEFAULT 0
            )
        `;

        await sql`
            INSERT INTO operating_systems (name, priority)
            VALUES
                ('iOS', 40),
                ('Android', 30),
                ('Windows', 20),
                ('MacOS', 10),
                ('Linux', 0)
            ON CONFLICT (name) DO NOTHING
        `;

        await sql`
            CREATE TABLE IF NOT EXISTS vpn_clients (
                id SERIAL PRIMARY KEY,
                operating_system_id INTEGER REFERENCES operating_systems(id) ON DELETE CASCADE,
                name VARCHAR(32) NOT NULL,
                link TEXT,
                button_style VARCHAR(32),
                priority INTEGER DEFAULT 0
            )
        `;
        console.log('✅ База данных инициализирована');
    } catch (error) {
        console.error('❌ Ошибка инициализации БД:', error);
        throw error;
    }
};

export default sql;