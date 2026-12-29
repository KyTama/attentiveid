/** Keeps tokens typed into the portal unreadable in the database. The key is derived from the server's own secret. */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

export const createSecretBox = (serverSecret: string, purpose: string) => {
    if (serverSecret.length < 16) throw new Error('A server secret is needed to store tokens.');
    const key = Buffer.from(hkdfSync('sha256', serverSecret, 'attentiveid', purpose, 32));
    return {
        seal: (value: string): string => {
            const iv = randomBytes(12);
            const cipher = createCipheriv('aes-256-gcm', key, iv);
            const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
            return [iv, cipher.getAuthTag(), body].map((part) => part.toString('base64')).join('.');
        },
        /** '' when it cannot be opened (for example after the server secret changed): it then has to be typed again. */
        open: (sealed: string): string => {
            try {
                const [iv, tag, body] = sealed.split('.').map((part) => Buffer.from(part, 'base64'));
                const decipher = createDecipheriv('aes-256-gcm', key, iv!);
                decipher.setAuthTag(tag!);
                return Buffer.concat([decipher.update(body!), decipher.final()]).toString('utf8');
            } catch {
                return '';
            }
        }
    };
};
