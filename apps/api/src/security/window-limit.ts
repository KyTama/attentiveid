/** At most `max` uses of a key within `windowMs`. In memory, for public forms; it forgets on restart. */
export const createWindowLimit = (max: number, windowMs: number, now: () => number = Date.now) => {
    const used = new Map<string, number[]>();
    return {
        take(key: string): boolean {
            const at = now();
            const recent = (used.get(key) ?? []).filter((time) => at - time < windowMs);
            if (recent.length >= max) {
                used.set(key, recent);
                return false;
            }
            // Many made-up keys must not grow the memory without end.
            if (used.size > 5000) used.clear();
            used.set(key, [...recent, at]);
            return true;
        }
    };
};
