export type User = {
    id: string
    name: string
    avatar: string | null
}

export const saveUser = (database: D1Database, user: User) =>
    database
        .prepare(
            `INSERT INTO users (id, name, avatar)
            VALUES (?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET
                name = excluded.name,
                avatar = excluded.avatar`
        )
        .bind(user.id, user.name, user.avatar)
        .run()

export const findUser = (database: D1Database, id: string) =>
    database
        .prepare("SELECT id, name, avatar FROM users WHERE id = ?")
        .bind(id)
        .first<User>()
