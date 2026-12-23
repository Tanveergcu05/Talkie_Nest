import { query } from '../db/pool.js';
import { useMemoryStore } from '../store/memory.js';
import { isSealed } from '../utils/secretBox.js';
import { sealText } from '../utils/messageCipher.js';

const BATCH = 500;

/** Run at startup: encrypts texts that older versions stored in the open. */
export async function sealStoredMessages(): Promise<number> {
  if (useMemoryStore) return 0;
  let sealed = 0;
  let after = '00000000-0000-0000-0000-000000000000';
  for (;;) {
    const { rows } = await query<{
      id: string; chat_id: string; body: string | null; content_type: string; reply_text: string | null;
    }>(
      `SELECT id, chat_id, body, content_type, reply_to->>'text' AS reply_text FROM messages
       WHERE id > $1 AND chat_id IS NOT NULL
         AND ((content_type = 'text' AND body NOT LIKE 'enc:v1:%')
              OR (reply_to->>'text' <> '' AND reply_to->>'text' NOT LIKE 'enc:v1:%'))
       ORDER BY id LIMIT ${BATCH}`,
      [after],
    );
    for (const m of rows) {
      const body = m.content_type === 'text' && m.body !== null && !isSealed(m.body) ? sealText(m.body, m.chat_id) : m.body;
      const reply = m.reply_text && !isSealed(m.reply_text) ? sealText(m.reply_text, m.chat_id) : null;
      // The old text is compared so that a message deleted meanwhile stays deleted.
      const done = await query(
        `UPDATE messages SET body = $2,
           reply_to = CASE WHEN $3::text IS NULL THEN reply_to ELSE jsonb_set(reply_to, '{text}', to_jsonb($3::text)) END
         WHERE id = $1 AND body IS NOT DISTINCT FROM $4`,
        [m.id, body, reply, m.body],
      );
      sealed += done.rowCount ?? 0;
    }
    if (rows.length < BATCH) return sealed;
    after = rows[rows.length - 1].id;
  }
}
