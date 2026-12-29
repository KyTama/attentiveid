import { and, gte, lte } from 'drizzle-orm';
import type { BookingFunnelEvent } from '@attentiveid/shared';
import { bookingFunnelEvents } from '../db/schema';

export interface BookingFunnelRepository {
    /** false when this visit already reached this step. */
    add(event: BookingFunnelEvent): Promise<boolean>;
    list(fromDay: string, toDay: string): Promise<BookingFunnelEvent[]>;
}

export const createBookingFunnelRepository = (db: any): BookingFunnelRepository => ({
    add: async (event) => {
        const added = await db.insert(bookingFunnelEvents).values(event)
            .onConflictDoNothing({ target: [bookingFunnelEvents.site, bookingFunnelEvents.ref, bookingFunnelEvents.step] })
            .returning({ id: bookingFunnelEvents.id });
        return added.length > 0;
    },
    list: async (fromDay, toDay) => db.select({
        site: bookingFunnelEvents.site, ref: bookingFunnelEvents.ref, step: bookingFunnelEvents.step, day: bookingFunnelEvents.day
    }).from(bookingFunnelEvents).where(and(gte(bookingFunnelEvents.day, fromDay), lte(bookingFunnelEvents.day, toDay)))
});
